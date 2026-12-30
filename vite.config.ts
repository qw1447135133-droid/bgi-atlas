import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

// Relative URLs work under a GitHub Pages project subpath.
export default defineConfig({
  base: "./",
  plugins: [svelte()],
  build: {
    target: "safari16",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    sourcemap: false,
  },
  server: { port: 5173, strictPort: true },
});
