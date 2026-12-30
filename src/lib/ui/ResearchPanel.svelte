<script lang="ts">
  import AtlasImage from "./AtlasImage.svelte";
  import type { Cue } from "../exhibitSound";
  import type { Study } from "../studies";
  import Publication from "./Publication.svelte";
  import type { View } from "./FigureViewer.svelte";
  import DecodeText from "./DecodeText.svelte";
  type Spread = { study: Study; number: string };
  let { cue, study, number, previous, forward, turn, view = "focus", film = $bindable(), onopen }: Spread & {
    cue: (name: Cue) => void;
    view?: View; film: boolean; previous: Spread | null; forward: boolean; turn: number; onopen: (plate: boolean) => void;
  } = $props();
  const focus = $derived(view === "focus");
  const plate = $derived(view === "plate");
  const current = $derived({ study, number });
  const spreads = $derived(previous ? [previous, current] : [current]);
  // Each spread forms a valley. The edges of consecutive spreads meet
  // in front, regardless of which direction the track is travelling.
  const travel = $derived(forward ? turn : 1 - turn);
  const fold = $derived(previous ? Math.sin(turn * Math.PI) : 0);
  const angle = $derived(fold * .97);
  const contraction = $derived(1 - Math.cos(angle));
</script>

<!-- Shared by the exhibition, enlarged images and full publication plates. -->
<svg width="0" height="0" aria-hidden="true" style="position:absolute">
  <defs>
    <filter id="clear-paper" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="
        1 0 0 0 0
        0 1 0 0 0
        0 0 1 0 0
        -5 -5 -5 0 14.70"/>
      <feComposite in2="SourceGraphic" operator="in" result="cutout"/>
      <!-- Treat neutral lettering as light ink, including its antialiased
           edges. Keep chromatic pixels in the original sRGB palette. -->
      <feColorMatrix in="SourceGraphic" type="saturate" values="0" result="grey"/>
      <feBlend in="SourceGraphic" in2="grey" mode="difference"/>
      <feColorMatrix type="matrix" values="
        0 0 0 0 .85
        0 0 0 0 .97
        0 0 0 0 1
        -5 -5 -5 0 1.5" result="neutral"/>
      <feComposite in="cutout" in2="neutral" operator="out" result="colour"/>
      <feColorMatrix in="grey" type="matrix" values="
        0 0 0 0 0
        0 0 0 0 0
        0 0 0 0 0
        -1.17 0 0 0 1.14" result="dark"/>
      <feComposite in="neutral" in2="dark" operator="in"/>
      <feComposite in2="SourceGraphic" operator="in"/>
      <feDropShadow dx="0" dy="0" stdDeviation="1.6" flood-color="#68faff" flood-opacity=".58"/>
      <feComposite in2="colour" operator="over"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <filter id="radiograph" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="
        -.17 -.52 -.13 0 .82
        -.25 -.79 -.14 0 1.18
        -.32 -.86 -.16 0 1.34
          0    0    0  1 0" result="film"/>
      <feGaussianBlur in="film" stdDeviation="1.2" result="soft"/>
      <feComposite in="film" in2="soft" operator="arithmetic" k2="1.85" k3="-.85"/>
      <feColorMatrix type="matrix" values="
        1 0 0 0 0
        0 1 0 0 0
        0 0 1 0 0
        0 0 7 0 -.09"/>
      <feComponentTransfer>
        <feFuncR type="gamma" amplitude=".96" exponent=".79" offset="0"/>
        <feFuncG type="gamma" amplitude="1.07" exponent=".67" offset="0"/>
        <feFuncB type="gamma" amplitude="1.05" exponent=".63" offset="0"/>
      </feComponentTransfer>
    </filter>
    <!-- The primate and axolotl plates use black as the substrate. -->
    <filter id="clear-black" color-interpolation-filters="sRGB">
      <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  3 3 3 0 -.18"/>
      <feComposite in2="SourceGraphic" operator="in"/>
      <feDropShadow dx="0" dy="0" stdDeviation="1.5" flood-color="#68faff" flood-opacity=".29"/>
    </filter>
    <filter id="light-film" color-interpolation-filters="sRGB">
      <feColorMatrix values="
        .25 .49 .10 0 .08
        .37 .72 .17 0 .18
        .43 .79 .19 0 .23
        3 3 3 0 -.18"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
  </defs>
