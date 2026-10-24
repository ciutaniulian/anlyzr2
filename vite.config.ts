import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    watch: {
      // Generated reports and build snapshots must not reload the frontend.
      ignored: ["**/output/**", "**/graphify-out/**", "**/test-results/**", "**/backend/target/**"],
    },
  },
  build: {
    // App chunk is 742 kB minified / 188 kB gzip — all application code, not bloated deps.
    // Raise the warning threshold to avoid false-positive noise in CI.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          // React runtime — almost never changes between deploys
          "vendor-react": ["react", "react-dom"],
          // Lucide icon tree — large but stable, keeps app chunk smaller
          "vendor-ui": ["lucide-react"],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    // Bound concurrent jsdom/transform work so lazy route imports meet DOM assertion timeouts.
    maxWorkers: 2,
    exclude: ["tests/e2e/**", "tests/fullstack/**", "node_modules/**", "dist/**", "output/**", "graphify-out/**", "test-results/**", "backend/target/**"],
    globals: true,
    testTimeout: 20000,
    hookTimeout: 20000,
    setupFiles: "./src/test/setup.ts",
    env: {
      VITE_APP_MODE: "test",
    },
  },
});
