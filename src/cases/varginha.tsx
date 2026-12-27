import type { Context } from "hono";
import type { Child } from "hono/jsx";
import { now, type AccountEnv } from "../accounts/session";
import { path as archivePath } from "../archive/collection";
import { servedPage } from "../archive/scan";
import { countryPath, structured } from "../discovery/countries";
import { render } from "../discovery/pages";
import { agentLine, n, words } from "../home/shared";
import { casePath, caseProject, caseTitle } from "./path";

// One case, written by hand from its papers. Every quotation was checked against the scan it links to:
// a change to a quotation, a date or a page number needs the scan open beside it.
const files = [
  { name: "Army inquiry 18/1997, volume one", what: "The order, the 1996 inquiry, gate sheets, press", ids: [`${caseProject}/ipm-18-1997-vol-1`] },
  { name: "Army inquiry 18/1997, volume two", what: "Witness statements, report, prosecutor, judge", ids: [`${caseProject}/ipm-18-1997-vol-2`] },
  { name: "Heritage dossier and town council papers", what: "The case as local heritage", at: "br-heritage",
    ids: ["C0071-DOSSIE-DE-REGISTRO-CASO-ET-DE-VARGINHA", "C0059-varginha-ata-81-2025", "C0059-varginha-indicacao-293-2026",
      "C0059-varginha-parecer-ple-04-2025", "C0059-varginha-ple-04-2025", "C0059-varginha-sessao-5047"].map(id => "br-heritage/" + id) },
  { name: "A court ruling", what: "On a request for the Varginha records", ids: ["br-inquiries/C0075-40F952C48C28A0_sentenca1"] },
];
const fileIds = files.flatMap(row => row.ids);
const numerals = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

type Figures = Map<string, { pages: number; read: number }>;
let kept: { db: D1Database; at: number; value: Figures } | null = null;
export function clearCaseKept() { kept = null; }

/** Per file, the pages a visitor can open and those with a first reading, at most 60 seconds old. Null is a gap: the read failed or found no page. */
async function readFigures(db: D1Database, at: number): Promise<Figures | null> {
  if (kept?.db === db && at >= kept.at && at - kept.at < 60) return kept.value;
  try {
    const { results } = await db.prepare(`SELECT u.file, count(*) AS pages, sum(u.state <> 'not_started') AS read
      FROM units u WHERE u.file IN (SELECT value FROM json_each(?)) AND ${servedPage} GROUP BY u.file`)
      .bind(JSON.stringify(fileIds)).all<{ file: string; pages: number; read: number }>();
    if (!results.length) return null;
    const value: Figures = new Map(results.map(row => [row.file, row]));
    kept = { db, at, value };
    return value;
  } catch { return null; }
}

const picture = (name: string) => `/assets/cases/varginha/v1/${name}.webp`;
/** A document of the inquiry: "2/d114" is d114 of volume two. */
const inquiry = (doc: string) => archivePath(`${caseProject}/ipm-18-1997-vol-${doc}`);
const Go = ({ doc, label, children = "Open the document" }: { doc: string; label: string; children?: Child }) =>
  <a class="link-arrow" href={inquiry(doc)} aria-label={label}>{children}</a>;
/** "Volume 2, see page 114": the page inside the document its link opens. */
const Open = ({ doc, page }: { doc: string; page: string }) => {
  const where = `Volume ${doc[0]}, see page ${page}`;
  return <p class="go"><Go doc={doc} label={"Open the document: " + where} /><span class="pid">{where}</span></p>;
};

type CutProps = { doc: string; src: string; size: [number, number]; alt: string; marks?: string[]; style?: string };
/** Words cut from a scan. A mark is "left top width height", in percent of the picture. */
function Cut({ doc, src, size: [width, height], alt, marks = [], style }: CutProps) {
  return <a class="scan" href={inquiry(doc)} style={style}><span class="cuts"><img src={picture(src)} width={width} height={height} alt={alt} loading="lazy" />
    {marks.map(mark => { const [left, top, w, h] = mark.split(" "); return <span class="hl" style={`left:${left}%;top:${top}%;width:${w}%;height:${h}%`} />; })}</span></a>;
}

