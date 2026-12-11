# VideoPieer

A Chrome extension (Manifest V3) that pops out videos from any site into Picture-in-Picture, with a small control panel: play, seek, skip, loop, speed, and volume up to 400%. Plain JavaScript, no build step, no dependencies.

## Files

| File | Runs in | Does |
|---|---|---|
| `manifest.json` | | Permissions, content scripts, the Alt+P command |
| `content.js` | Every frame (isolated world) | Finds the best video, runs commands, follow-next-episode, skip buttons, remembered speed. Exposes `window.__vp = { info, run, alive, retire }` |
| `netflix-seek.js` | Netflix page (MAIN world) | Seeks through Netflix's own player. Setting `currentTime` directly breaks Netflix (error M7375) |
| `shared.js` | Background and panel | `findBestFrame`, `scanFrames`, `runInFrame`: find the frame with the best video and run a command there |
| `background.js` | Service worker | Alt+P, the hidden audio page's lifecycle, the pink "PiP" badge |
| `offscreen.js` / `.html` | Hidden audio page | Captures the tab's sound, gain (0–4), a limiter and a soft clipper. This is how all volume changes work, including on Netflix and other protected sites |
| `popup.html` / `.css` / `.js` | The panel | All the controls and the settings page |
| `icons/make-icons.ps1` | | Redraws `icons/*.png` (blue to pink rounded square) |
| `screenshots/` | | README images. Left out of the release zip by `.gitattributes` |
| `store/` | | Chrome Web Store listing text (`LISTING.md`), screenshots and promo tile. Left out of the release zip |

`content.js` talks to `netflix-seek.js` through a `CustomEvent` (`vp-netflix-seek`) on `document` with a JSON string in `detail`.

## How things work

- **Volume is VideoPieer's own, separate from the site's:** never set `video.volume` or `muted`, and never touch the site's volume slider. The slider is the tab's gain: positions 0–1000, 100% (as loud as the site plays) in the middle at 500, 0–500 is 0–100%, 500–1000 is 100–400% in 10% steps. Mute uses Chrome's tab mute. Sliders have no animations: they react instantly. See `posToLevel` and `levelToPos` in `popup.js`.
- **Tab gain:** for any level other than 100%, the panel asks for a tab capture stream id (Chrome only allows that while the panel is open), then the background creates the hidden audio page and passes it on. Levels live in `chrome.storage.session` under `boosts: { [tabId]: level }`, one per tab, never shared between tabs. The capture lasts through reloads and navigation in that tab; if Chrome ends it anyway, the level is kept and the panel starts it again when opened. The slider changes the level live from the first drag; dragging through 100% sends `keep: true` so the capture isn't released mid-drag, and letting go at 100% releases it. Only one capture per tab is allowed, so another volume extension on the tab blocks it. Boost changes run one at a time in the background (`serial`). Chrome's tab mute doesn't reach the hidden audio page, so the background passes mute changes on to it.
- **Follow mode:** while a pop-out is open, a 700 ms tick watches for the next episode's video and moves the pop-out to it. Chrome only allows that without a click while a pop-out is still open; otherwise the toolbar icon shows a pink "PiP" badge. It gives up 3 minutes after losing the video.
- **Settings:** `chrome.storage.sync` keys `theme`, `follow`, `skipButtons`, `remember`, `snap`. Per-site memory is `chrome.storage.local` `sites: { [host]: { rate } }` (speed only: volume is per tab).
- **Old copies:** after the extension reloads, tabs keep the old `content.js` with dead extension APIs. The new copy calls `retire()` on it and takes over.

## Rules

- Keep the panel minimal and clean. Icons are Material Symbols (rounded); add their SVG paths inline.
- Colours: pink `#e8478f` (accent), blue `#4a7cff`. Themes use CSS variables with `:root[data-theme]` and a `prefers-color-scheme` fallback.
- SVG elements have no `.hidden` property: use `toggleAttribute("hidden", …)`.
- Set page text with `textContent`, never `innerHTML`.
- The background and the hidden audio page check `sender` on every message. Boost can only be started from the panel, never from a web page.
- Nothing leaves the user's computer: no analytics, no network requests.
- No credit or dedication lines in the panel, README or store listing (the Chrome Web Store rejected one).

## Checking changes

There are no automated tests. Before committing:

```sh
for f in *.js; do node --check "$f"; done
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8'))"
```

Then load the folder with **Load unpacked** in `chrome://extensions` and try it on YouTube and Netflix. The panel can also be previewed in a normal page by stubbing the `chrome.*` APIs.

## Releases

- The repo history is one commit, "VideoPieer <version>", tagged `v<version>`. Changes are folded in with `git commit --amend` and a force push, then the tag is moved.
- Bump `version` in `manifest.json` and add a section to `CHANGELOG.md` for each new version.
- The release zip is `VideoPieer-<version>.zip`, made with `git archive --format=zip --prefix=VideoPieer/ v<version>`, and attached to a GitHub release with the changelog section as its notes.
- Force pushes and releases change the public repo: ask first.
