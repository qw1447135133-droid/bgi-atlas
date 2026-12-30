import { arcSamples, cut, turns, helixRadius, pairs, recoil } from "./scene/helix";
import type { Stage } from "./scene/Stage";

export type ExhibitStage = Pick<Stage, "onFrame" | "start" | "dispose" | "project" | "maxFps" |
  "separation" | "targets" | "orbit" | "pulse" | "playAssemble" | "playDissolve" | "hideBand" | "setAssembled">;

const TAU = Math.PI * 2;
const STEPS_PER_PAIR = 4;
const STEPS = pairs * STEPS_PER_PAIR;

function centre(u: number) {
  const c = Math.cos(TAU * u), s = Math.sin(TAU * u);
  return { x: 285 * c, y: 260 * s * c - 25 * s, z: 95 * s + 64 * s * c };
}

// Resample once in world space so the pitch stays even through the tight bends.
// Start at the front crossing, where the assembly animation begins.
function helixFrames() {
  return arcSamples(STEPS, centre).params.map(u => {
    const a = centre(u - 0.0001), b = centre(u + 0.0001);
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const xy = Math.hypot(dx, dy), length = Math.hypot(xy, dz);
    // The tangent never points down the Z axis. This frame closes without
    // flipping at either inflection of the figure eight.
    const nx = -dy / xy, ny = dx / xy;
    return { u, ...centre(u), nx, ny, bx: -ny * dz / length, by: nx * dz / length, bz: xy / length };
  });
}

type Point = { x: number; y: number; z: number; k: number };
type Part = { p: Point; q: Point; depth: number; radius: number; hue: number; light: number };

/**
 * Canvas fallback for exhibition PCs without WebGL2. Keep the same Gerono
 * centreline, depth separation, travelling pulse and camera-driven labels.
 */
