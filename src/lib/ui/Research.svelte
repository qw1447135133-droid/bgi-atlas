<script lang="ts">
  import { onMount } from "svelte";
  import { Stage, type Quality } from "../scene/Stage";
  import { PaperStage, type ExhibitStage } from "../PaperStage";
  import { smooth } from "../transition";
  import { exhibitAsset } from "../exhibit";
  import { exhibitCues, type Cue } from "../exhibitSound";
  import AtlasCrop from "./AtlasCrop.svelte";
  import { studies } from "../studies";
  import ResearchPanel from "./ResearchPanel.svelte";
  import FigureViewer, { type View } from "./FigureViewer.svelte";

  const params = new URLSearchParams(location.search);
  const audio = exhibitCues();
  const cycle = 15000;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let webgl: HTMLCanvasElement, paper: HTMLCanvasElement;
  let layout: HTMLDivElement;
  let stage: ExhibitStage;
  let fallback = $state(false);
  let index = $state(0);
  const scanMs = 787.5;
  const settledScan = 1.86;
  let sequence = 0;
  let layers = $state([{ id: 0, index: 0, start: -Infinity, scan: settledScan }]);
  const scanning = $derived(layers.length > 1 || layers[0].scan < settledScan);
  let wheelDistance = 0, lastWheel = -Infinity, lastTurn = -Infinity;
  let paused = $state(reduced), silent = $state(false), fullScreen = $state(false);
  function cue(name: Cue) {
    if (!silent) audio.play(name);
  }
  let canFullscreen = $state(!!document.fullscreenEnabled);
  let panorama = $state(false), overview = $state(0);
  let film = $state(true);
  let viewer = $state<{ view: View; origin: HTMLElement } | null>(null);
  // A reversible timeline keeps the same cut open across all viewer tabs.
  let breakAt = 0, breakFrom = 0;
  let inspecting = $state(false);
  const breakTime = () => {
    const elapsed = performance.now() - breakAt;
    return inspecting ? Math.min(1, breakFrom + elapsed / 540) : Math.max(0, breakFrom - elapsed / 650);
  };
  function changeHelix(open: boolean) {
    breakFrom = reduced ? Number(open) : breakTime();
    inspecting = open;
    breakAt = performance.now();
    stage.maxFps = 0;
  }

  let elapsed = $state(0);
  let switchAt = -10000;
  let px = 0, py = 0;
  let drag: { id: number; x: number; y: number } | undefined;
  const number = (n: number) => String(n + 1).padStart(2, "0");
  const study = $derived(studies[index]);

  function select(i: number, automatic = false) {
    const next = (i + studies.length) % studies.length;
    if (next === index) { if (!automatic) cue("touch"); return; }
    index = next;
    elapsed = 0;
    switchAt = performance.now();
    const layer = { id: ++sequence, index, start: switchAt, scan: reduced ? settledScan : 0 };
    // Multiple activations before the next paint have no visible area yet.
    if (reduced) layers = [layer];
    else if (layers[layers.length - 1].scan === 0) layers[layers.length - 1] = layer;
    else layers.push(layer);
    stage.pulse(.25 + index * .13);
    if (!automatic) cue("turn");
  }
  function wheel(e: WheelEvent) {
    if (viewer || panorama || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey ||
        !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const now = performance.now();
    const unit = e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? innerHeight
      : e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 32 : 1;
    const delta = e.deltaY * unit;
    // Combine fine trackpad deltas, discarding momentum while the page moves.
    if (now - lastWheel > 160 || wheelDistance * delta < 0) wheelDistance = 0;
    lastWheel = now;
    if (now - lastTurn < 240) return;
    wheelDistance += delta;
    if (Math.abs(wheelDistance) < 28) return;
    lastTurn = now;
    wheelDistance = 0;
    select(index + Math.sign(delta));
  }
  function toggle() {
    paused = !paused;
    cue("touch");
  }
  function show(plate: boolean) {
    if (panorama || viewer || scanning) return;
    const origin = layout.querySelector<HTMLElement>(".board figure");
    if (!origin) return;
    changeHelix(true);
    viewer = { view: plate ? "plate" : "focus", origin };
    cue("split");
  }
  function panoramaMode(value: boolean) {
    panorama = value;
    if (value) {
      stage.orbit.yaw = stage.orbit.pitch = 0;
      stage.pulse(.55);
    }
    cue(value ? "expand" : "contract");
  }
  function replay() {
    stage.hideBand();
    stage.playAssemble(1720, 0);
    cue("assemble");
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { canFullscreen = false; }
  }
  function keydown(e: KeyboardEvent) {
    if (e.altKey || e.metaKey || e.ctrlKey || e.repeat || viewer) return;
    const button = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
    if (e.key === "Escape" && panorama) panoramaMode(false);
    else if (panorama) return;
    else if (e.key === "ArrowRight") select(index + 1);
    else if (e.key === "ArrowLeft") select(index - 1);
    else if (e.key === "Enter" && !button) show(false);
    else if (e.code === "Space" && !button) toggle();
    else if (/^[1-9]$/.test(e.key) && Number(e.key) <= studies.length) select(Number(e.key) - 1);
    else return;
    e.preventDefault();
  }
  let tap: { id: number; x: number; y: number } | undefined;
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || viewer || (e.target as Element)?.closest("button,a")) return;
    tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (panorama) {
      (e.target as Element).setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
    stage.pulse(e.clientX / innerWidth);
  }
  function move(e: PointerEvent) {
    if (viewer) return;
    if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = undefined;
    if (drag?.id === e.pointerId && panorama) {
      stage.orbit.yaw += (e.clientX - drag.x) * 6 / innerWidth;
      stage.orbit.pitch = Math.max(-1.45, Math.min(1.45, stage.orbit.pitch + (e.clientY - drag.y) * 4 / innerHeight));
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
    px = e.clientX / innerWidth * 2 - 1;
    py = e.clientY / innerHeight * 2 - 1;
    if (!reduced && !panorama && e.pointerType === "mouse") {
      layout.style.setProperty("--px", px.toFixed(3));
      layout.style.setProperty("--py", py.toFixed(3));
    }
  }
  function up(e: PointerEvent) {
    if (drag?.id === e.pointerId) drag = undefined;
    if (tap?.id !== e.pointerId) return;
    tap = undefined;
    if (e.type === "pointerup" && !viewer) cue("pulse");
  }
  function motion(dt: number) {
    const t = stage.targets;
    const ease = 1 - Math.exp(-dt * 3.2);
    t.parallaxX += ((reduced ? 0 : px) - t.parallaxX) * ease;
    t.parallaxY += ((reduced ? 0 : py) - t.parallaxY) * ease;
    t.standby = overview;
    stage.separation = smooth(0, 1, breakTime());
    const age = performance.now() - switchAt;
    t.verify = reduced ? 0 : smooth(0, 150, age) * (1 - smooth(480, 1050, age));
  }

  onMount(() => {
    const screen = () => {
      fullScreen = !!document.fullscreenElement;
      cue(fullScreen ? "expand" : "contract");
    };
    const usePaper = () => {
      if (fallback) return;
      fallback = true;
      stage?.dispose();
      stage = new PaperStage(paper);
      stage.onFrame = motion;
      stage.playAssemble(1450, 0);
      stage.start();
    };
    const q = params.get("q");
    const skip = params.get("boot") === "0" || reduced;
    try {
      const gl = q !== "paper" && webgl.getContext("webgl2", {
        alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: "high-performance"
      });
      if (!gl || !gl.getExtension("EXT_color_buffer_float")) usePaper();
      else {
        const debug = gl.getExtension("WEBGL_debug_renderer_info");
        const soft = debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
        const quality: Quality = q === "low" || q === "high" || q === "ultra" ? q : soft ? "low" : "high";
        stage = new Stage(webgl, quality);
        stage.onFrame = motion;
        stage.hideBand();
        stage.playAssemble(1700, 0);
        stage.start();
      }
    } catch (err) {
      console.warn("Switching to the canvas sculpture", err);
      usePaper();
    }
    webgl.addEventListener("webglcontextlost", usePaper);
    if (skip) stage.setAssembled();
    let last = performance.now(), raf = 0;
    const tick = (t: number) => {
      const delta = Math.max(0, t - last);
      last = t;
      if (scanning) {
        for (const layer of layers) {
          layer.scan = Math.min(settledScan, Math.max(layer.scan, (t - layer.start) / scanMs));
        }
        // Drop a layer only once the next sweep covers its entire panel.
        while (layers.length > 1 && layers[1].scan >= 1) layers.shift();
      }
      const target = panorama ? 1 : 0;
      const blend = 1 - Math.exp(-delta / 160);
      overview = reduced || Math.abs(target - overview) < .002 ? target : overview + (target - overview) * blend;
      const settled = inspecting && stage.separation === 1;
      stage.maxFps = settled ? 12 : reduced && !panorama ? 2 : fallback || q === "low" ? 30 : 60;
      if (!viewer && !panorama && !paused && !document.hidden) {
        elapsed += Math.min(delta, 1000);
        if (elapsed >= cycle) select(index + 1, true);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    document.addEventListener("fullscreenchange", screen);
    return () => {
      webgl.removeEventListener("webglcontextlost", usePaper);
      document.removeEventListener("fullscreenchange", screen);
      cancelAnimationFrame(raf);
      stage.dispose();
      audio.dispose();
    };
  });
</script>
<svelte:window onwheel={wheel} onkeydown={keydown} onpointermove={move} onpointerdown={down} onpointerup={up} onpointercancel={up}/>

<main class="exhibit" class:modal={viewer !== null} class:viewing={inspecting} class:panorama style:--blend={1 - overview}>
  <div class="scene" aria-hidden="true">
    <canvas class="stage" class:hidden={fallback} bind:this={webgl}></canvas>
    <canvas class="stage" class:hidden={!fallback} bind:this={paper}></canvas>
  </div>
  <div class="paper"></div>

  <div class="layout" bind:this={layout}>
    <header>
      <img src={exhibitAsset("/bgi-white.png")} alt="华大生命科学研究院 BGI Research"/>
      <div class="section">时空组学研究展</div>
      <div class="tools">
        {#if panorama}
          <button onclick={replay}>重播动效</button>
        {/if}
        <button class="explore" aria-pressed={panorama} onclick={() => panoramaMode(!panorama)}>
          <svg viewBox="0 0 24 24"><path d="M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10"/></svg>
          {panorama ? "返回展览" : "3D 全景"}
        </button>
        <button aria-label={silent ? "开启音效" : "关闭音效"} title={silent ? "开启音效" : "关闭音效"} onclick={() => {
          silent = !silent;
          if (silent) audio.stop(); else cue("touch");
        }}>
          <svg viewBox="0 0 24 24"><path d="M3 9h4l5-5v16l-5-5H3Z"/>
            <path d={silent ? "m16 9 6 6m-6 0 6-6" : "M16 8q4 4 0 8m3-11q7 7 0 14"}/>
          </svg>
        </button>
        {#if canFullscreen}
          <button aria-label={fullScreen ? "退出全屏" : "全屏展示"} title={fullScreen ? "退出全屏" : "全屏展示"} onclick={fullscreen}>
            <svg viewBox="0 0 24 24">
              <path d={fullScreen ? "M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6" : "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"}/>
            </svg>
          </button>
        {/if}
      </div>
    </header>
    <div class="exhibition" inert={panorama}>
      <ResearchPanel {cue} {study} bind:film view={viewer?.view} number={number(index)}
        spreads={layers.map(l => ({ id: l.id, study: studies[l.index], number: number(l.index), scan: l.scan }))}
        {scanning} onopen={show}/>
    </div>
    <nav aria-label="选择研究成果" inert={panorama}>
      {#each studies as topic, i}
        <button class="entry" class:after={i > index} aria-pressed={i === index}
          aria-label={number(i) + " " + topic.short} onclick={() => select(i)}
          style:z-index={studies.length - Math.abs(i - index)}>
          <span class="drive" aria-hidden="true">
            <span class="spine"><b>{number(i)}</b><span>{topic.short}</span></span>
            <small>{number(i)}</small>
            <span class="contacts"></span>
            <span class="sample" class:dark={topic.dark} style:aspect-ratio={topic.thumb[2] + "/" + topic.thumb[3]}>
              <AtlasCrop study={topic} viewport={topic.thumb}/>
            </span>
            <strong>{topic.short}</strong>
            {#if i === index}<i style:transform="scaleX({elapsed/cycle})"></i>{/if}
          </span>
        </button>
      {/each}
    </nav>
    {#if panorama}<div class="hint">拖动旋转　·　轻触激发脉冲　·　Esc 返回展览</div>{/if}
  </div>
  {#if viewer}
    <FigureViewer {cue} {study} {film} bind:view={viewer.view} origin={viewer.origin}
      onclosing={() => { changeHelix(false); cue("join"); }}
      onclose={() => { viewer = null; elapsed = 0; }}/>
  {/if}
</main>

<style>
  .exhibit {
    --glow: 0 0 .15em #89fbff4d, 0 0 .52em #52e9ff38;
    text-shadow: var(--glow);
    --ink: #f2fdff; --teal: #73fff0; --mute: #abd1df;
    --line: #a3e7ef36;
    --cjk: "MiSans","Microsoft YaHei","Source Han Sans CN","Noto Sans CJK SC","PingFang SC",sans-serif;
    font: 400 min(1.21vw,2.13vh)/1.4 var(--display);
    position: fixed; inset: 0; isolation: isolate; overflow: hidden; color: var(--ink);
    background: radial-gradient(ellipse at 63% 30%,#104e60,#041622 65%,#020c17); touch-action: none;
  }
  .exhibit :global(button), .exhibit :global(dialog) { text-shadow: var(--glow); }
  .scene, .stage, .paper { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .scene {
    transform: translate(calc(17% * var(--blend)),calc(-21% * var(--blend))) rotate(calc(-15deg * var(--blend))) scale(calc(1 + .08 * var(--blend)));
    mix-blend-mode: screen; mask-image: radial-gradient(ellipse 54% 54%, black 81%,transparent);
  }
  .paper { opacity: var(--blend); background:
    linear-gradient(105deg,#041422 3%, #051f2cf7 32%, #05202b41 71%, #04152669),
    linear-gradient(#031423bd, #00192912 24%, #011425ad 51%, #04121ff7 91%); }
  /* Keep the helix crisp above the modal without ghosting the exhibit text. */
  .layout { transition: opacity .28s ease-out; }
  .viewing .layout { opacity: 0; }
  .modal .paper { transition: opacity .38s ease; }
  .viewing .paper { opacity: .16; }
  /* Frame the parted tips in the strip between the tabs and return button. */
  .modal .scene { transition: transform .38s cubic-bezier(.42,0,.65,1); }
  .viewing .scene {
    transform: translate(calc(27% - 13vh),-39.5%) rotate(15deg) scale(.74);
    transition: transform .62s cubic-bezier(.3,.15,.2,1);
  }
  .hidden { display: none; }
  .panorama { cursor: grab; }
  .panorama:active { cursor: grabbing; }
  .layout { --px: 0; --py: 0; position: relative; height: 100%; width: min(100%,222vh); margin: auto; display: grid;
    grid-template-rows: 9% minmax(0,1fr) 7em; gap: 2.65vh; padding: 1.3vh 4.5% 2.25vh; }
  header, .tools, button { display: flex; align-items: center; }
  header { min-height: 0; }
  header img { width: 8.8em; height: auto; }
  .section { margin-left: 1.35em; padding-left: 1.35em; border-left: 1px solid var(--line); font: 600 1em/1.2 var(--cjk); letter-spacing: .16em; }
  .tools { margin-left: auto; gap: .35em; }
  button { appearance: none; border-radius: 0; color: inherit; background: transparent; border: 0; font: inherit;
    padding: 0; cursor: pointer; justify-content: center; transition: color .18s, background-color .18s; }
  button:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
  .tools button { height: 3em; min-width: 3em; font: 500 .88em var(--display),var(--cjk); gap: .56em; }
  .tools button:not([aria-label]) { padding-inline: .9em; }
  .tools button:last-child { margin-right: -.75em; }
  .tools .explore { margin-right: .55em; position: relative; }
  .explore::after { content: ""; position: absolute; right: 0; height: 1.1em; width: 1px; background: #ffffff59; }
  button:hover, button:focus-visible { color: var(--teal); background-color: #8be7ee10; }
  button:active { background-color: #73fff028; }
  svg { width: 1.25em; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: miter; stroke-linecap: square; }
  .exhibition { display: grid; min-height: 0; grid-template-rows: 100%; }
  .exhibition, nav { opacity: var(--blend); transform: translateY(calc(4em * (1 - var(--blend)))); }
  /* The exposed portion of each cover is its button. The rest tucks behind
     the next book, with the selected cover always in front of both stacks. */
  nav {
    --turn: .48s cubic-bezier(.2,.73,.22,1);
    display: flex; justify-content: center; position: relative; min-height: 0;
  }
  nav::before {
    content: ""; position: absolute; top: calc(50% + 3.34em); width: 100%; height: .3em;
    background: linear-gradient(transparent,#61bbce66 28%,#0d384e 32%,#04101c);
    mask-image: linear-gradient(90deg,transparent,#000 29% 71%,transparent);
  }
  .entry {
    --direction: 1; --edge: #76baca;
    position: relative; flex: 0 0 4.35em; color: #e2faff;
    transition: flex-basis var(--turn);
  }
  .entry.after { --direction: -1; }
  .entry:hover, .entry:active, .entry:focus-visible { background: transparent; }
  .drive {
    position: absolute; width: 9.3em; height: 7.2em; pointer-events: none;
    display: grid; place-items: center;
    transform: translateX(calc(var(--direction) * 1.24em)) translateY(.31em)
      perspective(24em) rotateY(calc(var(--direction) * 34deg)) scale(.805);
    transform-style: preserve-3d;
    border: 1px solid var(--edge);
    background: linear-gradient(130deg,#204a62,#102c40 44%,#0a1f33);
    box-shadow: inset 0 0 0 .16em #031a2980,inset 0 .22em .52em #b2ffff24,0 .5em 1.15em #000d;
    transition: transform var(--turn), translate .2s, box-shadow var(--turn);
  }
  .drive::before, .drive::after { content: ""; position: absolute; border: 1px solid var(--edge); }
  .drive::before { left: -1px; right: -1px; height: .36em; top: 100%; transform-origin: top; transform: rotateX(-90deg);
    background: #082537; }
  .drive::after { top: -1px; bottom: -1px; width: .38em; left: 0; transform-origin: left; transform: rotateY(90deg);
    background: #0b3044; }
  .after .drive::after { left: auto; right: 0; transform-origin: right; transform: rotateY(-90deg); }
  .spine {
    position: absolute; z-index: 1; inset: 0 auto 0 0; width: 2.2em; display: grid; grid-template-rows: 1.54em 1fr;
    justify-items: center; align-items: center; background: linear-gradient(90deg,#32657a,#173c51 18%,#0a2337);
    border-inline: 1px solid #a4ecff45; transition: opacity .18s;
  }
  .after .spine { left: auto; right: 0; }
  .spine b, .entry small { font: 600 .84em var(--mono); color: var(--edge); }
  .spine span { font: 600 1.03em/1 var(--cjk); writing-mode: vertical-rl; white-space: nowrap; padding-bottom: .28em; }
  .entry small { position: absolute; left: .7em; top: .5em; }
  .contacts { position: absolute; right: .5em; top: .44em; width: 1.95em; height: .5em;
    background: repeating-linear-gradient(90deg,var(--edge) 0 .18em,transparent .18em .32em); }
  .sample { height: 4.3em; filter: url(#clear-paper) drop-shadow(0 0 .3em #83efff60);
    opacity: .64; transition: transform var(--turn), opacity .25s; }
  .sample.dark { filter: url(#clear-black) drop-shadow(0 0 .3em #83efff60); }
  strong { position: absolute; inset: auto .18em .17em; padding: .18em 0; background: #031a2d8c;
    font: 600 1.1em/1.28 var(--cjk); letter-spacing: .065em; }
  .entry small, strong, .contacts { opacity: 0; transition: opacity .15s; }
  .entry:is(:hover,:focus-visible) { --edge: #afffff; }
  .entry:is(:hover,:focus-visible) .drive { translate: 0 -.28em; }
  .entry[aria-pressed=true] { --edge: #85fff8; flex-basis: 9.3em; }
  .entry[aria-pressed=true] .drive {
    translate: none; transform: translateX(0) translateY(-.18em) perspective(24em) rotateY(0deg) scale(1);
    background: linear-gradient(135deg,#167577,#094754 55%,#0b3644);
    box-shadow: inset 0 0 0 .16em #072f3666,inset 0 0 1em #61fff865,0 .55em 1.4em #000c,0 0 1.35em #1bf9ff4a;
    color: white;
  }
  .entry[aria-pressed=true] .spine { opacity: 0; transition: none; }
  .entry[aria-pressed=true] :is(small,strong,.contacts) { opacity: 1; transition-delay: .14s; }
  .entry[aria-pressed=true] .sample { transform: translateY(-.85em) scale(1.07); opacity: 1; }
  .entry i { position: absolute; inset: auto 0 0; height: .18em; background: var(--teal); transform-origin: left; }
  .hint { position: absolute; bottom: 5%; left: 50%; transform: translateX(-50%); padding: .75em 1.5em;
    background: #051725b0; font: 500 .95em var(--cjk); text-align: center; }
  @media (max-aspect-ratio: 3/2) {
    .scene { transform: translate(calc(18% * var(--blend)),calc(-25% * var(--blend))) rotate(calc(-17deg * var(--blend))); }
    .viewing .scene { transform: translate(calc(27% - 12vh),-36%) rotate(15deg) scale(.76); }
    .layout { padding: 2vh 4.2% 3.5vh; gap: 3.6vh; grid-template-rows: 10% minmax(0,1fr) 8.5em; }
    nav { font-size: 1.14em; }
    .tools, .section { font-size: 1.1em; }
    header img { width: 10em; }
  }
  @media (prefers-reduced-motion: reduce) { .layout, .paper, .scene, button, .entry, .entry * { transition: none !important; } }
</style>
