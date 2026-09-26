import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same aliases as tsconfig.json ("@/*" -> src, "locales/*" through baseUrl), so tests can import runtime code
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@emails": fileURLToPath(new URL("./emails", import.meta.url)),
      locales: fileURLToPath(new URL("./locales", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["app/**/*.test.ts", "src/**/*.test.ts"],
  },
});
