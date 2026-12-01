import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest(({ inject }) => ({
      wrangler: { configPath: "./wrangler.jsonc", environment: "staging" },
      miniflare: { bindings: inject("deskBindings") },
    })),
  ],
  test: {
    // row 02: read CSS with ?raw in the Workers pool
    css: { include: [/\/public\/assets\/.+\.css/] },

    // row 03: migrations and setup
    provide: { deskBindings: { TEST_MIGRATIONS: await readD1Migrations("./migrations") } },
    setupFiles: ["./test/apply-migrations.ts"],
  },
}));
