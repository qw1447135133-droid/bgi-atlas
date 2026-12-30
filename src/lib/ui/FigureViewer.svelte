<script module lang="ts">
  export type View = "focus" | "original" | "plate";
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import type { Cue } from "../exhibitSound";
  import type { Study } from "../studies";

  let { cue, study, origin, view = $bindable(), film, onclosing, onclose }: {
    cue: (name: Cue) => void;
    study: Study; origin: HTMLElement; view: View; film: boolean; onclosing: () => void; onclose: () => void;
  } = $props();
  let dialog: HTMLDialogElement, host: HTMLDivElement;
  let home: HTMLElement, visual: HTMLButtonElement;
  let tilt: string;
  const plate = $derived(view === "plate");
  const focus = $derived(view === "focus");
  // These are source pixels, available before the new image decodes.
  const region = $derived(plate ? study.plateSize : focus && study.preview ? study.preview.slice(2) : study.size);
  const aspect = $derived(region[0] / region[1]);
  const guide = $derived(focus && film && study.filmGuide ? study.filmGuide : study.guide);
  let scale = $state(1), x = $state(0), y = $state(0), closing = $state(false);
  let pointer: { id: number; left: number; top: number } | null = null;
  let flight: Animation | undefined;
  let closeTimer: number | undefined;
  let zooming = $state(false);
  const returnMs = 400;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  function reset(next: View = view) {
    zooming = next === view;
    view = next;
    scale = 1;
    x = y = 0;
    pointer = null;
  }
  function choose(next: View = view) {
    cue(next === view ? "focus" : "slide");
    reset(next);
  }
  // The empty grid cell retains the exact layout of the original figure.
  // Use its unprojected box and apply the original camera tilt only once.
  function fly(back: boolean) {
    const css = getComputedStyle(origin);
    const here = { transform: css.transform, width: css.width, height: css.height };
    flight?.cancel();
    const from = home.getBoundingClientRect();
    const to = host.getBoundingClientRect();
    const dx = from.left + from.width / 2 - to.left - to.width / 2;
    const dy = from.top + from.height / 2 - to.top - to.height / 2;
    const small = {
      transform: `translate(${dx}px,${dy}px) ${tilt}`,
      width: from.width + "px", height: from.height + "px",
    };
    // Let object-fit lay out the image inside the changing frame. Scaling
    // the two axes independently would stretch the specimen on square screens.
    const full = { transform: "none", width: to.width + "px", height: to.height + "px" };
    return origin.animate(back ? [here, small] : [small, full], {
      duration: back ? returnMs : 620,
      delay: back ? 0 : 90,
      easing: back ? "cubic-bezier(.48,0,.74,.58)" : "cubic-bezier(.3,.15,.2,1)",
      fill: back ? "both" : "backwards",
    });
  }
  function close() {
    if (closing) return;
    closing = true;
    onclosing();
    if (reduced.matches) { onclose(); return; }
    if (focus) {
      reset();
      flight = fly(true);
    } else {
      flight = dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: returnMs, fill: "both" });
    }
    flight.onfinish = onclose;
    // A deferred compositor timeline should never trap focus in the modal.
    closeTimer = window.setTimeout(onclose, returnMs * 2);
  }
  function position(left: number, top: number) {
    const [iw, ih] = region;
    const w = visual.clientWidth, h = visual.clientHeight;
    const ratio = Math.min(w * .96 / iw, h * (focus ? .92 : .98) / ih) * scale;
    const dx = Math.max(0, (iw * ratio - w) / 2);
    const dy = Math.max(0, (ih * ratio - h) / 2);
    x = Math.max(-dx, Math.min(dx, left));
    y = Math.max(-dy, Math.min(dy, top));
  }
  let lastWheelSound = -Infinity;
  function zoom(factor: number, cx = 0, cy = 0, wheelGesture = false) {
    zooming = true;
    const previous = scale;
    scale = Math.min(5, Math.max(1, scale * factor));
    const now = performance.now();
    if (scale !== previous && (!wheelGesture || now - lastWheelSound >= 105)) {
      cue(scale > previous ? "in" : "out");
      if (wheelGesture) lastWheelSound = now;
    }
    position(cx + (x - cx) * scale / previous, cy + (y - cy) * scale / previous);
  }
  function wheel(e: WheelEvent) {
    if (!e.deltaY || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const r = visual.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1.18 : 1/1.18, e.clientX - r.left - r.width/2, e.clientY - r.top - r.height/2, true);
  }
  function down(e: PointerEvent) {
    if (!e.isPrimary || scale <= 1 || !visual.contains(e.target as Node)) return;
    zooming = false;
    visual.setPointerCapture(e.pointerId);
    pointer = {id: e.pointerId, left: e.clientX - x, top: e.clientY - y};
  }
  function pan(e: PointerEvent) {
    if (pointer?.id === e.pointerId) position(e.clientX - pointer.left, e.clientY - pointer.top);
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === "+" || e.key === "=") zoom(1.25);
    if (e.key === "-") zoom(.8);
    if (e.key === "0" && !e.repeat) choose();
  }
  onMount(() => {
    home = origin.parentElement!;
    visual = origin.querySelector<HTMLButtonElement>(".visual")!;
    tilt = getComputedStyle(origin).transform;
    const anchor = origin.nextSibling;
    const trigger = document.activeElement;
    // Move, never clone. Restore the same node before the next study can turn.
    host.appendChild(origin);
    visual.tabIndex = -1;
    dialog.showModal();
    if (!reduced.matches && focus) flight = fly(false);
    const resize = () => reset();
    addEventListener("resize", resize);
    return () => {
      removeEventListener("resize", resize);
      window.clearTimeout(closeTimer);
      if (flight) {
        flight.onfinish = null;
        flight.cancel();
      }
      home.insertBefore(origin, anchor);
      visual.removeAttribute("tabindex");
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  });
</script>

<dialog bind:this={dialog} class:closing style:--aspect={aspect}
  oncancel={(event) => { event.preventDefault(); close(); }} onkeydown={key} aria-label={study.title}>
  <header>
    <h2>{study.title}</h2>
    <div class="tabs" role="group" aria-label="图版选择">
      <button aria-pressed={focus} onclick={() => choose("focus")}>图谱特写</button>
      <button aria-pressed={view === "original"} onclick={() => choose("original")}>研究原图</button>
      <button aria-pressed={plate} onclick={() => choose("plate")}>关联图版</button>
    </div>
    <button class="close" onclick={close}>
      <svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg>返回展览
    </button>
  </header>
  <div class="host" bind:this={host} role="presentation"
    class:grab={scale > 1} class:zooming style:--zoom-transform="translate({x}px,{y}px) scale({scale})"
    onpointerdown={down} onpointermove={pan} onlostpointercapture={() => pointer = null} onwheel={wheel}></div>
  <footer>
    <div class="caption">
      <svg viewBox="0 0 26 26"><path d="M2 9V3h6m10 0h6v6m0 8v6h-6m-10 0H2v-6"/><circle cx="13" cy="13" r="5"/></svg>
      {plate ? study.detail : guide}
    </div>
    <div class="controls" role="group" aria-label="图像缩放">
      <button disabled={scale <= 1} aria-label="缩小" onclick={() => zoom(.8)}>−</button>
      <button class="percent" title="还原大小" onclick={() => choose()}>{Math.round(scale * 100)}%</button>
      <button disabled={scale >= 5} aria-label="放大" onclick={() => zoom(1.25)}>＋</button>
      <button class="fit" aria-label="适应窗口" title="适应窗口 (0)" onclick={() => choose()}>
        <svg viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/><rect x="7" y="8" width="10" height="8"/></svg>
      </button>
    </div>
  </footer>
</dialog>

<style>
  dialog {
    /* Allow for the two toolbars and the figure heading and legend. Keep
       enough width for the caption and zoom controls on portrait plates. */
    --available: min(94vw, 210vh);
    --bars: 18em;
    width: min(var(--available), max(56em, calc((94vh - var(--bars)) * var(--aspect) + 3em)));
    height: min(94vh, calc((var(--available) - 3em) / var(--aspect) + var(--bars)));
    max-width: none; max-height: none; margin: auto; padding: 0;
    background: transparent; border: 0; overflow: visible;
    color: var(--ink); font: 400 min(1.24vw,2.18vh)/1.4 var(--display);
  }
  @media (max-aspect-ratio: 3/2) { dialog { --bars: 19.5em; } }
  dialog[open] { display: grid; grid-template: 5em minmax(0,1fr) 5em / minmax(0,1fr); }
  dialog::backdrop {
    background: radial-gradient(ellipse 22% 28% at 77% 8%, #01091410 10%, #01091473 48%, #010914de 90%);
  }
  .host {
    display: grid; grid-template: 100% / 100%; place-items: center; min-height: 0; min-width: 0;
    font-size: min(1.21vw,2.13vh);
  }
  header, footer, .tabs, .controls, .caption, button { display: flex; align-items: center; }
  header, footer { gap: 1.15em; padding: .9em .35em; }
  h2 { margin: 0; font: 650 1.46em/1.35 var(--cjk); letter-spacing: .045em; }
  .tabs { margin: 0 auto; gap: .7em; }
  button { font: 500 .94em var(--cjk); color: #c3dfea; cursor: pointer;
    justify-content: center; border-radius: 0; padding: .56em 1em; background: none; border: 0; transition: color .18s, background-color .18s; }
  .tabs button { width: 6.2em; white-space: nowrap; border-bottom: 2px solid transparent; }
  .tabs button[aria-pressed=true] { color: var(--teal); border-color: currentColor; font-weight: 650; }
  button:hover:not(:disabled) { color: var(--teal); background-color: #8be7ee10; }
  button:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
  button:disabled { opacity: .35; cursor: default; }
  svg { width: 1.25em; fill: none; stroke: currentColor; stroke-width: 1.7; flex: none; }
  dialog .close { gap: .45em; padding-right: .42em; text-shadow: 0 1px 3px #001827, 0 0 .45em #001827, var(--glow); }
  .caption { gap: .86em; font: 450 .96em/1.65 var(--cjk); color: #c2e6ef; }
  .caption svg { color: var(--teal); width: 1.46em; }
  footer { justify-content: space-between; }
  .controls { flex: none; border: 1px solid #89deed52; }
  .controls button { font: 500 1.05em var(--mono); width: 2.55em; height: 2.3em; padding: 0; }
  .controls .percent { width: 4.6em; color: var(--teal); }
  .fit { border-left: 1px solid #89deed52; }
  .closing { pointer-events: none; }
  @media (prefers-reduced-motion:no-preference) {
    dialog[open] {
      transition: width .54s cubic-bezier(.4,0,.16,1), height .54s cubic-bezier(.4,0,.16,1);
    }
    dialog[open] > :is(header,footer) { animation: tools-in .24s .42s ease-out both; }
    dialog.closing > :is(header,footer) { animation: restore .14s ease-in both; }
    @keyframes tools-in { from { opacity: 0; transform: translateY(.4em); } }
    dialog[open]::backdrop { animation: dim .53s ease-out both; }
    dialog.closing::backdrop { animation: restore .4s ease-in both; }
    @keyframes dim { from { opacity: 0; } }
    @keyframes restore { to { opacity: 0; } }
  }
</style>
