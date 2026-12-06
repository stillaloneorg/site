/* The approved mockup's flow, scoped to its three server-rendered examples. */
(() => {
  const $ = id => document.getElementById(id);
  const lines = Array.from(document.querySelectorAll('.practice-line'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isPhone = () => matchMedia('(max-width:820px)').matches;
  let index = 0, answered = false, state = 'rules', overlayReturn = null;
  const current = () => lines[index];
  const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function setMore(open) {
    $('moreMenu').hidden = !open;
    $('moreBtn').setAttribute('aria-expanded', String(open));
  }
  $('moreBtn').addEventListener('click', event => {
    event.stopPropagation();
    setMore($('moreMenu').hidden);
    if (!$('moreMenu').hidden) $('moreMenu').querySelector('button').focus();
  });
  document.addEventListener('click', event => {
    if (!$('moreMenu').hidden && !$('moreMenu').contains(event.target)) setMore(false);
  });
  $('moreMenu').addEventListener('keydown', event => {
    if (event.key === 'Escape') { setMore(false); $('moreBtn').focus(); }
  });

  const closeIcon = '<button class="ib ovl-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  function closeOverlay() {
    $('ovlHost').replaceChildren();
    if (overlayReturn) overlayReturn.focus();
  }
  function openOverlay(inner, className = '', opener = document.activeElement) {
    overlayReturn = opener;
    $('ovlHost').innerHTML = '<div class="ovl" id="ovl"><div class="ovl-card ' + className + '" role="dialog" aria-modal="true" aria-labelledby="ovlH">' + inner + '</div></div>';
    const overlay = $('ovl');
    overlay.addEventListener('click', event => { if (event.target === overlay) closeOverlay(); });
    overlay.querySelector('.ovl-x').addEventListener('click', closeOverlay);
    overlay.querySelector('.ovl-x').focus();
  }
  function keysOverlay(opener) {
    openOverlay('<div class="ovl-h"><h2 id="ovlH">Keyboard shortcuts</h2>' + closeIcon + '</div><div class="ovl-b"><dl class="keys"><dt><kbd>1</kbd><kbd>2</kbd></dt><dd>Choose reading A or B</dd><dt><kbd>N</kbd></dt><dd>Neither</dd><dt><kbd>I</kbd></dt><dd>Can\'t read it</dd><dt><kbd>S</kbd></dt><dd>Skip</dd><dt><kbd>Z</kbd></dt><dd>Zoom the scan in or out</dd><dt><kbd>↵</kbd></dt><dd>Next line</dd></dl></div>', 'keys-card', opener);
  }
  function wholePage() {
    if (state !== 'line') return;
    const full = 'Example page · line ' + current().dataset.ref.split(' · l')[1];
    openOverlay('<div class="ovl-h"><div><h2 id="ovlH">Whole page</h2><p>' + esc(full) + '</p></div>' + closeIcon + '</div><div class="ovl-b">' + current().querySelector('.page-art').innerHTML + '</div>');
  }
  $('moreMenu').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    setMore(false);
    if (button.dataset.m === 'keys') keysOverlay($('moreBtn'));
  });
  $('thumb').addEventListener('click', wholePage);

  function centreScan() {
    const scan = current().querySelector('.scan'), viewport = scan.querySelector('.scan-vp');
    viewport.scrollLeft = parseFloat(scan.dataset.ux) * viewport.querySelector('svg').clientWidth - viewport.clientWidth / 2;
  }
  function toggleZoom(event) {
    const scan = current().querySelector('.scan'), viewport = scan.querySelector('.scan-vp');
    const svg = viewport.querySelector('svg'), rect = viewport.getBoundingClientRect();
    let ox, oy, fx, fy;
    if (event && event.clientX != null) {
      ox = event.clientX - rect.left; oy = event.clientY - rect.top;
      fx = (ox + viewport.scrollLeft) / svg.clientWidth; fy = (oy + viewport.scrollTop) / svg.clientHeight;
    } else {
      ox = viewport.clientWidth / 2; oy = viewport.clientHeight / 2;
      fx = parseFloat(scan.dataset.ux); fy = parseFloat(scan.dataset.uy);
    }
    const on = scan.classList.toggle('zoomed');
    current().querySelector('.zoomBtn').setAttribute('aria-pressed', String(on));
    viewport.scrollLeft = fx * svg.clientWidth - ox; viewport.scrollTop = fy * svg.clientHeight - oy;
  }
  function revealLine() {
    answered = false;
    lines.forEach((line, i) => { line.hidden = i !== index; });
    const line = current(), number = line.dataset.ref.split(' · l')[1];
    if (!reduce) line.classList.add('in');
    $('tbRef').textContent = line.dataset.ref;
    $('tbRef').title = 'Example page · line ' + number;
    $('pCount').textContent = 'Practice line ' + (index + 1) + ' of 3';
    const page = line.querySelector('.page-art svg').cloneNode(true);
    page.querySelectorAll('.tl-tag, .tl-tagt').forEach(tag => tag.remove());
    $('thumb').replaceChildren(page);
    $('thCap').textContent = 'Page 1 of 1'; $('thLine').textContent = 'line ' + number;
    if (isPhone()) centreScan();
  }
  function setState(nextState) {
    state = nextState;
    $('rulesScreen').hidden = state !== 'rules';
    $('practiceSignIn').hidden = state !== 'rules' || !$('goBtn').hidden;
    $('endScreen').hidden = state !== 'end';
    $('tbar').hidden = state !== 'line';
    document.querySelector('.st-right').style.visibility = state === 'line' ? '' : 'hidden';
    if (state === 'line') { index = 0; revealLine(); }
    else {
      lines.forEach(line => { line.hidden = true; });
      $('thumb').replaceChildren();
      if (!reduce) $(state === 'end' ? 'endScreen' : 'rulesScreen').classList.add('in');
    }
  }
  function answer(choice) {
    if (state !== 'line' || answered) return;
    answered = true;
    const line = current();
    line.querySelectorAll('.rb').forEach(button => {
      const right = button.dataset.k === String({ a: 0, b: 1 }[line.dataset.right]);
      const mine = button.dataset.k === choice;
      button.classList.toggle('chosen', right);
      button.classList.toggle('dim', !right && !mine);
      button.disabled = true;
      if (mine) button.querySelector('.tx').insertAdjacentHTML('afterbegin', '<small>Your answer</small>');
    });
    line.querySelectorAll('.qb').forEach(button => {
      button.disabled = true;
      if (button.dataset.q === choice) button.setAttribute('aria-pressed', 'true');
    });
    line.querySelector('.whyHost').hidden = false;
    line.querySelector('.nextBtn').focus({ preventScroll: true });
  }
  function next() {
    if (state !== 'line' || !answered) return;
    if (index < lines.length - 1) { index++; revealLine(); }
    else setState('end');
  }
  lines.forEach(line => {
    line.querySelectorAll('.rb').forEach(button => button.addEventListener('click', () => answer(button.dataset.k)));
    line.querySelectorAll('.qb').forEach(button => button.addEventListener('click', () => answer(button.dataset.q)));
    line.querySelector('.scan-vp').addEventListener('dblclick', event => { event.preventDefault(); toggleZoom(event); });
    line.querySelector('.zoomBtn').addEventListener('click', () => toggleZoom());
    line.querySelector('.wholeBtn').addEventListener('click', wholePage);
    line.querySelector('.nextBtn').addEventListener('click', next);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('ovl')) { closeOverlay(); return; }
    if ($('ovl') || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target.closest('[contenteditable]:not([contenteditable="false"])')) return;
    const key = event.key.toLowerCase();
    if (key === '?') { keysOverlay(); return; }
    if (state !== 'line') return;
    if (key === 'z') { event.preventDefault(); toggleZoom(); return; }
    if (answered) {
      if (event.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') { event.preventDefault(); next(); }
      return;
    }
    const choice = { '1': '0', '2': '1', n: 'neither', i: 'cant', s: 'skip' }[key];
    if (choice !== undefined) { event.preventDefault(); answer(choice); }
  });
  $('goBtn').hidden = false;
  $('goBtn').addEventListener('click', () => setState('line'));
  setState('rules');
  window.addEventListener('resize', () => { if (isPhone() && state === 'line') centreScan(); });
})();
