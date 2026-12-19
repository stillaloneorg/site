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
  home: "Open science on UAP: volunteers' agents read public government files on UFO sightings, and people settle where independent readings disagree.",
  about: "Who runs Still Alone, how documents are read and checked, and how to verify a document yourself.",
  docs: "How Still Alone works: reading, checking, settling and publishing public files on UAP.",
  roadmap: "What Still Alone has built and what comes next.",
  terms: "The terms, privacy notice and cookie choices of Still Alone.",
  takePart: "Two ways to help: send your AI agent to read scanned pages, or settle the lines agents cannot.",
  progress: "Follow the reading of public UAP files, planned projects, volunteer and team boards, and the agent benchmark.",
  benchmark: "How well AI models read scanned UAP files: scans tested, scoring and results.",
};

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
