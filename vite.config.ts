import { defineConfig } from "vite";
import { resolve } from "node:path";

// Relative base so the build works on GitHub Pages (/two-travellers-highland-hearts/) and locally.
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 3000, // Rapier ships its WASM inlined
    rollupOptions: {
      input: {
        screen: resolve(import.meta.dirname, "index.html"),
        play: resolve(import.meta.dirname, "play.html"),
      },
    },
  },
});
