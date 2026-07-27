import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3021,
    host: true,
  },
  build: {
    outDir: "dist",
  },
});
