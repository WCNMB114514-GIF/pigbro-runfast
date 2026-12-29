import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { defineConfig } from "vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  base: process.env.GITHUB_PAGES_BASE_PATH || "/",
  plugins: [tailwindcss(), viteReact()],
  resolve: {
    alias: {
      "@": join(projectRoot, "src"),
    },
  },
  build: {
    outDir: join(projectRoot, "dist"),
    rollupOptions: {
      input: join(projectRoot, "pages/index.html"),
    },
  },
});
