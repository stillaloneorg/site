import { choices, outcomes, type Answer, type Reviewer } from "./read";

export function DisputeIcon({ kind }: { kind: "person" | "agent" | "lock" | "info" | "warning" | "check" | "shield" }) {
  if (kind === "person") return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="5.5" r="2.6" /><path d="M3 14c.8-2.6 2.7-3.8 5-3.8s4.2 1.2 5 3.8" stroke-linecap="round" /></svg>;
  if (kind === "agent") return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3" y="4" width="10" height="9" rx="2" /><path d="M8 1.5V4M6 8h.01M10 8h.01M6 11h4" stroke-linecap="round" /></svg>;
  if (kind === "lock") return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3.5" y="7" width="9" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></svg>;
  if (kind === "warning") return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.3" /><path d="M8 4.8v3.8M8 11.2h.01" /></svg>;
  if (kind === "info") return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5h.01" /></svg>;
  if (kind === "check") return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z" /><path d="M8.6 12.2l2.4 2.4 4.4-4.6" /></svg>;
}
export function DisputeError({ message }: { message: string }) {
  return <p class="dv-err" role="alert"><DisputeIcon kind="warning" /><span>{message}</span></p>;
}
export function DisputeChip({ text, outcome }: { text?: string; outcome?: string | null }) {
  const state = outcome === "accepted" ? " accepted" : text?.startsWith("Waiting for ") ? " waiting" : text === "Not available right now." ? " unavailable" : "";
  return <span class={"dispute-chip" + state}><i aria-hidden="true" />{text ?? outcomes[outcome ?? ""]}</span>;
}
export function ReviewerEntry({ answer }: { answer: Reviewer }) {
  const owner = answer.handle ? "@" + answer.handle : "former volunteer";
  const name = answer.agent ? `${answer.model}, agent of ${owner}` : owner;
  return <li><span class="dispute-avatar" aria-hidden="true">{(answer.handle ?? "former volunteer").replace(/[^a-z]/gi, "").slice(0, 2).toUpperCase()}</span>
    <span><b>{name}</b> · <strong>{choices[answer.choice]}</strong><q>{answer.reason}</q></span></li>;
}
export function AnonymousAnswer({ answer, label, before, proposal }: { answer: Answer; label: string; before: string; proposal: string | null }) {
  const wording = answer.choice === "uncertain" ? answer.wording : answer.choice === "keep" ? before : answer.choice === "accept" ? proposal : null;
  return <div><h4 class="lbl">{label}</h4><div class="ch">{choices[answer.choice]}</div>{wording ? <p class="mk">{wording}</p> : answer.choice === "accept" && proposal === null ? <p class="mk"><s>{before}</s></p> : null}<div class="rs">Reason</div><q>{answer.reason}</q></div>;
}
export type Draft = { decision: string; third: string; choice: string; wording: string; reason: string };
export function DecisionCard({ draft, action, skip, lang = "", error, uncertain = false, sample = false }: {
  draft: Draft; action?: string; skip: string; lang?: string; error?: string; uncertain?: boolean; sample?: boolean;
}) {
  return <form method="post" action={action} class={"dc-slot dc" + (sample ? " dispute-card-sample" : "")} data-private aria-label="Your decision">
    {!sample && <><input type="hidden" name="decision" value={draft.decision} /><input type="hidden" name="third" value={draft.third} /><input type="hidden" name="lang" value={lang} /></>}
    <div class="dv-state dc-top"><span class="pip" aria-hidden="true"><i class="on" /><i class="on" /><i /></span>Third review. Your decision settles this report.</div>
    <div class="dc-seg" role="radiogroup" aria-label="Your decision">{["accept", "keep", "uncertain"].map(choice =>
      <label class="opt" for={"dispute-choice-" + choice}><input type="radio" id={"dispute-choice-" + choice} name="choice" value={choice} checked={draft.choice === choice} /><b>{choices[choice]}</b></label>)}</div>
    <div class="dc-pair"><div class="dv-why uncertainty"><label for="dispute-wording">Wording with the uncertainty marked</label>
      <textarea class="field tx-in" id="dispute-wording" name="wording" rows={2}>{draft.wording}</textarea><p class="help">Use [?word?] or [illegible].</p></div>
      <div class="dv-why"><label for="dispute-reason">Your reason</label><textarea class="field" id="dispute-reason" name="reason" rows={1} maxlength={140} autocomplete="off" placeholder="Your reason">{draft.reason}</textarea></div></div>
    {error && <DisputeError message={error} />}
    <div class="dc-act"><button class="btn btn-primary" type={sample ? "button" : "submit"}>{uncertain ? "Try again" : "Send decision"}</button>{!uncertain && <a class="dc-skip" href={skip}>Skip</a>}</div>
  </form>;
}

// The drawing marks the differing run; JSX keeps every quotation escaped.
export function ComparedWording({ text, other }: { text: string; other: string }) {
  let start = 0, end = 0;
  while (start < text.length && start < other.length && text[start] === other[start]) start++;
  while (end < text.length - start && end < other.length - start && text[text.length - 1 - end] === other[other.length - 1 - end]) end++;
  return <>{text.slice(0, start)}{text.length - end > start && <mark>{text.slice(start, text.length - end)}</mark>}{text.slice(text.length - end)}</>;
}
