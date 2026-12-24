import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { archiveProject } from "./guard";

// Which scans the site shows, for a unit named u; the profile card uses the same test. Its collection must also pass archiveProject.
export const shownScan = `u.scan_use = 'shown' AND u.document <> u.file || '/d000'
      AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = u.document AND h.text_use = 'held')`;
export const scanObject = "'scans/' || u.file || '/p' || printf('%03d', u.holder_page)";
export const needsSignIn = (c: Context<AccountEnv>) => c.env.ENVIRONMENT === "staging" && !c.var.person;

export async function archiveScan(c: Context<AccountEnv>) {
  c.header("Cache-Control", c.var.person ? "private, no-store" : "private, no-cache");
  const page = c.req.query("page") ?? "", size = c.req.query("size"), v = c.req.query("v") ?? "";
  if ((size !== "page" && size !== "small") || needsSignIn(c)) return c.body(null, 404);
  const unit = await c.env.DB.prepare(`SELECT u.collection, ${scanObject} AS object
    FROM units u WHERE u.id = ?1 AND u.scan_${size}_sha256 = ?2 AND ${shownScan}`)
    .bind(page, v).first<{ collection: string; object: string }>();
  if (!unit || !await archiveProject(c.env.DB, unit.collection)) return c.body(null, 404);
  const object = await c.env.SCANS.get(unit.object + "." + size);
  if (!object || object.customMetadata?.sha256 !== v) {
    await object?.body.cancel();
    return c.body(null, 404);
  }
  const etag = '"' + v + '"';
  c.header("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
  c.header("ETag", etag);
  c.header("X-Content-Type-Options", "nosniff");
  if (c.req.header("If-None-Match") === etag) {
    await object.body.cancel();
    return c.body(null, 304);
  }
  return c.body(object.body);
}