function Day({ date, name, title, pinned, links, children }: { date: number; name: string; title: string; pinned?: Child; links?: [string, string][]; children: Child }) {
  return <li class={"cs-day" + (pinned ? "" : " day-none")} id={"d" + date}><div class="dh"><b>{date}</b><span>{name}<br />Jan 1996</span></div>
    {pinned ? <div class="pinned">{pinned}</div> : <div class="pinned" aria-hidden="true"><i /></div>}
    <div class="db"><h3>{title}</h3><p>{children}</p>
      {links && <p class="links">{links.map(([label, doc]) => <a href={inquiry(doc)}>{label}</a>)}</p>}</div></li>;
}

function Side({ who, date, page, quote, english, ...cut }: CutProps & { who: string; date: string; page: string; quote: string; english: string }) {
  return <div class="side"><p class="who"><b>{who}</b><span>{date}</span></p><Cut {...cut} />
    <div><p class="pt" lang="pt-BR">{quote}</p><p class="enq">{english}</p></div><Open doc={cut.doc} page={page} /></div>;
}

const Pair = ({ title, note, under, children }: { title: string; note: string; under?: Child; children: Child }) =>
  <article class="pair"><h3>{title}</h3><p class="note">{note}</p><div class="two">{children}</div>{under}</article>;

const Step = ({ date, title, text, big, children }: { date: string; title: string; text: Child; big?: boolean; children: Child }) =>
  <li class={big ? "big" : undefined}><p class="date">{date}</p><div><h4>{title}</h4><p class="t">{text}</p>{children}</div></li>;

const Thumb = ({ doc, page, title, why, alt }: { doc: string; page: string; title: string; why: string; alt: string }) =>
  <a class="th" href={inquiry(doc)}><span class="th-pic"><img src={picture(`v${doc[0]}-p${page.padStart(3, "0")}`)} width="960" height="720" alt={alt} loading="lazy" /></span>
    <b>{title}</b><span class="why">{why}</span><span class="pid">Volume {doc[0]}, see page {page}</span></a>;

const Gap = ({ refs, children }: { refs: [string, string, string][]; children: Child }) =>
  <li><span>{children}</span><span class="refs">{refs.map(([doc, page, text]) => <a href={inquiry(doc)} aria-label={`Volume ${doc[0]}, page ${page}`}>{text}</a>)}</span></li>;

// Home's lamp (src/home/lamp.tsx) over the real decision instead of a typed page.
const paper = "translate(222 125) rotate(2.4) translate(-207.5 0)";
const Decision = () => <div class="hero-scan"><div class="fs-crop">
  <svg viewBox="0 0 632 640" role="img" aria-label="A desk lamp over a cropped image of the judge’s one-page decision, headed Decisão. Names and signatures are covered.">
    <defs>
      <filter id="pageShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3.5" flood-color="var(--page-shadow-ink)" flood-opacity="0.22" /></filter>
      <linearGradient id="fsCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="fs-c0" /><stop offset=".55" class="fs-c1" /><stop offset="1" class="fs-c2" /></linearGradient>
      <radialGradient id="fsShade" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="250" gradientTransform="translate(205 150) scale(1 .76)"><stop offset=".5" class="fs-s0" /><stop offset="1" class="fs-s1" /></radialGradient>
      <radialGradient id="fsGlow"><stop offset="0" class="fs-g0" /><stop offset="1" class="fs-c2" /></radialGradient>
    </defs>
    <ellipse cx="268" cy="250" rx="360" ry="270" fill="url(#fsGlow)" />
    <g transform={paper}><rect class="pback" width="415" height="600" rx="3" filter="url(#pageShadow)" />
      <image href={picture("decision")} width="415" height="600" /><rect class="pedge" width="415" height="600" rx="3" /></g>
    <path class="fs-cone" d="M205 98H331L462 470H74Z" fill="url(#fsCone)" />
    <g transform={paper}><rect class="fs-dim" x="-1" y="-1" width="417" height="602" rx="3" fill="url(#fsShade)" /></g>
    <g class="fs-lamp">
      <g class="fs-wide"><path class="fs-arm" d="M372 68L601 232L579 622" /><circle cx="601" cy="232" r="17" /><rect x="526" y="612" width="106" height="28" rx="14" /></g>
      <g class="fs-tight"><path class="fs-arm" d="M372 68L447 178L437 366" /><circle cx="447" cy="178" r="15" /><rect x="383" y="357" width="84" height="24" rx="12" /></g>
      <g transform="translate(114 -40) scale(3.5)"><path d="M30 28a14 13 0 0 1 28 0Z" /><ellipse cx="44" cy="32" rx="32" ry="9" />
        <g class="fs-bulbs"><circle cx="30" cy="34" r="2.5" /><circle cx="44" cy="36" r="2.5" /><circle cx="58" cy="34" r="2.5" /></g></g>
    </g>
  </svg></div></div>;

