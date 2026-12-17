// Draws the Roadmap's pencil line as the page scrolls. A stop the line has not reached gets .off.
// Reduced motion: the whole line at once and no .off, so every stop keeps the end state it is served with.
(() => {
  const host = document.querySelector('.stops'), svg = host.querySelector('.thread-svg');
  const [ghost, main] = svg.querySelectorAll('path'), [startDot, tip] = svg.querySelectorAll('circle');
  const stops = [...host.querySelectorAll('.stop')], rider = host.querySelector('.rider');
  const search = host.querySelector('.srch'), query = search.querySelector('.q'), words = query.textContent;
  const phone = matchMedia('(max-width:820px)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  let points, lengths, lowest, knots, total = 0, drawn = 0, frame = 0, reached = -1, carried = -1, gapLeft, gapRight, typing;

  // Seeded, so the hand-drawn wobble is the same on every visit.
  function wobble(seed, size) {
    const random = () => {
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    const [a, b, c] = [random() * 6.3, random() * 6.3, random() * 6.3];
    return s => size * (Math.sin(s * .021 + a) * .6 + Math.sin(s * .063 + b) * .3 + Math.sin(s * .17 + c) * .1 + (random() - .5) * .3);
  }
  const bezier = (a, b, c, d, t) => [0, 1].map(i =>
    (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]);

  function build() {
    const box = host.getBoundingClientRect(), weave = !phone.matches;
    const centres = stops.map(stop => {
      const r = stop.querySelector('.knot').getBoundingClientRect();
      return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
    });
    const [first, second] = centres, gap = weave ? Math.abs(second[0] - first[0]) : 0;
    gapLeft = Math.min(first[0], second[0]); gapRight = Math.max(first[0], second[0]);
    const start = weave ? [(gapLeft + gapRight) / 2, 12] : [first[0], Math.max(4, first[1] - 64)];
    const from = [start, ...centres], side = [0, 1, -1, 1, -1, 0];
    const base = [[...start, 0]], ends = [];
    centres.forEach((b, i) => {
      const a = from[i], fall = b[1] - a[1], sway = i % 2 ? 6 : -6;
      const c1 = weave ? [a[0] + side[i] * gap * .85, a[1] + fall * (side[i] ? .22 : .45)] : [a[0] + sway, a[1] + fall * .33];
      const c2 = weave ? [b[0] + side[i + 1] * gap * .85, b[1] - fall * (side[i + 1] ? .22 : .45)] : [b[0] - sway, b[1] - fall * .33];
      const n = Math.max(8, Math.ceil(Math.hypot(b[0] - a[0], fall) / 4));
      for (let k = 1; k <= n; k++) base.push([...bezier(a, c1, c2, b, k / n), Math.sqrt(Math.sin(Math.PI * k / n))]);
      ends.push(base.length - 1);
    });
    const shake = noise => base.map(([x, y, ease], i) => {
      const next = base[i + 1] || base[i], last = base[i - 1] || base[i];
      const dx = next[0] - last[0], dy = next[1] - last[1], off = noise(i * 4) * (ease || 0) / (Math.hypot(dx, dy) || 1);
      return [x - dy * off, y + dx * off];
    });
    const path = line => 'M' + line.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
    points = shake(wobble(11, 1.3));
    lengths = [0]; lowest = [points[0][1]];
    for (let i = 1; i < points.length; i++) {
      lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      lowest.push(Math.max(lowest[i - 1], points[i][1]));
    }
    total = lengths.at(-1);
    knots = ends.map(i => lengths[i]);
    svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    main.setAttribute('d', path(points)); ghost.setAttribute('d', path(shake(wobble(29, 2.1))));
    startDot.setAttribute('cx', start[0]); startDot.setAttribute('cy', start[1]);
  }

  // Linear interpolation of `to` where the rising list `from` passes `value`.
  function between(from, to, value) {
    let low = 0, high = from.length - 1;
    if (value <= from[0]) return to(0);
    if (value >= from[high]) return to(high);
    while (high - low > 1) { const mid = low + high >> 1; if (from[mid] <= value) low = mid; else high = mid; }
    const part = (value - from[low]) / (from[high] - from[low] || 1);
    return to(low) + (to(high) - to(low)) * part;
  }
  // The line's end follows a height 62% down the window.
  const target = () => calm.matches ? total : between(lowest, i => lengths[i], innerHeight * .62 - host.getBoundingClientRect().top);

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
    main.style.strokeDashoffset = ghost.style.strokeDashoffset = (1000 * (1 - drawn / total)).toFixed(2);
    const x = between(lengths, i => points[i][0], drawn), y = between(lengths, i => points[i][1], drawn);
    tip.setAttribute('cx', x); tip.setAttribute('cy', y);
    tip.style.opacity = drawn > 1 && drawn < total - 1 ? 1 : 0;
    const now = knots.filter(knot => drawn >= knot - 1).length;
    if (now !== reached) {
      stops.forEach((stop, i) => {
        const off = i >= now;
        if (stop.contains(search) && (reached < 0 ? off || !calm.matches : stop.classList.contains('off') !== off)) type(!off);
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
  calm.addEventListener('change', draw);
})();
