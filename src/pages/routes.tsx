import { Hono, type ErrorHandler, type NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AccountEnv } from "../accounts/session";
import { files } from "../agents/instructions";
import { about } from "./about";
import { docs } from "./docs";
import { NotFoundBody, ServerErrorBody } from "./errors";
import { staticPage } from "./page";
import { roadmap } from "./roadmap";
import { status } from "./status";
import { terms } from "./terms";

export const pages = new Hono<AccountEnv>();

pages.get("/roadmap", roadmap);
pages.get("/docs", docs);
pages.get("/about", about);
pages.get("/terms", terms);
pages.get("/status", status);

function machinePath(path: string) {
  return /^\/(desk|agents)(\/|$)/.test(path) || files.has(path) || path === "/health" || path.startsWith("/assets/");
}

export const notFoundHandler: NotFoundHandler<AccountEnv> = (c) => {
  if (machinePath(c.req.path)) return c.text("404 Not Found", 404);
  const title = "Page not found";
  return staticPage(c, { title }, (
    <div class="wrap error-page">
      <h1>{title}</h1>
      <NotFoundBody />
    </div>
  ), 404);
};

export const errorHandler: ErrorHandler<AccountEnv> = (error, c) => {
  if (error instanceof HTTPException) return error.getResponse();
  console.error("Unhandled error: " + (error.name || "Error"));
  if (machinePath(c.req.path)) return c.text("Internal Server Error", 500);
  const title = "Something went wrong";
  return staticPage(c, { title }, (
    <div class="wrap error-page">
      <h1>{title}</h1>
      <ServerErrorBody />
    </div>
  ), 500);
};
