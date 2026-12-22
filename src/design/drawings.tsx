// The five paper drawings (Fred BR2c, decision 445). Each is a same-origin sprite in public/assets/drawings/v1/ whose
// class rules take their colours from the page's tokens through <use>; its masks and filters carry no colour, for the
// reason src/home/science-sprite.ts gives. A changed drawing takes a new v directory. Layout and motion are in
// drawings.css there, except the footer's sky, which site.css carries because every page has it.
const base = "/assets/drawings/v1/";
export const drawingStyles = base + "drawings.css";
const part = (file: string, id: string) => <use href={`${base}${file}.svg#${id}`} />;

/** The horizon at the top of the footer; site.css draws the one light that crosses it every 45 seconds. */
export function FooterSky() {
  return <svg class="sky" viewBox="0 0 2400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">{part("sky", "scene")}</svg>;
}

const shapes = [
  ["disc", "raised dome", "round rim"], ["sphere", "no edge or seam", "same all round"], ["cigar", "row of lights", "no wings, no tail"],
  ["triangle", "thin, flat edge", "light at each corner"], ["egg", "narrow end up", "round below"], ["light", "glare only", "no outline seen"],
  ["crescent", "thin blade", "open at the back"], ["formation", "several, one course", "even spacing"], ["cylinder", "straight sides", "flat ends"],
];

export function SpottingCard() {
  return <section class="spot" aria-labelledby="shapes-h">
    <div class="spot-t"><h3 id="shapes-h">Shapes people reported</h3>
      <p>Drawn for this site like a wartime spotting card. A drawing, not a count.</p></div>
    <div class="spot-card"><svg class="spot-grain" aria-hidden="true">{part("shapes", "grain")}</svg>
      <div class="spot-in"><p class="spot-h"><b>Recognition card</b><span>Side view and from below. Not to scale.</span></p>
        <ul>{shapes.map(([id, side, below], i) => <li><p class="spot-n"><span aria-hidden="true">{i + 1}</span> <b>{id}</b></p>
          <svg viewBox="0 36 261 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{part("shapes", id)}</svg>
          <p class="spot-k"><span>Side: {side}</span> <span>Below: {below}</span></p></li>)}</ul>
        <p class="spot-f">Compare the outline first, then the lights. If nothing fits, write down what you saw.</p></div></div>
  </section>;
}

// Each scene is as wide as the stretch of the ink line it holds, so the line runs on from one to the next.
const scenes = [
  ["seen", 0, 194, "Seen", "someone looks up"], ["radar", 194, 144, "Checked", "was it on radar?"], ["type", 338, 220, "Typed", "an officer fills a form"],
  ["stamp", 558, 182, "Stamped", "the office takes it in"], ["box", 740, 174, "Boxed", "it waits on a shelf"], ["read", 914, 190, "Read", "the lamp comes on"],
] as const;

export function FileStory() {
  return <ol class="story">{scenes.map(([id, x, width, title, text], i) => <li style={`--w:${width};--r:${i < 3 ? 558 : 546}`}>
    <svg viewBox={`${x} 8 ${width} 230`} aria-hidden="true">{part("story", id)}</svg>
    <p><b>{i + 1} {title}</b> {text}</p></li>)}</ol>;
}

/** The logo's lamp leaves its arm, reads the sheet, marks one line and returns. Still, it holds over the marked line. */
export function LampLooking() {
  return <svg class="lamp" viewBox="40 24 530 376" aria-hidden="true">
    {part("lamp", "paper")}<g class="lamp-mark">{part("lamp", "mark")}</g><g class="lamp-ring">{part("lamp", "ring")}</g>
    {part("lamp", "stand")}<g transform="translate(536 219)"><g class="lamp-arm">{part("lamp", "arm")}</g></g>{part("lamp", "joints")}
    <g class="lamp-fly"><g class="lamp-beam">{part("lamp", "beam-l")}</g><g class="lamp-pool">{part("lamp", "pool")}</g>
      <g class="lamp-tilt">{part("lamp", "saucer")}</g></g>
  </svg>;
}

export function SkySearch() {
  return <figure class="search"><svg viewBox="0 0 600 430" aria-hidden="true">{part("search", "plate")}<g class="se5">{part("search", "found")}{part("search", "unknown")}</g>
    {["star-1", "star-2", "satellite", "aircraft"].map((id, i) => <g class={"se" + (i + 1)}>{part("search", id)}</g>)}
    <g class="se-at"><g class="se-sq">{part("search", "corners")}</g></g></svg>
    <figcaption>How a sky search works: name every dot you can. Look again at the one you can't.</figcaption></figure>;
}
