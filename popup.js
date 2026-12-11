const $ = (id) => document.getElementById(id);
const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

let tabId = null;
let frameId = null;
let state = null;
const dragging = { seek: false, volume: false };
let tabBoost = 1; // tab sound level: 1 = untouched, up to 2 = 200% (below 1 only for page-sound videos)
let tabMuted = false; // Chrome's own mute for the tab
let settingsOpen = false;
const DEFAULTS = { theme: "system", follow: true, skipButtons: true, remember: true, snap: true };
let settings = { ...DEFAULTS };

function fmt(t) {
  if (t == null) return "Live";
  t = Math.floor(t);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

function fill(input) {
  const pct = ((input.value - input.min) / (input.max - input.min)) * 100;
  input.style.setProperty("--fill", pct + "%");
}

function rateText(r) {
  return (Number.isInteger(r) ? r : r.toFixed(2).replace(/0$/, "")) + "×";
}

// VideoPieer's volume is its own, separate from the site's volume slider: 100% means
// "as loud as the site plays it". It works on the whole tab's sound (tab capture for the
// level, Chrome's tab mute for mute), so it never changes the site's own volume setting.
const isMuted = () => tabMuted;

function volumeLevel(s) {
  if (isMuted(s)) return 0;
  return Math.round(s.boost * 100);
}

// Slider position (0–1000) <-> volume level in %. 100% is the site's normal volume and sits
// in the middle: the left half is 0–100%, the right half boosts 100–200% in 10% steps.
const MAX_BOOST = 200;
const SPLIT = 500; // slider position of 100% (the middle)
function posToLevel(pos) {
  if (!state || !state.boostAllowed) return Math.round(pos / 10);
  if (pos <= SPLIT) return Math.round((pos / SPLIT) * 100);
  return Math.round((100 + ((pos - SPLIT) / (1000 - SPLIT)) * (MAX_BOOST - 100)) / 10) * 10;
}
function levelToPos(level) {
  if (!state || !state.boostAllowed) return level * 10;
  if (level <= 100) return (level / 100) * SPLIT;
  return SPLIT + ((Math.min(level, MAX_BOOST) - 100) / (MAX_BOOST - 100)) * (1000 - SPLIT);
}

function showVolumeLabel(level) {
  $("volVal").textContent = state && isMuted(state) && !dragging.volume ? "Muted" : level + "%";
  $("volVal").classList.toggle("boost", level > 100);
}

// ---- Boost: captures the tab's audio (works on Netflix and other protected sites) ----

async function loadBoost() {
  const { boosts = {} } = await chrome.storage.session.get("boosts");
  tabBoost = tabId in boosts ? boosts[tabId] : 1;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  tabMuted = !!(tab && tab.mutedInfo && tab.mutedInfo.muted);
}

function withBoost(info) {
  return { ...info, boost: tabBoost, boostAllowed: true };
}

// Run boost changes one at a time, so a quick second change can't try to capture
// the tab while the first capture is still starting.
let boostQueue = Promise.resolve();
function setBoost(levelPct) {
  // .catch first: one unexpected failure must not block every later change.
  boostQueue = boostQueue.catch(() => {}).then(() => setBoostNow(levelPct));
  return boostQueue;
}

const sendBoost = (level, streamId) => chrome.runtime.sendMessage({ type: "boost", tabId, level, streamId });

// Chrome allows only one audio capture per tab.
const isAlreadyCaptured = (e) => /active stream/i.test((e && e.message) || "");

async function getStreamId() {
  return chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
}

async function setBoostNow(levelPct) {
  const level = Math.max(0, Math.min(levelPct, MAX_BOOST)) / 100; // never outside 0–200%
  try {
    let res = await sendBoost(level); // works if VideoPieer is already boosting this tab
    if (res && res.needStream) {
      let streamId;
      try {
        streamId = await getStreamId(); // only allowed while the panel is open
      } catch (e) {
        if (!isAlreadyCaptured(e)) throw e;
        throw new Error(
          "Another extension or app is already using this tab's sound (for example a volume extension like Volume Master, or screen sharing). Turn it off for this tab to use boost here."
        );
      }
      res = await sendBoost(level, streamId);
    }
    if (!res || !res.ok) throw new Error((res && res.error) || "No reply from the audio page.");
    tabBoost = level;
    showError("");
    if (state) saveSite(state.host, { boost: tabBoost });
  } catch (e) {
    await loadBoost().catch(() => {}); // back to whatever is really running
    showError(e && e.message ? e.message : "Boost couldn't start on this tab.");
  }
  if (state) render(withBoost(state));
}

// ---- Settings ----

function applyTheme(theme) {
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme; // follow the system
  for (const b of document.querySelectorAll(".segmented button")) {
    b.setAttribute("aria-checked", String(b.dataset.theme === theme));
  }
}

function saveSetting(key, value) {
  settings[key] = value;
  chrome.storage.sync.set({ [key]: value });
}

function openSettings(open) {
  settingsOpen = open;
  $("settings").hidden = !open;
  $("gear").hidden = open;
  $("footer").hidden = open;
  if (open) {
    $("panel").hidden = true;
    $("empty").hidden = true;
    $("closeSettings").focus();
  } else {
    refresh();
  }
}

// Per-site memory: { [host]: { rate, boost } } in chrome.storage.local.
async function getSites() {
  const { sites = {} } = await chrome.storage.local.get("sites");
  return sites;
}

async function saveSite(host, patch) {
  if (!settings.remember || !host) return;
  const sites = await getSites();
  const site = { ...(sites[host] || {}), ...patch };
  if (site.rate === 1) delete site.rate;
  if (!(site.boost > 1)) delete site.boost;
  if (Object.keys(site).length) sites[host] = site;
  else delete sites[host];
  await chrome.storage.local.set({ sites });
  showForgetCount(sites);
}

function showForgetCount(sites) {
  const n = Object.keys(sites).length;
  $("forget").textContent = n ? `Forget ${n} saved site${n === 1 ? "" : "s"}` : "No saved sites";
  $("forget").disabled = !n;
}

function showEmpty(msg) {
  $("panel").hidden = true;
  $("empty").hidden = settingsOpen;
  $("emptyMsg").textContent = msg;
}

function render(s) {
  state = s;
  $("empty").hidden = true;
  $("panel").hidden = settingsOpen;

  $("title").textContent = s.title;
  $("host").textContent = s.count > 1 ? `${s.host}, ${s.count} videos (using the biggest)` : s.host;

  $("pip").classList.toggle("active", s.pip);
  $("pip").disabled = !s.pipSupported;
  $("pipLabel").textContent = !s.pipSupported ? "Pop out isn't available here" : s.pip ? "Return to tab" : "Pop out";

  // SVG elements have no .hidden property, so set the attribute directly.
  $("playIcon").toggleAttribute("hidden", !s.paused);
  $("pauseIcon").toggleAttribute("hidden", s.paused);

  const live = s.duration == null;
  $("seek").disabled = live;
  if (!dragging.seek) {
    $("seek").value = !live && s.duration ? Math.round((s.currentTime / s.duration) * 1000) : 0;
    fill($("seek"));
    $("cur").textContent = fmt(s.currentTime);
  }
  $("dur").textContent = fmt(s.duration);

  $("loop").setAttribute("aria-pressed", String(s.loop));

  $("rateBtn").textContent = rateText(s.rate);
  $("rateBtn").classList.toggle("changed", s.rate !== 1);

  const vol = $("volume");
  vol.title = (s.boostAllowed ? "Right half boosts up to 200%. " : "") + "Double-click to reset to 100%";
  vol.classList.toggle("boostable", s.boostAllowed);
  if (!dragging.volume) {
    const level = volumeLevel(s);
    vol.value = levelToPos(level);
    fill(vol);
    showVolumeLabel(level);
  }
  const silent = isMuted(s) || s.boost === 0;
  $("volUpIcon").toggleAttribute("hidden", silent);
  $("volOffIcon").toggleAttribute("hidden", !silent);
}

function showError(msg) {
  $("error").textContent = msg || "";
  $("error").hidden = !msg;
}

let refreshing = false;
async function refresh() {
  if (refreshing) return; // a slow page: don't pile up overlapping scans
  refreshing = true;
  try { await refreshNow(); } catch (_) {} finally { refreshing = false; }
}

async function refreshNow() {
  const best = await findBestFrame(tabId);
  if (!best) {
    showEmpty(state ? "The video is gone." : "No video on this page.");
    frameId = null;
    return;
  }
  frameId = best.frameId;
  await loadBoost();
  render(withBoost(best.info));
}

async function send(cmd, arg) {
  if (frameId == null) return;
  let res;
  try {
    res = await runInFrame(tabId, frameId, cmd, arg);
  } catch (_) {
    return refresh(); // the frame went away (page changed): find the video again
  }
  if (!res) return;
  showError(res.error);
  if (res.state) render(withBoost(res.state));
}

function stepRate(dir) {
  if (!state) return;
  const cur = state.rate;
  let next = dir > 0 ? RATES.find((r) => r > cur + 0.001) : [...RATES].reverse().find((r) => r < cur - 0.001);
  if (next == null) next = dir > 0 ? RATES[0] : RATES[RATES.length - 1]; // wrap around
  send("rate", next);
  saveSite(state.host, { rate: next });
}

async function setTabMuted(muted) {
  await chrome.tabs.update(tabId, { muted }).catch(() => {});
  tabMuted = muted;
}

async function toggleMute() {
  await setTabMuted(!tabMuted);
  render(withBoost(state));
}

async function resetVolume() {
  if (!state) return;
  dragging.volume = false;
  if (tabMuted) await setTabMuted(false);
  if (tabBoost !== 1) await setBoost(100); // back to the site's own level, releases the tab capture
  else render(withBoost(state));
}

// While the tab's sound is already captured, follow the slider live. Only the latest
// position is sent, so a fast drag doesn't queue up dozens of changes.
let liveLevel = null, liveBusy = false;
async function liveVolume(level) {
  liveLevel = level;
  if (liveBusy) return;
  liveBusy = true;
  while (liveLevel != null) {
    const next = liveLevel;
    liveLevel = null;
    await setBoost(next);
  }
  liveBusy = false;
}

// Snapping happens only while dragging with the mouse: arrow keys still move one step.
function trackMouseDrag(input) {
  let held = false;
  input.addEventListener("pointerdown", () => { held = true; });
  // Any way the drag can end, including letting go outside the panel or using the keyboard.
  for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, () => { held = false; });
  input.addEventListener("keydown", () => { held = false; });
  input.addEventListener("change", () => { held = false; });
  return () => held;
}

