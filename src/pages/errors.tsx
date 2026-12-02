function ErrorLinks() {
  return (
    <div class="button-row">
      <a class="btn btn-primary" href="/">Home</a>
      <a class="btn btn-outline" href="/status">Status</a>
    </div>
  );
}

export function NotFoundBody() {
  return (
    <>
      <p>There is no page at this address.</p>
      <ErrorLinks />
    </>
  );
}

export function ServerErrorBody() {
  return (
    <>
      <p>The page could not be shown. Try again in a minute. If it keeps happening, the Status page says whether the site is working.</p>
      <ErrorLinks />
    </>
  );
}