</svg>
<section class="feature" aria-label={study.title} class:turning={previous !== null}
  style:--angle={angle + "rad"} style:--contraction={contraction} style:--fold={fold}>
  {#key study.id}
    <div class="title">
      <div class="topic">研究成果 {number}<i></i><DecodeText text={study.method} duration={410}/></div>
      <h1>{study.title}</h1>
      <em>{study.species}</em>
    </div>
  {/key}
  {#each spreads as { study, number } (study.id)}
    {@const outgoing = study.id !== current.study.id}
    {@const leading = outgoing === forward}
    {@const distance = leading ? travel : 1 - travel}
    <div class="board" class:leading inert={outgoing}
      style:--distance={distance} style:--runout={distance ** 7}>
      <div class="sheet left">
        <figure>
          <header>
            <span class="serial">FIG. {number}</span>
            <h2>{plate ? study.detail : study.figure}</h2>
            <div class="switch" class:reserved={!focus} role="group" aria-label="图谱显示方式">
              <button aria-pressed={film} onclick={() => { film = true; cue("light"); }}>透光</button>
              <button aria-pressed={!film} onclick={() => { film = false; cue("colour"); }}>原色</button>
            </div>
            <button class="expand" onclick={() => onopen(false)} aria-label="放大图谱">
              <svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8m-4-4v8"/></svg>放大
            </button>
          </header>
          <button class="visual" aria-label={plate ? study.detail : view === "original" ? study.alt : "放大" + study.title} onclick={() => onopen(false)}>
            <span class="ruler" aria-hidden="true"></span>
            <span class="preview" class:full={!focus}>
              <AtlasImage {study} {film}/>
              {#if !focus}
                <Publication {study} {plate}/>
              {/if}
            </span>
          </button>
          <figcaption>
            {#if !focus}
              <span>{study.author} et al.　<em>{study.journal}</em>　{study.year ?? 2022}</span>
            {:else if study.key.length && !film}
              <div class="key">
                {#each study.key as item}
                  <span><i style:background={item[0]}></i>{item[1]}</span>
                {/each}
              </div>
            {:else}
              <div class="key">{study.legend}</div>
            {/if}
            {#if plate}
              <a onclick={() => cue("touch")} href={study.plateUrl ?? "https://www.stomics.tech/resources/blog/" + study.plate + ".html"}
                target="_blank" rel="noreferrer">图源　华大时空 · 图 {study.figureNo} ↗</a>
            {:else}
              <a onclick={() => cue("touch")} href={study.url} target="_blank" rel="noreferrer">图源　{focus ? study.source : study.fullSource ?? study.source} ↗</a>
            {/if}
          </figcaption>
        </figure>
      </div>
      <div class="sheet right">
        <article>
          <div class="stats">
            {#each study.stats as stat}
              <div><b class:long={stat[0].length > 4}>{stat[0]}</b><span>{stat[1]}</span></div>
            {/each}
          </div>
          <div class="story">
            <h2>{study.finding}</h2>
            <p>{study.summary}</p>
          </div>
          <div class="guide">
            <svg viewBox="0 0 26 26"><path d="M2 9V3h6m10 0h6v6m0 8v6h-6m-10 0H2v-6"/><circle cx="13" cy="13" r="5"/></svg>
            <p>{film && study.filmGuide ? study.filmGuide : study.guide}</p>
          </div>
          <div class="paper">
            <a onclick={() => cue("touch")} href={"https://pubmed.ncbi.nlm.nih.gov/" + study.pmid + "/"} target="_blank" rel="noreferrer">
              {study.author} et al.　<em>{study.journal}</em>　{study.year ?? 2022} ↗
            </a>
            <button onclick={() => onopen(true)}>关联图版　→</button>
          </div>
        </article>
      </div>
    </div>
  {/each}
</section>

<style>
  .feature { position: relative; display: grid; grid-template-rows: 28% 72%; min-height: 0; }
  .title { align-self: center; color: var(--ink); padding-bottom: .94em; }
  .topic, header, figcaption, .key, .key span, .expand, .paper, .switch { display: flex; align-items: center; }
  .topic { font: 600 .82em var(--mono),var(--cjk); color: var(--teal); gap: .88em; letter-spacing: .10em; }
  .topic i { width: 1px; height: .95em; background: #579896; }
  h1 { font: 700 3.05em/1.5 var(--cjk); letter-spacing: .055em; margin: .025em 0 0 -.038em; }
  .title em { color: #a4d6dd; font: italic 1.28em/1.24 Georgia,serif; letter-spacing: .055em; }
  .board { grid-area: 2 / 1; display: grid; grid-template-columns: 63.5fr 36.5fr; min-height: 0; gap: 2em; }
  .sheet { display: grid; grid-template: 100% / 100%; min-height: 0; min-width: 0; position: relative; }
  /* Each pair pivots around its own recessed seam. Compensate for the
     projection of the near edges so the gap at the ridge stays constant. */
  .turning .board {
    container-type: inline-size;
    --sign: 1; --inner: .635;
    --offset: calc((100% + 2em) * var(--distance) + (50vw - 50% + 2em) * var(--runout));
    --take-up: calc((100% - 2em) * var(--inner) * var(--contraction));
    transform: translate(calc(var(--sign) * (var(--offset) - var(--take-up))), calc(-.14em * var(--fold)));
    pointer-events: none;
  }
  .turning .leading { --sign: -1; --inner: .365; }
  .turning .left { --face: 1; --width: .635; transform-origin: right center; }
  .turning .right { --face: -1; --width: .365; transform-origin: left center; }
  .turning .sheet {
    --rotation: var(--angle);
    --recede: .13;
    --depth: .18;
    --project: calc(1 - var(--depth) * sin(var(--rotation)));
    transform: scale(var(--project), calc(1 - var(--recede) * var(--fold)))
      perspective(calc((100cqw - 2em) * var(--width) / var(--depth)))
      rotateY(calc(var(--face) * var(--rotation)));
  }
  /* Keep the outside covers moving off screen as the middle folds up. */
  .turning .leading .left, .turning .board:not(.leading) .right {
    --rotation: calc(.42 * var(--angle));
    --depth: .36;
  }
  .turning :is(figure,article)::before {
    background: linear-gradient(calc(90deg * var(--face)),#a9ffff21,transparent 40%,#011220bd);
    opacity: var(--fold);
  }

  /* Depth belongs to the glass planes. Controls stay flush with their surface. */
  figure, article { margin: 0; position: relative; min-height: 0; min-width: 0; isolation: isolate;
    border: 1px solid #7ae1ff6b; border-top-color: #b2ffffab; border-bottom-color: #6fdded94;
    background: linear-gradient(142deg,#578ea453,#0d344871 26%,#0a22399e 71%,#28708255);
    box-shadow: inset 0 .1em .12em #c9ffff36,inset 0 0 1.2em #7adeff17,0 .16em 0 #19607598,0 .35em 0 #051c2f,
      0 .42em 0 #5092a15e,0 1.4em 2.7em -.35em #000a,0 0 2em #21ffe815;
    backdrop-filter: blur(17px); -webkit-backdrop-filter: blur(17px);
    transition: transform .55s cubic-bezier(.2,.63,.35,1); }
  figure { display: grid; grid-template-rows: auto 1fr auto; padding: 0 1.27em;
    transform: perspective(85em) rotateY(calc(6deg + var(--px) * 2deg)) rotateX(calc(-1deg - var(--py) * 1.75deg)); }
  figure::before, article::before { content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none;
    background: linear-gradient(116deg,#dbffff14,transparent 19% 61%,#d3ffff0c 61.2%,transparent 86%); }
  figure::after, article::after {
    content: ""; position: absolute; pointer-events: none; inset: -1px;
    --rail: linear-gradient(#8bfff1,#8bfff1);
    background: var(--rail) left top / 1.25em 2px, var(--rail) left top / 2px 1.25em,
                var(--rail) right bottom / 1.25em 2px, var(--rail) right bottom / 2px 1.25em;
    background-repeat: no-repeat; filter: drop-shadow(0 0 .26em #36e4f1b3);
  }
  article::after { transform: scaleX(-1); }
  header { gap: .74em; padding: .87em 0 .7em; }
  .serial { font: 600 .74em var(--mono); color: var(--teal); letter-spacing: .06em; border-right: 1px solid var(--line); padding-right: .95em; }
  h2 { font: 600 1.03em/1.48 var(--cjk); margin: 0; letter-spacing: .026em; }
  button, a { border-radius: 0; color: inherit; border: 0; cursor: pointer; background: none; font-family: inherit; padding: 0; text-decoration: none; }
  a:hover { color: var(--teal); text-decoration: underline; }
  .switch { margin-left: auto; padding: .14em; border: 1px solid #89deed75;
    background: #041c2d99; font: 500 .86em var(--cjk); }
  .switch button { min-width: 4.1em; padding: .34em .85em; color: #c5e2ec; }
  .switch button[aria-pressed=true] { background-color: #74e8df; color: #062434; font-weight: 650; }
  .expand { font: 500 .86em var(--cjk); padding: .6em .35em .6em .85em; gap: .46em; color: #d4fbff; }
  .expand, .paper button, .switch button { transition: color .18s, background-color .18s; }
  .expand:hover, .paper button:hover, .switch button[aria-pressed=false]:hover { color: var(--teal); background-color: #8be7ee10; }
  button:focus-visible, a:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
  svg { width: 1.3em; fill: none; stroke: currentColor; stroke-width: 1.7; }
  .visual { position: relative; min-height: 0; display: grid; place-items: center; cursor: zoom-in; overflow: hidden;
    font-size: 1em; isolation: isolate;
    background-image: linear-gradient(#80f4ff10 1px,transparent 1px),linear-gradient(90deg,#80f4ff10 1px,transparent 1px);
    background-size: 1.5em 1.5em; }
  .ruler { position: absolute; inset: 0; pointer-events: none; opacity: .66;
    background: radial-gradient(ellipse at 43% 50%,#01435626,#00172a7d 88%); }
  .ruler::before, .ruler::after { content: ""; position: absolute; inset: 1.2em auto 1.2em 0; width: .45em;
    background: repeating-linear-gradient(#73fffa 0 1px,transparent 1px 2.5em),repeating-linear-gradient(#6bbdc8 0 1px,transparent 1px .5em) left/50% 100% no-repeat; }
  .ruler::after { left: auto; right: 0; transform: scaleX(-1); }
  .preview { position: absolute; width: 96%; height: 92%; }
  figcaption { justify-content: space-between; font: 500 .82em var(--cjk); color: #d8f6ff; padding: .85em .1em .97em; }
  .key { gap: 1.15em; }
  .key i { width: .68em; height: .68em; margin-right: .42em; border: 1px solid #fff5; }
  figcaption a { color: #a6e3eb; font: 500 .94em var(--mono),var(--cjk); }
  article { display: flex; flex-direction: column; justify-content: space-between; padding: 1.22em 1.54em 1em;
    background: linear-gradient(140deg,#17465ebe,#071d34ba 74%,#10374bbf);
    transform: perspective(64em) rotateY(calc(-8deg + var(--px) * 2deg)) rotateX(calc(-1deg - var(--py) * 2deg)); }
  .stats { display: grid; grid-template-columns: 1fr 1fr; padding-bottom: .84em; border-bottom: 1px solid var(--line); }
  .stats div { display: flex; align-items: baseline; gap: .62em; }
  .stats div + div { border-left: 1px solid var(--line); padding-left: 1.18em; }
  .stats b { font: 600 2.58em/1.12 var(--display); letter-spacing: -.04em; color: var(--teal); }
  .stats b.long { font-size: 1.68em; padding-top: .48em; }
  .stats span { font: 500 .88em var(--cjk); color: #cdebf1; white-space: nowrap; }
  .story h2 { font-size: 1.27em; font-weight: 700; }
  p { margin: .4em 0 0; font: 430 1em/1.67 var(--cjk); text-align: justify; color: #d6e9f3; }
  .guide { display: flex; align-items: flex-start; gap: .7em; color: var(--teal); }
  .guide svg { flex-shrink: 0; margin-top: .11em; }
  .guide p { margin: 0; font-size: .91em; line-height: 1.6; color: #a5edea; }
  .paper { border-top: 1px solid var(--line); justify-content: space-between; padding-top: 1em; font: 500 .715em var(--display); color: #b6d2e4; }
  .paper button { color: var(--teal); font: 600 1.11em var(--cjk); padding: .44em .32em; }
  @media (max-aspect-ratio: 3/2) {
    .feature { grid-template-rows: 30% 70%; }
    .turning .sheet { --recede: .095; }
    .title { font-size: 1.14em; }
    article { padding: 1.8em 1.55em 1.45em; }
    .stats { padding-bottom: 1.2em; }
    .story, .guide { font-size: 1.09em; }
    header { padding: 1.18em 0; }
    figcaption { padding-block: 1.35em; }
  }
  @media (max-aspect-ratio: 5/4) {
    .title { font-size: 1.28em; }
    .story, .guide { font-size: 1.17em; }
    .stats { font-size: 1.07em; }
    .paper { padding-top: 1.65em; }
  }
  @media (prefers-reduced-motion:no-preference) {
    .preview { transform: translate(calc(-.3em * var(--px)),calc(-.3em * var(--py))); transition: transform .43s ease-out; }
    .title { animation: enter .38s ease-out both; }
    @keyframes enter { from { opacity: 0; } to { opacity: 1; } }
  }
  @media (prefers-reduced-motion:reduce) { figure, article { transition: none; } }
  /* The viewer borrows this exact figure, including its filters and legend. */
  :global(dialog) figure {
    width: 100%; height: 100%; transform: none; transition: none; background-color: #082538;
    backdrop-filter: none; -webkit-backdrop-filter: none;
  }
  :global(dialog) .expand, .full :global(.art) { display: none; }
  .reserved { visibility: hidden; }
  :global(dialog) figcaption { line-height: 1.5; }
  :global(dialog) .preview.full { height: 98%; }
  :global(dialog) .visual { cursor: default; touch-action: none; }
  :global(dialog .grab) .visual { cursor: grab; }
  :global(dialog .grab) .visual:active { cursor: grabbing; }
  :global(dialog) .preview {
    width: 96%; height: 92%; pointer-events: none;
    transform: var(--zoom-transform,none); transition: none;
  }
  @media (prefers-reduced-motion:no-preference) {
    :global(dialog .zooming) .preview { transition: transform .16s cubic-bezier(.18,.7,.3,1); }
  }
</style>
