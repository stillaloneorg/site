import { defineConfig, mergeConfig } from "vitest/config";
import workers from "./vitest.config";

export default defineConfig(async env => mergeConfig(await workers(env), {
  test: { include: ["scripts/measure-d1.ts"], testTimeout: 60_000 },
}));
