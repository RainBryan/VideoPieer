<div align="center">

<img src="icons/128.png" width="110" alt="VideoPieer icon">

# VideoPieer

**Picture-in-Picture for any video site, with a mini player and up to 400% volume.**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-available-4a7cff)](https://chromewebstore.google.com/detail/goamknaghogjfcnpoliejknimefhhcpo)
[![Manifest V3](https://img.shields.io/badge/manifest-V3-4a7cff)](manifest.json)
[![No tracking](https://img.shields.io/badge/tracking-none-3fbf7f)](#privacy)
[![License](https://img.shields.io/badge/license-MIT-3fbf7f)](LICENSE)

Pop out videos from YouTube, Netflix, Disney+, Hulu, Twitch and almost any other site into a small window that stays on top while you do other things.

[Features](#features) · [Install](#install) · [How to use](#how-to-use) · [Questions](#questions) · [What's new](CHANGELOG.md) · [Privacy](#privacy)

<br>

<img src="screenshots/panel-dark.png" width="240" alt="The VideoPieer panel in dark mode">&nbsp;&nbsp;
<img src="screenshots/panel-light.png" width="240" alt="The VideoPieer panel in light mode">&nbsp;&nbsp;
<img src="screenshots/settings-dark.png" width="240" alt="VideoPieer settings">

<sub>The panel in dark and light mode, and its settings.</sub>

</div>

## Features

- **Pop out any video:** one click, or **Alt+P** from any tab. Works on sites that try to block it, like Netflix
- **Follows the next episode:** when Netflix or another site moves on to the next episode, the pop-out moves with it
- **Mini player:** play and pause, skip 10 seconds back or forward, seek, loop. The seek bar snaps to the start and back to where you were
- **Skip buttons in the pop-out:** back and forward 10 seconds right in the floating window, where Chrome shows them
- **Its own volume, up to 400%:** separate from the site's volume slider, so it never changes the site's settings. It always starts at 100%, which is however loud the site plays. The left half turns it down to 0%, the right half boosts up to 400%. Each tab has its own volume, which stays through page reloads until you change it or close the tab. It snaps to 100% as you drag past it, and a quick double-click resets it to 100%. Works on Netflix, Disney+, live streams like Whatnot and other protected sites too
- **Speed control:** from 0.25× to 4×
- **Remembers each site:** keeps your speed per site, until you forget it in settings
- **Settings:** System, Light or Dark theme, and switches for following the next episode, the skip buttons, slider snapping and remembering sites
- **Finds the right video:** picks the main video on the page, even inside embedded players
- **Private:** no accounts, no tracking, nothing sent anywhere

## Install

**[Add VideoPieer from the Chrome Web Store](https://chromewebstore.google.com/detail/goamknaghogjfcnpoliejknimefhhcpo)**, then click the puzzle-piece icon in Chrome's toolbar and pin it. Chrome keeps it up to date for you.

Works in Chrome and other Chromium browsers such as Edge and Brave.

### Install it by hand

To try a version before it reaches the store, add it yourself. It takes a minute:

1. Download `VideoPieer-<version>.zip` from the [latest release](../../releases/latest) and unzip it somewhere you'll keep it, like your Documents folder. Chrome loads it from there, so don't delete the folder afterwards.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and choose the unzipped `VideoPieer` folder.
5. Click the puzzle-piece icon in Chrome's toolbar and pin **VideoPieer** so its icon is always visible.

### Updating a hand-installed copy

1. Download the new `VideoPieer-<version>.zip` from the [latest release](../../releases/latest).
2. Replace the files in your `VideoPieer` folder with the ones from the new zip. Keep the folder in the same place.
3. Go to `chrome://extensions` and click the reload arrow on VideoPieer. The version number on its card changes to the new one.

See [what's new](CHANGELOG.md) in each version.

## How to use

- **Pop out:** click the VideoPieer icon, then **Pop out**. Or press **Alt+P** on any tab with a video.
- **Next episode:** the pop-out switches to it on its own. If Chrome closed the pop-out during the switch, the VideoPieer icon shows a pink **PiP** badge: click it, or press Alt+P, to pop the new episode out.
- **Back to the tab:** click **Return to tab** in the panel, or the button in the floating window.
- **Volume:** drag left to turn the tab down, or past the small gap in the middle to make it louder than the site allows. The site's own volume slider stays where you left it. Chrome shows a small "this tab is being captured" icon on the tab while the volume isn't at 100%; that's how VideoPieer changes the sound, and it goes away when you're back at 100%.
- **Back to 100%:** double-click the volume slider quickly. It also unmutes.
- **Mute:** click the speaker icon next to the volume slider. It mutes the whole tab, like Chrome's own Mute site.
- **Speed:** click the speed button (1×) to go faster, right-click it to go slower, or scroll over it.
- **Keys while the panel is open:** Space or K to play or pause, ← and → (or J and L) to skip 10 seconds, M to mute, P to pop out, < and > for speed.
- **Settings:** click the gear in the top-right corner of the panel for the theme and on/off switches. Press Esc or the back arrow to return.
- **Change the Alt+P shortcut:** click **Change** at the bottom of the panel.

## Questions

**The panel says "No video on this page."** Start playing the video first, then open the panel again. Some sites only create their video once it starts.

**Pop out doesn't work on a site.** Sites change their players from time to time. Reload the page and try again. If it still fails, [open an issue](../../issues/new) with the site's name.

**The volume doesn't change.** Chrome lets only one thing capture a tab's sound at a time. Turn off other volume extensions (like Volume Master) for that tab, and stop sharing the tab if it's shared, for example in a Google Meet call. Volume can only be changed from the panel, not the shortcut.

**The panel says "No pop-out shortcut set."** Another extension or app already uses Alt+P. Click **Change** in the panel and pick a different shortcut.

**Pages I already had open don't work.** VideoPieer starts on those the first time you click its icon there. Reloading the page also works.

## Privacy

VideoPieer runs only in your browser. It has no accounts, ads, analytics or tracking, and it doesn't send anything anywhere. It needs access to all sites so it can find videos on any page. To change the volume it captures the tab's audio only to play it back louder or quieter on your computer; nothing is recorded or saved.

Your settings are saved with Chrome's own storage, so they follow you to other computers if Chrome sync is on. The speed it remembers for each site stays on your computer, and **Forget saved sites** in settings clears them.

## Building from source

There's no build step. Clone the repo and load the folder with **Load unpacked** as described in [Install](#install). After changing code, click the reload arrow on VideoPieer in `chrome://extensions`.

To redraw the icons after editing `icons/make-icons.ps1`:

```powershell
powershell -ExecutionPolicy Bypass -File icons\make-icons.ps1
```

## License

[MIT](LICENSE)

The panel's icons are [Material Symbols](https://fonts.google.com/icons) by Google, used under the [Apache License 2.0](third-party/material-symbols-LICENSE).
