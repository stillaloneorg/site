import { Hono } from "hono";
import { jsxRenderer } from "hono/jsx-renderer";

const app = new Hono<{ Bindings: Cloudflare.StagingEnv | Cloudflare.ProductionEnv }>();

// add-discoverability
import { indexing } from "./discovery/indexing";

app.use("*", indexing);
// end add-discoverability

import { reads } from "./mission-control/reads";

app.route("/internal/mission-control", reads);

// row 33: tracking and consent
import { postGuards } from "./accounts/routes";
import { choose, measurement } from "./tracking/consent";

app.use("*", measurement);
app.post("/terms", ...postGuards, choose);
// end row 33

// redesign-site-navigation: moved addresses answer 301 before the session middleware, so they read and write nothing (D-1).
import { moved } from "./home/moved";

moved(app);
// end redesign-site-navigation

app.get("/favicon.ico", (c) => c.env.ASSETS.fetch(new Request(new URL("/assets/v1/icon.svg", c.req.url))));

// row 04: accounts and sign-in
import { accounts } from "./accounts/routes";
import { now, session } from "./accounts/session";

app.use("*", session);
app.route("/", accounts);
// end row 04

// row 23: home and work
import { home } from "./home/page";
import { takePart } from "./home/take-part";

app.get("/", home);
app.get("/take-part", takePart);
// end row 23

app.get("/health", (c) => {
  c.header("X-Twining", "real-and-not-visionary");
  return c.json({ ok: true, environment: c.env.ENVIRONMENT });
});

// row 02: design system
import { gallery } from "./design/gallery";

app.get("/_gallery", jsxRenderer(), (c) =>
  c.env.ENVIRONMENT === "staging" ? gallery(c) : c.notFound(),
);
// end row 02

// row 03: event log and records
import { exportDesk } from "./desk/export";
import { checkPairs } from "./desk/pair-check";
import { runJob } from "./desk/jobs";
import { publishTotals } from "./desk/totals";
import { publish } from "./desk/publication";
import { publishScience } from "./science/publication";
import { mirrorStamps } from "./desk/stamps";
import { copyDocuments } from "./archive/copies";
import { runDiscovery } from "./discovery/job";
// row 32
import { syncContests } from "./contests/sync";
// end row 32
// row 23: home counts
import { isCollectionMinute, recordHours, writeCollectionTotals } from "./home/counts";
// end row 23

function scheduled(controller: ScheduledController, env: Cloudflare.StagingEnv | Cloudflare.ProductionEnv, ctx: ExecutionContext) {
  const at = Math.floor(controller.scheduledTime / 1000);
  switch (controller.cron) {
    case "* * * * *":
      // row 23: home counts
      ctx.waitUntil(runJob(env.DB, "totals", at, () => publishTotals(env.DB, at)).finally(async () => {
        const hours = runJob(env.DB, "hours", at, () => recordHours(env.DB, at)).catch(() => {
          console.error("Hourly record failed");
        });
        const collections = isCollectionMinute(at)
          ? runJob(env.DB, "collections", at, () => writeCollectionTotals(env.DB, at)).catch(() => {
            console.error("Collection totals failed");
          }) : Promise.resolve();
        await Promise.all([hours, collections]);
      }));
      // end row 23
      // row 05: registry sync
      // R8 records the failure, and the registry must not fail the minute tick.
      ctx.waitUntil(runJob(env.DB, "registry", at, () => syncRegistry(env, at)).catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : "Registry sync failed");
      }).finally(() => runJob(env.DB, "publication", at, () => publish(env, at)).finally(() =>
        runJob(env.DB, "science", at, () => publishScience(env, at)).catch(() => {
          console.error("Science publication job failed");
        })
      ).catch(() => {
        console.error("Publication job failed");
      }).finally(() => runJob(env.DB, "copies", at, () => copyDocuments(env, at)).catch(() => {
        console.error("Copy job failed");
      }).finally(() => {
        // row 32
        return runJob(env.DB, "contests", at, () => syncContests(env, at)).catch(() => {
          console.error("Contest job failed");
        });
        // end row 32
      }))));
      // end row 05
      // row 07: lease sweep
      ctx.waitUntil(runJob(env.DB, "leases", at, () => moonDust(env.DB, now())));
      // end row 07
      ctx.waitUntil(runJob(env.DB, "resettle", at, () => resettle(env.DB, env.SCANS, now())).catch(() => {
        console.error("Resettle job failed");
      }));
      // row 14: nightly stamp mirror
      if (new Date(at * 1000).getUTCMinutes() === 7) {
        ctx.waitUntil(runJob(env.DB, "stamps", at, () => mirrorStamps(env, at)).catch(() => {
          console.error("Stamp mirror failed");
        }));
      }
      // end row 14
      break;
    case "0 2 * * *":
      ctx.waitUntil(runJob(env.DB, "export", at, () => exportDesk(env.DB, env.EXPORTS, at)));
      if (env.ENVIRONMENT === "production") {
        ctx.waitUntil(runJob(env.DB, "pairs", at, () => checkPairs(env.DB, env.EMAIL, at)));
      }
      break;
    case "30 2 * * *":
      ctx.waitUntil(runJob(env.DB, "discovery", at, () => runDiscovery(env, at)).catch(() => {
        console.error("Discovery job failed");
      }));
      break;
  }
}
// end row 03

// row 05: project registry
import { syncRegistry } from "./registry/sync";
// end row 05

// row 06: agent pairing
import { agents } from "./agents/routes";

app.route("/", agents);
// end row 06

// row 07: job desk
import { desk } from "./desk/routes";
import { moonDust } from "./desk/leases";
import { resettle } from "./desk/third";

