// Shared by background.js and popup.js.
// Finds the frame in a tab that holds the best video, then runs commands there.

// Runs inside each frame (isolated world, where content.js defined window.__vp).
function frameInfo() {
  const vp = window.__vp;
  // An old copy left behind by an extension reload still sets __vp, but its APIs are dead.
  if (vp && typeof vp.alive === "function" && vp.alive()) return { loaded: true, info: vp.info() };
  return { loaded: false, fresh: !vp, netflix: /(^|\.)netflix\.com$/.test(location.hostname) };
}

function frameCommand(cmd, arg) {
  return window.__vp ? window.__vp.run(cmd, arg) : null;
}

async function findBestFrame(tabId) {
  const scan = await scanFrames(tabId);
  if (!scan) return null;
  if (scan.missing.length) {
    // Tab was open before the extension was installed or reloaded: inject the content script now.
    // A frame that already has a live copy returns early, so injecting into all frames is safe.
    try {
      await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content.js"] });
    } catch (_) {}
    // The manifest only adds netflix-seek.js on page load. Skip frames with an old dead copy:
    // their netflix-seek.js is still listening, and a second one would seek twice.
    const netflix = scan.missing.filter((r) => r.fresh && r.netflix).map((r) => r.frameId);
    if (netflix.length) {
      try {
        await chrome.scripting.executeScript({ target: { tabId, frameIds: netflix }, files: ["netflix-seek.js"], world: "MAIN" });
      } catch (_) {}
    }
    const again = await scanFrames(tabId);
    return again ? again.best : null;
  }
  return scan.best;
}

// Returns { best, missing }: the best frame (null when no frame has a video) and the frames
// without a live content script. Returns null when the tab can't be scripted.
async function scanFrames(tabId) {
  let results;
  try {
    results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: frameInfo
    });
  } catch (e) {
    return null; // chrome:// pages, the Web Store, etc.
  }
  let best = null;
  const missing = [];
  for (const r of results || []) {
    if (!r.result) continue;
    if (!r.result.loaded) { missing.push({ frameId: r.frameId, ...r.result }); continue; }
    const info = r.result.info;
    if (!info) continue;
    if (!best || info.score > best.info.score) best = { frameId: r.frameId, info };
  }
  return { best, missing };
}

async function runInFrame(tabId, frameId, cmd, arg) {
  const [r] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    func: frameCommand,
    args: [cmd, arg ?? null]
  });
  return r ? r.result : null;
}
