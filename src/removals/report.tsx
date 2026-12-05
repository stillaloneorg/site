const email = "firstcontact@stillalone.org";

export function CopyRows({ subject }: { subject: string }) {
  return <div class="rq-fb">
    {[["Email address", email], ["Subject", subject]].map(([label, value]) => <div class="instr">
      <p class="instr-line" tabindex={0} aria-label={label}>{value}</p>
      <button class="copy-ico" type="button" aria-label="Copy" data-copy hidden>
        <svg class="ico-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>
        <svg class="ico-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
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
      {reference && <p class="mono">{reference}</p>}
      <p>Include the address and tell us what is wrong.</p>
      <a class="btn btn-primary" href={href}>Email firstcontact@stillalone.org</a>
      <CopyRows subject="Scan problem" />
      <p class="r27-private">For private material, use <a href="/removal-requests">Removal requests</a>.</p>
    </div>
    <div class="r27-actions"><button class="btn btn-quiet" type="button" popovertarget={id} popovertargetaction="hide">Cancel</button></div>
  </div>;
}
