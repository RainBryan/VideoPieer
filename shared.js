// Shared by background.js and popup.js.
// Finds the frame in a tab that holds the best video, then runs commands there.

// Runs inside each frame (isolated world, where content.js defined window.__vp).
function frameInfo() {
  return window.__vp ? { loaded: true, info: window.__vp.info() } : { loaded: false };
}

function frameCommand(cmd, arg) {
  return window.__vp ? window.__vp.run(cmd, arg) : null;
}

async function findBestFrame(tabId) {
  let best = await scanFrames(tabId);
  if (best === undefined) {
    // Tab was open before the extension was installed: inject the content script now.
    try {
      await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content.js"] });
    } catch (e) {
      return null;
    }
    best = await scanFrames(tabId);
  }
  return best || null;
}

// Returns the best frame, null when no frame has a video, or undefined when the script isn't loaded.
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
  let best = null, anyLoaded = false;
  for (const r of results || []) {
    if (!r.result || !r.result.loaded) continue;
    anyLoaded = true;
    const info = r.result.info;
    if (!info) continue;
    if (!best || info.score > best.info.score) best = { frameId: r.frameId, info };
  }
  return anyLoaded ? best : undefined;
}

async function runInFrame(tabId, frameId, cmd, arg) {
  const [r] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    func: frameCommand,
    args: [cmd, arg ?? null]
  });
  return r ? r.result : null;
}
