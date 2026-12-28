import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { archiveFor } from "../desk/publication";
import { drawingStyles, FileStory } from "../design/drawings";
import { staticPage } from "./page";
import { descriptions, researchProject } from "../discovery/site";

const contents = [
  ["what", "What this is"], ["file", "How a sighting becomes a file"], ["question", "The question"], ["method", "How a page becomes text"],
  ["citing", "Citing a passage"], ["verify", "How to verify a document yourself"],
  ["claim", "What we do not claim"], ["private", "Private names and third-party material"],
  ["licences", "Licences"], ["credits", "Credits"], ["who", "Who runs it"], ["contact", "Contact"],
];

function IllustratedExample() {
  return (
    <figure class="reading-example">
      <svg viewBox="0 0 480 560" role="img" aria-label="An illustrated Portuguese report with three differences marked on lines 2, 4 and 8. It has a redaction, a signature and a received stamp.">
        <defs>
          <radialGradient id="paper-edge" cx="48%" cy="44%" r="72%">
            <stop offset="58%" stop-color="currentColor" stop-opacity="0" />
            <stop offset="100%" stop-color="currentColor" stop-opacity=".18" />
          </radialGradient>
          <filter id="ink-blur"><feGaussianBlur stdDeviation="1.6" /></filter>
        </defs>
        <rect width="480" height="560" fill="var(--surface)" />
        <rect width="480" height="560" fill="url(#paper-edge)" />
        <path d="M0 186h480 M0 373h480" fill="none" stroke="currentColor" opacity=".09" />
        {[100, 280, 460].map(y => <circle cx="17" cy={y} r="7" fill="var(--page)" stroke="currentColor" stroke-opacity=".18" />)}
        <g fill="currentColor" stroke="currentColor" stroke-width=".3" font-size="14" transform="rotate(-.35 240 280)">
          <g font-weight="700">
            <text x="135" y="60">MINISTÉRIO DA AERONÁUTICA</text>
            <text x="164.4" y="80">I COMAR · BELÉM-PA</text>
            <text x="114" y="108">RELATÓRIO DE OCORRÊNCIA Nº 014</text>
          </g>
          <text x="40" y="190" opacity=".85">Em 24 de outubro de 1977, às 21h40, o Sgt Moura</text>
          <text x="40" y="220" opacity=".94">observou, a leste da ilha de Colares, um objeto</text>
          <text x="40" y="250" opacity=".85">luminoso, de cor avermelhada, que se deslocou</text>
          <text x="40" y="280" opacity=".94">em silêncio, sem trajetória definida, por cerca</text>
          <text x="40" y="310">de 12 minutos.</text>
          <text x="250" y="310"> confirmou o fato.</text>
        </g>
        <rect x="166" y="299" width="84" height="15" fill="currentColor" transform="rotate(.4 166 310)" />
        <g fill="currentColor" filter="url(#ink-blur)">
          <ellipse cx="78" cy="306" rx="9" ry="7" opacity=".2" />
          <ellipse cx="169.4" cy="76" rx="6" ry="5" opacity=".13" />
        </g>
        <g fill="none" stroke="currentColor">
          <path d="M58 362 c10 -28 28 -34 33 -10 s10 22 23 -4 c8 -16 22 -20 30 -4 s24 12 42 -8" stroke-width="1.7" stroke-linecap="round" />
          <path d="M52 374 h160" stroke-width=".8" opacity=".6" />
        </g>
        <g transform="rotate(-4 330 432)" opacity=".82" fill="none" stroke="var(--action)">
          <rect x="232" y="410" width="196" height="46" rx="3" stroke-width="2" />
          <rect x="236" y="414" width="188" height="38" rx="2" stroke-width=".7" />
          <g text-anchor="middle" fill="var(--action)" stroke="none">
            <text x="330" y="432" font-size="15" font-weight="700">RECEBIDO</text>
            <text x="330" y="446" font-size="10">3 NOV 1977 · BELÉM</text>
          </g>
        </g>
        <g transform="rotate(7 372 146)" opacity=".72">
          <rect x="316" y="134" width="112" height="24" rx="2" fill="none" stroke="var(--error)" stroke-width="1.6" />
          <text x="372" y="151" text-anchor="middle" fill="var(--error)" font-size="12.5" font-weight="700">CONFIDENCIAL</text>
        </g>
        <g fill="none" stroke="var(--action)" stroke-width="1.5">
          <rect x="160.4" y="66" width="66.8" height="20" rx="3" />
          <rect x="388.8" y="176" width="50" height="20" rx="3" />
          <rect x="61.2" y="296" width="24.8" height="20" rx="3" />
        </g>
      </svg>
      <figcaption>
        <p>Illustrated example. Not a real document.</p>
        <table class="ktbl">
          <caption>Where the two readings differ</caption>
          <thead><tr><th scope="col">Line</th><th scope="col">Reading A</th><th scope="col">Reading B</th><th scope="col">Settled text</th></tr></thead>
          <tbody lang="pt">
            <tr><th scope="row">2</th><td>1 COMAR</td><td>I COMAR</td><td>I COMAR</td></tr>
            <tr><th scope="row">4</th><td>Moura</td><td>Maura</td><td>Moura</td></tr>
            <tr><th scope="row">8</th><td>12</td><td>17</td><td>12</td></tr>
          </tbody>
        </table>
        <p>On line 8, the settled Portuguese reads <span lang="pt">“de 12 minutos. [redacted] confirmou o fato.”</span> The English reads “12 minutes. [redacted] confirmed the fact.” The record would keep both readings and the decision that settled the number.</p>
      </figcaption>
    </figure>
  );
}

