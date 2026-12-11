// Minimal stand-in for the Claude dashboard runtime, so the page runs on its own.
window.dash = (function () {
  // Data lives in data.js (window.OM_DATA), one CSV text per table.
  const read = (id) => d3.csvParse(window.OM_DATA[id].trim());
  const src = {};
  ['programs', 'stages', 'systems', 'services', 'milestones'].forEach((k) => { src[k] = read(k); });
  // demand is stored one row per demand line with a column per month; expand to one row per month.
  const wide = read('demand');
  const months = wide.columns.filter((c) => /^\d{4}-\d{2}$/.test(c));
  const long = [];
  wide.forEach((r) => months.forEach((m) => {
    if (r[m] === '' || r[m] == null) return;
    const q = +r[m];
    const cost = r.unit_cost_k === '' || r.unit_cost_k == null ? q : Math.round(q * +r.unit_cost_k);
    long.push({ month: m, program: r.program, stage: r.stage, system: r.system, resource: r.resource, qty: String(q), cost_k: String(cost) });
  }));
  long.columns = ['month', 'program', 'stage', 'system', 'resource', 'qty', 'cost_k'];
  src.demand = long;
  const calcs = {}, cache = {}, draws = [], onDatas = [];
  const DEFAULTS = { program: '', system: 'WFS', group: 'program', op: 'A' };
  let params = Object.assign({}, DEFAULTS), version = 0;
  const api = {
    colors: ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)'],
    data(id) {
      if (src[id]) return { status: 'ok', data: src[id], columns: src[id].columns };
      const c = calcs[id];
      if (!c) return { status: 'missing', data: [] };
      if (!cache[id] || cache[id].v !== version) {
        try { cache[id] = { v: version, value: c.fn(...c.inputs.map((i) => api.data(i).data)) }; }
        catch (e) { console.error(e); return { status: 'error', data: null, message: String(e) }; }
      }
      return { status: 'ok', data: cache[id].value };
    },
    calc(id, def) { calcs[id] = def; },
    loader() {},
    draw(name, fn) { if (typeof fn === 'function' || (fn && typeof fn === 'object')) draws.push([name, fn]); else render(); },
    onData(fn) { onDatas.push(fn); try { fn(); } catch (e) { console.error(e); } },
    params() { return Object.assign({}, params); },
    setParams(o) {
      Object.keys(o).forEach((k) => { if (o[k] === null || o[k] === undefined) params[k] = DEFAULTS[k]; else params[k] = o[k]; });
      version++; render();
    },
    resetParams() { params = Object.assign({}, DEFAULTS); version++; render(); },
    setLink(id) { try { history.replaceState(null, '', '#' + id); } catch (e) {} },
    refresh() {},
  };
  function render() {
    onDatas.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    draws.forEach(([name, fn]) => {
      document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
        if (el.closest('[hidden]')) return;
        try {
          if (typeof fn === 'function') fn(el);
          else { if (!el.__made) { el.replaceChildren(); el.__made = fn.mount ? fn.mount(el) : true; } if (fn.update) fn.update(el, el.__made); }
        } catch (e) { console.error('draw ' + name, e); }
      });
    });
  }
  api._render = render;
  let t = null;
  const later = () => { clearTimeout(t); t = setTimeout(render, 60); };
  window.addEventListener('resize', later);
  document.addEventListener('DOMContentLoaded', () => {
    new MutationObserver(later).observe(document.getElementById('dash-root'), { attributes: true, attributeFilter: ['hidden'], subtree: true });
  });
  return api;
})();
