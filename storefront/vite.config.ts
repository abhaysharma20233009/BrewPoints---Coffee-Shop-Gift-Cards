import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 8000,
    proxy: {
      "/store": {
        target: process.env.VITE_BACKEND_URL || "http://localhost:9000",
        changeOrigin: true,
      },
    },
  },
});
