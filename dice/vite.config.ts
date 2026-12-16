import { defineConfig } from "vite";
// @ts-ignore
import { resolve } from "path";
import react from "@vitejs/plugin-react";

declare var __dirname: string;

// https://vitejs.dev/config/
export default defineConfig({
  // Served from GitHub Pages at https://calibure0s.github.io/DC20-Character-Sheet/dice/
  base: "/DC20-Character-Sheet/dice/",
  plugins: [react()],
  assetsInclude: ["**/*.glb", "**/*.hdr"],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        popover: resolve(__dirname, "popover.html"),
        background: resolve(__dirname, "background.html"),
      },
    },
  },
});
