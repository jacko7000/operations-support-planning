(function () {
  const OM = (window.OM = {});

  // ---------- shared helpers ----------
  OM.params = function () {
    const p = dash.params() || {};
    return { program: p.program || '', system: p.system || 'WFS', group: p.group || 'program', op: p.op || 'A' };
  };
  OM.isMoney = (s) => s === 'SUP' || s === 'INF';
  OM.unitWord = (s) => (OM.isMoney(s) ? '$k' : s === 'FLT' ? 'units' : 'FTE');
  OM.fmt = d3.format(',');
  OM.n = (v) => OM.fmt(Math.round(v));
  OM.parseMonth = d3.utcParse('%Y-%m');
  OM.fmtMonth = d3.utcFormat('%b %Y');
  OM.fmtMonthShort = d3.utcFormat('%b %y');
  OM.monthLabel = (m) => OM.fmtMonth(OM.parseMonth(m));

  const parsed = new WeakMap();
  OM.parse = function (data) {
    if (!Array.isArray(data)) return [];
    if (parsed.has(data)) return parsed.get(data);
    const rows = data.map((r) => ({
      month: String(r.month), program: String(r.program), stage: String(r.stage),
      system: String(r.system), resource: String(r.resource), qty: +r.qty || 0, cost: +r.cost_k || 0,
    }));
    parsed.set(data, rows);
    return rows;
  };
  OM.months = function (rows) {
    return Array.from(new Set(rows.map((r) => r.month))).sort();
  };
  OM.sorted = (data) => (Array.isArray(data) ? data.slice().sort((a, b) => (+a.order || 0) - (+b.order || 0)) : []);

  // Monthly totals and summary stats for a set of demand rows
  OM.stats = function (rows, months, field) {
    const f = field || 'qty';
    const t = new Map(months.map((m) => [m, 0]));
    rows.forEach((r) => t.set(r.month, (t.get(r.month) || 0) + r[f]));
    let peak = -Infinity, pm = null, low = Infinity, lm = null, sum = 0;
    months.forEach((m) => {
      const v = t.get(m);
      sum += v;
      if (v > peak) { peak = v; pm = m; }
      if (v < low) { low = v; lm = m; }
    });
    return { totals: t, peak, peak_month: pm, low, low_month: lm, avg: months.length ? sum / months.length : 0, sum };
  };

  OM.colors = () => (dash.colors && dash.colors.length ? dash.colors : ['currentColor']);
  OM.color = (i) => { const c = OM.colors(); return c[((i % c.length) + c.length) % c.length]; };
  OM.programColor = function (pid) {
    const pr = dash.data('programs');
    const list = pr.status === 'ok' && Array.isArray(pr.data) ? pr.data.map((p) => p.program) : ['A', 'B', 'C'];
    return OM.color(Math.max(0, list.indexOf(pid)));
  };

  // Status helper for drawings: returns true when every source is ready
  OM.ready = function (el, ids, emptyText) {
    const ds = ids.map((id) => dash.data(id));
    if (ds.every((d) => d.status === 'ok')) { el.classList.remove('dash-skeleton'); return true; }
    if (ds.some((d) => d.status === 'loading')) { el.replaceChildren(); el.textContent = emptyText === undefined ? '—' : emptyText; return false; }
    el.classList.remove('dash-skeleton');
    el.replaceChildren();
    if (ds.some((d) => d.status === 'error' || d.status === 'missing')) {
      const p = document.createElement('div'); p.className = 'om-fail';
      p.textContent = 'This part couldn’t load its data.';
      el.append(p);
    } else { el.textContent = '—'; }
    return false;
  };

  OM.el = function (tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  };
  // A number with its data marks
  OM.mark = function (tag, source, field, where, text) {
    const e = OM.el(tag, null, text);
    e.setAttribute('data-source', source);
    e.setAttribute('data-field', field);
    if (where) e.setAttribute('data-where', where);
    return e;
  };

  // Tooltip inside a drawing element
  OM.tip = function (host) {
    let t = host.querySelector(':scope > .om-tip');
    if (!t) { t = OM.el('div', 'om-tip'); t.hidden = true; host.append(t); }
    return {
      show(nodes, x, y) {
        t.replaceChildren(...nodes);
        t.hidden = false;
        const hw = host.clientWidth, tw = t.offsetWidth, th = t.offsetHeight;
        let left = x + 14; if (left + tw > hw) left = Math.max(0, x - tw - 14);
        let top = y - th / 2; if (top < 0) top = 0;
        t.style.left = left + 'px'; t.style.top = top + 'px';
      },
      hide() { t.hidden = true; },
    };
  };
  OM.tipRow = function (color, label, value) {
    const r = OM.el('div', 'om-tip-r');
    const l = OM.el('span');
    if (color) { const i = OM.el('i'); i.style.background = color; l.append(i); }
    l.append(document.createTextNode(label));
    r.append(l, OM.el('span', null, value));
    return r;
  };

  // ---------- calculations (readers can inspect these in Sources) ----------
  dash.calc('headline', {
    inputs: ['demand', 'programs', 'systems'],
    title: 'Headline: workforce peak and most volatile support system',
    description: 'All operations combined. Workforce peak month and the operation with the most FTE in it; the support system whose busiest month is the largest multiple of its quietest.',
    fn: (demand, programs, systems) => {
      const rows = OM.parse(demand); const months = OM.months(rows);
      if (!months.length) return [];
      const wfs = rows.filter((r) => r.system === 'WFS');
      const s = OM.stats(wfs, months);
      const byProg = d3.rollup(wfs.filter((r) => r.month === s.peak_month), (v) => d3.sum(v, (r) => r.qty), (r) => r.program);
      const topP = d3.greatest(Array.from(byProg), (d) => d[1]);
      const pname = (programs.find((p) => p.program === (topP && topP[0])) || {}).name || '';
      let best = null;
      systems.forEach((sy) => {
        const st = OM.stats(rows.filter((r) => r.system === sy.system), months);
        if (st.low > 0) {
          const sw = st.peak / st.low;
          if (!best || sw > best.sw) best = { name: sy.name, sw };
        }
      });
      return [{
        wfs_peak: Math.round(s.peak),
        wfs_peak_month: OM.monthLabel(s.peak_month),
        top_program: pname,
        volatile_system: best ? best.name : '',
        volatile_swing: best ? Math.round(best.sw * 10) / 10 : null,
      }];
    },
  });

  dash.calc('system_kpis', {
    inputs: ['demand'],
    title: 'Support system peak, average and quietest month',
    description: 'Monthly total per support system for the operations selected on the page, in its own unit.',
    fn: (demand) => {
      const prog = (dash.params() || {}).program || '';
      const all = OM.parse(demand); const months = OM.months(all);
      const rows = prog ? all.filter((r) => r.program === prog) : all;
      const out = [];
      d3.group(rows, (r) => r.system).forEach((v, sys) => {
        const s = OM.stats(v, months);
        out.push({
          key: sys, peak: Math.round(s.peak), peak_month: OM.monthLabel(s.peak_month),
          avg: Math.round(s.avg), low: Math.round(s.low), low_month: OM.monthLabel(s.low_month),
          swing: s.low > 0 ? Math.round((s.peak / s.low) * 10) / 10 : null,
        });
      });
      return out;
    },
  });

  dash.calc('cell_stats', {
    inputs: ['demand'],
    title: 'Value chain × support system peaks',
    description: 'For each value-chain stage and support system: peak and average month for the selected operations, and that cell’s share (%) of the support system’s total.',
    fn: (demand) => {
      const prog = (dash.params() || {}).program || '';
      const all = OM.parse(demand); const months = OM.months(all);
      const rows = prog ? all.filter((r) => r.program === prog) : all;
      const sysTotal = d3.rollup(rows, (v) => d3.sum(v, (r) => r.qty), (r) => r.system);
      const out = [];
      d3.group(rows, (r) => r.stage + '.' + r.system).forEach((v, key) => {
        const s = OM.stats(v, months);
        const tot = sysTotal.get(v[0].system) || 0;
        out.push({ key, stage: v[0].stage, system: v[0].system, peak: Math.round(s.peak), avg: Math.round(s.avg), share: tot ? Math.round((s.sum / tot) * 100) : 0 });
      });
      return out;
    },
  });

  dash.calc('program_needs', {
    inputs: ['demand', 'programs', 'stages'],
    title: 'What the selected support system provides to each operation',
    description: 'For the support system picked on the page: each operation’s peak, average and quietest month, and the value-chain stage that draws most on it.',
    fn: (demand, programs, stages) => {
      const p = dash.params() || {};
      const sys = p.system || 'WFS'; const prog = p.program || '';
      const all = OM.parse(demand); const months = OM.months(all);
      const rows = all.filter((r) => r.system === sys && (!prog || r.program === prog));
      const out = [];
      programs.forEach((pg) => {
        const v = rows.filter((r) => r.program === pg.program);
        if (!v.length) return;
        const s = OM.stats(v, months);
        const byStage = d3.rollup(v, (x) => d3.sum(x, (r) => r.qty), (r) => r.stage);
        const top = d3.greatest(Array.from(byStage), (d) => d[1]);
        const stName = (stages.find((st) => st.stage === (top && top[0])) || {}).name || '';
        out.push({ key: pg.program, program_name: pg.name, peak: Math.round(s.peak), peak_month: OM.monthLabel(s.peak_month), avg: Math.round(s.avg), low: Math.round(s.low), top_stage: stName });
      });
      return out;
    },
  });

  dash.calc('stage_mix', {
    inputs: ['demand', 'stages'],
    title: 'Selected support system by value-chain stage',
    description: 'Average monthly demand on the selected support system from each value-chain stage, and its share (%) of the total, for the selected operations.',
    fn: (demand, stages) => {
      const p = dash.params() || {};
      const sys = p.system || 'WFS'; const prog = p.program || '';
      const all = OM.parse(demand); const months = OM.months(all);
      const rows = all.filter((r) => r.system === sys && (!prog || r.program === prog));
      const tot = d3.sum(rows, (r) => r.qty);
      const out = [];
      OM.sorted(stages).forEach((st) => {
        const v = rows.filter((r) => r.stage === st.stage);
        if (!v.length) return;
        const sum = d3.sum(v, (r) => r.qty);
        out.push({ key: st.stage, stage_name: st.name, resources: Array.from(new Set(v.map((r) => r.resource))).join(', '), avg: Math.round(sum / months.length), share: tot ? Math.round((sum / tot) * 100) : 0 });
      });
      return out;
    },
  });

  dash.calc('op_kpis', {
    inputs: ['demand'],
    title: 'Selected operation: peak per support system',
    description: 'For the operation picked on the Operations tab: each support system’s peak month and average month.',
    fn: (demand) => {
      const op = (dash.params() || {}).op || 'A';
      const all = OM.parse(demand); const months = OM.months(all);
      const rows = all.filter((r) => r.program === op);
      const out = [];
      d3.group(rows, (r) => r.system).forEach((v, sys) => {
        const s = OM.stats(v, months);
        out.push({ key: sys, peak: Math.round(s.peak), peak_month: OM.monthLabel(s.peak_month), avg: Math.round(s.avg) });
      });
      return out;
    },
  });

  // ---------- tabs, links, controls ----------
  const TABS = ['map', 'systems', 'operations'];
  OM.goTab = function (id, noLink) {
    if (!TABS.includes(id)) return;
    TABS.forEach((t) => document.querySelectorAll('#' + t).forEach((s) => { s.hidden = t !== id; }));
    document.querySelectorAll('.om-tab').forEach((b) => {
      const on = b.getAttribute('data-tab') === id;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('#programFilterBar').forEach((f) => { f.hidden = id === 'operations'; });
    if (!noLink) dash.setLink(id);
  };
  document.querySelectorAll('.om-tab').forEach((b) => {
    b.addEventListener('click', () => OM.goTab(b.getAttribute('data-tab')));
  });
  const start = (location.hash || '').replace('#', '');
  if (TABS.includes(start)) OM.goTab(start, true);

  document.querySelectorAll('#groupBy').forEach((s) => {
    s.addEventListener('change', () => dash.setParams({ group: s.value }));
  });
  dash.onData(() => {
    const g = OM.params().group;
    document.querySelectorAll('#groupBy').forEach((s) => { if (document.activeElement !== s) s.value = g; });
  });

  // Print every tab on its own page
  let beforePrintTab = null;
  window.addEventListener('beforeprint', () => {
    if (beforePrintTab !== null) return;
    beforePrintTab = TABS.find((t) => { const s = document.getElementById(t); return s && !s.hidden; }) || 'map';
    TABS.forEach((t) => document.querySelectorAll('#' + t).forEach((s) => { s.hidden = false; }));
  });
  window.addEventListener('afterprint', () => {
    if (beforePrintTab === null) return;
    const t = beforePrintTab; beforePrintTab = null;
    OM.goTab(t, true);
  });
})();
