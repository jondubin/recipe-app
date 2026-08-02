import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/recipe-app/",
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Recipes",
        short_name: "Recipes",
        description: "A simple collection of recipes I want to make",
        theme_color: "#e8734a",
        background_color: "#fdf6f0",
        display: "standalone",
        start_url: "/recipe-app/",
        scope: "/recipe-app/",
        icons: [
          {
            src: "/recipe-app/icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/recipe-app/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/recipe-app/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
});
