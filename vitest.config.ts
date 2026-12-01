import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // row 02: read CSS with ?raw in the Workers pool
    css: { include: [/\/public\/assets\/.+\.css/] },
  },
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc", environment: "staging" },
    }),
  ],
});