const Week = () => <ol class="strip" tabindex={0} aria-label="20 to 26 January 1996, day by day">
  <Day date={20} name="Saturday" title="A creature is reported on waste ground" links={[["The decision", "2/d114"], ["The headline", "2/d037"]]} pinned={<>
    <Cut doc="2/d114" src="d20" size={[257, 159]} style="--w:236px;--r:-1deg" alt="Four cuts from the judge’s decision: the alleged appearance of a creature, on 20 January 1996, on waste ground." />
    <Cut doc="2/d037" src="head" size={[475, 112]} style="--w:236px;--r:.8deg" alt="Newspaper headline: Bombeiros desmentem captura de extra-terrestre em Varginha. Firemen deny capture of extraterrestrial in Varginha." /></>}>
    Three residents said they saw it, in Jardim Andere. Some later said firemen caught it. The brigade denied it.</Day>
  <Day date={21} name="Sunday" title="No paper found">We found no paper about this day in the pages open here.</Day>
  <Day date={22} name="Monday" title="The day the book puts at the hospital" links={[["The statement", "2/d126"]]} pinned={
    <Cut doc="2/d126" src="d22" size={[257, 218]} style="--w:236px;--r:.8deg" alt="Five cuts from a statement: an alleged second operation, to remove a second creature, from Hospital Humanitas, on 22 January." />}>
    The book put a second removal at Hospital Humanitas on this day. A sergeant it named said the claim about them was false.</Day>
  <Day date={23} name="Tuesday" title="Eight wheel alignments" links={[["The spending form", "1/d185"]]} pinned={
    <Cut doc="1/d185" src="d23" size={[223, 118]} style="--w:236px;--r:-.8deg" alt="Cuts from a spending form: nota de empenho, alignment and balancing, 432,00, Varginha." />}>
    The Army’s school for sergeants sets aside R$432 to align and balance its trucks, at a firm in Varginha.</Day>
  <Day date={24} name="Wednesday" title="Two logged trips to Varginha" links={[["Morning sheet", "1/d191"], ["Afternoon sheet", "1/d190"]]} pinned={<>
    <Cut doc="1/d191" src="d24a" size={[280, 77]} style="--w:236px;--r:.6deg" marks={["0 2.6 100 40.26"]} alt="Handwritten gate sheet: out 08:30, back 11:09, destination Varginha. The times are highlighted." />
    <Cut doc="1/d190" src="d24b" size={[276, 77]} style="--w:236px;--r:-.7deg" marks={["0 2.6 100 40.26"]} alt="Handwritten gate sheet: out 15:20, back 18:30, destination Varginha. The times are highlighted." /></>}>
    The gate sheets log one vehicle out at 08:30 and back at 11:09. Another leaves at 15:20 and is back at 18:30.</Day>
  <Day date={25} name="Thursday" title="The trucks go" links={[["The gate sheet", "1/d192"], ["The report", "1/d196"]]} pinned={
    <Cut doc="1/d192" src="d25" size={[286, 194]} style="--w:236px;--r:-.6deg" marks={["0 1.03 97.2 35.05", "2.8 41.75 97.2 35.05"]}
      alt="Handwritten gate sheet: two rows out 08:34, back 15:15, and two rows out 15:41, back 18:00, destination Varginha. The times are highlighted." />}>
    The gate sheet logs two trucks out at 08:34 and back at 15:15, and two more from 15:41 to 18:00. The Army’s report says they went for maintenance.</Day>
  <Day date={26} name="Friday" title="The machine is broken" links={[["The statement", "1/d150"]]} pinned={
    <Cut doc="1/d150" src="d26" size={[184, 102]} style="--w:226px;--r:1deg" alt="Three cuts from a statement: the machine that would do the alignment was broken." />}>
    A soldier recalled two trucks going for alignment. The machine was broken, so they came straight back.</Day>
</ol>;

