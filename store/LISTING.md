# Chrome Web Store listing

Everything to paste into the Chrome Web Store Developer Dashboard for VideoPieer. Upload `VideoPieer-1.1.0.zip` from the GitHub release.

## Store listing tab

**Name** (taken from the manifest): VideoPieer

**Summary** (taken from the manifest): Picture-in-Picture for any video site, plus volume, speed and playback controls.

**Description:**

```
Pop out videos from YouTube, Netflix, Disney+, Hulu, Twitch and almost any other site into a small window that stays on top while you do other things.

• Pop out any video with one click, or press Alt+P on any tab. Works on sites that try to block it, like Netflix.
• Follows the next episode: when Netflix or another site moves on to the next episode, the pop-out moves with it.
• Mini player: play and pause, skip 10 seconds back or forward, seek and loop.
• Skip buttons right in the floating window.
• Its own volume, up to 400%: separate from the site's volume, so it never changes the site's settings. Turn a quiet video up or a loud tab down. Works on Netflix, Disney+ and live streams too.
• Speed from 0.25× to 4×.
• Each tab keeps its own volume, even after a reload, and your speed is remembered for each site.
• Light and dark themes.

Keyboard shortcuts in the panel: Space or K to play and pause, J and L or the arrow keys to skip 10 seconds, M to mute, P to pop out, < and > for speed.

Private by design: no accounts, ads, analytics or tracking. Nothing leaves your computer.
```

**Category:** Tools (or Entertainment)

**Language:** English

**Store icon (128×128):** `icons/128.png`

**Screenshots (1280×800):** `store/screenshot-1.png`, `store/screenshot-2.png`, `store/screenshot-3.png`

**Small promo tile (440×280):** `store/promo-small.png`

**Marquee promo tile (1400×560, optional):** `store/promo-marquee.png`

**Global promo video (optional):** upload `store/promo-video.mp4` to YouTube (Public or Unlisted, not Private) and paste its link

**Homepage URL:** https://github.com/RainBryan/VideoPieer

**Support URL:** https://github.com/RainBryan/VideoPieer/issues

## Privacy practices tab

**Single purpose:**

```
VideoPieer pops videos out into Picture-in-Picture and gives a small control panel for them: play, pause, seek, skip, loop, speed and volume.
```

**Permission justifications:**

| Permission | Justification |
|---|---|
| `activeTab` | Lets the panel and the Alt+P shortcut act on the tab the user is looking at, to find its video and pop it out. |
| `scripting` | Runs VideoPieer's own script in the frames of the current tab to find the video (often inside an embedded player frame) and to play, pause, seek, change speed and open Picture-in-Picture. |
| `storage` | Saves the user's settings (theme, switches) and the speed and volume they chose for each site. Stored only in Chrome's storage. |
| `tabCapture` | Changes the tab's volume (0–400%) without touching the site's own volume setting. The tab's sound is captured only to play it back louder or quieter on the user's computer. Nothing is recorded, saved or sent. |
| `offscreen` | A hidden extension page holds the audio from tabCapture and applies the volume, because a service worker can't play audio. |
| Host permission (`<all_urls>`) | Videos can be on any website, and often inside frames from other sites (embedded players). The content script finds the video on any page so the user can pop it out from anywhere. |

**Remote code:** No, I am not using remote code. All JavaScript is included in the package.

**Data usage:** don't tick any of the data types. VideoPieer does not collect or transmit any user data. Then tick all three statements:

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://github.com/RainBryan/VideoPieer#privacy

## Distribution tab

**Visibility:** Public. **Regions:** All regions. **Price:** Free.
