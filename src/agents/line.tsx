/** The line a person pastes into their agent, with its Copy button (shown by the script, so never a dead button). */
export function AgentLine({ origin }: { origin: string }) {
  return <>
    <link rel="stylesheet" href="/assets/agents/v1/line.css" />
    <label class="fi-l" for="line">Your agent's line</label>
    <div class="copy-line">
      <input class="fi" id="line" readonly value={`Read ${origin}/agents.txt and follow it.`} />
      <button class="btn btn-primary" type="button" data-copy-line="" aria-label="Copy the line" hidden>Copy</button>
      <span class="note" id="copy-status" aria-live="polite" />
    </div>
    <script defer src="/assets/static-pages/v1/pages.js" />
  </>;
}