const Pairs = () => <div class="pairs">
  <Pair title="Which days did the trucks go?" note="The Army’s report gives 25 and 26 January. A driver remembered 24 and 25. The driver said the trips were for wheel alignment and saw nothing unusual."
    under={<p class="under"><span>The gate sheets for the 24th log two trips to Varginha.</span><span class="ul"><a href={inquiry("1/d191")}>Morning sheet</a><a href={inquiry("1/d190")}>Afternoon sheet</a></span></p>}>
    <Side who="A corporal who drove one of the trucks" date="14 May 1996" doc="1/d149" page="21" src="corp" size={[248, 104]} style="max-width:372px"
      marks={["43.55 1.92 41.13 25", "87.1 1.92 12.9 25"]}
      alt="Cuts from a typed statement: that on 24 and 25 January 1996, joined a convoy of 2 (two) trucks. The dates are highlighted."
      quote="“Que nos dias 24 e 25 Jan 96 […] integrou a um comboio de 2 (dois) caminhões”"
      english="“That on 24 and 25 January 1996 […] joined a convoy of 2 (two) trucks”" />
    <Side who="The colonel who ran the first inquiry" date="21 May 1996" doc="1/d196" page="74" src="rep" size={[430, 161]} style="max-width:482px"
      marks={["24.42 64.6 48.14 13.66"]}
      alt="Cuts from a typed report: no extraordinary movement of vehicles on 22, 23 and 24 January 1996, but on 25 and 26 January, when trucks were sent to Varginha. The dates 25 and 26 January are highlighted."
      quote="“Não aconteceu nenhum movimento extraordinário de viaturas de qualquer tipo,nos dias 22,23 e 24 de janeiro de 1996,e sim,nos dias 25 e 26 de janeiro de 1996,quando foram deslocados caminhões para VARGINHA-MG”"
      english="“There was no extraordinary movement of vehicles of any kind on 22, 23 and 24 January 1996, but there was on 25 and 26 January 1996, when trucks were sent to VARGINHA-MG”" />
  </Pair>
  <Pair title="Did firemen catch it?" note="A ufologist passed on what others had said: a creature wrapped in a fire brigade net. The ufologist withheld their names, citing professional ethics.">
    <Side who="A ufologist, as a witness" date="2 April 1997" doc="2/d099" page="113" src="net" size={[440, 181]} style="max-width:440px"
      alt="Cuts from a typed statement: witnesses and informants say that a creature was wrapped in a fire brigade net and put in a box inside an EsSA truck."
      quote="“as testemunhas e informantes afirmam que uma criatura foi colocada envolta em uma rede dos Bombeiros e foi colocada em uma caixa dentro de um caminhão da EsSA”"
      english="“the witnesses and informants say that a creature was wrapped in a fire brigade net and was put in a box inside an EsSA truck”" />
    <Side who="Varginha’s fire commander at the time" date="14 March 1997" doc="2/d060" page="70" src="fire" size={[415, 183]} style="max-width:415px"
      marks={["0.72 52.46 91.33 20.22", "2.41 78.69 58.8 20.22"]}
      alt="Cuts from a typed statement: the numbered record of callouts cannot be altered, and shows no animal capture logged in that period. The last words are highlighted."
      quote="“não ter havido nenhum registro de captura de animal naquele período”"
      english="“there was no record of any animal being captured in that period”" />
  </Pair>
  <Pair title="Did the Army take it out of the hospital?" note="The book put a second removal at Hospital Humanitas on 22 January 1996. A ufologist repeated what witnesses had said. The inquiry asked a sergeant the book had named.">
    <Side who="The same ufologist" date="2 April 1997" doc="2/d099" page="114" src="hosp" size={[428, 173]} style="max-width:428px"
      alt="Cuts from a typed statement: the ufologist accepts the account, knowing that witnesses said several military personnel took part in removing the creature from Humanitas hospital."
      quote="“confirma o fato, por saber que as testemunhas afirmaram ter havido a participação de vários militares na retirada da criatura do hospital Humanitas”"
      english="“confirms the fact, knowing that the witnesses said several military personnel took part in removing the creature from Humanitas hospital”" />
    <Side who="A sergeant the book named, asked about taking part in it" date="13 March 1997" doc="2/d126" page="63" src="false" size={[410, 173]} style="max-width:410px"
      marks={["2.44 79.19 90.73 19.65"]}
      alt="Cuts from a typed statement. Asked about taking part in an alleged second operation to remove a second creature from Hospital Humanitas on 22 January, the sergeant answered that this statement is false. The answer is highlighted."
      quote="“respondeu que essa declaração é falsa”" english="“answered that this statement is false”" />
  </Pair>
  <Pair title="How much for a tape?" note="Two witnesses recalled one of the book’s authors saying that someone in television would pay. They remembered different sums. The pages open here show no payment."
    under={<p class="under"><span>The author’s own account of the visit does not mention money.</span><span class="ul"><a href={inquiry("2/d101")}>The author’s statement, page 119</a></span></p>}>
    <Side who="The sergeant whose home it was" date="14 March 1997" doc="2/d059" page="66" src="forty" size={[431, 134]} style="max-width:431px"
      alt="Cuts from a typed statement: would buy any video tape for forty thousand reais, or any reliable information for ten thousand reais."
      quote="“compraria qualquer fita de vídeo por quarenta mil reais, ou qualquer informação segura por dez mil reais”"
      english="“would buy any video tape for forty thousand reais, or any reliable information for ten thousand reais”" />
    <Side who="The trader who brought the author" date="24 March 1997" doc="2/d092" page="104" src="fifty" size={[313, 128]} style="max-width:376px"
      alt="Cuts from a typed statement: Rede Globo would pay fifty thousand reais for a video with images of the alleged ET."
      quote="“a Rede Globo pagaria cinquenta mil reais por um vídeo com imagens do tal ET”"
      english="“Rede Globo would pay fifty thousand reais for a video with images of this ET”" />
  </Pair>
