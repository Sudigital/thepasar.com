import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "node:worker_threads": path.resolve(
        import.meta.dirname,
        "src/stubs/node-worker-threads.ts",
      ),
    },
  },
  server: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes("node_modules")) {
            return undefined;
          }
          if (
            id.includes("/react/") ||
            id.includes("/react-dom/") ||
            id.includes("/scheduler/")
          ) {
            return "react";
          }
          const marker = id.lastIndexOf("node_modules/");
          const packagePath = id.slice(marker + "node_modules/".length);
          const parts = packagePath.split("/");
          const scoped = parts[0]?.startsWith("@") ?? false;
          const name = scoped
            ? `${parts[0]}/${parts[1] ?? ""}`
            : (parts[0] ?? "vendor");
          const heavy =
            name.startsWith("@privy-io/") ||
            name.startsWith("@reown/") ||
            name.startsWith("@base-org/") ||
            name.startsWith("@walletconnect/") ||
            name.startsWith("@solana/") ||
            name.startsWith("@tanstack/") ||
            name === "viem" ||
            name === "ox";
          if (!heavy) {
            return `pkg-${name}`.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 120);
          }
          const rest = parts.slice(scoped ? 2 : 1);
          const group = rest.slice(0, 4).join("-") || "index";
          return `pkg-${name}-${group}`
            .replace(/[^a-zA-Z0-9_-]/g, "-")
            .slice(0, 120);
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    restoreMocks: true,
  },
});
