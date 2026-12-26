// Bracket screen controller: clean power-of-two tournaments (no play-ins),
// immediate persistence on every vote, zero-overlap cards, simple Play/Pause.

import {
  currentMatch, roundLabel, matchProgress, vote as engineVote,
  undo as engineUndo, canUndo, newTournament, rehydrateBracket, pickTournamentIds,
} from "./bracket.js";
import { findItunesMatch, applyMatch, isSafeMediaUrl, isPreviewExpired, refreshPreviewUrl } from "./api.js";
import { handleTwoStep, setMediaSession, clearMediaSession, haptic, fadeOutAndPause, cancelFade } from "./ui.js";

export function initBracket(ctx) {
  const { state, refs } = ctx;
  const previewAudio = refs.previewAudio;

  let previewSide = null; // "left" | "right" | null
  let resolvingSide = null;
  let voteLockUntil = 0;
  let playToken = 0;
  let preloadingKey = "";
  const warmingIds = new Set();

  // Immediately fetch 500x500 album art + preview for the *current* 2 cards
  // so matchups don't sit as flat dark boxes before the background queue arrives.
  function warmCurrentMatchArt(match) {
    if (!match) return;
    for (const [id, artEl] of [[match.leftId, refs.leftArt], [match.rightId, refs.rightArt]]) {
      const song = ctx.byId(id);
      if (!song || song.artworkUrl || warmingIds.has(id)) continue;
      warmingIds.add(id);
      findItunesMatch(song).then((m) => {
        if (!m) return;
        const ok = applyMatch(song, m);
        if (!ok) return;
        ctx.save({ scope: "songs", debounce: true });
        const cur = currentMatch(state.bracket);
        if (cur && (cur.leftId === song.id || cur.rightId === song.id) && song.artworkUrl && !state.settings.blindBracket) {
          artEl.src = song.artworkUrl;
          artEl.hidden = false;
        }
      }).catch(() => {}).finally(() => { warmingIds.delete(id); });
    }
  }

  // Quietly warm the next matchup's Deezer preview & album art while listening.
  function preloadNextMatch() {
    const b = state.bracket;
    if (!b || b.phase !== "playing") return;
    let nextIdx = b.matchIndex + 1;
    while (nextIdx < b.matches.length && b.matches[nextIdx].isBye) nextIdx += 1;
    const nextMatch = b.matches[nextIdx];
    if (!nextMatch) return;
    const key = `${nextMatch.leftId}|${nextMatch.rightId}`;
    if (key === preloadingKey) return;
    preloadingKey = key;
    for (const id of [nextMatch.leftId, nextMatch.rightId]) {
      const song = ctx.byId(id);
      if (!song) continue;
      if (song.artworkUrl) {
        const img = new Image();
        img.src = song.artworkUrl;
        img.decode?.().catch(() => {});
      }
      if (!isSafeMediaUrl(song.previewUrl) || isPreviewExpired(song.previewUrl)) {
        const job = isSafeMediaUrl(song.previewUrl)
          ? refreshPreviewUrl(song)
          : findItunesMatch(song).then((m) => Boolean(applyMatch(song, m)));
        job.then((ok) => { if (ok) ctx.save({ debounce: true }); }).catch(() => {});
      }
    }
  }

  function bracketPoolIds() {
    return ctx.playable().map((s) => s.id);
  }

  function syncBracket() {
    const ids = state.songs.map((s) => s.id);
    state.bracket = rehydrateBracket(state.bracket, ids);
  }

  function stopPreview() {
    playToken += 1;
    previewSide = null;
    resolvingSide = null;
    cancelFade(previewAudio);
    previewAudio.pause();
    previewAudio.currentTime = 0;
    clearMediaSession();
    updatePreviewButtons();
  }

  function setCard(panel, voteBtn, artEl, winsEl, song, emptyTitle = "—", emptySubtitle = "", blindLabel = "") {
    if (!song) {
      panel.classList.add("is-disabled");
      panel.classList.remove("is-blind");
      voteBtn.disabled = true;
      voteBtn.querySelector(".panel-song").textContent = emptyTitle;
      voteBtn.querySelector(".panel-anime").textContent = emptySubtitle;
      artEl.hidden = true;
      artEl.removeAttribute("src");
      winsEl.textContent = "";
      voteBtn.setAttribute("aria-label", emptyTitle);
      return;
    }
    const isBlind = Boolean(state.settings.blindBracket);
    panel.classList.remove("is-disabled");
    panel.classList.toggle("is-blind", isBlind);
    voteBtn.disabled = false;
    if (isBlind) {
      voteBtn.querySelector(".panel-song").textContent = blindLabel || "MYSTERY";
      voteBtn.querySelector(".panel-anime").textContent = "Tap PLAY & vote by sound";
      winsEl.textContent = "";
      artEl.hidden = true;
      artEl.removeAttribute("src");
      voteBtn.setAttribute("aria-label", `Vote for ${blindLabel || "track"}`);
      return;
    }
    voteBtn.querySelector(".panel-song").textContent = song.title;
    voteBtn.querySelector(".panel-anime").textContent =
      song.anime || song.artist || "";
    voteBtn.setAttribute("aria-label", `Vote for ${song.title}${song.anime ? ` from ${song.anime}` : ""}`);
    if (song.artworkUrl) {
      artEl.src = song.artworkUrl;
      artEl.hidden = false;
    } else {
      artEl.hidden = true;
      artEl.removeAttribute("src");
    }
    winsEl.textContent = song.artist || "";
  }

  function renderSizeChips() {
    if (!refs.bracketSizeChips) return;
    const currentSize = state.settings.bracketSize || 32;
    refs.bracketSizeChips.forEach((btn) => {
      const sz = Number(btn.dataset.size);
      btn.setAttribute("aria-pressed", String(sz === currentSize));
    });
  }

  function renderRoundPips(b) {
    if (!refs.bracketRoundBar) return;
    const totalMatches = Math.max(1, (b.size || b.roundSlots || 2) - 1);
    const doneInPrevRounds = Math.max(0, (b.size || b.roundSlots || 2) - (b.roundSlots || 2));
    const progress = matchProgress(b);
    const doneTotal = Math.min(totalMatches, doneInPrevRounds + progress.done);
    const pct = b.phase === "champion" ? 100 : Math.round((doneTotal / totalMatches) * 100);
    refs.bracketRoundBar.style.width = `${pct}%`;
  }

  function render() {
    const b = state.bracket;
    const championSong = b?.phase === "champion" ? ctx.byId(b.championId) : null;

    refs.bracketGate.hidden = Boolean(championSong);
    refs.championCard.hidden = !championSong;
    refs.bracketActions.hidden = !b || b.phase === "empty";
    renderSizeChips();

    if (!b || b.phase === "empty") {
      refs.bracketRoundHud.textContent = "ADD SONGS";
      refs.bracketMatchHud.textContent = "NEED 2+";
      if (refs.bracketRoundBar) refs.bracketRoundBar.style.width = "0%";
      setCard(refs.leftPanel, refs.leftVote, refs.leftArt, refs.leftWins, null, "ADD SONGS", "Tap SONGS below");
      setCard(refs.rightPanel, refs.rightVote, refs.rightArt, refs.rightWins, null, "TO START", "Pick a pack");
      refs.undoBtn.disabled = true;
      updatePreviewButtons();
      return;
    }

    renderRoundPips(b);

    if (championSong) {
      const isBlind = Boolean(state.settings.blindBracket);
      refs.bracketRoundHud.textContent = "WINNER";
      refs.bracketMatchHud.textContent = `#${b.tournament}`;
      refs.championTitle.textContent = isBlind ? "MYSTERY WINNER" : championSong.title;
      refs.championMeta.textContent = isBlind
        ? "Turn off BLIND to reveal"
        : `${championSong.anime ? `${championSong.anime} · ` : ""}${championSong.artist}`;
      if (!isBlind && championSong.artworkUrl) {
        refs.championArt.src = championSong.artworkUrl;
        refs.championArt.hidden = false;
      } else {
        refs.championArt.hidden = true;
        refs.championArt.removeAttribute("src");
      }
      refs.championPlayBtn.disabled = false;
      refs.undoBtn.disabled = !canUndo(b);
      ctx.announce(isBlind ? "Mystery champion decided" : `Champion: ${championSong.title}`);
      return;
    }

    const progress = matchProgress(b);
    refs.bracketRoundHud.textContent = roundLabel(b);
    refs.bracketMatchHud.textContent = `${progress.current} / ${Math.max(1, progress.total)}`;
    const match = currentMatch(b);
    setCard(refs.leftPanel, refs.leftVote, refs.leftArt, refs.leftWins,
      match ? ctx.byId(match.leftId) : null, "—", "", "TRACK A");
    setCard(refs.rightPanel, refs.rightVote, refs.rightArt, refs.rightWins,
      match ? ctx.byId(match.rightId) : null, "—", "", "TRACK B");
    refs.undoBtn.disabled = !canUndo(b);
    updatePreviewButtons();
    warmCurrentMatchArt(match);
    preloadNextMatch();
  }

  function currentSong(side) {
    const match = currentMatch(state.bracket);
    if (!match) return null;
    return ctx.byId(side === "left" ? match.leftId : match.rightId);
  }

  function updatePreviewButtons() {
    const setBtn = (btn, side) => {
      const song = currentSong(side);
      if (!song) { btn.textContent = "—"; btn.disabled = true; return; }
      btn.disabled = Boolean(resolvingSide && resolvingSide !== side);
      if (resolvingSide === side) btn.textContent = "…";
      else if (previewSide === side && !previewAudio.paused) btn.textContent = "❚❚ PAUSE";
      else btn.textContent = "▶ PLAY";
      btn.setAttribute("aria-pressed", String(previewSide === side && !previewAudio.paused));
      const isBlind = Boolean(state.settings.blindBracket);
      btn.setAttribute("aria-label", isBlind
        ? `Play preview of ${side === "left" ? "Track A" : "Track B"}`
        : `Play preview of ${song.title}`);
    };
    setBtn(refs.leftPreviewToggle, "left");
    setBtn(refs.rightPreviewToggle, "right");
  }

  async function togglePreview(side) {
    const song = currentSong(side);
    if (!song) return;
    const token = ++playToken;

    if (previewSide === side && !previewAudio.paused) {
      previewAudio.pause();
      previewSide = null;
      updatePreviewButtons();
      return;
    }

    if (!isSafeMediaUrl(song.previewUrl) || isPreviewExpired(song.previewUrl)) {
      resolvingSide = side;
      updatePreviewButtons();
      const ok = isSafeMediaUrl(song.previewUrl)
        ? await refreshPreviewUrl(song)
        : Boolean(applyMatch(song, await findItunesMatch(song)));
      if (token !== playToken || !currentSong(side) || currentSong(side).id !== song.id) {
        return;
      }
      resolvingSide = null;
      if (!ok) {
        updatePreviewButtons();
        ctx.toast(`No clip for “${song.title}”`);
        return;
      }
      ctx.save({ scope: "songs" });
      ctx.libraryRender?.();
    }

    if (token !== playToken || !currentSong(side) || currentSong(side).id !== song.id) {
      updatePreviewButtons();
      return;
    }
    cancelFade(previewAudio);
    previewSide = side;
    previewAudio.src = song.previewUrl;
    previewAudio.currentTime = 0;
    previewAudio.play().then(() => {
      if (token !== playToken || !ctx.isActiveScreen("arena-bracket")) return;
      updatePreviewButtons();
      const isBlind = Boolean(state.settings.blindBracket);
      setMediaSession({
        title: isBlind ? (side === "left" ? "Track A" : "Track B") : song.title,
        artist: isBlind ? "Blind Bracket" : (song.artist || ""),
        album: isBlind ? "Vote by sound!" : (song.anime || "Anime Aux Bracket"),
        artworkUrl: isBlind ? "" : (song.artworkUrl || ""),
        playbackState: "playing",
        onPlay: () => { previewAudio.play().catch(() => {}); updatePreviewButtons(); },
        onPause: () => { previewAudio.pause(); updatePreviewButtons(); },
      });
    }).catch((err) => {
      if (err?.name === "AbortError") return;
      previewSide = null;
      updatePreviewButtons();
      ctx.toast("Tap PLAY again");
    });
    updatePreviewButtons();
  }

  function doVote(sideIndex) {
    const b = state.bracket;
    if (!b || b.phase !== "playing") return;
    if (Date.now() < voteLockUntil) return;
    const match = currentMatch(b);
    if (!match || match.isBye) return;
    const winnerId = sideIndex === 0 ? match.leftId : match.rightId;
    if (!winnerId) return;

    stopPreview();
    haptic(10);
    const result = engineVote(b, sideIndex);
    if (!result) return;
    voteLockUntil = Date.now() + 280;

    const winner = ctx.byId(winnerId);
    if (winner) winner.wins = (winner.wins || 0) + 1;

    if (result.championId) {
      const champ = ctx.byId(result.championId);
      if (champ) {
        state.champions.push({
          songId: champ.id, title: champ.title, artist: champ.artist,
          tournament: b.tournament, at: Date.now(),
        });
      }
    }
    // Immediate scoped save: persist winner.wins + bracket (or all on champion).
    ctx.save({ scope: result.championId ? "all" : ["songs", "bracket"] });
    render();
  }

  function doUndo() {
    stopPreview();
    const wasChampion = state.bracket?.phase === "champion";
    const tourneyNum = state.bracket?.tournament;
    if (engineUndo(state.bracket)) {
      const undoneWinnerId = state.bracket.lastUndoneWinnerId;
      state.bracket.lastUndoneWinnerId = null;
      if (undoneWinnerId) {
        const s = ctx.byId(undoneWinnerId);
        if (s) s.wins = Math.max(0, (s.wins || 0) - 1);
      }
      if (wasChampion && Array.isArray(state.champions)) {
        const idx = state.champions.findLastIndex
          ? state.champions.findLastIndex((c) => c.tournament === tourneyNum)
          : state.champions.map((c) => c.tournament).lastIndexOf(tourneyNum);
        if (idx >= 0) state.champions.splice(idx, 1);
      }
      ctx.save();
      render();
    }
  }

  function restart(sizeOverride) {
    stopPreview();
    const requested = sizeOverride || state.settings.bracketSize || 32;
    state.settings.bracketSize = requested;
    const pool = bracketPoolIds();
    // In PEAK mode, take the TOP N most popular songs (pool is pre-sorted by Deezer rank)
    // before shuffling them into the bracket so every round is a crowd-pleaser.
    const sourcePool = ctx.isPeakMode?.()
      ? pool.slice(0, Math.min(requested, pool.length))
      : pool;
    const ids = pickTournamentIds(sourcePool, requested);
    state.bracket = newTournament(state.bracket, ids);
    ctx.save();
    render();
    if (ids.length < requested) {
      ctx.toast(`${ids.length}-song bracket (add ${requested}+ ready songs for ${requested})`);
    } else {
      ctx.toast(`New ${ids.length}-song bracket`);
    }
  }

  // --- events ---
  refs.leftVote.addEventListener("click", () => doVote(0));
  refs.rightVote.addEventListener("click", () => doVote(1));
  refs.leftPreviewToggle.addEventListener("click", () => togglePreview("left"));
  refs.rightPreviewToggle.addEventListener("click", () => togglePreview("right"));
  refs.undoBtn.addEventListener("click", doUndo);
  refs.restartBtn.addEventListener("click", (e) =>
    handleTwoStep(e.currentTarget, "Sure?", () => restart()));
  refs.bracketSizeChips?.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const sz = Number(btn.dataset.size) || 32;
      if (sz === (state.settings.bracketSize || 32) && state.bracket?.phase === "playing") return;
      handleTwoStep(e.currentTarget, "Sure?", () => restart(sz));
    });
  });
  refs.championAgainBtn.addEventListener("click", (e) =>
    handleTwoStep(e.currentTarget, "Sure?", () => restart()));
  refs.championPlayBtn.addEventListener("click", async () => {
    const champ = ctx.byId(state.bracket?.championId);
    if (!champ) return;
    const token = ++playToken;
    if (!isSafeMediaUrl(champ.previewUrl) || isPreviewExpired(champ.previewUrl)) {
      const ok = isSafeMediaUrl(champ.previewUrl)
        ? await refreshPreviewUrl(champ)
        : Boolean(applyMatch(champ, await findItunesMatch(champ)));
      if (token !== playToken || !ctx.isActiveScreen("arena-bracket")) return;
      if (!ok) { ctx.toast("No clip available"); return; }
      ctx.save();
    }
    if (token !== playToken || !ctx.isActiveScreen("arena-bracket")) return;
    cancelFade(previewAudio);
    previewAudio.src = champ.previewUrl;
    previewAudio.currentTime = 0;
    previewAudio.play().then(() => {
      if (token !== playToken || !ctx.isActiveScreen("arena-bracket")) return;
      const isBlind = Boolean(state.settings.blindBracket);
      setMediaSession({
        title: isBlind ? "Mystery Champion" : champ.title,
        artist: isBlind ? "Blind Bracket" : (champ.artist || ""),
        album: isBlind ? "Turn off BLIND to reveal" : (champ.anime || "Champion"),
        artworkUrl: isBlind ? "" : (champ.artworkUrl || ""),
        playbackState: "playing",
        onPlay: () => previewAudio.play().catch(() => {}),
        onPause: () => previewAudio.pause(),
      });
    }).catch((err) => {
      if (err?.name === "AbortError") return;
      ctx.toast("Tap PLAY again");
    });
  });
  previewAudio.addEventListener("ended", () => {
    if (!ctx.isActiveScreen("arena-bracket")) return;
    previewSide = null;
    updatePreviewButtons();
  });
  previewAudio.addEventListener("pause", () => {
    if (!ctx.isActiveScreen("arena-bracket")) return;
    updatePreviewButtons();
  });

  syncBracket();
  return { render, syncBracket, stopPreview, vote: doVote, undo: doUndo, restart, togglePreview };
}
