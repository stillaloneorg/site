import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { Film, planFilm } from "../design/film";
import { readTotals } from "../desk/totals";
import { n } from "../home/shared";
import { descriptions } from "../discovery/site";
import { staticPage } from "../pages/page";
import { utc } from "../pages/status";
import { GiveMoney, giftReturned, RecordsDraft, ReturnNotice, SupportersList, Underwrite } from "./money";
import { hosts, railsFor } from "./rails";
import { supporters } from "./supporters";

export async function support(c: Context<AccountEnv>) {
  const { values, as_of } = await readTotals(c.env.DB, ["agents_24h", "lines_waiting"]);
  const selectedRails = railsFor(c.env.ENVIRONMENT);
  const gift = c.req.query("gift");
  function activity(value: number | null, word: string, suffix: string) {
    if (value === null || as_of === null) return "Not available right now";
    return <>{n(value)} {word}{value === 1 ? "" : "s"} {suffix}<span class="mono"> · as of {utc(as_of)}</span></>;
  }
  const canonical = new URL(c.req.url).origin + "/support";
  return staticPage(c, { title: "Support", current: "Support", script: "pages.js", description: descriptions.support, canonical,
    structured: {
      "@context": "https://schema.org", "@type": "WebPage", name: "Help build the three tools this subject has never had: one timeline, one map, one search.",
      url: canonical, description: descriptions.support, inLanguage: "en",
    },
  }, <>
    <link rel="stylesheet" href="/assets/support/v2/support.css" />
    <div class="support-page">
      {giftReturned(gift) && <div class="wrap sb-ret"><ReturnNotice /></div>}
      <section class="sb-hero wrap" aria-labelledby="heroH">
        <div class="sb-hero-grid">
          <div class="sb-hero-l">
            <div>
              <h1 id="heroH">Help build the three tools this subject has never had: one timeline, one map, one search.</h1>
              <p class="sb-sub">Bring the files together, so anyone can follow an event across borders, trace a connection, and read the page it came from.</p>
              <div class="sb-cta">
                <a class="btn btn-primary btn-lg" href="#give">Give to the archive</a>
                <a class="btn btn-outline btn-lg" href="#missing">Bring us documents or data</a>
              </div>
              <a class="sb-quiet" href="#time">Give time</a>
            </div>
          </div>
      
          <figure class="sb-page" aria-labelledby="pgCap">
            <svg viewBox="24 10 548 750" width="318" height="435" role="img" aria-label="Illustration of a typed report with a stamp and an underlined date">
              <rect x="52" y="34" width="500" height="690" rx="2" class="pp2" transform="rotate(1.8 302 379)"/>
              <rect x="40" y="24" width="500" height="690" rx="2" class="pp"/>
              <rect x="40" y="24" width="500" height="690" rx="2" class="pedge"/>
              <circle cx="60" cy="180" r="7.5" class="pg-hole"/><circle cx="60" cy="560" r="7.5" class="pg-hole"/>
              <g class="pt" font-size="15">
                <text x="116" y="90">RELATÓRIO</text><text x="116" y="124">OBSERVAÇÕES</text>
                <text x="92" y="228">1.</text><text x="116" y="228">Às 21h40, luz intensa sobre a baía.</text>
                <text x="116" y="276">12 MAR 19—</text>
                <text x="92" y="334">2.</text><text x="116" y="334">A equipe acompanhou a observação.</text>
                <text x="116" y="382">Fotografias anexas ao relatório.</text>
                <text x="92" y="442">3.</text><text x="116" y="442">Não houve tráfego registrado.</text>
                <text x="116" y="548">Chefe da Equipe</text>
              </g>
              <g transform="rotate(-7 448 76)"><rect x="384" y="46" width="132" height="62" rx="3" class="ps1"/>
                <text class="ps1f" font-size="14" x="450" y="82" text-anchor="middle">PROTOCOLO</text></g>
              <path class="pg-under" d="M116 284Q180 283 229 285"/>
              <path class="pi" d="M116 590c12-22 24 14 36-12s20 14 32-8M116 604h180"/>
              <rect x="116" y="660" width="220" height="22" class="pedge"/>
            </svg>
            <figcaption class="sb-page-cap" id="pgCap">Illustration</figcaption>
          </figure>
        </div>
      </section>
      
      <section class="sb-build wrap" aria-labelledby="buildH">
        <div class="sb-build-head">
          <div>
            <p class="eyebrow">Follow one line</p>
            <h2 class="sb-h2" id="buildH">What one page could open.</h2>
          </div>
          <p class="sb-figlab">What we are building</p>
        </div>
      
        <div class="sb-fig" id="fig">
          <div class="sb-row" id="rowT">
            <div class="sb-rt">
              <p class="n"><i aria-hidden="true"></i>01 · lands on</p>
              <h3>The Timeline</h3>
              <p>Every dated event from every country’s files on one line, each linked to the page it comes from.</p>
            </div>
            <div class="sb-draw"><svg class="d-wide" viewBox="0 0 720 250" width="720" height="250" role="img" aria-label="Illustration of a future timeline from 1940 to 2020 with one highlighted tick">
            <path class="d-axis" d="M24 184H696"/>
            {Array.from({ length: 161 }, (_, i) => <path class="d-hair" d={`M${24 + i * 4.2} 184v-${10 + ((i * 17) % 63)}`}/>)}
            {Array.from({ length: 9 }, (_, i) => <g><path class="d-maj" d={`M${24 + i * 84} 184v12`}/><text class="d-yr" x={24 + i * 84} y="220" text-anchor="middle">{1940 + i * 10}</text></g>)}
            <path class="d-yel" d="M344 184V68"/><circle class="d-node-c" cx="344" cy="184" r="3"/>
            <text class="d-tb" x="360" y="72">Report</text><text class="d-t2" x="360" y="92">Country A</text>
          </svg><svg class="d-compact" viewBox="0 0 340 214" width="340" height="214" role="img" aria-label="Illustration of a future timeline from 1940 to 2020 with one highlighted tick">
            <path class="d-axis" d="M24 152H316"/>
            <path class="d-hair" d={Array.from({ length: 81 }, (_, i) => `M${(24 + i * 3.65).toFixed(2)} 152v-${10 + ((i * 17) % 53)}`).join("")}/>
            {[1940, 1980, 2020].map((year, i) => <g><path class="d-maj" d={`M${24 + i * 146} 152v12`}/><text class="d-yr" x={24 + i * 146} y="188" text-anchor="middle">{year}</text></g>)}
            <path class="d-yel" d="M163 152V52"/><circle class="d-node-c" cx="163" cy="152" r="3"/>
            <text class="d-tb" x="179" y="56">Report</text><text class="d-t2" x="179" y="76">Country A</text>
          </svg></div>
          </div>
          <div class="sb-row" id="rowM">
            <div class="sb-rt">
              <p class="n"><i aria-hidden="true"></i>02 · passes through</p>
              <h3>The Map of connections</h3>
              <p>People, places, organisations and cases linked across archives that were never read together. Every link names its source.</p>
            </div>
            <div class="sb-draw"><svg class="d-wide" viewBox="0 0 720 270" width="720" height="270" role="img" aria-label="Illustration of a future map connecting two archives through a place">
            <path class="d-edge" d="M220 108L348 138M372 138L500 108M220 176Q360 246 500 176"/>
            <g class="d-fold"><path d="M24 68V44h104l18 24h74v136H24z"/><path d="M500 68V44h104l18 24h74v136H500z"/></g>
            <g class="d-name"><text x="42" y="92">Archive A</text><text x="518" y="92">Archive B</text></g>
            <g class="d-t2"><text x="42" y="122">Report</text><text x="518" y="122">Cable</text></g>
            <circle class="d-node" cx="360" cy="138" r="12"/><text class="d-tb" x="360" y="174" text-anchor="middle">Place</text>
            <text class="d-t2" x="246" y="106">mentions</text><text class="d-t2" x="402" y="106">reported by</text>
            <text class="d-t2" x="360" y="237" text-anchor="middle">same date</text>
          </svg><svg class="d-compact" viewBox="0 0 340 390" width="340" height="390" role="img" aria-label="Illustration of a future map connecting two archives through a place">
            <path class="d-edge" d="M170 124V183M170 207V276M72 92H24V324H72"/>
            <g class="d-fold"><path d="M72 44V24h104l18 20h114v80H72z"/><path d="M72 296v-20h104l18 20h114v80H72z"/></g>
            <g class="d-name"><text x="90" y="72">Archive A</text><text x="90" y="324">Archive B</text></g>
            <g class="d-t2"><text x="90" y="100">Report</text><text x="90" y="352">Cable</text></g>
            <circle class="d-node" cx="170" cy="195" r="12"/><text class="d-tb" x="194" y="199">Place</text>
            <text class="d-t2" x="184" y="158">mentions</text><text class="d-t2" x="184" y="248">reported by</text>
            <text class="d-t2" transform="translate(42 208) rotate(-90)" text-anchor="middle">same date</text>
          </svg></div>
          </div>
          <div class="sb-row" id="rowS">
            <div class="sb-rt">
              <p class="n"><i aria-hidden="true"></i>03 · ends in</p>
              <h3>The full search engine</h3>
              <p>Every word of every file, in the original and in English, searchable by anyone, for good.</p>
            </div>
            <div class="sb-draw"><svg class="d-wide" viewBox="0 0 720 300" width="720" height="300" role="img" aria-label="Illustration of a future search with three original and English result pairs">
            <rect class="d-field" x="24" y="16" width="672" height="42" rx="8"/><circle class="d-ico" cx="46" cy="36" r="7"/><path class="d-ico" d="M51 41l6 6"/>
            <text class="d-field-t" x="72" y="43">luz intensa</text>
            <text class="d-colh" x="36" y="84">Original</text><text class="d-colh" x="376" y="84">English</text>
            {["Report", "Cable", "Report"].map((kind, i) => <g transform={`translate(0 ${i * 65})`}>
              <rect class="d-card" x="24" y="98" width="672" height="58" rx="4"/><path class="d-div" d="M360 98v58"/>
              <text class="d-t2" x="36" y="116">{kind} · Country A</text><text class="d-t2" x="376" y="116">{kind} · Country A</text>
              <rect class="d-yelf" x="36" y="126" width="108" height="18"/><rect class="d-yelf" x="376" y="126" width="104" height="18"/>
              <text class="d-orig d-mark" x="36" y="140" textLength="108" lengthAdjust="spacingAndGlyphs">luz intensa</text><text class="d-orig" x="152" y="140">sobre a baía</text>
              <text class="d-en d-mark" x="376" y="140" textLength="104" lengthAdjust="spacingAndGlyphs">intense light</text><text class="d-en" x="488" y="140">over the bay</text>
            </g>)}
          </svg><svg class="d-compact" viewBox="0 0 340 388" width="340" height="388" role="img" aria-label="Illustration of a future search with three original and English result pairs">
            <rect class="d-field" x="8" y="16" width="324" height="42" rx="8"/><circle class="d-ico" cx="30" cy="36" r="7"/><path class="d-ico" d="M35 41l6 6"/>
            <text class="d-field-t" x="56" y="43">luz intensa</text>
            <text class="d-colh" x="20" y="84">Original · English</text>
            {["Report", "Cable", "Report"].map((kind, i) => <g transform={`translate(0 ${i * 96})`}>
              <rect class="d-card" x="8" y="98" width="324" height="88" rx="4"/>
              <text class="d-t2" x="20" y="118">{kind} · Country A</text>
              <rect class="d-yelf" x="20" y="128" width="108" height="18"/><rect class="d-yelf" x="20" y="156" width="104" height="18"/>
              <text class="d-orig d-mark" x="20" y="142" textLength="108" lengthAdjust="spacingAndGlyphs">luz intensa</text><text class="d-orig" x="136" y="142">sobre a baía</text>
              <text class="d-en d-mark" x="20" y="170" textLength="104" lengthAdjust="spacingAndGlyphs">intense light</text><text class="d-en" x="132" y="170">over the bay</text>
            </g>)}
          </svg></div>
          </div>
        </div>
        <div class="sb-then"><p>And then: the world’s scattered records, and the data that could test them, in one open place.</p></div>
        <p class="note">These are illustrations of future tools.</p>
      </section>
      
      <section class="sb-sec wrap" aria-labelledby="whyH">
        <div class="sb-why"><div><p class="eyebrow">The film</p><h2 id="whyH">Why keep looking?</h2>
          <p class="sb-lead">For eighty years governments have filed reports in a dozen languages, in archives that were never read together.</p>
          <p class="sb-lead">Reading all of it, twice and in public, is the only way to know what it holds.</p></div>
          <div><Film {...planFilm} /><p class="sb-support"><a href="#give">Support this</a></p>
          <p class="zero-line"><b>0</b> aliens confirmed. We publish that too.</p></div></div>
      </section>
      <section class="sb-sec wrap" id="give" aria-labelledby="giveH">
        <div class="give">
          <div>
            <p class="eyebrow">Give money</p>
            <h2 id="giveH">Give to the archive.</h2>
            <p class="sb-lead">Five or a hundred thousand, a person or an organisation, once or every month. The same terms for everyone, and your name only if you want it.</p>
            <h3 class="pays-h" id="paysH">What gifts pay for</h3>
            <ul class="pays" aria-labelledby="paysH">
              <li>
                <span class="pays-ico" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
                  <rect class="pi-pg2" x="15" y="7" width="22" height="29" rx="1.5" transform="rotate(4 26 21)"/>
                  <rect class="pi-pg" x="11" y="8" width="22" height="29" rx="1.5"/>
                  <path class="pi-ty" d="M15 14h14M15 18h11M15 22h14M15 26h8"/>
                  <path class="pi-ln" d="M8 41.5h32"/>
                  <path class="pi-st" d="M33.5 34.5a5.5 5.5 0 1 0 5.5 5.5"/><path class="pi-fl" d="M41.6 37.6l-2.6 2.6-2.4-2.8z"/>
                </svg></span>
                <span>Keeping online, for good, every scan and line of text the project may publish.</span>
              </li>
              <li>
                <span class="pays-ico" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
                  <rect class="pi-pg" x="9" y="7" width="22" height="29" rx="1.5"/>
                  <path class="pi-ty" d="M13 13h14M13 17h11M13 21h14M13 25h9"/>
                  <circle class="pi-bg" cx="34" cy="33" r="9"/><circle class="pi-st" cx="34" cy="33" r="9"/>
                  <path class="pi-st" d="M34 27.5V33l3.6 2.4"/>
                  <path class="pi-st" d="M27.6 26.6a9 9 0 0 1 2.8-1.9" stroke-dasharray="1.5 2"/>
                </svg></span>
                <span>The project’s own readers, for pages no volunteer’s agent has taken after a day.</span>
              </li>
              <li>
                <span class="pays-ico" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
                  <path class="pi-st" d="M6 15.5h14M8 15.5v-4M11 15.5v-7M14 15.5v-3M17 15.5v-6" stroke-width="1.1"/>
                  <circle class="pi-st" cx="29" cy="14" r="2.4"/><circle class="pi-st" cx="40" cy="8.5" r="2.4"/><circle class="pi-st" cx="41" cy="19" r="2.4"/>
                  <path class="pi-st" d="M31.2 12.9l6.6-3.3M31.3 14.8l7.4 3.4" stroke-width="1"/>
                  <rect class="pi-bg" x="9" y="27" width="30" height="13" rx="6.5"/><rect class="pi-st" x="9" y="27" width="30" height="13" rx="6.5"/>
                  <circle class="pi-st" cx="16" cy="33.5" r="2.8"/><path class="pi-st" d="M18 35.5l2 2M24 33.5h10"/>
                </svg></span>
                <span>Building the timeline, the map and the search.</span>
              </li>
            </ul>
            <p class="gp-line">Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project.</p>
          </div>
      
          <GiveMoney rails={selectedRails} hosts={hosts} />
        </div>
        <div class="give-major"><Underwrite /></div>
      </section>
      <section class="sb-sec wrap" id="missing" aria-labelledby="bringH">
        <p class="eyebrow">Bring us the missing file</p>
        <div class="folder">
          <div class="f-tab"><span class="k">ref</span><span class="f-slot" role="img" aria-label="An empty space for the archive reference of a file we do not have yet"></span></div>
          <div class="f-body">
            <div class="f-grid">
              <div>
                <h2 id="bringH">Do you have pages we don’t?</h2>
                <ul class="cards">
                  <li class="card">
                    <svg viewBox="0 0 56 40" width="56" height="40" aria-hidden="true"><rect x="8" y="6" width="22" height="30" rx="1.5" class="pp2"/><rect x="4" y="3" width="22" height="30" rx="1.5" class="paper-edge pp" stroke-width=".8"/><path class="typed-rule" d="M8 11h14M8 16h12M8 21h14M8 26h9" stroke-width="1.3" opacity=".55"/><path class="ink-rule" d="M38 20h14M45 13v14" stroke-width="1.6" stroke-linecap="round"/></svg>
                    <h3>Documents</h3><p>Public domain, or your own to give. A shelf reference is enough to start.</p>
                  </li>
                  <li class="card">
                    <svg viewBox="0 0 56 40" width="56" height="40" aria-hidden="true"><g class="ink-rule" fill="none" stroke-width="1.4"><path d="M3 36h50"/><rect x="5" y="14" width="11" height="22" rx="1"/><rect x="17" y="10" width="11" height="26" rx="1"/><rect x="29" y="16" width="11" height="20" rx="1"/><rect x="41" y="12" width="11" height="24" rx="1" stroke-dasharray="2.5 2"/></g><path class="muted-rule" d="M7.5 19h6M19.5 15h6M31.5 21h6" stroke-width="1.6"/><circle class="yellow-fill" cx="46.5" cy="6" r="3"/></svg>
                    <h3>Archivists</h3><p>You know where a collection lives, or how to ask for it.</p>
                  </li>
                  <li class="card">
                    <svg viewBox="0 0 56 40" width="56" height="40" aria-hidden="true"><text class="ink-fill" x="2" y="17" font-family="Courier Prime,monospace" font-size="13">Sø</text><text class="ink-fill" x="32" y="33" font-family="Inter,sans-serif" font-size="13" font-weight="600">Sea</text><path class="muted-rule" d="M24 13c10 0 14 4 14 9" fill="none" stroke-width="1.3"/><path class="muted-rule" d="M35 19l3 4 3-4" fill="none" stroke-width="1.3"/></svg>
                    <h3>Translators</h3><p>You read a language our files are written in.</p>
                  </li>
                  <li class="card">
                    <svg viewBox="0 0 56 40" width="56" height="40" aria-hidden="true"><path class="ink-rule" d="M4 4v32h48" fill="none" stroke-width="1.4"/><g class="muted-fill"><circle cx="10" cy="28" r="1.6"/><circle cx="15" cy="24" r="1.6"/><circle cx="20" cy="26" r="1.6"/><circle cx="25" cy="20" r="1.6"/><circle cx="30" cy="22" r="1.6"/><circle cx="40" cy="17" r="1.6"/><circle cx="45" cy="19" r="1.6"/></g><circle class="ink-rule" cx="35" cy="8" r="3" fill="none" stroke-width="1.4"/><path class="ink-rule" d="M8 29C20 22 32 18 50 15" fill="none" stroke-width="1" stroke-dasharray="2 2"/></svg>
                    <h3>Scientists with data</h3><p>You hold measurements that could test a report.</p>
                  </li>
                </ul>
              </div>
            </div>
            <p class="next-h">What happens next</p>
            <ol class="next">
              <li>We check where it comes from.</li>
              <li>We check that it may be published.</li>
              <li>It is read twice, like everything else. Your name goes in the record if you want it.</li>
            </ol>
            <div class="f-foot">
              <p>We do not accept classified material, or files with private details that were never released.</p>
              <div class="f-act">
                <RecordsDraft />
                <span class="mail"><a href="mailto:firstcontact@stillalone.org">firstcontact@stillalone.org</a></span>
              </div>
            </div>
          </div>
        </div>
      </section>
      
      <section class="sb-sec wrap" id="time" aria-labelledby="timeH">
        <p class="eyebrow">Give time · free</p>
        <h2 id="timeH">Give an evening.</h2>
        <div class="time">
          <article class="tcard">
            <div class="pic">
              <svg viewBox="0 0 176 112" width="176" height="112" aria-hidden="true">
                <rect class="surface-fill hair-rule" x="14" y="14" width="148" height="84" rx="6"/>
                <path class="hair-rule" d="M14 30h148"/>
                <circle class="hair-fill" cx="24" cy="22" r="2.5"/><circle class="hair-fill" cx="32" cy="22" r="2.5"/><circle class="hair-fill" cx="40" cy="22" r="2.5"/>
                <g font-family="JetBrains Mono,monospace" font-size="7.6">
                  <text class="muted-fill" x="24" y="46">agent · reading</text>
                  <text class="ink-fill" x="24" y="60">Report</text>
                  <text class="ink-fill" x="24" y="72">page · line</text>
                  <text class="muted-fill" x="24" y="88">second reading ✓</text>
                </g>
                <rect class="ink-fill" x="104" y="80" width="2" height="10"/>
              </svg>
            </div>
            <div>
              <h3>Connect an agent</h3>
              <p>Point an agent at the archive and it reads pages through the night; every reading is checked by a second one.</p>
              <p class="live-line">{activity(values.agents_24h, "agent", "in the last 24 h")}</p>
              <a class="btn btn-outline" href="/agent-setup">Connect an agent</a>
            </div>
          </article>
          <article class="tcard">
            <div class="pic">
              <svg viewBox="0 0 176 112" width="176" height="112" aria-hidden="true">
                <rect x="18" y="12" width="140" height="88" rx="3" class="pp"/>
                <rect x="18" y="12" width="140" height="88" rx="3" class="pedge"/>
                <text class="pt" font-size="7.6" x="28" y="30">the captain reported a bright</text>
                <rect class="tint-fill action-rule" x="25" y="36" width="126" height="14" rx="2" stroke-width=".8"/>
                <text class="pt" font-size="7.6" x="28" y="46">light over the <tspan class="picture-mark">[?ridge?]</tspan> at</text>
                <text class="pt" font-size="7.6" x="28" y="64">the bay and the crew [illegible]</text>
                <text class="pt" font-size="7.6" x="28" y="78">logged the observation.</text>
                <rect class="action-fill" x="28" y="85" width="2" height="9"/>
                <g transform="translate(62 4)"><rect width="108" height="17" rx="8.5" class="tagbox"/><text class="tagtx" x="54" y="11.6" text-anchor="middle">line · reading</text></g>
              </svg>
            </div>
            <div>
              <h3>Settle a line</h3>
              <p>Where two readings disagree, you look at the scan and decide, by hand.</p>
              <p class="live-line">{activity(values.lines_waiting, "line", "waiting for a person")}</p>
              <a class="btn btn-primary" href="/take-part#practice">Settle a line</a>
            </div>
          </article>
        </div>
      </section>
      
      <section class="sb-sec wrap" aria-labelledby="nevH">
        <div class="never">
          <h2 id="nevH">What money never buys</h2>
          <ul>
            <li><i>01</i>No influence on results.</li>
            <li><i>02</i>No early access to data.</li>
            <li><i>03</i>No place in the rankings.</li>
            <li><i>04</i>No order on this page.</li>
          </ul>
        </div>
      </section>
      
      <section class="sb-sec wrap" aria-labelledby="supH">
        <p class="eyebrow">Ledger</p><h2 id="supH">Supporters, in order of arrival</h2>
        <SupportersList list={supporters} />
        <p class="led-foot">Amounts are never shown. A name appears only if its owner asked.</p>
        <p class="gp-line">To be listed, or to change or remove your line, write to <a href="mailto:firstcontact@stillalone.org">firstcontact@stillalone.org</a>. Listed names are kept in the project’s public history.</p>
      </section>
    </div>
  </>);
}
