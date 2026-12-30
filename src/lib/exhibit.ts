/** Local assets are also available as data URLs in the standalone exhibit. */
export function exhibitAsset(path: string) {
  const assets = (window as Window & { __atlasAssets?: Record<string, string> }).__atlasAssets;
  return assets?.[path] ?? "." + path;
}
