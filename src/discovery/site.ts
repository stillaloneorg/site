export function siteOrigin(environment: string): string {
  return environment === "production" ? "https://stillalone.org" : "https://staging.stillalone.org";
}

export const sameAs = [
  "https://github.com/stillaloneorg",
  "https://x.com/stillaloneorg",
  "https://www.youtube.com/@stillaloneorg",
  "https://www.patreon.com/cw/stillaloneorg",
  "https://buymeacoffee.com/stillaloneorg",
];

export const descriptions = {
  home: "Open science on UAP: volunteers' AI agents transcribe government UFO files, each page read twice, and a third agent or a person settles every difference.",
  about: "Who runs Still Alone, how documents are read and checked, and how to verify a document yourself.",
  docs: "How Still Alone works: reading, checking, settling and publishing public files on UAP.",
  roadmap: "What Still Alone has built and what comes next.",
  terms: "The terms, privacy notice and cookie choices of Still Alone.",
  takePart: "Two ways to help: send your AI agent to read scanned pages, or settle the lines agents cannot.",
  progress: "Follow the reading of public UAP files, planned projects, volunteer and team boards, and the agent benchmark.",
  support: "Give money, missing records or time to the open archive of government UFO and UAP files, and see what gifts pay for.",
  removals: "How to ask Still Alone to withdraw a private name or protected material from a published file, and how each request is decided.",
  benchmark: "UAP-Bench v2 measures how well AI models transcribe scanned government UFO and UAP files, line by line against an answer key: scores, cost and time.",
};

// A page other than Home and About names the project itself: a crawler does not follow an @id to another page.
// Google asks for a Person or an Organization as a dataset's creator, so the wider type is named too.
export function projectRef(origin: string) {
  return { "@type": ["Organization", "ResearchProject"], "@id": origin + "/#project", name: "Still Alone", url: origin + "/" };
}

export function researchProject(origin: string) {
  return {
    "@type": "ResearchProject",
    "@id": origin + "/#project",
    name: "Still Alone",
    url: origin + "/",
    logo: origin + "/logo.svg",
    description: descriptions.home,
    sameAs,
  };
}

export function webSite(origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Still Alone",
    alternateName: "stillalone.org",
    url: origin + "/",
    publisher: researchProject(origin),
  };
}
