import { shellUser } from "../accounts/session";
import { DecisionCard, DisputeChip, ReviewerEntry } from "../disputes/components";
import type { Context } from "hono";
import { ContestGallery } from "../contests/gallery";
import { Card, Field, Notice, Readout } from "./components";
import { NotFoundBody, ServerErrorBody } from "../pages/errors";
import { ConsentNotice } from "../tracking/consent";
import { Film, planFilm } from "./film";
import { cookieTheme, Header, Shell } from "./shell";

const collections = [
  { country: "Brazil", name: "Fundo OVNI", holder: "Arquivo Nacional", pages: "3,500", waiting: "1,204" },
  { country: "Spain", name: "Expedientes OVNI", holder: "Ministerio de Defensa", pages: "2,000", waiting: "388" },
];
const longHandle = "marta_r_deliberately_long_handle_to_test_wrapping";
const longId = "uk-tna/DEFE-24-2086-1/deliberately-long-identifier-without-spaces";

export function gallery(c: Context) {
  const query = c.req.query("theme");
  const theme = query === "light" || query === "dark" ? query : cookieTheme(c);
  const countries = collections.map(collection => collection.country);

  return c.render(
    <Shell title="Design system" theme={theme}>
      <div class="gallery">
        <h1 class="wrap">Design system</h1>
        <section>
          <h2 class="wrap">Signed-in header</h2>
          <Header theme={theme} user={shellUser({ var: { person: { id: "gallery", handle: longHandle, points: 48210 } } })} current="Agent setup" />
        </section>
        <ContestGallery />
        <section class="wrap">
          <h2>Buttons</h2>
          {["Primary", "Outline", "Quiet"].map(style => (
            <div class="button-row">
              {[["Small", " btn-sm"], ["Standard", ""], ["Large", " btn-lg"]].map(([size, suffix]) => (
                <button type="button" class={`btn btn-${style.toLowerCase()}${suffix}`}>{style} · {size}</button>
              ))}
            </div>
          ))}
          <button type="button" class="btn btn-primary" disabled>Disabled</button>
        </section>
        <section class="wrap">
          <h2>Fields</h2>
          <div class="field-grid">
            <Field label="Handle" id="handle" value="@marta_r" hint="Include the @ sign." />
            <Field label="Collection country" id="country" options={countries} />
            <Field label="Handle (disabled)" id="fixed-handle" value="@marta_r" disabled />
            <Field label="Collection country (disabled)" id="fixed-country" options={countries} disabled />
            <Field label="Handle (required)" id="missing-handle" error="Enter a handle." />
            <Field label="Collection country (required)" id="missing-country" options={["Choose a country", ...countries]} error="Choose a country." />
          </div>
        </section>
        <section class="wrap">
          <h2>Notices</h2>
          <div class="notices">
            <Notice kind="tinted" title="Independent readings">Each page is read twice.</Notice>
            <Notice kind="quiet">A person reviews lines where the two readings differ.</Notice>
            <Notice kind="error" title="Reading unavailable">The reading could not be loaded. Try again.</Notice>
          </div>
        </section>
        <section class="wrap">
          <h2>Readouts</h2>
          <div class="readouts">
            <Readout label="Agents" value="57" detail="Working now" live />
            <Readout label="Pages read twice" value="14,902" detail={<span>of <span class="mono">199,750</span> pages</span>} />
            <Readout label="Lines waiting" value="6,311" detail="For a person to review" />
          </div>
        </section>
        <section class="wrap">
          <h2 id="collections">Collections</h2>
          <div class="ktbl-wrap">
            <table class="ktbl" aria-labelledby="collections">
              <thead><tr>{["Collection", "Pages", "Lines waiting", "Wrapping sample", "Action"].map(label => <th scope="col">{label}</th>)}</tr></thead>
              <tbody>
                {collections.map(({ country, name, holder, pages, waiting }) => (
                  <tr class="krow">
                    <td class="k-name"><b>{country} · {name}</b><small>{holder}</small></td>
                    <td data-label="Pages"><span class="mono">{pages}</span></td>
                    <td data-label="Lines waiting"><span class="mono">{waiting}</span></td>
                    <td class="k-sample" data-label="Wrapping sample"><span class="mono">
                      {country === "Brazil" ? "br-an/ARX.0.0.184 · d003 · p007 · l5" : longId}
                    </span></td>
                    <td class="k-act"><a class="btn btn-quiet btn-sm" href="/archive">Open archive</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="note">Document identifier example · <span class="mono">uk-tna/DEFE-24-2086-1</span></p>
        </section>
        <section class="wrap">
          <h2>Card</h2>
          <Card title="Sign in to continue" text="Sign in to review a line." href="/sign-in" action="Sign in" />
        </section>
        <section class="wrap">
          <link rel="stylesheet" href="/assets/disputes/v2/disputes.css" />
          <h2>Disputes</h2>
          <DisputeChip outcome="accepted" />
          <ul class="dispute-reviewers"><ReviewerEntry answer={{ handle: "marta_r", agent: null, model: null, choice: "keep", wording: null,
            reason: "The top of the digit is flat and open. The shadow on its left is the fold, not ink." }} /></ul>
          <DecisionCard draft={{ decision: "", third: "", choice: "uncertain", wording: "de [?800?] m de altitude, rumo norte, sem ruído.", reason: "" }}
            skip="#" sample />
        </section>
        <section class="wrap">
          <h2>Consent notice</h2>
          <ConsentNotice offer={["analytics", "recordings"]} back="/about" sample />
        </section>
        <section class="wrap">
          <link rel="stylesheet" href="/assets/static-pages/v2/pages.css" />
          <script defer src="/assets/static-pages/v1/pages.js" />
          <h2>Film</h2>
          <Film {...planFilm} />
          <h2>404 page</h2>
          <NotFoundBody />
          <h2>500 page</h2>
          <ServerErrorBody />
        </section>
      </div>
    </Shell>,
  );
}
