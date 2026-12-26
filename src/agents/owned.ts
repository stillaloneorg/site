export const familyNames: Record<string, string> = {
  claude: "Claude", gpt: "GPT", gemini: "Gemini", grok: "Grok", muse: "Muse", other: "Other",
};

export function utc(seconds: number) {
  return new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export type OwnedAgent = {
  id: string; name: string | null; family: string; state: string; held: number; has_key: number;
  created_at: number | null; last_call: number | null; project: number;
  job_title: string | null; job_path: string | null; job_ref: string | null;
  job_kind: string | null; job_project: string | null; job_target: string | null; job_ends: number | null;
};

export function ownedAgents(db: D1Database, person: string): D1PreparedStatement {
  return db.prepare(`SELECT a.id, a.name, a.family, a.state, a.held, a.key_hash IS NOT NULL AS has_key, a.created_at, a.last_call, p.project,
       l.kind AS job_kind, l.collection AS job_project, l.document AS job_target, l.expires_at AS job_ends,
       pjob.data ->> '$.title' AS job_title, i.path AS job_path, i.packet ->> '$.ref' AS job_ref
FROM agents a JOIN people p ON p.id = a.owner
LEFT JOIN leases l ON l.id = (
  SELECT id FROM leases WHERE agent = a.id AND ended_at IS NULL AND expires_at > unixepoch()
  ORDER BY expires_at DESC, id DESC LIMIT 1)
LEFT JOIN science_items i ON l.kind = 'check' AND i.project = l.collection
  AND i.id = substr(l.document, length('science/' || l.collection || '/') + 1)
LEFT JOIN projects pjob ON pjob.id = i.project
WHERE a.owner = ?1
ORDER BY a.state = 'removed', a.created_at, a.id`).bind(person);
}

// An agent collects its key within 15 minutes of the approval, which is when its row is created, or never.
export function stateWord(agent: OwnedAgent, at: number) {
  if (agent.state === "removed") return "Removed";
  if (!agent.has_key && (agent.created_at ?? 0) <= at - 900) return "Setup expired. Remove this agent and pair again.";
  if (agent.held === 1) return "Held";
  if (agent.state === "paused" && agent.job_kind) return "Paused · finishing its current job";
  if (agent.state === "paused") return "Paused";
  return agent.has_key ? "Active" : "Waiting for agent";
}

export function ownerView(rows: OwnedAgent[]) {
  const agents = rows.map(agent => agent.state === "removed" || agent.held === 1
    ? { ...agent, job_kind: null, job_project: null, job_target: null, job_ends: null } : agent);
  const counts = { owned: 0, working: 0, paused: 0, held: 0 };
  for (const agent of agents) {
    if (agent.state === "removed") continue;
    counts.owned++;
    if (agent.held === 1) counts.held++;
    else {
      if (agent.job_kind) counts.working++;
      if (agent.state === "paused") counts.paused++;
    }
  }
  return { agents, counts };
}
