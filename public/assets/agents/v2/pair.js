// The page after an approval asks for its agent's state while the tab is shown, until the first document is sent: every 3
// seconds, 60 times at most, then every 15 seconds for 10 minutes more if it is still reading.
(() => {
  const root = document.querySelector('.pair[data-agent]');
  if (!root) return;
  const { agent, name } = root.dataset, heading = root.querySelector('h1'), text = root.querySelector('.acct-lead');
  let left = 100, timer;
  const say = words => { if (text.textContent !== words) text.textContent = words; };
  function show({ state, pages, collection }) {
    if (state === root.dataset.state) return;
    const [title, words] = state === 'reading'
      ? ['Reading its first document', pages ? `${name} is reading ${pages} ${pages === 1 ? 'page' : 'pages'} from ${collection}.`
        : `${name} has its first job, from ${collection}.`]
      : state === 'sent' ? ['First document sent', `${name} has sent its first document. Follow the rest on your Dashboard.`]
      : ['Connected', `${name} has its key and is asking for its first document.`];
    root.dataset.state = state;
    heading.lastChild.data = title;
    say(words);
    document.title = title + ' · Still Alone';
  }
  function next() {
    clearTimeout(timer);
    const { state } = root.dataset, slow = left <= 40;
    if (state === 'sent') return;
    if (left > 0 && (!slow || state === 'reading')) {
      if (!document.hidden) timer = setTimeout(ask, slow ? 15000 : 3000);
      return;
    }
    if (state === 'reading') say(`${name} is still on its first document. Follow it on your Dashboard.`);
    if (state === 'waiting') say('Still waiting. Check that your agent is running, then ask it for a new link.');
    root.classList.add('is-stopped');
  }
  async function ask() {
    left--;
    try {
      const response = await fetch('/pair/state?agent=' + encodeURIComponent(agent), { cache: 'no-store' });
      if (response.ok) show(await response.json());
      else if (response.status === 404) left = 0;
    } catch {}
    next();
  }
  document.addEventListener('visibilitychange', next);
  next();
})();
