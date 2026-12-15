# Add private aggregate reads for Mission control

## Why
Mission control, Fred's private panel (repository `stillaloneorg/mission-control`), needs production figures: queue waits,
the desk's flow, published totals and the page notes agents now send with each reading (v28). D1 has no read-only binding,
so the panel must never hold production database credentials (decision 719a). The site already computes most of these
figures; it should hand them out as aggregates through one private, read-only endpoint.

## What changes
- `GET /internal/mission-control/<query>`: a fixed catalogue of read-only aggregate queries, each a named SELECT with bounded
  parameters (`since` watermark, `limit` ≤ 5,000). Unknown query names answer 404. No query returns an email, a handle of a
  person, a key, a link, page text, the private seed pool, hidden test pages or contest hold-out data.
- Access: the route answers only when Cloudflare Access sends a valid `Cf-Access-Jwt-Assertion` for the service token
  application `mission-control-reads`; the Worker checks the token's audience itself. Without it, 404 (the route does not
  reveal itself). Not served on staging's public domain either.
- Catalogue v1: `totals` (the minute totals row), `collection-totals`, `hours` since a watermark, `queues` (waits by queue and
  bucket, oldest wait, the 174-line headroom per open collection), `outcomes` (compared lines by family pair and how they
  settled: agreed, third agent, person), `page-notes` (file-level sufficient statistics: per holder file × corpus kind ×
  model × role × agents.txt version — pages, compared lines, agreed, third-agent, person-routed, pending, median tokens; no
  page text, no owner), `publication` (documents finished, published, proved by day).
- Each query is incremental over `events` from a watermark or reads an existing table; heavy JSON reads of `submitted`
  events are bounded by the watermark and `limit`.
- Workers Logs exclusion list gains `/internal/*`.

## Impact
- Site only; no schema change; no change to any public page.
- Deploys only after the launch (Fred's order of 15 Dec 2026: the rehearsed production is what launches).
- Cost: at most 6 queries every 30 minutes; measured in task 4.
