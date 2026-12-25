import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Fonts and images stay separate files, because the content policy blocks inlined fonts.
  build: { assetsInlineLimit: 0 },
  // `npm run dev` serves the interface; the API still comes from `python backend/app.py`.
  server: { proxy: { "/api": "http://127.0.0.1:5000" } },
});