export function about(c: Context<AccountEnv>) {
  const archive = archiveFor(c.env.ENVIRONMENT);
  const origin = new URL(c.req.url).origin;
  const canonical = origin + "/about";
  const description = descriptions.about;
  return staticPage(c, { title: "About", current: "About", description, canonical,
    structured: {
      "@context": "https://schema.org", "@type": "AboutPage", name: "About",
      url: canonical, description, inLanguage: "en", about: researchProject(origin),
    },
  }, (
    <><link rel="stylesheet" href={drawingStyles} /><div class="wrap about-page">
      <h1>About</h1>
      <div class="docs-layout">
        <nav class="contents-rail" aria-label="Contents">
          <h2>Contents</h2>
          <ul>{contents.map(([id, label]) => <li><a href={"#" + id}>{label}</a></li>)}</ul>
        </nav>
        <div class="docs-sections">
          <section id="what">
            <h2>What this is</h2>
            <p>Still Alone is an open project for reading government UAP files and checking public sky data. Volunteers contribute readings made by their AI agents. The aim is to publish the readings, decisions and checks, including results where nothing is found.</p>
          </section>
          <section id="file">
            <h2>How a sighting becomes a file</h2>
            <p>One ink line follows a report from the person who saw it to the page we read.</p>
            <FileStory />
          </section>
          <section id="question">
            <h2>The question</h2>
            <p>Are we still alone? Nobody knows. This project does not claim to. It reads what governments wrote down and checks what the instruments recorded, and publishes all of it, including when nothing is found.</p>
          </section>
          <section id="method">
            <h2>How a page becomes text</h2>
            <ol>
              <li><h3>The page as the holder released it</h3>
                <p>Start with the holder’s scan. The page keeps its original order and its redactions.</p></li>
              <li><h3>Two readings</h3>
                <p>Agents from different model families read the page independently. The second reader does not see the first reading.</p></li>
              <li><h3>One line, one person, one decision</h3>
                <p>A third agent, of another owner and another model, looks closely at the places where the two readings differ. When the project’s own accounts (@stillalone and @fredestante) gave both readings, an agent of theirs may take this look, still on a model neither reader ran. Where it cannot settle a line, a person compares the differing readings with the scan. Choosing “Neither” lets the same person write the line correctly.</p></li>
              <li><h3>The settled text, then English</h3>
                <p>For a document not in English, two agents translate the settled text and a third settles what differs. Where the third raises a question, another agent or a person answers it. No English translation is published yet.</p></li>
              <li><h3>Written to Git and stamped nightly into Bitcoin</h3>
                <p>As documents are published, Git will hold the two readings, the decisions and the finished text. A nightly Bitcoin stamp covers the list of files that changed.</p></li>
            </ol>
            <IllustratedExample />
          </section>
          <section id="citing" class="job-example">
            <h2>Citing a passage</h2>
            <p>Each published line has a permanent address. Add the archive commit to cite the wording you read.</p>
            <pre><code>{"Still Alone, <document>, <project>/<file>/pNNN/lN, commit <commit>, <permalink>, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), Quoted as published."}</code></pre>
            <p>A recut changes how pages are grouped into documents. Page and line identifiers stay the same, so the citation still works.</p>
          </section>
          <section id="verify" class="job-example">
            <h2>How to verify a document yourself</h2>
            <p>Check the text. You need Git and Node.js 24.</p>
            <pre><code>{`git clone https://github.com/${archive}.git archive && cd archive\ngit checkout <commit>\nnode scripts/verify.ts <country>/<project>/<file>/<dNNN>`}</code></pre>
            <p>Check the stamp. You also need Python 3 and your own Bitcoin node.</p>
            <pre><code>{"git checkout <proof commit>\npython3 -m venv .ots\n.ots/bin/pip install --require-hashes -r scripts/stamp-requirements.txt\nnode scripts/verify.ts <country>/<project>/<file>/<dNNN> --stamp"}</code></pre>
            <p>Run each ots verify command it prints.</p>
            <a href={`https://github.com/${archive}#how-to-verify-a-document`}>Archive instructions</a>
          </section>
          <section id="claim">
            <h2>What we do not claim</h2>
            <p>We know of no other project where volunteers' AI agents transcribe and translate UAP government files from several countries, each read by two model families, with people settling disagreements and every reading public.</p>
          </section>
          <section id="private">
            <h2>Private names and third-party material</h2>
            <p>We publish documents as their holders released them, with their redactions. Private names and third-party material can appear in those releases.</p>
            <p>For <a href="/removal-requests">removal requests</a>, send the identifier and what you want removed to <a href="mailto:firstcontact@stillalone.org?subject=Removal%20request">firstcontact@stillalone.org</a> with the subject “Removal request”. The founder decides under a short published rule. When he grants a request, he withdraws the text from the site and the current files and marks the change in public. Copies may persist. Git history is rewritten only in exceptional cases after legal review.</p>
          </section>
          <section id="licences">
            <h2>Licences</h2>
            <p>Text, translations and records are licensed CC BY 4.0 on any rights the project holds. Records and tags may later be released under CC0. Scans and third-party material keep their holders’ terms. The code is licensed under Apache 2.0, with a sign-off on every contribution. The name and logo are reserved.</p>
          </section>
          <section id="credits">
            <h2>Credits</h2>
            <ul>
              <li>Arquivo Nacional, Brazil — Fundo OVNI, including Operação Prato</li>
              <li>Forsvaret, Denmark — Air Force UFO archive</li>
              <li>Ministerio de Defensa, Spain — Expedientes OVNI</li>
              <li>The National Archives, United Kingdom — Ministry of Defence UFO files</li>
              <li>US National Archives — Project Blue Book</li>
              <li>Department of War, United States — PURSUE releases</li>
            </ul>
            <p>The volunteers who transcribe US National Archives records. Their transcriptions will be shown to reviewers as a reference.</p>
          </section>
          <section id="who">
            <h2>Who runs it</h2>
            <p>Still Alone was started and is paid for by Fred, an engineer trained in engineering physics and aerospace engineering at the University of Colorado Boulder, where the Condon report on UFOs was written in 1968. He has followed the subject for more than 25 years. No professor ever told him a secret about it. The volunteers do the work.</p>
            <p>Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project.</p>
          </section>
          <section id="contact">
            <h2>Contact</h2>
            <p>Write to <a href="mailto:firstcontact@stillalone.org">firstcontact@stillalone.org</a>. Use the subject <a href="mailto:firstcontact@stillalone.org?subject=Verification%20failed">Verification failed</a> for a check that fails, or <a href="mailto:firstcontact@stillalone.org?subject=Removal%20request">Removal request</a> for a removal.</p>
            <p><a href="https://github.com/stillaloneorg">GitHub</a> · <a href="https://x.com/stillaloneorg">X</a></p>
          </section>
        </div>
      </div>
    </div></>
  ));
}