</div>;

const Later = () => <section class="later" aria-labelledby="laH"><div class="wrap in">
  <div class="lh"><h2 class="cs-h2" id="laH">Then, a year later</h2><p class="cs-sub">The book was out. The Army opened a file on it.</p>
    <h3>What was judged</h3><p>The legal question was whether the book’s authors had committed a crime. Investigators also looked into the sighting.</p>
    <span class="prep-stamp big-stamp">Archived July 1997</span>
    <a class="scan ruling-pg" href={inquiry("2/d114")}><span><img src={picture("decision")} width="900" height="1300" alt="Cropped image of the judge’s one-page decision. Names and signatures are covered." loading="lazy" /></span></a></div>
  <ol class="steps-v">
    <Step date="29 Jan 1997" title="An inquiry is ordered" text={<>The subject is a book, <i lang="pt-BR">Incidente em Varginha</i>.</>}>
      <p class="go"><Go doc="1/d139" label="Open the order: Volume 1, page 6">The order</Go><Go doc="1/d140" label="Open the report on the book: Volume 1, page 7">The report on the book</Go>
        <span class="pid">Volume 1, pages 6 and 7</span></p></Step>
    <Step big date="11 Apr 1997" title="The inquiry officer reports" text="The report calls the book fiction and finds no sign of a crime by its authors.">
      <Cut doc="2/d137" src="officer" size={[303, 81]} style="--mw:302px" alt="Two lines cut from the typed report: there are no signs that any crime was committed." />
      <p class="pt" lang="pt-BR">“não há indícios de ter havido qualquer prática de crime”</p><p class="enq">“there are no signs that any crime was committed”</p>
      <Open doc="2/d137" page="138" /></Step>
    <Step date="18 Apr 1997" title="The school’s commander agrees" text="The facts, the ruling says, are not a crime."><Open doc="2/d107" page="141" /></Step>
    <Step big date="18 Jun 1997" title="The military prosecutor asks to close it" text="The opinion calls the authors’ conduct unethical, but not a crime. One author had said the claims were theirs alone.">
      <Cut doc="2/d139" src="pros" size={[363, 44]} style="--mw:363px" alt="One bold line cut from the prosecutor’s opinion: the fact does not fit a criminal offence." />
      <p class="pt" lang="pt-BR">“o fato configura-se penalmente atípico”</p><p class="enq">“the fact does not fit a criminal offence”</p>
      <Open doc="2/d139" page="149" /></Step>
    <Step big date="4 Jul 1997" title="The judge orders the file archived" text="The decision agrees with the prosecutor in full.">
      <Cut doc="2/d114" src="judge" size={[406, 72]} style="--mw:406px" alt="Two lines cut from the ruling: I order this file archived." />
      <p class="pt" lang="pt-BR">“determino o ARQUIVAMENTO dos presentes autos, com fulcro no art. 397 do CPPM”</p>
      <p class="enq">“I order this file archived, under article 397 of the Military Criminal Procedure Code”</p>
      <Open doc="2/d114" page="151" /></Step>
    <Step date="15 Jul 1997" title="The decision is final" text="Nobody appealed."><Open doc="2/d115" page="152" /></Step>
  </ol></div></section>;

