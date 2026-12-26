// Library screen controller: import, search, catalog, resolve, export.
// All DOM access happens inside initLibrary(), using ctx.refs.

import {
  parseLibraryText, dedupeSongs, createSong, songsToCSV, STARTER_SONGS, songKey,
} from "./songs.js";
import { POPULAR_CATALOG } from "./catalog.js";
import {
  importApplePlaylist, resolvePreviews, findItunesMatch, applyMatch,
  isSafeMediaUrl, isPreviewExpired, refreshPreviewUrl, normalizeApplePlaylistUrl,
} from "./api.js";
import { defaultQuizStats, defaultPlayers, defaultSettings, eraseAllStorage } from "./store.js";
import { normalizeText, downloadFile, delay } from "./util.js";
import { handleTwoStep } from "./ui.js";
import { audioCacheKey } from "./pool.js";

const PAGE = 30;

const catalogSearchCache = new WeakMap();
const songSearchCache = new WeakMap();

function getSearchText(obj, cache) {
  let txt = cache.get(obj);
  if (txt === undefined) {
    txt = normalizeText(`${obj.title || ""} ${obj.artist || ""} ${obj.anime || ""}`);
    cache.set(obj, txt);
  }
  return txt;
}

export function initLibrary(ctx) {
  const { state, refs } = ctx;
  const previewAudio = refs.previewAudio;

  // DOM refs from ctx.refs (all IDs exist in index.html)
  const libraryStatus = refs.libraryStatus;
  const libSearch = refs.libSearch;        // searches library songs
  const libSort = refs.libSort;
  const libCount = refs.libCount;
  const playableCount = refs.playableCount;
  const storageInfo = refs.storageInfo;
  const songCount = refs.songCount;
  const songList = refs.songList;
  const listSummary = refs.listSummary;
  const showMoreBtn = refs.showMoreBtn;
  const starterWrap = refs.starterWrap;
  const importText = refs.importText;
  const btnAppend = refs.btnAppend;
  const btnImportApple = refs.btnImportApple;
  const btnResolve = refs.btnResolve;
  const resolveProgress = refs.resolveProgress;
  const resolveBar = refs.resolveBar;
  const resolveLabel = refs.resolveLabel;
  const btnStarter = refs.btnStarter;
  const btnExportJson = refs.btnExportJson;
  const btnExportCsv = refs.btnExportCsv;
  const btnClear = refs.btnClear;
  const appleUrl = refs.appleUrl;
  const workerUrl = refs.workerUrl;
  const fileInput = refs.fileInput;
  const dropZone = refs.dropZone;
  const filterChips = refs.filterChips;

  // Catalog DOM refs
  const catalogSearch = refs.catalogSearch;
  const catalogEra = refs.catalogEra;
  const catalogList = refs.catalogList;
  const catalogSummary = refs.catalogSummary;
  const btnAddCatalogVisible = refs.btnAddCatalogVisible;

  // State
  let view = { q: "", filter: "all", sort: "title", shown: PAGE };
  let catalogView = { q: "", era: "all" };
  let catalogVisible = [];
  let catalogSig = "";
  let statusText = "Paste songs or import from Apple.";
  let resolving = null;
  let lastRenderAt = 0;
  let playingId = null;
  let resolvingOneId = null;

  function setStatus(text) {
    statusText = text;
    libraryStatus.textContent = text;
  }

  function isPlayableNow(s) {
    return (isSafeMediaUrl(s.previewUrl) && !isPreviewExpired(s.previewUrl)) || Boolean(s.deezerId);
  }

  let lastStorageAt = 0;
  function updateStorageInfo(force = false) {
    if (!storageInfo || !navigator.storage?.estimate) return;
    const now = Date.now();
    if (!force && now - lastStorageAt < 10000) return;
    lastStorageAt = now;
    navigator.storage.estimate().then(({ usage = 0, quota = 0 }) => {
      const mb = (n) => (n / 1048576).toFixed(1);
      storageInfo.textContent = `Storage ${mb(usage)} MB${quota ? ` of ${mb(quota)} MB quota` : ""}`;
    }).catch(() => {});
  }

  function playableCountFn() {
    return state.songs.filter(isPlayableNow).length;
  }

  function filteredSongs() {
    const q = normalizeText(view.q);
    let list = state.songs.slice();
    if (view.filter === "playable") list = list.filter(isPlayableNow);
    if (view.filter === "noclip") list = list.filter((s) => !isPlayableNow(s));
    if (q) {
      list = list.filter((s) => getSearchText(s, songSearchCache).includes(q));
    }
    const by = {
      title: (a, b) => a.title.localeCompare(b.title),
      artist: (a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
      wins: (a, b) => (b.wins || 0) - (a.wins || 0),
      quiz: (a, b) => (b.quizCorrect || 0) - (a.quizCorrect || 0),
      newest: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
    }[view.sort] || (() => 0);
    return list.sort(by);
  }

  function render({ force = false } = {}) {
    const now = Date.now();
    if (!force && now - lastRenderAt < 250) return;
    lastRenderAt = now;

    const playable = playableCountFn();
    libCount.textContent = `${state.songs.length} SONG${state.songs.length === 1 ? "" : "S"}`;
    playableCount.textContent = `${playable} clips ready`;
    updateStorageInfo(force);
    songCount.textContent = String(state.songs.length);
    starterWrap.hidden = state.songs.length > 0;
    libraryStatus.textContent = statusText;

    const list = filteredSongs();
    const visible = list.slice(0, view.shown);
    const frag = document.createDocumentFragment();

    if (!visible.length) {
      const empty = document.createElement("div");
      empty.className = "library-list-item empty-note";
      empty.textContent = state.songs.length === 0
        ? "No songs yet. Load the starter pack or import a playlist below."
        : "No songs match this search/filter.";
      frag.appendChild(empty);
    }

    for (const song of visible) {
      frag.appendChild(buildRow(song));
    }
    songList.replaceChildren(frag);
    showMoreBtn.hidden = list.length <= view.shown;
    showMoreBtn.textContent = `SHOW MORE (${list.length - view.shown} LEFT)`;
    listSummary.textContent = list.length === state.songs.length
      ? `${list.length} songs · ${playable} clips ready`
      : `Showing ${visible.length} of ${list.length} matches (${state.songs.length} total)`;

    renderCatalog();
  }

  // ---- Catalog rendering (lazy when drawer is closed — avoids 583 DOM rows on load) ----
  let catalogDrawerInitialized = false;
  function renderCatalog() {
    if (!catalogList) return;
    if (refs.discoverDrawer && !catalogDrawerInitialized) {
      catalogDrawerInitialized = true;
      const owned0 = new Set(state.songs.map((s) => songKey(s)));
      const notOwned0 = POPULAR_CATALOG.filter((e) => !owned0.has(songKey(e))).length;
      refs.discoverDrawer.open = notOwned0 > 0 && state.songs.length === 0;
    }
    if (refs.discoverDrawer && !refs.discoverDrawer.open) {
      catalogSummary.textContent = `${POPULAR_CATALOG.length} songs available`;
      return;
    }
    const owned = new Set(state.songs.map((s) => songKey(s)));
    const q = normalizeText(catalogView.q);
    const eraFilter = catalogView.era;
    catalogVisible = POPULAR_CATALOG.filter((e) => {
      if (eraFilter !== "all" && e.era !== eraFilter) return false;
      if (q && !getSearchText(e, catalogSearchCache).includes(q)) return false;
      return true;
    });

    const sig = [catalogView.q, catalogView.era, owned.size,
      catalogVisible.length].join("§");
    if (sig === catalogSig) return;
    catalogSig = sig;

    const notOwned = catalogVisible.filter((e) => !owned.has(songKey(e))).length;
    catalogSummary.textContent =
      `${catalogVisible.length} shown · ${notOwned} not in library yet (${POPULAR_CATALOG.length} total)`;

    const frag = document.createDocumentFragment();
    if (!catalogVisible.length) {
      const empty = document.createElement("div");
      empty.className = "library-list-item empty-note";
      empty.textContent = "No catalog songs match this search/era.";
      frag.appendChild(empty);
    }
    catalogVisible.forEach((entry, i) => {
      const isOwned = owned.has(songKey(entry));
      const row = document.createElement("div");
      row.className = "library-list-item song-row catalog-row";

      const thumb = document.createElement("span");
      thumb.className = "song-thumb";
      thumb.textContent = (entry.title.trim()[0] || "?").toUpperCase();

      const text = document.createElement("span");
      text.className = "song-row-text";
      const titleEl = document.createElement("span");
      titleEl.className = "song-row-title";
      titleEl.textContent = entry.title;
      const metaEl = document.createElement("span");
      metaEl.className = "song-row-meta";
      metaEl.textContent = `${entry.artist} | ${entry.anime}`;
      text.append(titleEl, metaEl);

      const eraChip = document.createElement("span");
      eraChip.className = "chip era-chip";
      eraChip.textContent = entry.era;

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = `mini-btn catalog-add${isOwned ? " secondary" : ""}`;
      addBtn.dataset.addIndex = String(i);
      addBtn.disabled = isOwned;
      addBtn.textContent = isOwned ? "✓ IN" : "ADD";
      addBtn.setAttribute("aria-label", isOwned ? `${entry.title} already in library` : `Add ${entry.title} to library`);

      row.append(thumb, text, eraChip, addBtn);
      frag.appendChild(row);
    });
    catalogList.replaceChildren(frag);
  }

  function buildRow(song) {
    const row = document.createElement("div");
    row.className = "library-list-item song-row";
    row.dataset.id = song.id;

    const thumb = document.createElement("span");
    thumb.className = "song-thumb";
    if (song.artworkUrl) {
      const img = document.createElement("img");
      img.src = song.artworkUrl;
      img.alt = "";
      img.loading = "lazy";
      img.addEventListener("error", () => { img.hidden = true; thumb.textContent = fallbackInitial(song); });
      thumb.appendChild(img);
    } else {
      thumb.textContent = fallbackInitial(song);
    }

    const text = document.createElement("span");
    text.className = "song-row-text";
    const title = document.createElement("span");
    title.className = "song-row-title";
    title.textContent = song.title;
    const meta = document.createElement("span");
    meta.className = "song-row-meta";
    const playable = isPlayableNow(song);
    const hasFreshClip = isSafeMediaUrl(song.previewUrl) && !isPreviewExpired(song.previewUrl);
    const lowConf = hasFreshClip && song.matchScore != null && song.matchScore < 70;
    meta.textContent =
      `${song.artist}${song.anime ? ` | ${song.anime}` : ""}` +
      (song.wins ? ` · ★${song.wins}` : "") +
      (song.quizSeen ? ` · quiz ${song.quizCorrect}/${song.quizSeen}` : "");
    text.append(title, meta);

    const chip = document.createElement("span");
    chip.className = `chip ${hasFreshClip ? (lowConf ? "warn" : "ok") : (playable ? "ok" : "no")}`;
    chip.textContent = hasFreshClip ? (lowConf ? "LOW MATCH" : "CLIP ✓") : (playable ? "READY" : "NO CLIP");

    const actions = document.createElement("span");
    actions.className = "song-row-actions";

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "mini-btn";
    playBtn.dataset.action = "play";
    playBtn.textContent = playingId === song.id && !previewAudio.paused ? "❚❚" : "▶";
    playBtn.setAttribute("aria-label", `Play preview of ${song.title}`);
    playBtn.disabled = !playable;

    const findBtn = document.createElement("button");
    findBtn.type = "button";
    findBtn.className = "mini-btn";
    findBtn.dataset.action = "find";
    findBtn.textContent = resolvingOneId === song.id ? "…" : "⟳";
    findBtn.setAttribute("aria-label", `Find or re-match clip for ${song.title}`);
    findBtn.title = playable ? "Re-match clip" : "Find clip";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "mini-btn danger";
    delBtn.dataset.action = "delete";
    delBtn.textContent = "✕";
    delBtn.setAttribute("aria-label", `Remove ${song.title}`);

    actions.append(playBtn, findBtn, delBtn);
    row.append(thumb, text, chip, actions);
    return row;
  }

  function fallbackInitial(song) {
    return (song.title.trim()[0] || "?").toUpperCase();
  }

  function mergeSongs(incoming, { replace = false } = {}) {
    const beforeIds = new Set(state.songs.map((s) => s.id));
    const merged = dedupeSongs(replace ? incoming : state.songs.concat(incoming));
    const added = merged.filter((s) => !beforeIds.has(s.id)).length;
    state.songs = merged;
    ctx.save();
    ctx.onSongsChanged?.();
    return added;
  }

  async function resolveAll({ silent = false } = {}) {
    if (resolving) return resolving.promise;
    const unresolved = state.songs.filter((s) => !isSafeMediaUrl(s.previewUrl) || isPreviewExpired(s.previewUrl));
    if (!unresolved.length) {
      if (!silent) { setStatus("Every song already has a clip."); ctx.toast("All songs have clips ✓"); }
      render({ force: true });
      return { resolved: 0, total: 0 };
    }
    const controller = new AbortController();
    btnResolve.textContent = "Stop";
    resolveProgress.hidden = false;
    resolveBar.style.width = "0%";

    let lastRenderAt = 0;
    const promise = resolvePreviews(state.songs, {
      signal: controller.signal,
      concurrency: 2,
      onProgress: (done, total, resolved) => {
        resolveBar.style.width = `${Math.round((done / total) * 100)}%`;
        resolveLabel.textContent = `Resolving ${done}/${total}… ${resolved} clips found`;
        if (!silent) setStatus(`Resolving previews ${done}/${total} (${resolved} found)…`);
      },
      onEach: () => {
        ctx.save({ debounce: true });
        const now = performance.now();
        if (now - lastRenderAt > 250) {
          lastRenderAt = now;
          render();
        }
      },
    }).then(async (result) => {
      ctx.save();
      btnResolve.textContent = "Sync";
      resolveProgress.hidden = true;
      resolving = null;
      render({ force: true });
      ctx.bracketRender?.();
      const remaining = state.songs.filter((s) => !isSafeMediaUrl(s.previewUrl)).length;
      const msg = result.aborted
        ? `Stopped. ${result.resolved} clips found, ${remaining} still without clips.`
        : `Resolved ${result.resolved}/${result.total} clips. ${playableCountFn()} playable total${remaining ? `, ${remaining} still unmatched` : ""}.`;
      setStatus(msg);
      if (!silent) ctx.toast(msg);
      return result;
    }).catch(() => {
      resolving = null;
      btnResolve.textContent = "Sync";
      resolveProgress.hidden = true;
      render({ force: true });
      return { resolved: 0, total: 0, aborted: true };
    });

    resolving = { controller, promise };
    return promise;
  }

  async function resolveOne(song) {
    if (resolvingOneId) return;
    resolvingOneId = song.id;
    render({ force: true });
    try {
      const match = await findItunesMatch(song);
      if (match && applyMatch(song, match)) {
        ctx.save();
        ctx.bracketRender?.();
        ctx.toast(`Clip found for "${song.title}" (match ${match.score})`);
      } else {
        ctx.toast(`No confident iTunes match for "${song.title}".`);
      }
    } finally {
      resolvingOneId = null;
      render({ force: true });
    }
  }

  function updatePlayButtons() {
    if (!songList) return;
    songList.querySelectorAll(".song-row").forEach((row) => {
      const btn = row.querySelector('button[data-action="play"]');
      if (!btn) return;
      const isPlaying = row.dataset.id === playingId && !previewAudio.paused;
      btn.textContent = isPlaying ? "❚❚" : "▶";
      btn.setAttribute("aria-pressed", String(isPlaying));
    });
  }

  async function playToggle(song) {
    if (playingId === song.id && !previewAudio.paused) {
      previewAudio.pause();
      playingId = null;
      updatePlayButtons();
      return;
    }
    ctx.stopBracketPreview?.();
    ctx.rankStop?.();
    ctx.quizStop?.();
    ctx.auxStop?.();
    if (!isSafeMediaUrl(song.previewUrl) || isPreviewExpired(song.previewUrl)) {
      playingId = song.id;
      updatePlayButtons();
      const ok = await refreshPreviewUrl(song);
      if (!ok || !isSafeMediaUrl(song.previewUrl)) {
        playingId = null;
        updatePlayButtons();
        ctx.toast(`No clip for “${song.title}”`);
        return;
      }
      ctx.save({ scope: "songs", debounce: true });
    }
    previewAudio.src = song.previewUrl;
    previewAudio.currentTime = 0;
    playingId = song.id;
    previewAudio.play().then(updatePlayButtons).catch((err) => {
      if (err?.name === "AbortError") return;
      playingId = null;
      updatePlayButtons();
    });
    updatePlayButtons();
  }

  async function downloadRoadTripPack() {
    if (typeof caches === "undefined") {
      ctx.toast("Offline cache unavailable in this browser");
      return;
    }
    const btn = refs.btnRoadTripPack;
    if (btn) btn.disabled = true;
    try {
      const pool = ctx.playable().slice(0, 64);
      const cache = await caches.open("ama-audio-v1");
      let done = 0;
      let cached = 0;
      resolveProgress.hidden = false;
      for (const song of pool) {
        done += 1;
        resolveBar.style.width = `${Math.round((done / Math.max(1, pool.length)) * 100)}%`;
        resolveLabel.textContent = `Offline pack ${done}/${pool.length}… (${cached} saved)`;
        if (!isSafeMediaUrl(song.previewUrl) || isPreviewExpired(song.previewUrl)) {
          await refreshPreviewUrl(song);
        }
        if (!isSafeMediaUrl(song.previewUrl)) continue;
        const key = audioCacheKey(song.previewUrl);
        if (await cache.match(key)) { cached += 1; continue; }
        try {
          const resp = await fetch(song.previewUrl);
          if (resp && resp.ok) {
            await cache.put(key, resp);
            cached += 1;
          }
        } catch { /* skip single failure */ }
      }
      ctx.save({ scope: "songs", debounce: true });
      const msg = `Road Trip Pack ready: ${cached}/${pool.length} clips offline`;
      setStatus(msg);
      ctx.toast(msg);
    } finally {
      resolveProgress.hidden = true;
      if (btn) btn.disabled = false;
    }
  }

  function deleteSong(song, btn) {
    handleTwoStep(btn, "SURE?", () => {
      state.songs = state.songs.filter((s) => s.id !== song.id);
      if (playingId === song.id) { previewAudio.pause(); playingId = null; }
      ctx.save();
      ctx.onSongsChanged?.();
      render({ force: true });
      ctx.toast(`Removed "${song.title}".`);
    });
  }

  async function importManual() {
    const text = importText.value;
    const parsed = parseLibraryText(text);
    if (!parsed.length) {
      setStatus("No valid song lines found. Format: Title - Artist | Anime");
      ctx.toast("No valid song lines found.");
      return;
    }
    const added = mergeSongs(parsed);
    importText.value = "";
    setStatus(`Added ${added} new song${added === 1 ? "" : "s"} (${parsed.length} lines parsed). Mapping previews…`);
    render({ force: true });
    await resolveAll({ silent: true });
    setStatus(`Library: ${state.songs.length} songs · ${playableCountFn()} playable clips.`);
  }

  async function importFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatus("File too large (max 2 MB).");
      ctx.toast("File too large (max 2 MB).");
      return;
    }
    const text = await file.text();
    let added = 0;
    try {
      if (file.name.toLowerCase().endsWith(".json")) {
        const data = JSON.parse(text);
        const list = Array.isArray(data) ? data : data.songs;
        if (!Array.isArray(list)) throw new Error("bad json");
        added = mergeSongs(list.map((s) => createSong(s)));
      } else {
        const parsed = parseLibraryText(text);
        if (!parsed.length) { setStatus(`No songs parsed from ${file.name}.`); return; }
        added = mergeSongs(parsed);
      }
    } catch {
      setStatus(`Could not parse ${file.name}. Use .txt/.csv lines or exported .json.`);
      ctx.toast("File import failed — see Library status.");
      return;
    }
    setStatus(`Imported ${added} new songs from ${file.name}. Mapping previews…`);
    render({ force: true });
    await resolveAll({ silent: true });
    setStatus(`Library: ${state.songs.length} songs · ${playableCountFn()} playable clips.`);
  }

  async function importApple() {
    const url = appleUrl.value.trim();
    if (!normalizeApplePlaylistUrl(url)) {
      setStatus("Paste a valid Apple Music playlist URL (music.apple.com/…/playlist/…).");
      return;
    }
    state.settings.workerUrl = workerUrl.value.trim();
    ctx.save({ debounce: true });
    btnImportApple.disabled = true;
    setStatus("Importing from Apple…");
    try {
      const { songs, source } = await importApplePlaylist(url, { workerUrl: state.settings.workerUrl });
      if (!songs.length) {
        setStatus("Apple import returned no songs (page format may have changed, or it's blocked). Paste lines manually, or set a Worker URL.");
        ctx.toast("Apple import found no songs — see status.");
        return;
      }
      const added = mergeSongs(songs);
      setStatus(`Imported ${songs.length} songs via ${source} (${added} new). Mapping previews…`);
      render({ force: true });
      await resolveAll({ silent: true });
      setStatus(`Library: ${state.songs.length} songs · ${playableCountFn()} playable clips.`);
    } finally {
      btnImportApple.disabled = false;
    }
  }

  function loadStarter() {
    const added = mergeSongs(STARTER_SONGS.map((s) => createSong(s)));
    setStatus(added ? `Loaded starter pack (+${added}). Mapping previews…` : "Starter pack already in library.");
    render({ force: true });
    resolveAll({ silent: true }).then(() => {
      setStatus(`Library: ${state.songs.length} songs · ${playableCountFn()} playable clips.`);
    });
    ctx.toast("Starter pack loaded — mapping clips in the background.");
  }

  function exportJSON() {
    downloadFile("anime-music-arena-library.json", JSON.stringify({
      version: 3, exportedAt: new Date().toISOString(), songs: state.songs,
    }, null, 2), "application/json");
  }

  function exportCSV() {
    downloadFile("anime-music-arena-library.csv", songsToCSV(state.songs), "text/csv");
  }

  function clearAll(btn) {
    handleTwoStep(btn, "SURE? ERASES ALL", () => {
      eraseAllStorage();
      state.songs = [];
      state.champions = [];
      state.quizStats = defaultQuizStats();
      state.players = defaultPlayers();
      state.settings = defaultSettings();
      state.seeded = true; // prevents auto-reseed on next reload
      previewAudio.pause();
      playingId = null;
      ctx.save({ scope: "all" });
      ctx.onSongsChanged?.({ hardReset: true });
      ctx.quizRenderHud?.();
      setStatus("Library cleared. Load the starter pack or import songs.");
      render({ force: true });
    });
  }

  async function addCatalogEntry(entry) {
    const song = createSong(entry);
    const added = mergeSongs([song]);
    render({ force: true });
    if (!added) {
      ctx.toast(`"${entry.title}" is already in your library.`);
      return;
    }
    const owned = state.songs.find((s) => s.id === song.id) || song;
    if (isSafeMediaUrl(owned.previewUrl)) {
      ctx.toast(`Added "${entry.title}" — clip ready ✓`);
      return;
    }
    ctx.toast(`Added "${entry.title}" — finding its clip…`);
    await resolveOne(owned);
  }

  async function addCatalogVisible() {
    const owned = new Set(state.songs.map((s) => songKey(s)));
    const entries = catalogVisible.filter((e) => !owned.has(songKey(e)));
    if (!entries.length) {
      ctx.toast("Everything visible is already in your library.");
      return;
    }
    const added = mergeSongs(entries.map((e) => createSong(e)));
    setStatus(`Added ${added} songs from the catalog. Mapping previews…`);
    render({ force: true });
    await resolveAll({ silent: true });
  }

  // --- events ---
  songList.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const row = e.target.closest(".song-row");
    const song = state.songs.find((s) => s.id === row?.dataset.id);
    if (!song) return;
    if (btn.dataset.action === "play") playToggle(song);
    else if (btn.dataset.action === "find") resolveOne(song);
    else if (btn.dataset.action === "delete") deleteSong(song, btn);
  });
  previewAudio.addEventListener("ended", () => {
    if (!ctx.isActiveScreen("arena-library")) return;
    playingId = null;
    render({ force: true });
  });
  previewAudio.addEventListener("pause", () => {
    if (!ctx.isActiveScreen("arena-library")) return;
    playingId = null;
    render({ force: true });
  });
  refs.discoverDrawer?.addEventListener("toggle", () => {
    if (refs.discoverDrawer.open) { catalogSig = ""; renderCatalog(); }
  });

  catalogList?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-add-index]");
    if (!btn || btn.disabled) return;
    const entry = catalogVisible[Number(btn.dataset.addIndex)];
    if (entry) addCatalogEntry(entry);
  });

  btnAppend.addEventListener("click", importManual);
  btnImportApple.addEventListener("click", importApple);
  btnStarter.addEventListener("click", loadStarter);
  btnExportJson.addEventListener("click", exportJSON);
  btnExportCsv.addEventListener("click", exportCSV);
  refs.btnRoadTripPack?.addEventListener("click", downloadRoadTripPack);
  btnClear.addEventListener("click", (e) => clearAll(e.currentTarget));
  btnResolve.addEventListener("click", () => {
    if (resolving) { resolving.controller.abort(); return; }
    resolveAll();
  });
  showMoreBtn.addEventListener("click", () => { view.shown += PAGE; render({ force: true }); });
  btnAddCatalogVisible?.addEventListener("click", addCatalogVisible);

  libSearch.addEventListener("input", (e) => { view.q = e.target.value; view.shown = PAGE; render({ force: true }); });
  libSort.addEventListener("change", (e) => { view.sort = e.target.value; render({ force: true }); });
  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      view.filter = chip.dataset.filter;
      view.shown = PAGE;
      filterChips.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      render({ force: true });
    });
  });
  catalogSearch.addEventListener("input", (e) => { catalogView.q = e.target.value; catalogSig = ""; renderCatalog(); });
  catalogEra.addEventListener("change", (e) => { catalogView.era = e.target.value; catalogSig = ""; renderCatalog(); });
  fileInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    importFile(file);
  });
  dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("drag-over"); });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    importFile(e.dataTransfer?.files?.[0]);
  });
  workerUrl.addEventListener("change", (e) => {
    state.settings.workerUrl = e.target.value.trim();
    ctx.save({ debounce: true });
    setStatus(state.settings.workerUrl ? "Worker URL saved." : "Worker URL cleared.");
  });

  function stopPreview() {
    if (playingId !== null) {
      playingId = null;
      previewAudio.pause();
      previewAudio.currentTime = 0;
      render({ force: true });
    }
  }

  delay(0).then(() => render({ force: true }));

  return { render, setStatus, resolveAll, loadStarter, mergeSongs, stopPreview };
}