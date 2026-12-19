// The Roadmap's one script: the film, played in place as in pages.js, and the pencil line.
document.addEventListener('click', event => {
  const link = event.target.closest('a[data-film]');
  if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const frame = document.createElement('iframe'), fallback = document.createElement('a');
  frame.title = link.dataset.title;
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.src = 'https://www.youtube-nocookie.com/embed/' + link.dataset.film + '?autoplay=1';
  fallback.href = link.href;
  fallback.textContent = 'Watch on YouTube';
  link.closest('figure').querySelector('figcaption span').replaceWith(fallback);
  link.replaceWith(frame);
  frame.focus();
});

// Draws the line as the page scrolls. A stop the line has not reached gets .off.
// Reduced motion: the whole line at once and no .off, so every stop keeps the end state it is served with.
(() => {
  const host = document.querySelector('.stops'), svg = host.querySelector('.thread-svg');
  const line = svg.querySelector('path'), [startDot, tip] = svg.querySelectorAll('circle');
  const stops = [...host.querySelectorAll('.stop')], rider = host.querySelector('.rider');
  const search = host.querySelector('.srch'), query = search.querySelector('.q'), words = query.textContent;
  const phone = matchMedia('(max-width:820px)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  let knots, total = 0, drawn = 0, frame = 0, reached = -1, carried = -1, gapLeft, gapRight, typing;

  function build() {
    const box = host.getBoundingClientRect(), weave = !phone.matches;
    const centres = stops.map(stop => {
      const r = stop.querySelector('.knot').getBoundingClientRect();
      return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
    });
    const [first, second] = centres, gap = weave ? Math.abs(second[0] - first[0]) : 0;
    gapLeft = Math.min(first[0], second[0]); gapRight = Math.max(first[0], second[0]);
    const start = weave ? [(gapLeft + gapRight) / 2, 12] : [first[0], Math.max(4, first[1] - 64)];
    svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
    startDot.setAttribute('cx', start[0]); startDot.setAttribute('cy', start[1]);
    const side = [0, 1, -1, 1, -1, 0];
    let from = start, d = 'M' + start;
    knots = centres.map((to, i) => {
      const fall = to[1] - from[1], sway = i % 2 ? 6 : -6;
      const c1 = weave ? [from[0] + side[i] * gap * .85, from[1] + fall * (side[i] ? .22 : .45)] : [from[0] + sway, from[1] + fall * .33];
      const c2 = weave ? [to[0] + side[i + 1] * gap * .85, to[1] - fall * (side[i + 1] ? .22 : .45)] : [to[0] - sway, to[1] - fall * .33];
      line.setAttribute('d', d += `C${c1} ${c2} ${to}`);
      from = to;
      return line.getTotalLength();
    });
    total = knots.at(-1);
    line.style.strokeDasharray = total;
  }

  // The line's end follows a height 62% down the window. The line only ever goes down, so halving finds it.
  function target() {
    if (calm.matches) return total;
    const height = innerHeight * .62 - host.getBoundingClientRect().top;
    let low = 0, high = total;
    while (high - low > .5) { const mid = (low + high) / 2; if (line.getPointAtLength(mid).y < height) low = mid; else high = mid; }
    return low;
  }

  function type(on) {
    clearTimeout(typing);
    search.classList.toggle('untyped', !on || !calm.matches);
    query.textContent = on && calm.matches ? words : '';
    if (!on || calm.matches) return;
    let n = 0;
    const step = () => {
      query.textContent = words.slice(0, ++n);
      typing = n < words.length ? setTimeout(step, 55 + Math.random() * 55) : setTimeout(() => search.classList.remove('untyped'), 240);
    };
    typing = setTimeout(step, 380);
  }

  function render() {
    line.style.strokeDashoffset = total - drawn;
    const { x, y } = line.getPointAtLength(drawn);
    tip.setAttribute('cx', x); tip.setAttribute('cy', y);
    tip.style.opacity = drawn > 1 && drawn < total - 1 ? 1 : 0;
    const now = knots.filter(knot => drawn >= knot - 1).length;
    if (now !== reached) {
      stops.forEach((stop, i) => {
        const off = i >= now;
        if (stop.contains(search) && (reached < 0 || stop.classList.contains('off') !== off)) type(!off);
        stop.classList.toggle('off', off);
      });
      reached = now;
    }
    const i = now - 1;
    let show = !phone.matches && !calm.matches && i >= 0 && i < knots.length - 1 && drawn > knots[i] + 28 && drawn < knots[i + 1] - 22;
    if (show) {
      if (i !== carried) [...rider.children].forEach((load, k) => load.classList.toggle('is-carried', k === i));
      carried = i;
      // Keep the load inside the gap between the columns, so it never sits on a panel.
      const half = rider.children[i].offsetWidth / 2 + 10;
      show = gapRight - gapLeft >= half * 2;
      if (show) rider.style.transform = `translate(${Math.min(gapRight - half, Math.max(gapLeft + half, x)).toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    rider.classList.toggle('show', show);
  }

  function tick() {
    frame = 0;
    const end = target(), left = end - drawn;
    drawn = calm.matches || Math.abs(left) < .6 ? end : drawn + left * .2;
    render();
    if (drawn !== end) draw();
  }
  const draw = () => { if (total) frame ||= requestAnimationFrame(tick); };
  const rebuild = () => { build(); drawn = target(); render(); };

  // The observer also reports once at the start, after the first layout, so nothing here forces one.
  const sizes = new ResizeObserver(rebuild);
  for (const el of [host, ...stops]) sizes.observe(el);
  addEventListener('scroll', draw, { passive: true });
  addEventListener('resize', draw, { passive: true });
  calm.addEventListener('change', () => { if (calm.matches) type(true); draw(); });
})();
