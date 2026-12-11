# What's new

## 1.2.0

- **Volume up to 400%.** The right half of the volume slider now boosts up to 400%, in 10% steps. A new safety stage after the limiter keeps very loud boosts from crackling.
- **Volume changes as you drag.** The first drag on a page used to do nothing until you let go.
- **Volume is per tab.** Each tab keeps its own volume, also after you reload the page, until you change it, double-click to reset it or close the tab. Other tabs on the same site are no longer affected.
- **Mute works while boosted.** Muting a tab with a boosted volume used to leave its sound playing.
- **Fixes.** Remembered speed now also applies to videos that start playing on their own, and no longer undoes a speed you pick yourself after a pause. Arrow keys move the volume 10% at a time. Pop-out, skip buttons and follow mode keep working in tabs that were open while VideoPieer updated, and work for videos inside web components. Netflix skipping works in tabs opened before installing. Space and Enter on a focused button now press that button. Several race conditions in the audio code are fixed.

## 1.1.0

- **Follows the next episode.** When Netflix or another site moves on to the next episode, the pop-out moves with it. If Chrome closed the pop-out during the switch, the VideoPieer icon shows a pink **PiP** badge: click it or press Alt+P to pop the new episode out.
- **Settings page.** Click the gear in the panel to choose a System, Light or Dark theme and turn features on or off.
- **Skip buttons in the pop-out.** Back and forward 10 seconds right in the floating window, where Chrome shows them.
- **Remembers each site.** Your speed is reapplied whenever a video plays on that site. Your volume boost comes back when you open the panel there.
- **New icons.** The panel uses Google's Material Symbols.
- **Its own volume.** The volume slider is now separate from the site's volume and never changes it. It always starts at 100% (however loud the site plays) in the middle, with 0% at the left and 200% at the right. It snaps to 100% as you drag past it, and a double-click resets it to 100%. Mute mutes the whole tab.
- **Snapping sliders.** The seek bar snaps to the start and back to where you were. Turn snapping off in settings.
- **Live streams like Whatnot.** Volume and mute now work there too, even though their video has no sound of its own.
- **Netflix fix.** Skipping and seeking on Netflix now go through Netflix's own player, which avoids its "something went wrong" error.

## 1.0.0

- First version: pop out videos from any site, mini player with play, seek, loop and speed, and volume up to 200%.
