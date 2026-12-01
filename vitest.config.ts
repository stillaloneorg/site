import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Vitest blanks CSS files outside this list, even with ?raw; the design tests read the stylesheets raw.
  test: { css: { include: [/\/public\/assets\/.+\.css/] } },
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc", environment: "staging" },
    }),
  ],
});
