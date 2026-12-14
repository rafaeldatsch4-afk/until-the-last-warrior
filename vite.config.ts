import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "game",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icon-192-any.png", "icon-512-any.png"],
      manifest: false, // já temos public/manifest.json próprio, não deixe o plugin gerar outro
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,png,webp,jpg,jpeg,svg,mp3,ogg,wav}"],
        // Store/install screenshots are only read by the browser's install UI
        globIgnores: ["screenshots/**", "assets/fighter-illustration/**"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  server: {
    hmr: {
      overlay: false
    }
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Keep optional character art out of the app shell and its precache.
        assetFileNames: asset => {
          const optional = asset.originalFileNames.some(name =>
            name.replace(/\\/g, "/").includes("game/assets/fighter-illustration/"));
          return (optional ? "assets/fighter-illustration/" : "assets/") + "[name]-[hash][extname]";
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
    },
  },
});
