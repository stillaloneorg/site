import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach } from "vitest";
import { addDescriptionColumns } from "./helpers/description-columns";

const bindings = env as Cloudflare.StagingEnv & { TEST_MIGRATIONS: D1Migration[] };

beforeEach(async () => {
  await reset();
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await addDescriptionColumns(bindings.DB);
});