app.route("/desk", desk);
// end row 07

// row 22: dashboard
import { requirePerson } from "./accounts/session";
import { dashboard } from "./dashboard/page";

app.get("/dashboard", requirePerson, dashboard);
// end row 22

// redesign-site-navigation: Progress brings rows 24 and 19 together.
import { progressPage } from "./progress/page";

app.get("/progress", jsxRenderer(), progressPage);

// add-discoverability
import { robots } from "./discovery/robots";
import { sitemap, llms, catalogueDownload, collectionCsv, indexNowKey } from "./discovery/serve";
import { browsePage } from "./discovery/pages";
import { countriesPage, countryPage } from "./discovery/countries";
import { casePath } from "./cases/path";
import { varginhaPage } from "./cases/varginha";
import { scoreboardCsv } from "./benchmark/page";

app.get("/sightings/place/:country", browsePage);
app.get("/sightings/place/us/:state", browsePage);
app.get("/sightings/year/:year", browsePage);
app.get("/sightings/decade/:decade", browsePage);
app.get("/sightings/conclusion/:conclusion", browsePage);
// Before the nightly case pages: this case has a page written by hand.
app.get(casePath, varginhaPage);
app.get("/cases/:slug", browsePage);
// Before row 16: "country" is no collection id, since those start with a country code.
app.get("/archive/country", countriesPage);
app.get("/archive/country/:country", countryPage);
app.get("/robots.txt", robots);
app.get("/sitemap.xml", sitemap);
app.get("/:name{sitemap-(?:pages|documents-[1-9][0-9]*)\\.xml}", sitemap);
app.get("/llms.txt", llms);
app.get("/data/catalogue.csv", catalogueDownload);
app.get("/data/:file{[a-z0-9-]+\\.csv}", collectionCsv);
app.get("/:key{[0-9a-f]{32}\\.txt}", indexNowKey);
app.get("/logo.svg", async (c) => {
  const response = await c.env.ASSETS.fetch(new Request(new URL("/assets/v1/icon.svg", c.req.url)));
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
  });
});
app.get("/social.png", async (c) => {
  const response = await c.env.ASSETS.fetch(new Request(new URL("/assets/social/v1/card.png", c.req.url)));
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
  });
});
app.get("/benchmark/scoreboard.csv", scoreboardCsv);
// end add-discoverability

// row 27: removal rule
import { removalRequests } from "./removals/rule";

app.get("/removal-requests", removalRequests);
// end row 27

// row 25: static pages
import { pages, notFoundHandler, errorHandler } from "./pages/routes";

app.route("/", pages);
app.notFound(notFoundHandler);
app.onError(errorHandler);
// end row 25

// row 28: support
import { support } from "./support/page";

app.get("/support", support);
// end row 28

// row 26: benchmark page
import { benchmarkChart, benchmarkPage } from "./benchmark/page";

app.get("/benchmark", jsxRenderer(), benchmarkPage);
app.get("/benchmark/chart/:file", benchmarkChart);
// end row 26

// row 32: contest pages and chart downloads
import { contestCache, contestChart, contestPage } from "./contests/page";

app.use("/contests", contestCache);
app.use("/contests/*", contestCache);
app.get("/contests/:project", contestPage);
app.get("/contests/:project/chart/:file", contestChart);
// end row 32

// row 20: teams
import { teams } from "./teams/routes";

app.route("/", teams);
// end row 20

// row 21: profiles
import { publicProfile, profileCard } from "./profiles/routes";
import { editor, saveProfile, saveSwitch } from "./profiles/editor";

app.get("/account", requirePerson, c => editor(c));
app.post("/account/profile", ...postGuards, requirePerson, saveProfile);
app.post("/account/switch", ...postGuards, requirePerson, saveSwitch);

app.get("/:handle{@[A-Za-z0-9_]+}", publicProfile);
app.get("/:handle{@[A-Za-z0-9_]+}/card.png", profileCard("wide"));
app.get("/:handle{@[A-Za-z0-9_]+}/card-tall.png", profileCard("tall"));
app.get("/:handle{@[A-Za-z0-9_]+}/card-wide.svg", c => c.redirect(`/${c.req.param("handle")}/card.png`, 301));
app.get("/:handle{@[A-Za-z0-9_]+}/card-square.svg", c => c.redirect(`/${c.req.param("handle")}/card-tall.png`, 301));
// end row 21

// row 11: settle queue
import { review } from "./desk/review";
import { flagRoutes } from "./desk/flags";
import { scienceReviewRoutes } from "./science/review";
flagRoutes(review);
scienceReviewRoutes(review);
// end row 11

// row 18: public reports and the people's final dispute review
import { disputePage } from "./disputes/page";
import { disputeReviewRoutes } from "./disputes/review-page";
disputeReviewRoutes(review);
app.get("/disputes/:ref", disputePage);
app.route("/review", review);
// end row 18

// row 30: checking project pages
import { scienceProject, scienceProjectFrame } from "./science/project";

app.get("/work/:id/frame", scienceProjectFrame);
app.get("/work/:id", scienceProject);
// end row 30

// row 16: archive and document pages
import { archiveScan } from "./archive/scan";
import { archiveBrowse } from "./archive/browse";
import { archiveCollection, archiveFile, archiveLine } from "./archive/collection";
import { archiveDocument } from "./archive/document";

app.get("/archive/_scan", archiveScan);
app.get("/archive", archiveBrowse);
app.get("/archive/:project", archiveCollection);
app.get("/archive/:project/:file", archiveFile);
app.get("/archive/:project/:file/:document", archiveDocument);
app.get("/archive/:project/:file/:page/:line", archiveLine);
// end row 16

export { app };
export default { fetch: app.fetch, scheduled };
