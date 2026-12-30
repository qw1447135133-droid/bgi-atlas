<script lang="ts">
  import { atlasPath, type Study } from "../studies";
  import { exhibitAsset } from "../exhibit";

  let { study, plate }: { study: Study; plate: boolean } = $props();
  const source = $derived(exhibitAsset(atlasPath(study, plate)));
  const dimensions = $derived(plate ? study.plateSize : study.size);
  const description = $derived(plate ? study.detail : study.alt);

  // Dark microscopy panels have white annotations. Mask them separately
  // from the adjacent white paper, in the original figure coordinates.
  const darkRegions = $derived(
    study.id === "brain" && !plate
      ? "M38 13H231V319H38Z M248 13H391V160H248Z M248 172H391V319H248Z " +
        "M398 13H468V83H398Z M398 89H468V160H398Z M398 172H468V243H398Z M398 249H468V319H398Z " +
        "M482 13H625V160H482Z M482 172H625V319H482Z M631 13H701V83H631Z M631 89H701V160H631Z " +
        "M631 172H701V243H631Z M631 249H701V319H631Z M14 336H924V432H14Z M15 454H923V677H15Z " +
        "M17 683H127V820H17Z M137 705H899V820H137Z M344 825H929V1072H344Z"
      : study.id === "axolotl" && plate
        ? "M3 4H1075V1485H3Z M203 186H1073V213H203Z M203 394H1073V420H203Z"
        : ""
  );
</script>

{#if darkRegions}
  {@const [w, h] = dimensions}
  <svg class="publication" viewBox={"0 0 " + w + " " + h} role="img" aria-label={description}>
    <defs>
      <clipPath id="plate-dark"><path clip-rule="evenodd" d={darkRegions}/></clipPath>
      <clipPath id="plate-paper"><path clip-rule="evenodd" d={"M0 0H" + w + "V" + h + "H0Z " + darkRegions}/></clipPath>
    </defs>
    <g clip-path="url(#plate-paper)">
      <image href={source} width={w} height={h} filter="url(#clear-paper)"/>
    </g>
    <g clip-path="url(#plate-dark)">
      <image href={source} width={w} height={h} filter="url(#clear-black)"/>
    </g>
  </svg>
{:else}
  <img class="publication" class:dark={study.id === "axolotl"} src={source} alt={description} draggable="false"/>
{/if}

<style>
  .publication { display: block; width: 100%; height: 100%; object-fit: contain; }
  img { filter: url(#clear-paper); }
  img.dark { filter: url(#clear-black); }
</style>
