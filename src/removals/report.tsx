const email = "firstcontact@stillalone.org";

export function CopyRows({ subject }: { subject: string }) {
  return <div class="rq-fb">
    {[["Email address", email], ["Subject", subject]].map(([label, value]) => <div class="instr">
      <p class="instr-line" tabindex={0} aria-label={label}>{value}</p>
      <button class="copy-ico" type="button" aria-label="Copy" data-copy>
        <svg class="ico-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg>
        <svg class="ico-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </button>
    </div>)}
    <span class="sr-only" aria-live="polite" data-copy-status />
  </div>;
}

// Callers supply validated public ids, never a request URL or query string.
export function ReportDialog({ id, reference }: { id: string; reference?: string }) {
  const href = "mailto:" + email + "?subject=Scan%20problem" + (reference ? "&body=" + encodeURIComponent(reference) : "");
  return <div class="r27-dialog" popover="auto" id={id} role="dialog" aria-labelledby={id + "-title"}>
    <div class="r27-body">
      <h2 id={id + "-title"}>Report a scan problem</h2>
      {reference && <p class="mono ln-ref">{reference}</p>}
      <p class="r27-p">Include the address and tell us what is wrong.</p>
      <a class="btn btn-primary" href={href}>Email firstcontact@stillalone.org</a>
      <CopyRows subject="Scan problem" />
      <p class="r27-private">For private material, use <a href="/removal-requests">Removal requests</a>.</p>
      <div class="r27-actions"><button class="btn btn-quiet" type="button" popovertarget={id} popovertargetaction="hide">Cancel</button></div>
    </div>
  </div>;
}
