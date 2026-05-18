# Deployment & Mobile Ready Checklist

## Current State ✓
- [x] Bracket tournament engine with dynamic bye/play-in handling
- [x] Quiz continuous mode with 20s timer and reveal flow
- [x] Play/pause buttons on bracket cards (auto-resolves missing clips)
- [x] Play/pause button on quiz with pause/resume support
- [x] Apple Music playlist import with fallback snapshots
- [x] iTunes preview resolver (free clips)
- [x] Local storage persistence
- [x] PWA manifest + Service Worker for install/offline
- [x] Mobile viewport configured (no zoom, safe-area insets)
- [x] Manga UI with responsive design
- [x] Cache busting (v=10)
- [x] All audio elements properly separated (bracket vs quiz)
- [x] Event propagation fixes for button interactions

## Deployment Options

### GitHub Pages (Recommended - Free & Easy)
```bash
git push origin main
# GitHub Actions auto-deploys to https://<username>.github.io/<repo>/
```
**Steps:**
1. Push to GitHub
2. Go to repo Settings > Pages
3. Set Source to "GitHub Actions"
4. Workflows trigger automatically on push to main

### Cloudflare Pages (Fast Global CDN)
```bash
# Add secrets to GitHub:
# - CLOUDFLARE_API_TOKEN
# - CLOUDFLARE_ACCOUNT_ID
git push origin main
# Cloudflare Actions auto-deploys
```
**URL:** `https://anime-music-arena.pages.dev`

### Local/Mobile Testing
1. **Desktop**: Start any HTTP server in project root
   ```bash
   python -m http.server 8000
   # or
   npx http-server
   ```
   Then visit: `http://localhost:8000`

2. **Mobile (Same Network)**:
   - Find your desktop IP: `ipconfig` (Windows) or `ifconfig` (Mac/Linux)
   - On phone: `http://<your-ip>:8000`
   - Add to home screen in Safari/Chrome for PWA install

## Mobile QA Checklist

### iPhone Safari
- [ ] Opens full-screen (no browser chrome)
- [ ] Play buttons work on bracket cards
- [ ] Play button works on quiz
- [ ] Audio plays without requiring interaction first
- [ ] Tap to zoom disabled
- [ ] Bottom nav visible (safe-area-inset respected)
- [ ] Can install to home screen (PWA icon appears)

### Android Chrome
- [ ] Same as above
- [ ] Bracket play buttons responsive
- [ ] Quiz timer displays correctly

### Desktop (all browsers)
- [ ] Bracket auto-votes work
- [ ] Play/pause controls fully functional
- [ ] Responsive at different viewport sizes
- [ ] LocalStorage persists across refresh
- [ ] Service worker installs (check DevTools > Application)

## Pre-Deployment Checklist

1. **Test locally**: Hard refresh (Ctrl+Shift+R), test all features
2. **Verify mobile**: Test on phone if possible (or use Chrome DevTools)
3. **Check console**: No JS errors in DevTools console
4. **Confirm offline**: Load page, disable network, check offline fallback
5. **Validate manifests**:
   - PWA manifest has correct icons/colors
   - Service worker caches app shell
6. **Final push**: Commit changes, push to main

## Key URLs After Deploy

**GitHub Pages:**
- Main app: `https://<username>.github.io/<repo>/`
- Direct: `https://<username>.github.io/<repo>/index.html`

**Cloudflare Pages:**
- Main app: `https://anime-music-arena.pages.dev/`

## Troubleshooting

### App not updating after deploy?
- Hard refresh (Ctrl+Shift+R)
- Clear service worker: DevTools > Application > Clear Site Data
- Check cache version in `service-worker.js` if needed

### Audio not playing on mobile?
- Ensure device is unmuted
- First interaction must come from user (tap button)
- App already handles autoplay restrictions

### PWA install not appearing?
- Must be HTTPS (GitHub Pages & Cloudflare Pages are both HTTPS ✓)
- Must have valid manifest & icon (already included ✓)
- May take a few seconds to appear after first visit

## Optional: Cloudflare Worker (Advanced)

For more reliable Apple playlist imports, deploy `cloudflare-worker.js` to Cloudflare Workers:
1. Create free Cloudflare account
2. Deploy `cloudflare-worker.js` as a new Worker
3. Update app to call worker URL on import fallback

This bypasses CORS and browser blocks on Apple playlist pages.
