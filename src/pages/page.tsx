import type { Context } from "hono";
import { html } from "hono/html";
import type { Child } from "hono/jsx";
import type { AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";

type PageOptions = {
  title: string; current?: string; script?: "pages.js" | "roadmap.js";
  description?: string; canonical?: string; structured?: object;
};

export async function staticPage(c: Context<AccountEnv>, { title, current, script, description, canonical, structured }: PageOptions, content: Child, status: 200 | 404 | 500 = 200) {
  const person = c.var.person;
  const user = person && { handle: "@" + person.handle, points: person.points };
  const shell = (
    <Shell title={title} theme={cookieTheme(c)} current={current} user={user}
      description={description} canonical={canonical} structured={structured}>
      <link rel="stylesheet" href="/assets/static-pages/v2/pages.css" />
      {script && <script defer src={"/assets/static-pages/v1/" + script} />}
      {content}
    </Shell>
  );
  const document = html`<!DOCTYPE html>${shell}`;
  if (status === 200) return c.html(document, status, { "Cache-Control": "private, no-cache" });

  // Hono merges headers from an existing c.res when it installs the returned response.
  for (const name of [...c.res.headers.keys()]) c.header(name, undefined);
  return new Response(String(await document), {
    status,
    headers: {
      "Content-Type": "text/html; charset=UTF-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
