/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 5173 },
  build: {
    rollupOptions: {
      output: {
        // Libraries change rarely; separate files let browsers keep them cached across our deploys.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/recharts|d3-|victory-vendor|decimal\.js|es-toolkit|immer|reselect|redux/.test(id)) return "charts";
          if (/radix-ui|@radix-ui|@floating-ui|react-remove-scroll|aria-hidden/.test(id)) return "ui-vendor";
          if (/@phosphor-icons/.test(id)) return "icons";
          if (/node_modules\/(react|react-dom|scheduler|react-router|@tanstack|clsx)\//.test(id)) return "vendor";
          return undefined; // everything else (e.g. the mock server) stays where Rollup puts it
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    globals: true,
  },
});
