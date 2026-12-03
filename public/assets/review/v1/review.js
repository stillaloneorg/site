(() => {
  const get = id => document.getElementById(id);
  const form = get('decide'), held = get('held'), delay = get('delay'), undo = get('undo'), text = get('text');
  let timer, sent = false;
  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    if (!undo) return;
    undo.hidden = true;
    held.disabled = true;
    delay.value = '0';
    text.readOnly = false;
  }
  if (form) {
    form.addEventListener('submit', e => {
      if (e.submitter?.name !== 'answer') return;
      e.preventDefault();
      if (sent) return;
      cancel();
      held.value = e.submitter.value;
      get('held-name').textContent = e.submitter.dataset.name;
      held.disabled = false;
      delay.value = '5';
      undo.hidden = false;
      text.readOnly = true;
      timer = setTimeout(() => {
        timer = undefined;
        sent = true;
        form.submit();
      }, 5000);
    });
    get('undo-button').addEventListener('click', cancel);
  }
  for (const id of ['skip', 'stop']) get(id)?.addEventListener('click', cancel);
  window.addEventListener('pagehide', cancel);
  window.addEventListener('pageshow', () => { sent = false; cancel(); });
  if (get('keys')) get('keys').hidden = false;
  if (get('zoom')) {
    get('zoom').hidden = false;
    get('zoom-link').hidden = true;
    get('zoom').addEventListener('click', () => get('scan').classList.toggle('zoomed'));
  }
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target?.tagName === 'TEXTAREA' || event.target?.tagName === 'INPUT') return;
    const key = event.key.toLowerCase();
    if (key === 'u') {
      event.preventDefault();
      cancel();
    } else if (key === 'n' && get('neither')) {
      event.preventDefault();
      get('neither').open = true;
    } else {
      const id = { 1: 'answer-a', 2: 'answer-b', i: 'answer-i', s: 'skip', z: 'zoom' }[key];
      if (id && get(id)) {
        event.preventDefault();
        get(id).click();
      }
    }
  });
})();
