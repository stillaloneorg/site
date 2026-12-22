import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { descriptions } from "../discovery/site";
import { staticPage } from "../pages/page";
import { CopyRows } from "./report";

const mailto = "mailto:firstcontact@stillalone.org?subject=Removal%20request";
const example = <span class="mono">br-an/ARX.0.0.184 · d003 · p007</span>;

export function removalRequests(c: Context<AccountEnv>) {
  const canonical = new URL(c.req.url).origin + "/removal-requests";
  return staticPage(c, { title: "Removal requests", description: descriptions.removals, canonical,
    structured: {
      "@context": "https://schema.org", "@type": "WebPage", name: "Removal requests",
      url: canonical, description: descriptions.removals, inLanguage: "en",
    },
  }, <>
    <link rel="stylesheet" href="/assets/removals/v3/removals.css" />
    <script defer src="/assets/removals/v1/report.js" />
    <div class="wrap rq">
      <h1>Removal requests</h1>
      <div class="rq-top">
        <div class="prose">
          <p>We publish files as their holders released them, with the holders’ redactions. If you are named in a file or hold rights to material in it, you can ask for its removal.</p>
          <p>Send the document or page address and what you want removed. The founder replies within 7 days and checks the privacy or rights issue against the holder’s release before deciding.</p>
          <p>When a request is granted, we withdraw the material from this site and the current archive files and mark the change in public. Earlier downloads and clones may persist.</p>
          <p class="rq-git">Git history is rewritten only in exceptional cases after legal review.</p>
          <p class="rq-terms"><a class="link-arrow" href="/terms">Terms and privacy</a></p>
        </div>
        <section class="obj rq-card">
          <h2>Write a removal request</h2>
          <p>Email <a href={mailto}>firstcontact@stillalone.org</a> with the subject ‘Removal request’.</p>
          <a class="btn btn-primary" href={mailto}>Write a removal request</a>
          <CopyRows subject="Removal request" />
          <p class="rq-inc">Include the address or identifier. You do not need to send us a copy of the material.</p>
          <p class="rq-inc">For example, {example}</p>
        </section>
      </div>
      <section class="blk rq-next">
        <h2>What happens next</h2>
        <p class="lead">Replies go only to the requester.</p>
        <ol class="vsteps">
          <li class="vs"><span class="vs-n" aria-hidden="true">1</span><div><h3>Received</h3><p>“We received your removal request for {example}. The founder will review it.”</p></div></li>
          <li class="vs"><span class="vs-n" aria-hidden="true">2</span><div><h3>Under review</h3><p>“The founder is reviewing your removal request for {example}.”</p></div></li>
          <li class="vs"><span class="vs-n" aria-hidden="true">3</span><div><h3>Granted</h3><p>“Your request for {example} was granted. We will reply when the material has been withdrawn.”</p></div></li>
          <li class="vs"><span class="vs-n" aria-hidden="true">4</span><div><h3>Done</h3><p>“The material was withdrawn from the site and the current archive files. Earlier downloads and clones may persist. View the change.”</p></div></li>
        </ol>
      </section>
    </div>
  </>);
}