function snapTo(input, points, zone) {
  if (!settings.snap) return;
  const pos = Number(input.value);
  for (const p of points) {
    if (p != null && Math.abs(pos - p) <= zone) { input.value = p; return; }
  }
}

function bind() {
  $("pip").onclick = () => send("togglePip");
  $("play").onclick = () => send("playPause");
  $("back").onclick = () => send("seekBy", -10);
  $("fwd").onclick = () => send("seekBy", 10);
  $("loop").onclick = () => send("loop");
  $("mute").onclick = toggleMute;

  const rate = $("rateBtn");
  rate.onclick = (e) => stepRate(e.shiftKey ? -1 : 1);
  rate.oncontextmenu = (e) => { e.preventDefault(); stepRate(-1); };
  rate.onwheel = (e) => { e.preventDefault(); stepRate(e.deltaY < 0 ? 1 : -1); };

  const seek = $("seek");
  const seekHeld = trackMouseDrag(seek);
  let seekFrom = null; // where the video was when the drag started
  seek.addEventListener("pointerdown", () => { seekFrom = Number(seek.value); });
  seek.oninput = () => {
    dragging.seek = true;
    // Snap to the start, and back to where you were (so a drag can be undone).
    if (seekHeld()) snapTo(seek, [0, seekFrom], 12);
    fill(seek);
    if (state && state.duration) $("cur").textContent = fmt((seek.value / 1000) * state.duration);
  };
  seek.onchange = async () => { await send("seekTo", seek.value / 1000); dragging.seek = false; };

  const vol = $("volume");
  // While dragging with the mouse, the slider snaps to 100% when it gets close.
  const volHeld = trackMouseDrag(vol);
  vol.oninput = () => {
    dragging.volume = true;
    if (volHeld()) snapTo(vol, [levelToPos(100)], 25); // half a boost step, so 110% can still be picked
    const level = posToLevel(Number(vol.value));
    fill(vol);
    showVolumeLabel(level);
    // Starting the capture happens once, on release; after that the level follows live.
    if (tabBoost !== 1 && level !== 100) liveVolume(level);
  };
  vol.onchange = async () => {
    const level = posToLevel(Number(vol.value));
    if (tabMuted && level > 0) await setTabMuted(false);
    await setBoost(level);
    dragging.volume = false;
  };

  // A quick double click on the volume slider: back to 100% (and unmuted).
  // Timed here rather than with dblclick, which uses Windows' slower double-click setting.
  const DOUBLE_MS = 300;
  let lastDown = { t: -Infinity, x: 0 };
  vol.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    const now = performance.now();
    if (now - lastDown.t < DOUBLE_MS && Math.abs(e.clientX - lastDown.x) < 10) {
      e.preventDefault(); // keep the second click from moving the slider
      lastDown = { t: -Infinity, x: 0 };
      resetVolume();
    } else {
      lastDown = { t: now, x: e.clientX };
    }
  });

  // Keys while the popup is open.
  document.addEventListener("keydown", (e) => {
    if (settingsOpen) { if (e.key === "Escape") { e.preventDefault(); openSettings(false); } return; }
    if (e.target.tagName === "INPUT" && e.key.startsWith("Arrow")) return;
    if (e.key === " " || e.key === "k") { e.preventDefault(); send("playPause"); }
    else if (e.key === "ArrowLeft" || e.key === "j") send("seekBy", -10);
    else if (e.key === "ArrowRight" || e.key === "l") send("seekBy", 10);
    else if (e.key === "m") toggleMute();
    else if (e.key === "p") send("togglePip");
    else if (e.key === ">" || e.key === ".") stepRate(1);
    else if (e.key === "<" || e.key === ",") stepRate(-1);
  });

  // Open in a new tab (links don't always open from extension popups on their own).
  $("bryan").onclick = (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: e.currentTarget.href });
  };

  $("gear").onclick = () => openSettings(true);
  $("closeSettings").onclick = () => openSettings(false);
  for (const b of document.querySelectorAll(".segmented button")) {
    b.onclick = () => { saveSetting("theme", b.dataset.theme); applyTheme(b.dataset.theme); };
  }
  $("optFollow").onchange = (e) => saveSetting("follow", e.target.checked);
  $("optSkip").onchange = (e) => saveSetting("skipButtons", e.target.checked);
  $("optRemember").onchange = (e) => saveSetting("remember", e.target.checked);
  $("optSnap").onchange = (e) => saveSetting("snap", e.target.checked);
  $("forget").onclick = async () => {
    await chrome.storage.local.set({ sites: {} });
    showForgetCount({});
  };

  $("shortcuts").onclick = (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  };
}

