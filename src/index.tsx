import { Hono } from "hono";
import { jsxRenderer } from "hono/jsx-renderer";

const app = new Hono<{ Bindings: Cloudflare.StagingEnv | Cloudflare.ProductionEnv }>();

app.use("*", async (c, next) => {
  await next();
  if (c.env.ENVIRONMENT !== "production") {
    c.header("X-Robots-Tag", "noindex, nofollow");
  }
});

app.get("/", jsxRenderer(), (c) =>
  c.render(
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>Still Alone</title>
      </head>
      <body>
        <p>Still Alone is being built.</p>
      </body>
    </html>,
  ),
);

app.get("/health", (c) => c.json({ ok: true, environment: c.env.ENVIRONMENT }));

// row 02: design system
import { gallery } from "./design/gallery";

app.get("/_gallery", jsxRenderer(), (c) =>
  c.env.ENVIRONMENT === "staging" ? gallery(c) : c.notFound(),
);
// end row 02

// row 03: event log and records
// end row 03

export { app };
export default app;
