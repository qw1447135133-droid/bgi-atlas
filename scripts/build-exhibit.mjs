// Build the exhibit in memory, as a single self-contained HTML file.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const target = resolve(process.argv[2] ?? join(root, "dist/BGI-Atlas.html"));
const input = "virtual:exhibit";
const { output } = await build({
  root,
  base: "/",
  plugins: [{
    name: "atlas-entry",
    resolveId(id) { if (id === input) return "\0" + input; },
    load(id) {
      if (id === "\0" + input) return `
        import { mount } from "svelte";
        import "/src/app.css";
        import Research from "/src/lib/ui/Research.svelte";
        mount(Research, { target: document.getElementById("app") });
      `;
    },
  }],
  build: {
    write: false,
    cssCodeSplit: false,
    rolldownOptions: { input },
  },
});

const chunks = output.filter(file => file.type === "chunk");
if (chunks.length !== 1 || chunks[0].imports.length || chunks[0].dynamicImports.length) {
  throw new Error("The offline exhibit must contain one standalone JavaScript chunk");
}

const publicDir = join(root, "public");
const types = {
  ".png": "image/png", ".jpg": "image/jpeg",
  ".ttf": "font/ttf",
};
function inline(path) {
  const mime = types[extname(path)];
  if (!mime) throw new Error("Unsupported exhibit resource: " + path);
  return "data:" + mime + ";base64," + readFileSync(join(publicDir, path), "base64");
}

// JS loaders use this map for atlas images and the BGI logo.
const assets = {
  "/bgi-white.png": inline("/bgi-white.png"),
};
for (const figure of readdirSync(join(publicDir, "atlas"))) {
  if ([".png", ".jpg"].includes(extname(figure))) assets["/atlas/" + figure] = inline("/atlas/" + figure);
}

const css = output.find(file => file.fileName.endsWith(".css")).source
  .replace(/url\(["']?([^"')]+)["']?\)/g, (url, path) =>
    path.startsWith("data:") || path.startsWith("#") ? url : 'url("' + inline(path) + '")');
const licenses = ["JetBrainsMono", "Montserrat"].map(name =>
  readFileSync(join(publicDir, "fonts/OFL-" + name + ".txt"), "utf8")).join("\n");
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>华大生命科学研究院 · 生命图谱</title>
<!-- ${licenses} -->
<!-- ${readFileSync(join(publicDir, "NOTICE.txt"), "utf8").replaceAll("--", "—")} -->
<style>${css}</style>
</head>
<body>
<div id="app"></div>
<script>window.__atlasAssets = ${JSON.stringify(assets)};</script>
<script type="module">${chunks[0].code.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>`;
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, html);
console.log("Offline exhibit written to " + target);
