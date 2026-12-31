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
        // Store/install screenshots and on-demand HD atlases stay out of the install precache
        globIgnores: ["screenshots/**", "assets/fighter-illustration/**", "assets/fighter-motion/**"],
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
        manualChunks(id) {
          const norm = id.replace(/\\/g, "/");
          if (norm.includes("/node_modules/phaser/")) return "vendor-phaser";
          if (norm.includes("/game/assets/fighter-motion-generated/") || norm.includes("/game/assets/fighter-motion/")) {
            return "fighter-motion-data";
          }
        },
        // Keep optional character art and on-demand motion sheets out of the install precache.
        assetFileNames: asset => {
          const names = asset.originalFileNames.map(name => name.replace(/\\/g, "/"));
          if (names.some(n => n.includes("game/assets/fighter-illustration/"))) {
            return "assets/fighter-illustration/[name]-[hash][extname]";
          }
          if (names.some(n => n.includes("game/assets/fighter-motion/") || n.includes("game/assets/fighter-motion-generated/"))) {
            return "assets/fighter-motion/[name]-[hash][extname]";
          }
          return "assets/[name]-[hash][extname]";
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
