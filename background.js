importScripts("shared.js");

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== "toggle-pip" || !tab || tab.id == null) return;
  try {
    const best = await findBestFrame(tab.id);
    if (best) await runInFrame(tab.id, best.frameId, "togglePip");
  } catch (_) {} // tab closed or navigated mid-way
});

// ---- Volume boost (tab audio capture, played through the offscreen page) ----
// Boost levels per tab live in chrome.storage.session under "boosts": { [tabId]: level }.

let creating = null;
async function ensureOffscreen() {
  if (creating) return creating;
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["USER_MEDIA"],
    justification: "Boost tab volume past 100% with Web Audio"
  }).catch((e) => { if (!/single offscreen/i.test((e && e.message) || "")) throw e; })
    .finally(() => { creating = null; });
  await creating;
}

// Every boost change runs one at a time, so two tabs (or a tab closing) can't overwrite
// each other's record or close the audio page while another tab still needs it.
let boostChain = Promise.resolve();
const serial = (fn) => (boostChain = boostChain.catch(() => {}).then(fn));

async function getBoosts() {
  const { boosts = {} } = await chrome.storage.session.get("boosts");
  return boosts;
}

// keep: the capture stays running at 100% (the slider is being dragged through the middle).
async function recordBoost(tabId, level, keep = false) {
  const boosts = await getBoosts();
  if (level !== 1 || keep) boosts[tabId] = level;
  else delete boosts[tabId];
  await chrome.storage.session.set({ boosts });
  return boosts;
}

async function stopBoost(tabId) {
  if (await chrome.offscreen.hasDocument()) {
    await chrome.runtime.sendMessage({ target: "offscreen", type: "stop", tabId }).catch(() => {});
  }
  const boosts = await recordBoost(tabId, 1);
  // Close the hidden page once nothing is boosted.
  if (!Object.keys(boosts).length && (await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.closeDocument().catch(() => {});
  }
}

async function setBoost({ tabId, level, streamId, keep }) {
  level = Math.max(0, Math.min(4, level)); // 0–400%
  if (level === 1 && !keep) {
    await stopBoost(tabId);
    return { ok: true };
  }
  if (level === 1 && !(await chrome.offscreen.hasDocument())) return { ok: true }; // nothing to keep
  await ensureOffscreen();
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const muted = !!(tab && tab.mutedInfo && tab.mutedInfo.muted);
  let res = await chrome.runtime.sendMessage({ target: "offscreen", type: "set", tabId, level, streamId, muted });
  if (level === 1 && res && res.needStream) res = { ok: true }; // not captured: 100% needs no capture
  else if (res && res.ok) await recordBoost(tabId, level, keep);
  // Don't leave an idle audio page open (but keep it when the panel is about to send a stream id).
  else if (!(res && res.needStream) && !Object.keys(await getBoosts()).length) await chrome.offscreen.closeDocument().catch(() => {});
  return res || { ok: false, error: "No reply from audio page" };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.target === "offscreen" || sender.id !== chrome.runtime.id) return;
  const fromExtensionPage = !sender.tab && (sender.url || "").startsWith(chrome.runtime.getURL(""));
  // Boost can only be started or changed from the panel (an extension page), never from a website's tab.
  if (msg.type === "boost" && fromExtensionPage && Number.isInteger(msg.tabId) && Number.isFinite(msg.level)) {
    serial(() => setBoost(msg)).then(reply, (e) => reply({ ok: false, error: e && e.message ? e.message : String(e) }));
    return true;
  }
  if (msg.type === "boost-ended" && fromExtensionPage && Number.isInteger(msg.tabId)) {
    // Chrome ended the capture. If the tab still exists, keep its level: the panel
    // starts the capture again the next time it opens on that tab.
    chrome.tabs.get(msg.tabId).then(() => {}, () => serial(() => stopBoost(msg.tabId)));
  }
  // Next episode started but Chrome needs a click to pop it out again.
  const tabId = sender.tab && sender.tab.id;
  if (tabId == null) return;
  if (msg.type === "pip-needs-click") {
    chrome.action.setBadgeBackgroundColor({ tabId, color: "#e8478f" }).catch(() => {});
    chrome.action.setBadgeText({ tabId, text: "PiP" }).catch(() => {});
    chrome.action.setTitle({ tabId, title: "Next video is ready: click here or press the shortcut to pop it out" }).catch(() => {});
  }
  if (msg.type === "pip-clear") clearBadge(tabId);
});

function clearBadge(tabId) {
  chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
  chrome.action.setTitle({ tabId, title: "VideoPieer" }).catch(() => {});
}

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === "loading") clearBadge(tabId);
  // Muted from the panel or from Chrome's own tab menu: a captured tab plays through the
  // hidden audio page, which Chrome's mute doesn't reach, so pass it on.
  if (info.mutedInfo) {
    chrome.offscreen.hasDocument().then((has) => has &&
      chrome.runtime.sendMessage({ target: "offscreen", type: "mute", tabId, muted: info.mutedInfo.muted })).catch(() => {});
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  getBoosts().then((b) => { if (tabId in b) serial(() => stopBoost(tabId)); }).catch(() => {}); // "in": a level of 0 is falsy
});
