// Runs in Netflix's own page (not the extension's isolated world) so it can reach
// Netflix's player. content.js sends "vp-netflix-seek" with a JSON command:
// { by: seconds } to skip, or { fraction: 0..1 } to jump to a point.
(() => {
  // The panel may inject this again into tabs opened before install: listen only once.
  if (window.__vpNetflixSeek) return;
  window.__vpNetflixSeek = true;

  document.addEventListener("vp-netflix-seek", (e) => {
    try {
      const cmd = JSON.parse(e.detail);
      const api = window.netflix.appContext.state.playerApp.getAPI().videoPlayer;
      const ids = api.getAllPlayerSessionIds();
      const id = ids.find((s) => s.startsWith("watch")) || ids[0];
      const player = api.getVideoPlayerBySessionId(id);
      const d = player.getDuration();
      let ms;
      if (typeof cmd.by === "number") ms = player.getCurrentTime() + cmd.by * 1000;
      else if (typeof cmd.fraction === "number") ms = cmd.fraction * d;
      if (!Number.isFinite(ms) || !(d > 0)) return; // not ready yet: seeking to NaN breaks the player
      player.seek(Math.max(0, Math.min(ms, d)));
    } catch (err) {
      console.warn("VideoPieer: couldn't seek on Netflix", err);
    }
  });
})();
