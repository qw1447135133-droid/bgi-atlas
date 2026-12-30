<script lang="ts">
  import { atlasPath, type Study } from "../studies";
  import { exhibitAsset } from "../exhibit";

  let { study, viewport, progress }: { study: Study; viewport: number[]; progress: number } = $props();
  let canvas: HTMLCanvasElement;
  let source = $state<HTMLImageElement>();

  $effect(() => {
    const image = new Image();
    image.onload = () => source = image;
    image.src = exhibitAsset(atlasPath(study));
    return () => { image.onload = null; };
  });

  // Keep every fragment's path stable across frames. The source background
  // is removed by the same film / colour filters as the finished atlas.
  function noise(seed: number) {
    return (Math.imul(seed ^ (seed >>> 13), 2654435761) >>> 0) / 4294967296;
  }
  $effect(() => {
    if (!source) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const [sx, sy, w, h] = viewport;
    const step = Math.max(3, Math.round(w / 166));
    const size = w * .14;
    ctx.fillStyle = study.dark ? "#000" : "#fff";
    ctx.fillRect(0, 0, w, h);
    // Draw displaced tiles first so the assembled rows stay sharp.
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y += step) {
        const row = .22 + .63 * y / h;
        if (progress < row) break;
        if (progress >= row + .65) {
          if (pass) ctx.drawImage(source, sx, sy+y, w, step, 0, y, w, step);
          continue;
        }
        for (let x = 0; x < w; x += step) {
          const id = Math.imul(y + 1, 7919) ^ Math.imul(x + 1, 131);
          const t = (progress - row - noise(id) * .32) / .33;
          if (t <= 0 || (t >= 1) !== (pass === 1)) continue;
          const drift = size * Math.max(0, 1 - t) ** 2;
          const dx = (noise(id ^ 3877) - .5) * drift * 2;
          const dy = -noise(id ^ 1239) * drift;
          const block = Math.ceil(step * Math.min(1, .32 + t));
          ctx.drawImage(source, sx+x, sy+y, step, step, x+Math.round(dx), y+Math.round(dy), block, block);
        }
      }
    }
  });
</script>

<canvas bind:this={canvas} width={viewport[2]} height={viewport[3]} aria-hidden="true"></canvas>

<style>
  canvas { display: block; width: 100%; height: 100%; }
</style>