export class PaperStage implements ExhibitStage {
  onFrame: ExhibitStage["onFrame"] = null;
  separation = 0;
  orbit = { yaw: 0, pitch: 0 };
  targets = { verify: 0, denied: 0, standby: 0, parallaxX: 0, parallaxY: 0, glitch: 0 };
  maxFps = 30;
  private readonly frames = helixFrames();
  private frame = 0;
  private time = 0;
  private spin = 0;
  private amount = 0;
  private speed = 0;
  private pulseTime = -5;
  private origin = 0;
  private ctx: CanvasRenderingContext2D;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.resize();
    window.addEventListener("resize", this.resize);
  }
  private resize = () => {
    const d = Math.min(devicePixelRatio, 1920 / innerWidth);
    this.canvas.width = Math.round(innerWidth * d);
    this.canvas.height = Math.round(innerHeight * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  start() {
    let last = 0;
    const tick = (t: number) => {
      this.frame = requestAnimationFrame(tick);
      if (this.maxFps && t - last < 1000 / this.maxFps - 2) return;
      const dt = Math.min((t - last) / 1000, 0.08);
      last = t;
      this.time += dt;
      this.onFrame?.(dt);
      this.amount = Math.max(0, Math.min(1, this.amount + this.speed * dt));
      this.spin += dt * (0.16 + this.targets.verify * 1.4);
      this.draw();
    };
    this.frame = requestAnimationFrame(tick);
  }
  dispose() {
    cancelAnimationFrame(this.frame);
    window.removeEventListener("resize", this.resize);
  }
  hideBand() { this.amount = this.speed = 0; }
  setAssembled() { this.amount = 1; this.speed = 0; }
  playAssemble(ms = 1700, from = 0) { this.amount = from; this.speed = 1000 / ms; }
  playDissolve(ms = 800) { this.speed = -1000 / ms; }
  pulse(origin = 0.25) { this.pulseTime = this.time; this.origin = origin; }

  private point(x0: number, y0: number, z0: number): Point {
    const { parallaxX, parallaxY, verify } = this.targets;
    const yaw = this.orbit.yaw * this.targets.standby, pitch = this.orbit.pitch * this.targets.standby;
    const z1 = z0 * Math.cos(pitch) + y0 * Math.sin(pitch);
    const z = z1 * Math.cos(yaw) - x0 * Math.sin(yaw);
    const k = Math.min(innerWidth / 1330, innerHeight / 1080) * 2020 /
      (1080 + (1 - this.amount) * 230 - z - verify * 70);
    const x = x0 * Math.cos(yaw) + z1 * Math.sin(yaw) - 10 + z * (Math.sin(this.time * 0.12) * 0.18 + parallaxX * 0.24);
    const y = y0 * Math.cos(pitch) - z0 * Math.sin(pitch) + z * parallaxY * 0.12;
    return { x: innerWidth / 2 + x * k, y: innerHeight / 2 - y * k, z, k };
  }
  project(u: number) {
    const { x, y, z } = centre(u);
    return this.point(x, y, z);
  }

  private draw() {
    const g = this.ctx;
    g.clearRect(0, 0, innerWidth, innerHeight);
    if (!this.amount) return;
    g.lineCap = "round";
    const parts: Part[] = [];
    const age = this.time - this.pulseTime;
    let previous: Point[] = [];
    const seam = Math.round(cut * STEPS);
    const flash = 4 * this.separation * (1 - this.separation);
    // Repeat the cut sample so each free end owns its own round cap.
    for (let index = 0; index <= STEPS + 1; index++) {
      const i = index > seam ? index - 1 : index;
      if (index === seam + 1) previous = [];
      const weight = recoil(i / STEPS, index > seam ? 1 : -1);
      const pull = weight * this.separation;
      const a = Math.min(1, (this.amount * 1.09 - i / STEPS) / 0.09);
      if (a <= 0) break;
      const frame = this.frames[i % STEPS];
      const dist = Math.sin(Math.PI * (frame.u - this.origin - age * 0.32));
      const pulse = Math.exp(-dist * dist * 90 - age * 1.5);
      const phase = TAU * turns * i / STEPS + this.spin + pulse * 0.45 + .48 * pull;
      const scale = (1 - (1 - a) ** 3) * (1 + pulse * 0.25);
      const c = Math.cos(phase) * helixRadius * scale, s = Math.sin(phase) * helixRadius * scale;
      const dx = frame.nx * c + frame.bx * s, dy = frame.ny * c + frame.by * s, dz = frame.bz * s;
      const shift = pull * (1 + .54 * flash);
      const x = frame.x - 41 * shift, y = frame.y - 10 * shift, z = frame.z + 4 * shift;
      const pair = [this.point(x + dx, y + dy, z + dz), this.point(x - dx, y - dy, z - dz)];
      const joint = i < STEPS && i % STEPS_PER_PAIR === 0;
      const middle = joint ? this.point(x, y, z) : null;
      for (let side = 0; side < 2; side++) {
        const p = pair[side], q = previous[side];
        const hue = side ? 199 : 171;
        const light = (side ? 48 : 56) + pulse * 24
          + Math.pow(Math.abs(weight), 18) * (13 * this.separation + 38 * flash);
        if (i === seam && this.separation > 0) {
          parts.push({ p, q: p, depth: p.z + 6, radius: 5.6 * scale * Math.min(1, this.separation / .08),
            hue: 171, light: 86 });
        }
        if (q) parts.push({ p, q, depth: (p.z + q.z) / 2, radius: 4.6 * scale, hue, light });
        if (middle) {
          const amber = (i / STEPS_PER_PAIR + side * 5) % 13 === 0;
          parts.push({ p, q: middle, depth: (p.z + middle.z) / 2, radius: 2.4 * scale,
            hue: amber ? 36 : side ? 194 : 178, light: (amber ? 62 : 73) + pulse * 15 });
          parts.push({ p, q: p, depth: p.z + 6, radius: 6.4 * scale, hue, light: light + 7 });
        }
      }
      previous = pair;
    }
    parts.sort((a, b) => a.depth - b.depth);
    for (const part of parts) this.paint(part);
  }

  private paint({ p, q, depth, radius, hue, light }: Part) {
    const g = this.ctx;
    const r = radius * (p.k + q.k) / 2;
    if (r < 0.05) return;
    const l = Math.round(light + depth * 0.065);
    const color = (offset: number) => `hsl(${hue} 82% ${Math.min(100, l + offset)}%)`;
    if (p === q) {
      const sphere = g.createRadialGradient(p.x - r * 0.33, p.y - r * 0.4, 0, p.x, p.y, r);
      sphere.addColorStop(0, "#f4ffff");
      sphere.addColorStop(0.42, color(0));
      sphere.addColorStop(0.9, color(-26));
      sphere.addColorStop(1, color(-10));
      g.fillStyle = sphere;
      g.beginPath();
      g.arc(p.x, p.y, r, 0, TAU);
      g.fill();
      return;
    }
    const dx = q.x - p.x, dy = q.y - p.y;
    const len = Math.max(0.001, Math.hypot(dx, dy));
    const nx = -dy / len, ny = dx / len;
    const lit = -0.4 * nx - 0.7 * ny;
    const tube = g.createLinearGradient(p.x - nx * r, p.y - ny * r, p.x + nx * r, p.y + ny * r);
    tube.addColorStop(0, color(-22 - lit * 9));
    tube.addColorStop(0.5 + lit * 0.25, color(18));
    tube.addColorStop(1, color(-22 + lit * 9));
    g.strokeStyle = tube;
    g.lineWidth = r * 2;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(q.x, q.y);
    g.stroke();
  }
}
