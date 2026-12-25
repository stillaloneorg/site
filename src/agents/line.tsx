/** Said wherever the agent's line is shown: a volunteer pasted it into the normal Claude chat, which cannot reach the site (decision 457). */
export const worksWith = "Works with Claude Code, Codex, Cursor, Muse and Gemini CLI.";
export const whichApp = "In the Claude app, use the Code tab. The normal Claude or ChatGPT chat can’t do this work.";

export const itAsks = "It asks to use the web and run commands: the work needs both.";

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
    <p class="note">{worksWith} {whichApp} {itAsks}</p>
    <script defer src="/assets/static-pages/v1/pages.js" />
  </>;
}
