(() => {
  const root = document.querySelector('.archive-page');
  if (!root) return;
  const filterButton = root.querySelector('[data-filters]');
  const filters = root.querySelector('#archive-filters');
  if (filterButton && filters) {
    filters.hidden = true;
    filterButton.setAttribute('aria-expanded', String(!filters.hidden));
    filterButton.addEventListener('click', () => {
      filters.hidden = !filters.hidden;
      filterButton.setAttribute('aria-expanded', String(!filters.hidden));
    });
  }
  const select = country => {
    root.querySelectorAll('[data-country]').forEach(link => link.classList.toggle('on', link.dataset.country === country));
  };
  const selectedCountry = new URLSearchParams(location.search).get('country') || '';
  root.querySelectorAll('[data-country]').forEach(link => {
    const card = [...root.querySelectorAll('[data-atlas-card]')].find(card => card.dataset.atlasCard === link.dataset.country);
    const show = () => {
      root.querySelectorAll('[data-atlas-card]').forEach(item => item.classList.remove('show'));
      if (card && link.closest('#circles')) card.classList.add('show');
      select(link.dataset.country);
    };
    const hide = () => { if (card) card.classList.remove('show'); select(selectedCountry); };
    link.addEventListener('pointerenter', show);
    link.addEventListener('pointerleave', hide);
    link.addEventListener('focus', show);
    link.addEventListener('blur', hide);
    link.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  });
  root.querySelectorAll('.seg').forEach(group => {
    group.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const inputs = [...group.querySelectorAll('input')];
      const selected = inputs.indexOf(event.target);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? inputs.length - 1 : (selected + (event.key === 'ArrowRight' ? 1 : -1) + inputs.length) % inputs.length;
      event.preventDefault(); inputs[next].checked = true; inputs[next].focus();
    });
  });
  root.querySelectorAll('[data-file-sort],[data-col-sort]').forEach(button => {
    button.addEventListener('click', () => {
      const table = button.closest('table'), column = Number(button.dataset.fileSort ?? button.dataset.colSort);
      const direction = button.dataset.direction === 'asc' ? 'desc' : 'asc';
      table.querySelectorAll('th').forEach(heading => heading.removeAttribute('aria-sort'));
      table.querySelectorAll('[data-file-sort],[data-col-sort]').forEach(other => { delete other.dataset.direction; });
      button.dataset.direction = direction;
      button.closest('th').setAttribute('aria-sort', direction === 'asc' ? 'ascending' : 'descending');
      const key = cell => cell.dataset.sort !== undefined ? Number(cell.dataset.sort) : cell.textContent.trim();
      for (const body of table.tBodies) {
        const rows = [...body.rows].filter(row => row.classList.contains('row'));
        rows.sort((a, b) => {
          const x = key(a.cells[column]), y = key(b.cells[column]);
          return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * (direction === 'asc' ? 1 : -1);
        });
        body.append(...rows);
      }
    });
  });
  const chart = root.querySelector('[data-years]');
  if (chart) {
    const years = JSON.parse(chart.dataset.years), first = years[0].year, last = years.at(-1).year;
    const form = chart.closest('form'), from = form.elements.from, to = form.elements.to;
    let anchor;
    const update = (a, b) => {
      from.value = Math.max(first, Math.min(a, b)); to.value = Math.min(last, Math.max(a, b));
      const total = years.filter(item => item.year >= +from.value && item.year <= +to.value).reduce((sum, item) => sum + item.n, 0);
      const formatted = total.toLocaleString('en-US');
      form.querySelector('[data-year-documents]').textContent = formatted;
      form.querySelector('[data-year-finished]').textContent = formatted;
      form.querySelector('[data-year-share]').textContent = total ? '100%' : '—';
      const selection = chart.querySelector('.yb-sel'), width = 1000 / years.length;
      selection.setAttribute('x', (+from.value - first) * width);
      selection.setAttribute('width', (+to.value - +from.value + 1) * width);
    };
    const yearAt = event => Math.max(first, Math.min(last, first + Math.floor((event.clientX - chart.getBoundingClientRect().left) / chart.clientWidth * years.length)));
    chart.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      anchor = yearAt(event); chart.setPointerCapture(event.pointerId); event.preventDefault(); chart.focus(); update(anchor, anchor);
    });
    chart.addEventListener('pointermove', event => { if (anchor !== undefined) update(anchor, yearAt(event)); });
    chart.addEventListener('pointerup', () => { anchor = undefined; });
    chart.addEventListener('pointercancel', () => { anchor = undefined; });
    chart.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 1 : -1;
      if (event.shiftKey) update(+from.value, Math.max(+from.value, Math.min(last, +to.value + step)));
      else if (+from.value + step >= first && +to.value + step <= last) update(+from.value + step, +to.value + step);
    });
    [from, to].forEach(input => input.addEventListener('change', () => update(+from.value, +to.value)));
  }
  root.querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      const feedback = button.parentElement.querySelector('[role=status]');
      if (feedback) feedback.textContent = 'Link copied';
    } catch { /* Keep the citation readable and selectable. */ }
  }));
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !event.target.closest('input,textarea,select,[contenteditable]')) {
      const input = root.querySelector('#archive-query');
      if (input) { event.preventDefault(); input.focus(); }
    }
  });
})();