const Thumbs = () => <div class="thumbs">
  <Thumb doc="2/d099" page="113" title="The net and the box" why="What a ufologist had heard from others." alt="Typed witness statement. Cropped scan." />
  <Thumb doc="2/d060" page="70" title="The fire brigade’s answer" why="The commander at the time says no animal capture was logged." alt="Typed witness statement. Cropped scan." />
  <Thumb doc="1/d192" page="67" title="The gate sheet, 25 January" why="Trucks out, trucks back. Check the times yourself."
    alt="Handwritten gate sheet showing departure, return and destination. Drivers’ names are covered. Cropped scan." />
  <Thumb doc="1/d185" page="57" title="Eight wheel alignments" why="The spending form behind the trucks’ trips." alt="Printed spending form headed Nota de Empenho. Cropped scan." />
  <Thumb doc="1/d196" page="74" title="The Army’s first answer" why="May 1996: the people named by the press carried no cargo, the report says." alt="Typed conclusion. The signature is covered. Cropped scan." />
  <Thumb doc="2/d059" page="66" title="Money for a tape" why="A sergeant recalls a visit and talk of money." alt="Typed witness statement. A name is covered. Cropped scan." />
  <Thumb doc="2/d137" page="138" title="The officer’s conclusion" why="What the 1997 inquiry made of the book." alt="Typed report headed 3. Conclusão. Names are covered. Cropped scan." />
  <Thumb doc="2/d114" page="151" title="The judge’s decision" why="One page. It orders the file archived." alt="Typed decision headed Decisão. Names are covered. Cropped scan." />
</div>;

const Gaps = () => <ul class="gaps">
  <Gap refs={[["2/d135", "133", "v2, p. 133"]]}>The book itself, folios 118 to 215</Gap>
  <Gap refs={[["2/d064", "75", "v2, p. 75"]]}>Documents from the school’s 2nd and 3rd Sections, folios 279 to 299</Gap>
  <Gap refs={[["2/d135", "133", "v2, p. 133,"], ["2/d137", "135", "135"]]}>Folio 334 of the officer’s report</Gap>
  <Gap refs={[["1/d160", "32", "v1, p. 32,"], ["2/d123", "16", "v2, p. 16,"], ["2/d125", "18", "18"]]}>Parts of two statements</Gap>
  <Gap refs={[["2/d060", "70", "v2, p. 70"]]}>The fire brigade’s record book</Gap>
  <Gap refs={[["2/d099", "114", "v2, p. 114"]]}>Recordings of witness interviews</Gap>
</ul>;

