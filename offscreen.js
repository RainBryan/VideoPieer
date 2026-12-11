// Captures a tab's audio, runs it through gain + limiter, and plays it back.
// While a tab is captured, Chrome mutes its own output, so this becomes the tab's sound.

const MAX = 2; // 200%
const captures = new Map(); // tabId -> { stream, ctx, gain }

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // Only the background (no tab) may control audio capture, never a script in a web page.
  if (!msg || msg.target !== "offscreen" || sender.id !== chrome.runtime.id || sender.tab) return;
  handle(msg).then(reply, (e) => reply({ ok: false, error: e && e.message ? e.message : String(e) }));
  return true; // reply is async
});

async function handle(msg) {
  if (msg.type === "stop") {
    stop(msg.tabId);
    return { ok: true, active: captures.size };
  }
  if (msg.type === "set") {
    let c = captures.get(msg.tabId);
    if (!c) {
      if (!msg.streamId) return { ok: false, needStream: true };
      c = await start(msg.tabId, msg.streamId);
    }
    c.gain.gain.value = Math.max(0, Math.min(MAX, msg.level)); // below 1 lowers the tab's sound
    return { ok: true };
  }
  return { ok: false, error: "Unknown command" };
}

async function start(tabId, streamId) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    video: false
  });
  const ctx = new AudioContext();
  await ctx.resume();
  if (ctx.state !== "running") {
    stream.getTracks().forEach((t) => t.stop());
    ctx.close();
    throw new Error("Audio could not start");
  }
  const source = ctx.createMediaStreamSource(stream);
  const gain = ctx.createGain();
  // Limiter: keeps loud boosted peaks from crackling.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 4;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;
  source.connect(gain).connect(limiter).connect(ctx.destination);

  const c = { stream, ctx, gain };
  captures.set(tabId, c);

  // Tab closed or capture stopped by Chrome.
  stream.getAudioTracks()[0].addEventListener("ended", () => {
    stop(tabId);
    chrome.runtime.sendMessage({ type: "boost-ended", tabId }).catch(() => {});
  });
  return c;
}

function stop(tabId) {
  const c = captures.get(tabId);
  if (!c) return;
  captures.delete(tabId);
  c.stream.getTracks().forEach((t) => t.stop());
  c.ctx.close();
}
