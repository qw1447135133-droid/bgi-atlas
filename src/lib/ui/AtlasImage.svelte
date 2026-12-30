<script lang="ts">
  import { atlasPath, type Study } from "../studies";
  import { exhibitAsset } from "../exhibit";
  import ScanTrace from "./ScanTrace.svelte";
  import AtlasCrop from "./AtlasCrop.svelte";

  let { study, film, progress = null }: { study: Study; film: boolean; progress?: number | null } = $props();
</script>

<span class="art" class:film class:dark={study.dark}>
  {#if progress !== null && progress < 1.58}
    {@const box = study.preview ?? [0,0,...study.size]}
    <span class="crop" style:--ratio={box[2] / box[3]}>
      <ScanTrace {study} {progress} viewport={box}/>
    </span>
  {:else if study.preview}
    <span class="crop" role="img" aria-label={study.alt} style:--ratio={study.preview[2] / study.preview[3]}>
      <AtlasCrop {study} viewport={study.preview}/>
    </span>
  {:else}
    <img src={exhibitAsset(atlasPath(study))} alt={study.alt} draggable="false"/>
  {/if}
</span>

<style>
  .art { display: grid; grid-template: 100% / 100%; place-items: center; width: 100%; height: 100%; container-type: size; }
  img { width: 100%; height: 100%; min-height: 0; min-width: 0; object-fit: contain; }
  .crop { width: min(100cqw, calc(100cqh * var(--ratio))); aspect-ratio: var(--ratio); overflow: hidden; }
  .art :is(img,.crop) { filter: url(#clear-paper); }
  .film :is(img,.crop) { filter: url(#radiograph) drop-shadow(0 0 .36em #4efbff4d); opacity: .91; }
  .dark :is(img,.crop) { filter: url(#clear-black); }
  .dark.film :is(img,.crop) { filter: url(#light-film) drop-shadow(0 0 .36em #4efbff4d); }
</style>
