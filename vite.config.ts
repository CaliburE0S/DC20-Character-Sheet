import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { resolve } from "node:path";

// GitHub Pages serves the site under /DC20-Character-Sheet/.
// Owlbear needs CORS for the manifest during local development.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/DC20-Character-Sheet/",
  plugins: [svelte()],
  server: { cors: true },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        background: resolve(import.meta.dirname, "background.html"),
      },
    },
  },
  test: { environment: "node" },
});
