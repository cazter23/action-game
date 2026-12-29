import type { EventBus, GameEvents } from "../events";

function transient(
  ctx: AudioContext,
  noise: AudioBuffer,
  from: number,
  to: number,
  peak: number,
  rise: number,
  duration: number,
) {
  const start = ctx.currentTime;
  const source = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  source.buffer = noise;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peak, start + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
  source.stop(start + duration);
}

export function subscribeAudio(bus: EventBus<GameEvents>, muted: boolean, signal: AbortSignal) {
  if (muted || typeof AudioContext === "undefined") return () => {};
  let ctx: AudioContext | undefined;
  let noise: AudioBuffer | undefined;
  let lastImpactTick = -1;
  function unlock() {
    if (!ctx) {
      ctx = new AudioContext();
      noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.16), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") void ctx.resume();
  }
  window.addEventListener("pointerdown", unlock, { signal });
  window.addEventListener("keydown", unlock, { signal });
  const off = bus.on("sim", (event) => {
    if (event.type === "runEnded") {
      lastImpactTick = -1;
      return;
    }
    if (
      event.type !== "impact" &&
      event.type !== "swing" &&
      event.type !== "defense" &&
      event.type !== "tell"
    )
      return;
    unlock();
    if (!ctx || !noise || ctx.state !== "running") return;
    if (event.type === "tell") {
      transient(ctx, noise, event.rush ? 1300 : 1800, event.rush ? 210 : 5100, 0.23, 0.01, 0.145);
      return;
    }
    if (event.type === "defense") {
      if (event.result === "perfect") transient(ctx, noise, 3100, 270, 0.15, 0.017, 0.15);
      else if (event.result === "block") transient(ctx, noise, 920, 380, 0.24, 0.003, 0.09);
      else if (event.result === "hurt") transient(ctx, noise, 820, 130, 0.41, 0.002, 0.15);
      else {
        transient(ctx, noise, 4800, 2100, 0.24, 0.001, 0.1);
        const ring = ctx.createOscillator(),
          gain = ctx.createGain();
        ring.frequency.value = event.result === "parry" ? 1650 : 1090;
        gain.gain.setValueAtTime(0.054, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
        ring.connect(gain).connect(ctx.destination);
        ring.start();
        ring.stop(ctx.currentTime + 0.2);
      }
      return;
    }
    if (event.type === "swing") {
      transient(ctx, noise, 450, 2100, event.heavy ? 0.15 : 0.094, 0.038, 0.115);
      return;
    }
    if (event.tick === lastImpactTick) return;
    lastImpactTick = event.tick;
    const power = event.force;
    const start = ctx.currentTime;
    const end = start + 0.15 * power;
    const body = ctx.createOscillator(),
      tail = ctx.createGain();
    body.frequency.setValueAtTime((event.heavy ? 125 : 185) + (event.tick % 17), start);
    body.frequency.exponentialRampToValueAtTime(73, start + 0.033);
    body.frequency.exponentialRampToValueAtTime(event.heavy ? 36 : 52, end);
    tail.gain.setValueAtTime(0.17 * power, start);
    tail.gain.exponentialRampToValueAtTime(0.001, end);
    body.connect(tail).connect(ctx.destination);
    body.start(start);
    body.stop(end);
    // Sharp knuckle crack over a shorter, lower midrange thump.
    transient(ctx, noise, event.brokeGuard ? 4700 : 3400, 1350, 0.15 * power, 0.001, 0.06);
    transient(ctx, noise, 800, 165, 0.23 * power, 0.004, 0.14);
  });
  return () => {
    off();
    void ctx?.close();
  };
}
