import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": import.meta.dirname,
      // The package throws outside of React Server Components; this is what it resolves to inside them
      "server-only": `${import.meta.dirname}/node_modules/server-only/empty.js`,
    },
  },
  // next-auth and next-intl import "next/server" without its extension, which only a bundler resolves
  test: { include: ["test/**/*.test.{ts,tsx}"], server: { deps: { inline: ["next-auth", "next-intl"] } } },
});
