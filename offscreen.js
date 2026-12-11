// Captures a tab's audio, runs it through gain + limiter, and plays it back.
// While a tab is captured, Chrome mutes its own output, so this becomes the tab's sound.

const MAX = 4; // 400%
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
  if (msg.type === "mute") {
    const c = captures.get(msg.tabId);
    if (c) c.mute.gain.setTargetAtTime(msg.muted ? 0 : 1, c.ctx.currentTime, 0.01);
    return { ok: true };
  }
  if (msg.type === "set") {
    let c = captures.get(msg.tabId);
    if (!c) {
      if (!msg.streamId) return { ok: false, needStream: true };
      c = await start(msg.tabId, msg.streamId);
    }
    const level = Number.isFinite(msg.level) ? Math.max(0, Math.min(MAX, msg.level)) : 1; // below 1 lowers the tab's sound
    // A short glide instead of a jump, so dragging the slider doesn't click.
    c.gain.gain.setTargetAtTime(level, c.ctx.currentTime, 0.015);
    if (typeof msg.muted === "boolean") c.mute.gain.value = msg.muted ? 0 : 1;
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
  try {
    await ctx.resume();
    if (ctx.state !== "running") throw new Error("Audio could not start");
    return wire(tabId, stream, ctx);
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    ctx.close();
    throw e;
  }
}

function wire(tabId, stream, ctx) {
  const source = ctx.createMediaStreamSource(stream);
  // Chrome's tab mute doesn't reach this page, so a captured tab is muted here instead.
  const mute = ctx.createGain();
  const gain = ctx.createGain();
  // Limiter: keeps loud boosted peaks from crackling.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 4;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;
  // The limiter adds its own make-up gain, so at high boosts peaks can still pass full scale.
  // A soft clipper after it keeps them under: untouched below 0.9, gently rounded up to 2× over.
  // The shaper only reads -1…1, so the signal is halved going in and the curve spans -2…2.
  const half = ctx.createGain();
  half.gain.value = 0.5;
  const safety = ctx.createWaveShaper();
  safety.curve = softClipCurve();
  safety.oversample = "4x";
  source.connect(mute).connect(gain).connect(limiter).connect(half).connect(safety).connect(ctx.destination);

  const c = { stream, ctx, gain, mute };
  captures.set(tabId, c);

  // Tab closed or capture stopped by Chrome.
  stream.getAudioTracks()[0].addEventListener("ended", () => {
    if (captures.get(tabId) !== c) return; // already replaced or stopped
    stop(tabId);
    chrome.runtime.sendMessage({ type: "boost-ended", tabId }).catch(() => {});
  });
  return c;
}

function softClipCurve() {
  const n = 2049, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * 2, ax = Math.abs(x); // the real signal: -2…2
    curve[i] = Math.sign(x) * (ax <= 0.9 ? ax : 0.9 + 0.1 * Math.tanh((ax - 0.9) / 0.1));
  }
  return curve;
}

function stop(tabId) {
  const c = captures.get(tabId);
  if (!c) return;
  captures.delete(tabId);
  c.stream.getTracks().forEach((t) => t.stop());
  c.ctx.close();
}
