// Runs in Netflix's own page (not the extension's isolated world) so it can reach
// Netflix's player. content.js sends "vp-netflix-seek" with a JSON command:
// { by: seconds } to skip, or { fraction: 0..1 } to jump to a point.
document.addEventListener("vp-netflix-seek", (e) => {
  try {
    const cmd = JSON.parse(e.detail);
    const api = window.netflix.appContext.state.playerApp.getAPI().videoPlayer;
    const ids = api.getAllPlayerSessionIds();
    const id = ids.find((s) => s.startsWith("watch")) || ids[0];
    const player = api.getVideoPlayerBySessionId(id);
    let ms;
    if (typeof cmd.by === "number") ms = player.getCurrentTime() + cmd.by * 1000;
    else if (typeof cmd.fraction === "number") ms = cmd.fraction * player.getDuration();
    else return;
    player.seek(Math.max(0, Math.min(ms, player.getDuration())));
  } catch (err) {
    console.warn("VideoPieer: couldn't seek on Netflix", err);
  }
});
