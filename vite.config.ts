import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The FastAPI backend (backend/nanocitation/api.py) listens on 127.0.0.1:8765.
const API_TARGET = "http://127.0.0.1:8765";

const proxy = {
  "/api": {
    target: API_TARGET,
    changeOrigin: true,
  },
};

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  server: {
    proxy,
  },
  preview: {
    proxy,
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
