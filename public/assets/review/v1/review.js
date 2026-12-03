(() => {
  const get = id => document.getElementById(id);
  const form = get('decide'), held = get('held'), delay = get('delay'), undo = get('undo');
  let timer, sent = false;
  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    if (!undo) return;
    undo.hidden = true;
    held.disabled = true;
    delay.value = '0';
  }
  if (form) {
    form.addEventListener('submit', event => {
      if (event.submitter?.name !== 'answer') return;
      event.preventDefault();
      if (sent || timer !== undefined) return;
      held.value = event.submitter.value;
      held.disabled = false;
      delay.value = '5';
      undo.hidden = false;
      timer = setTimeout(() => {
        timer = undefined;
        sent = true;
        form.submit();
      }, 5000);
    });
    get('undo-button').addEventListener('click', cancel);
  }
  window.addEventListener('pagehide', cancel);
  if (get('zoom')) {
    get('zoom').hidden = false;
    get('zoom-link').hidden = true;
    get('zoom').addEventListener('click', () => get('scan').classList.toggle('zoomed'));
  }
  document.addEventListener('keydown', event => {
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
