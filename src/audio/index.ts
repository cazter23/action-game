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
      event.type !== "shot" &&
      event.type !== "defense" &&
      event.type !== "tell" &&
      event.type !== "enemyStep" &&
      event.type !== "bounce"
    )
      return;
    unlock();
    if (!ctx || !noise || ctx.state !== "running") return;
    if (event.type === "shot") {
      const start = ctx.currentTime;
      if (event.dry) {
        transient(ctx, noise, 3600, 1700, 0.14, 0.001, 0.028);
        return;
      }
      // Crisp comic pistol snap + tight low-mid punch (heavier layered double-shot on Twin Burst).
      const heavy = event.heavy;
      transient(
        ctx,
        noise,
        heavy ? 3800 : 4800,
        heavy ? 520 : 980,
        heavy ? 0.28 : 0.19,
        0.001,
        heavy ? 0.12 : 0.068,
      );
      const pop = ctx.createOscillator();
      const gain = ctx.createGain();
      pop.type = "triangle";
      pop.frequency.setValueAtTime((heavy ? 310 : 410) + (event.tick % 19) * 6, start);
      pop.frequency.exponentialRampToValueAtTime(heavy ? 54 : 88, start + (heavy ? 0.14 : 0.075));
      gain.gain.setValueAtTime(heavy ? 0.24 : 0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + (heavy ? 0.15 : 0.08));
      pop.connect(gain).connect(ctx.destination);
      pop.start(start);
      pop.stop(start + (heavy ? 0.15 : 0.08));
      return;
    }
    if (event.type === "enemyStep") {
      const start = ctx.currentTime;
      transient(ctx, noise, 1400, 4200, 0.16, 0.004, 0.075);
      const kick = ctx.createOscillator();
      const gain = ctx.createGain();
      kick.frequency.setValueAtTime(220, start);
      kick.frequency.exponentialRampToValueAtTime(580, start + 0.085);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
      kick.connect(gain).connect(ctx.destination);
      kick.start(start);
      kick.stop(start + 0.09);
      return;
    }
    if (event.type === "bounce") {
      const start = ctx.currentTime;
      const thump = ctx.createOscillator();
      const gain = ctx.createGain();
      thump.frequency.setValueAtTime(95, start);
      thump.frequency.exponentialRampToValueAtTime(260, start + 0.12);
      gain.gain.setValueAtTime(0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      thump.connect(gain).connect(ctx.destination);
      thump.start(start);
      thump.stop(start + 0.14);
      return;
    }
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
      if (event.feel === "blade") {
        // Sharp metallic draw and high-passed air slice distinct from Bare Fists.
        transient(
          ctx,
          noise,
          event.heavy ? 1500 : 2100,
          event.heavy ? 5800 : 5200,
          event.heavy ? 0.17 : 0.12,
          0.012,
          event.heavy ? 0.15 : 0.105,
        );
        const start = ctx.currentTime;
        const duration = event.heavy ? 0.18 : 0.11;
        const ring = ctx.createOscillator();
        const gain = ctx.createGain();
        ring.type = "triangle";
        ring.frequency.setValueAtTime(event.heavy ? 1480 : 2150, start);
        ring.frequency.exponentialRampToValueAtTime(event.heavy ? 2680 : 1620, start + duration);
        gain.gain.setValueAtTime(event.heavy ? 0.048 : 0.032, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        ring.connect(gain).connect(ctx.destination);
        ring.start(start);
        ring.stop(start + duration);
      } else {
        transient(ctx, noise, 450, 2100, event.heavy ? 0.15 : 0.094, 0.038, 0.115);
      }
      return;
    }
    if (event.tick === lastImpactTick && !event.kill) return;
    lastImpactTick = event.tick;
    // Keep impact peaks in check as visual recoil grows.
    const power = Math.min(1.55, event.force * 0.83);
    const start = ctx.currentTime;
    if (event.kill) {
      // Deep KO sub-bass drop + crisp lethal comic sting layered over the weapon hit.
      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.frequency.setValueAtTime(118, start);
      boom.frequency.exponentialRampToValueAtTime(26, start + 0.42);
      boomGain.gain.setValueAtTime(0.32, start);
      boomGain.gain.exponentialRampToValueAtTime(0.001, start + 0.44);
      boom.connect(boomGain).connect(ctx.destination);
      boom.start(start);
      boom.stop(start + 0.44);
      transient(ctx, noise, 4200, 320, 0.28, 0.001, 0.16);
      const sting = ctx.createOscillator();
      const stingGain = ctx.createGain();
      sting.type = "triangle";
      sting.frequency.setValueAtTime(event.feel === "blade" ? 1320 : 520, start);
      sting.frequency.exponentialRampToValueAtTime(
        event.feel === "blade" ? 660 : 180,
        start + 0.32,
      );
      stingGain.gain.setValueAtTime(0.09, start);
      stingGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
      sting.connect(stingGain).connect(ctx.destination);
      sting.start(start);
      sting.stop(start + 0.34);
    }
    if (event.feel === "shot") {
      // Crisp hit-confirm ricochet zip layered onto shot impacts.
      transient(ctx, noise, event.interrupt ? 5400 : 4400, 1900, 0.13 * power, 0.001, 0.045);
      return;
    }
    if (event.feel === "blade") {
      const slam = event.reaction === "slam";
      const launch = event.reaction === "launch";
      const end = start + (slam ? 0.24 : 0.15) * power;
      // Razor-sharp steel cut + high metallic ring (no blunt punch thump except on slam).
      transient(ctx, noise, 5800, 2200, 0.18 * power, 0.001, 0.065);
      transient(
        ctx,
        noise,
        slam ? 680 : 1950,
        slam ? 120 : 540,
        (slam ? 0.28 : 0.12) * power,
        0.002,
        slam ? 0.16 : 0.095,
      );
      const steel = ctx.createOscillator();
      const tail = ctx.createGain();
      steel.type = "triangle";
      steel.frequency.setValueAtTime(
        (launch ? 1360 : slam ? 980 : 1880) + (event.tick % 29) * 10,
        start,
      );
      steel.frequency.exponentialRampToValueAtTime(launch ? 2850 : slam ? 340 : 1240, end);
      tail.gain.setValueAtTime(0.072 * power, start);
      tail.gain.exponentialRampToValueAtTime(0.0001, end);
      steel.connect(tail).connect(ctx.destination);
      steel.start(start);
      steel.stop(end);
      if (slam) {
        const sub = ctx.createOscillator();
        const subGain = ctx.createGain();
        sub.frequency.setValueAtTime(118, start);
        sub.frequency.exponentialRampToValueAtTime(34, start + 0.22);
        subGain.gain.setValueAtTime(0.24, start);
        subGain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
        sub.connect(subGain).connect(ctx.destination);
        sub.start(start);
        sub.stop(start + 0.22);
      }
      return;
    }
    const end = start + 0.19 * power;
    const body = ctx.createOscillator(),
      tail = ctx.createGain();
    body.frequency.setValueAtTime((event.heavy ? 112 : 150) + (event.tick % 17), start);
    body.frequency.exponentialRampToValueAtTime(64, start + 0.045);
    body.frequency.exponentialRampToValueAtTime(event.heavy ? 36 : 46, end);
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
