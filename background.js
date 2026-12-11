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
  if (await chrome.offscreen.hasDocument()) return;
  if (!creating) {
    creating = chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["USER_MEDIA"],
      justification: "Boost tab volume past 100% with Web Audio"
    }).finally(() => { creating = null; });
  }
  await creating;
}

async function getBoosts() {
  const { boosts = {} } = await chrome.storage.session.get("boosts");
  return boosts;
}

async function recordBoost(tabId, level) {
  const boosts = await getBoosts();
  if (level !== 1) boosts[tabId] = level;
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

async function setBoost({ tabId, level, streamId }) {
  level = Math.max(0, Math.min(2, level));
  if (level === 1) {
    await stopBoost(tabId);
    return { ok: true };
  }
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ target: "offscreen", type: "set", tabId, level, streamId });
  if (res && res.ok) await recordBoost(tabId, level);
  // Don't leave an idle audio page open (but keep it when the panel is about to send a stream id).
  else if (!(res && res.needStream) && !Object.keys(await getBoosts()).length) await chrome.offscreen.closeDocument().catch(() => {});
  return res || { ok: false, error: "No reply from audio page" };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.target === "offscreen" || sender.id !== chrome.runtime.id) return;
  const fromExtensionPage = !sender.tab && (sender.url || "").startsWith(chrome.runtime.getURL(""));
  // Boost can only be started or changed from the panel (an extension page), never from a website's tab.
  if (msg.type === "boost" && fromExtensionPage && Number.isInteger(msg.tabId) && typeof msg.level === "number") {
    setBoost(msg).then(reply, (e) => reply({ ok: false, error: e && e.message ? e.message : String(e) }));
    return true;
  }
  if (msg.type === "boost-ended" && fromExtensionPage && Number.isInteger(msg.tabId)) {
    stopBoost(msg.tabId); // also closes the hidden audio page once nothing is boosted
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
});

chrome.tabs.onRemoved.addListener((tabId) => {
  getBoosts().then((b) => { if (tabId in b) stopBoost(tabId); }); // "in": a level of 0 is falsy
});