export async function varginhaPage(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const origin = new URL(c.req.url).origin, canonical = origin + casePath;
  const figures = await readFigures(c.env.DB, now());
  const sum = (ids: string[], field: "pages" | "read") => figures === null ? 0 : ids.reduce((total, id) => total + (figures.get(id)?.[field] ?? 0), 0);
  const pages = sum(fileIds, "pages"), read = sum(fileIds, "read"), waiting = pages - read;
  const gap = "— Page figures unavailable.";
  const progress = !figures ? gap : read ? `${n(read)} of ${words(pages, "page")} read so far.` : "No agent has read this yet.";
  const command = `${agentLine(c.req.url)} Work on the project ${caseProject}.`;
  const description = "Three residents reported a creature in Varginha, Brazil, in January 1996. The Army opened an inquiry. Its file, day by day, with the scans.";
  const crumbs = [{ name: "Archive", path: "/archive" }, { name: "Brazil", path: countryPath("BR") }, { name: caseTitle }];
  const address = (row: typeof files[number]) => archivePath(row.at ?? row.ids[0]);
  const data = structured(origin, canonical, caseTitle, description, crumbs, files.map(row => ({ name: row.name, url: origin + address(row) })));
  return render(c, caseTitle, description, canonical, data, <>
    <link rel="preload" as="image" href={picture("decision")} fetchpriority="high" />{/* The largest paint: an image inside a drawing is found late. */}
    <div class="wrap"><nav class="crumbs" aria-label="Breadcrumb">{crumbs.map((crumb, i) => <>{i > 0 && <span class="sep" aria-hidden="true">›</span>}
      {crumb.path ? <a href={crumb.path}>{crumb.name}</a> : <span aria-current="page">{crumb.name}</span>}</>)}</nav></div>
    <section class="hero-a wrap" aria-label="The case"><div class="words">
      <h1>{caseTitle}</h1>
      <p class="cs-lead">Three residents reported a creature. A book said the Army carried creatures away. The Army opened an inquiry, and its file is here.</p>
      <div class="cs-act" id="send"><a class="btn btn-primary" id="sendBtn" href="#pasteBox">Send my AI agent to this case <svg viewBox="0 0 16 16" fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" /></svg></a>
        <a class="cs-open" href={archivePath(caseProject)}>Open the file</a></div>
      <div class="cs-box" id="pasteBox" role="region" aria-label="The line for your agent" hidden><b>Paste this line to your agent</b>
        <div class="cs-line"><p data-copy-text tabindex={0}>{command}</p>
          <button class="btn btn-primary" type="button" aria-label="Copy the line" data-copy-line data-copy="Copy" data-copied="Copied"><span data-copy-label>Copy</span></button></div>
        <p class="cs-small">It starts with the Army inquiry. Works with Claude Code, Codex, Cursor, Muse and Gemini CLI. On a phone, copy it now and run it on your computer.</p>
        <span class="sr-only" aria-live="polite" id="copyLive" /></div>
    </div><Decision /></section>
    <div class="weekband"><div class="wrap deskline"><p class="mono">{figures ? `${words(pages, "page")} open to read. ${n(read)} read so far.` : gap}</p>
      <p>On the desk: the judge’s decision of 4 July 1997. <a href={inquiry("2/d114")}>Open it</a></p></div>
      <section class="week" aria-labelledby="wkH"><div class="wrap week-h"><h2 class="cs-h2" id="wkH">Seven days in January</h2>
        <nav class="wk-nav" aria-label="Go to a day">{["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"].map((day, i) =>
          <a href={"#d" + (20 + i)} class={i === 1 ? "none" : undefined}>{20 + i}<small>{day}</small></a>)}</nav></div><Week /></section></div>
    <section class="cs-sec wrap" aria-labelledby="diH"><h2 class="cs-h2" id="diH">Where the papers disagree</h2>
      <p class="cs-sub">EsSA is the Army’s school for sergeants, in Três Corações. Each strip is cut from the real scan. We added the highlighting.</p><Pairs /></section>
    <Later />
    <section class="cs-sec wrap" aria-labelledby="thH"><h2 class="cs-h2" id="thH">Pages worth opening</h2>
      <p class="cs-sub">Eight pages to start with. All in Portuguese. We covered names and signatures in these pictures.</p><Thumbs /></section>
    <section class="cs-sec wrap fg" aria-label="The files"><div><h2 class="cs-h2">The files</h2>
      <p class="cs-sub">{figures ? `${numerals[figures.size]} ${figures.size === 1 ? "file" : "files"}, ${words(pages, "page")} open to read. ` : ""}{progress}</p>
      <ul class="fl">{files.map(row => { const count = sum(row.ids, "pages"); return <li><a href={address(row)}><b>{row.name}</b><small>{row.what}</small>
        <span class="n">{figures ? n(count) : "—"}<i>{count === 1 ? "page" : "pages"}</i></span></a></li>; })}</ul>
      <p class="cs-sub cs-hidden">Some pages stay hidden because they are not public documents or not ours to show.</p></div>
      <div><h2 class="cs-h2">Missing from the available scans</h2><p class="cs-sub">The papers mention these. We could not find them in the pages open here.</p><Gaps /></div></section>
    <section class="last" aria-labelledby="lastH"><div class="wrap"><div><h2 class="cs-h2" id="lastH">{progress}</h2>
      {waiting > 0 && <p class="cs-sub">{words(waiting, "page")} {waiting === 1 ? "is" : "are"} waiting.{!read && " Yours could be the first."}</p>}</div>
      {figures && !waiting ? <a class="btn btn-primary" href="/take-part">Take part</a> : <a class="btn btn-primary" href="#pasteBox">Send my AI agent to this case</a>}</div></section>
    <script defer src="/assets/static-pages/v2/pages.js" /><script defer src="/assets/cases/v1/case.js" />
  </>, ["/assets/archive/v8/archive.css", "/assets/cases/v1/case.css"]);
}
