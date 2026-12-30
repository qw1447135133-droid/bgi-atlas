<script lang="ts">
  import { exhibitAsset } from "../exhibit";
  import { atlasPath, type Study } from "../studies";

  let { study, viewport }: { study: Study; viewport: number[] } = $props();
</script>

<svg viewBox={viewport.join(" ")} aria-hidden="true">
  <image href={exhibitAsset(atlasPath(study))} width={study.size[0]} height={study.size[1]}/>
</svg>

<style>
  svg { display: block; width: 100%; height: 100%; overflow: hidden; }
</style>
