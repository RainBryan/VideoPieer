// Runs in every frame. Exposes window.__vp for the popup and the shortcut to call.
(() => {
  // After the extension is reloaded or updated, the old copy of this script is left behind
  // with dead extension APIs. Let the new copy take over instead of skipping it.
  const old = window.__vp;
  if (old && typeof old.alive === "function" && old.alive()) return;
  if (old && typeof old.retire === "function") old.retire(); // copies from 1.0.0 have no retire()

  const alive = () => { try { return !!chrome.runtime.id; } catch (_) { return false; } };
  const cleanups = [];
  function listen(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  function allVideos(root = document) {
    const found = [...root.querySelectorAll("video")];
    // Some players hide their <video> inside open shadow roots.
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) found.push(...allVideos(el.shadowRoot));
    }
    return found;
  }

  function scoreVideo(v) {
    if (document.pictureInPictureElement === v) return 1e12;
    const r = v.getBoundingClientRect();
    const area = Math.max(0, r.width) * Math.max(0, r.height);
    let s = area;
    if (v.readyState > 0) s += 1e6;
    if (!v.paused && !v.ended) s += 1e9;
    return s;
  }

  function bestVideo() {
    let best = null, bestScore = -1;
    for (const v of allVideos()) {
      const s = scoreVideo(v);
      if (s > bestScore) { best = v; bestScore = s; }
    }
    return best ? { video: best, score: bestScore } : null;
  }

  function finite(n) { return Number.isFinite(n) ? n : null; }

  function title() {
    const md = navigator.mediaSession && navigator.mediaSession.metadata;
    if (md && md.title) return md.artist ? `${md.title} · ${md.artist}` : md.title;
    return document.title || location.hostname;
  }

  function info() {
    const b = bestVideo();
    if (!b) return null;
    const v = b.video;
    return {
      score: b.score,
      title: title(),
      host: location.hostname,
      count: allVideos().length,
      paused: v.paused,
      currentTime: finite(v.currentTime),
      duration: finite(v.duration),
      rate: v.playbackRate,
      loop: v.loop,
      pip: document.pictureInPictureElement === v,
      pipSupported: !!document.pictureInPictureEnabled
    };
  }

  function tell(type) {
    try { chrome.runtime.sendMessage({ type }).catch(() => {}); } catch (_) {}
  }

  // ---- Settings (changed from the panel's settings page) ----
  const DEFAULTS = { theme: "system", follow: true, skipButtons: true, remember: true };
  let settings = { ...DEFAULTS };
  try {
    chrome.storage.sync.get(DEFAULTS).then((s) => { settings = s; });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync" || !alive()) return;
      for (const k in changes) settings[k] = changes[k].newValue;
      if (changes.follow && !settings.follow) stopFollowing();
      if (changes.skipButtons) setSkipButtons(settings.skipButtons ? document.pictureInPictureElement : null);
    });
  } catch (_) {}

  // ---- Seeking ----
  // Netflix's player breaks (error M7375) if the video's time is changed directly,
  // so there we ask its own player to seek (netflix-seek.js runs in the page).
  const isNetflix = /(^|\.)netflix\.com$/.test(location.hostname);
  function netflixSeek(cmd) {
    document.dispatchEvent(new CustomEvent("vp-netflix-seek", { detail: JSON.stringify(cmd) }));
  }
  function seekBy(v, secs) {
    if (isNetflix) netflixSeek({ by: secs });
    else v.currentTime = Math.max(0, v.currentTime + secs);
  }
  function seekFraction(v, f) {
    if (isNetflix) netflixSeek({ fraction: f });
    else if (Number.isFinite(v.duration)) v.currentTime = f * v.duration;
  }

  // ---- Skip buttons in the pop-out window (Media Session seek actions) ----
  function setSkipButtons(v) {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const set = (action, fn) => { try { ms.setActionHandler(action, fn); } catch (_) {} };
    if (v) {
      set("seekbackward", (d) => seekBy(v, -((d && d.seekOffset) || 10)));
      set("seekforward", (d) => seekBy(v, (d && d.seekOffset) || 10));
    } else {
      set("seekbackward", null);
      set("seekforward", null);
    }
  }

  // ---- Remember speed per site ----
  async function savedSite() {
    try {
      const { sites = {} } = await chrome.storage.local.get("sites");
      return sites[location.hostname] || null;
    } catch (_) { return null; }
  }
  // Media events don't bubble, so listen in the capture phase for every video.
  listen(document, "playing", async (e) => {
    if (!alive() || !settings.remember || !(e.target instanceof HTMLVideoElement)) return;
    const site = await savedSite();
    if (site && site.rate && e.target.playbackRate !== site.rate) e.target.playbackRate = site.rate;
  }, true);

  function allowPip(v) {
    // Netflix and others set this to block PiP.
    v.removeAttribute("disablePictureInPicture");
    v.disablePictureInPicture = false;
  }

  // ---- Follow mode ----
  // Streaming sites often swap in a new <video> for the next episode, which ends the
  // pop-out. While following, we move the pop-out to the new video once it starts.
  // Chrome allows that switch without a click only while a pop-out is still open;
  // if it has already closed, we light up the toolbar icon so one click brings it back.

  const FOLLOW_MS = 3 * 60 * 1000; // stop looking this long after the pop-out was lost
  let following = false;
  let lostAt = 0;
  let timer = null;
  let asked = new WeakSet(); // videos we already asked the user to click for

  function startFollowing() {
    following = true;
    lostAt = 0;
    if (!timer) timer = setInterval(tick, 700);
  }

  function stopFollowing() {
    following = false;
    lostAt = 0;
    clearInterval(timer);
    timer = null;
    if (alive()) tell("pip-clear");
  }

  let leavePending = false;

  function onLeave(e) {
    const v = e.target;
    setSkipButtons(null);
    leavePending = true;
    // Give the site a moment: during an episode switch the old video is removed or emptied.
    setTimeout(() => {
      leavePending = false;
      if (!following || document.pictureInPictureElement) return;
      const stillLoaded = v.isConnected && (v.currentSrc || v.srcObject) && !v.ended;
      if (stillLoaded) stopFollowing(); // the person closed the pop-out themselves
      else lostAt = Date.now();         // the site tore the video down: keep watching
    }, 1000);
  }

  const watched = new WeakSet();
  function onEnter(v) {
    if (!alive()) return;
    if (!watched.has(v)) {
      watched.add(v);
      v.addEventListener("leavepictureinpicture", (e) => { watched.delete(v); onLeave(e); }, { once: true }); // fires even if v is removed
    }
    if (settings.skipButtons) setSkipButtons(v);
    asked = new WeakSet();
    if (settings.follow) startFollowing();
    tell("pip-clear");
  }
  // enterpictureinpicture bubbles, so this also catches the site's own PiP button.
  listen(document, "enterpictureinpicture", (e) => onEnter(e.target), true);

  function nextVideo(current) {
    let best = null, bestArea = 0;
    for (const v of allVideos()) {
      if (v === current || v.paused || v.ended || v.readyState < 2) continue;
      const r = v.getBoundingClientRect();
      const area = r.width * r.height;
      if (area >= bestArea) { best = v; bestArea = area; }
    }
    return best;
  }

  function tick() {
    if (!alive()) return retire();
    if (!following || leavePending) return; // still working out who closed the pop-out
    const cur = document.pictureInPictureElement;
    // The popped-out video is still going: nothing to do.
    if (cur && cur.isConnected && !cur.ended && (cur.currentSrc || cur.srcObject)) { lostAt = 0; return; }
    // Gone or finished: look for the next one, but not forever.
    if (!lostAt) lostAt = Date.now();
    if (Date.now() - lostAt > FOLLOW_MS) return stopFollowing();
    const v = nextVideo(cur);
    if (!v || asked.has(v)) return;
    allowPip(v);
    v.requestPictureInPicture().then(() => onEnter(v), () => {
      // Pop-out already closed, so Chrome wants a click. Ask once per video.
      asked.add(v);
      tell("pip-needs-click");
    });
  }

  async function togglePip(v) {
    if (document.pictureInPictureElement) {
      stopFollowing(); // closing on purpose: don't bring it back
      await document.exitPictureInPicture();
      return;
    }
    allowPip(v);
    await v.requestPictureInPicture();
    onEnter(v);
  }

  async function run(cmd, arg) {
    const b = bestVideo();
    if (!b) return { error: "No video found" };
    const v = b.video;
    try {
      switch (cmd) {
        case "togglePip": await togglePip(v); break;
        case "playPause": v.paused ? await v.play() : v.pause(); break;
        case "seekBy": seekBy(v, arg); break;
        case "seekTo": seekFraction(v, arg); break;
        case "rate": v.playbackRate = arg; break;
        case "loop": v.loop = !v.loop; break;
        case "info": break;
        default: return { error: "Unknown command" };
      }
    } catch (e) {
      return { error: e && e.message ? e.message : String(e), state: info() };
    }
    return { state: info() };
  }

  // Called when a newer copy of this script takes over: stop everything this copy runs.
  function retire() {
    following = false;
    clearInterval(timer);
    timer = null;
    cleanups.splice(0).forEach((fn) => fn());
  }

  window.__vp = { info, run, alive, retire };
})();
