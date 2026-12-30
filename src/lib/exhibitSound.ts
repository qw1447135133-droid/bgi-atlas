// Short, non-looping exhibition sounds. Synthesize once per gesture type so
// the standalone exhibit works without audio files, requests or a decoder.
type Layer = [delayMs: number, lengthMs: number, fromHz: number, toHz: number, level: number];
const layers = {
  // A small fluid contact and a quieter, delayed surface reflection.
  touch: [[0, 105, 422, 722, .105], [22, 105, 851, 1080, .025]],
  light: [[0, 135, 489, 838, .095], [28, 136, 1045, 1210, .027]],
  colour: [[0, 143, 680, 426, .105], [24, 124, 870, 634, .033]],
  in: [[0, 78, 532, 749, .065]],
  out: [[0, 78, 582, 390, .072]],
  focus: [[0, 103, 594, 412, .074], [35, 108, 352, 414, .051]],
  slide: [[0, 144, 333, 531, .095], [38, 186, 632, 785, .038]],
  turn: [[0, 188, 278, 167, .138], [51, 212, 365, 538, .065], [106, 174, 708, 813, .025]],
  // Two strands diverge on opening. On return they converge into one pulse.
  split: [[0, 184, 355, 213, .119], [9, 318, 378, 745, .074], [84, 340, 406, 258, .071]],
  join: [[0, 288, 725, 409, .062], [4, 286, 240, 409, .094], [152, 206, 292, 186, .113]],
  pulse: [[0, 185, 183, 94, .17], [8, 125, 396, 251, .073], [132, 184, 151, 96, .102]],
  expand: [[0, 199, 202, 138, .153], [37, 304, 273, 466, .072], [105, 246, 568, 713, .028]],
  contract: [[0, 211, 534, 362, .079], [48, 262, 334, 158, .117]],
  assemble: [[0, 236, 211, 106, .15], [125, 244, 183, 124, .103],
    [150, 405, 292, 496, .064], [242, 446, 702, 741, .026]],
} satisfies Record<string, Layer[]>;
export type Cue = keyof typeof layers;

function render(ctx: AudioContext, name: Cue) {
  const parts = layers[name];
  const rate = 24000;
  const length = Math.max(...parts.map(([start, ms]) => start + ms));
  const buffer = ctx.createBuffer(1, length * rate / 1000, rate);
  const data = buffer.getChannelData(0);
  // Damped resonances with a fast, curved pitch glide and a soft onset.
  for (const [delay, ms, from, to, level] of parts) {
    const offset = delay * rate / 1000, count = ms * rate / 1000;
    let phase = 0;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      phase += 2 * Math.PI * (to + (from - to) * Math.exp(-6 * t)) / rate;
      const env = (1 - Math.exp(-64 * t)) * Math.exp(-4 * t) * (1 - t * t);
      data[offset + i] += level * env * (Math.sin(phase) + .14 * Math.sin(2.03 * phase));
    }
  }
  // Soft band-limited air follows longer movements, fading at both ends.
  if (length > 200) {
    let low = 0, high = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length, noise = Math.random() * 2 - 1;
      low += .052 * (noise - low);
      high += .32 * (noise - high);
      data[i] += (high - low) * .034 * Math.sin(Math.PI * t) * (1 - t);
    }
  }
  return buffer;
}

export function exhibitCues() {
  const buffers = new Map<Cue, AudioBuffer>();
  let ctx: AudioContext | undefined;
  let current: { source: AudioBufferSourceNode; gain: GainNode } | undefined;

  // Crossfade rapid gestures instead of stacking pulses or hard-cutting tails.
  function stop() {
    if (!current || !ctx) return;
    // A scroll may precede browser audio permission. Discard any queued
    // sound before the first permitted click so old gestures cannot burst.
    if (ctx.state !== "running") {
      current.gain.gain.value = 0;
      current.source.stop();
      current = undefined;
      return;
    }
    const end = ctx.currentTime + .014;
    current.gain.gain.setValueAtTime(1, ctx.currentTime);
    current.gain.gain.linearRampToValueAtTime(0, end);
    current.source.stop(end);
    current = undefined;
  }

  function play(name: Cue) {
    try {
      ctx ??= new AudioContext({ latencyHint: "interactive" });
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const buffer = buffers.get(name) ?? render(ctx, name);
      buffers.set(name, buffer);
      stop();
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = .982 + Math.random() * .036;
      source.connect(gain).connect(ctx.destination);
      current = { source, gain };
      source.onended = () => { if (current?.source === source) current = undefined; };
      source.start();
    } catch { /* Audio may be unavailable on an unattended display. */ }
  }

  return { play, stop, dispose() { stop(); void ctx?.close().catch(() => {}); } };
}