async function init() {
  bind();
  settings = await chrome.storage.sync.get(DEFAULTS);
  applyTheme(settings.theme);
  $("optFollow").checked = settings.follow;
  $("optSkip").checked = settings.skipButtons;
  $("optRemember").checked = settings.remember;
  $("optSnap").checked = settings.snap;
  $("version").textContent = "Version " + chrome.runtime.getManifest().version;
  showForgetCount(await getSites());

  const cmds = await chrome.commands.getAll();
  const pip = cmds.find((c) => c.name === "toggle-pip");
  if (pip && pip.shortcut) $("shortcut").textContent = pip.shortcut;
  else $("shortcut").parentElement.textContent = "No pop-out shortcut set";

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id == null) return showEmpty("No active tab.");
  tabId = tab.id;
  await refresh();
  if (frameId == null && /^(chrome|edge|about|chrome-extension):/.test(tab.url || "")) {
    showEmpty("Chrome doesn't let extensions run on this page.");
    return;
  }
  await restoreBoost();
  setInterval(refresh, 500);
}

// Remembered boost needs the panel open (Chrome only allows tab capture then).
async function restoreBoost() {
  if (!settings.remember || frameId == null || !state || tabBoost !== 1) return;
  const site = (await getSites())[state.host];
  if (!site || !(site.boost > 1)) return;
  await setBoost(Math.round(site.boost * 100));
}

init();
