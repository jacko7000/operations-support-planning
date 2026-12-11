(function () {
  const OM = window.OM;

  // ---------- reusable chart pieces ----------
  OM.moneyTick = (v) => (v === 0 ? '$0' : v >= 1000 ? '$' + d3.format('.1~f')(v / 1000) + 'M' : '$' + d3.format(',')(v) + 'k');
  OM.valFmt = (sys) => (OM.isMoney(sys) ? (v) => '$' + OM.n(v) + 'k' : (v) => OM.n(v) + ' ' + OM.unitWord(sys));
  OM.tickFmt = (sys) => (OM.isMoney(sys) ? OM.moneyTick : (v) => d3.format(',')(v));

  OM.legend = function (items, msNote) {
    const leg = OM.el('div', 'om-legend');
    items.forEach((it) => {
      const s = OM.el('span', 'om-key'); const i = OM.el('i'); i.style.background = it.color;
      s.append(i, document.createTextNode(it.label)); leg.append(s);
    });
    if (msNote) {
      const s = OM.el('span', 'om-key om-ms'); const i = OM.el('i'); i.style.background = 'var(--cds-chart-reference)';
      s.append(i, document.createTextNode(msNote)); leg.append(s);
    }
    return leg;
  };

  // Stacked area over months. host must be position:relative and already in the page.
  OM.areaChart = function (host, o) {
    host.replaceChildren();
    const W = Math.max(220, host.clientWidth || 600);
    const H = o.height || 300;
    const n = o.months.length;
    const data = o.months.map((m) => { const d = { month: m }; o.keys.forEach((k) => { d[k] = o.val(k, m) || 0; }); return d; });
    const series = d3.stack().keys(o.keys)(data);
    const topV = d3.max(data, (d) => d3.sum(o.keys, (k) => d[k])) || 1;
    const hasMs = o.milestones && o.milestones.length;
    const mt = hasMs ? 18 : 6, mb = 22, mr = 10;
    const y = d3.scaleLinear().domain([0, topV]).nice(o.compact ? 3 : 5).range([H - mb, mt]);
    const yt = y.ticks(o.compact ? 3 : 5);
    const ml = Math.max(...yt.map((t) => o.tickFmt(t).length)) * 7 + 10;
    const x = d3.scaleLinear().domain([0, Math.max(1, n - 1)]).range([ml, W - mr]);

    const svg = d3.select(host).append('svg').attr('width', W).attr('height', H)
      .attr('role', 'img').attr('aria-label', o.aria || 'Stacked area chart of monthly demand');
    const ax = svg.append('g').attr('class', 'om-axis');
    ax.selectAll('line').data(yt).join('line')
      .attr('x1', ml).attr('x2', W - mr).attr('y1', (d) => y(d)).attr('y2', (d) => y(d))
      .style('stroke', 'var(--cds-chart-grid)');
    ax.selectAll('text.ty').data(yt).join('text').attr('class', 'ty')
      .attr('x', ml - 6).attr('y', (d) => y(d)).attr('dy', '0.32em').attr('text-anchor', 'end').text(o.tickFmt);
    const step = W < 420 ? 12 : W < 760 ? 6 : 3;
    const xt = d3.range(0, n).filter((i) => i % step === 0);
    ax.selectAll('text.tx').data(xt).join('text').attr('class', 'tx')
      .attr('x', (i) => x(i)).attr('y', H - mb + 15)
      .attr('text-anchor', (i) => (i === 0 ? 'start' : 'middle'))
      .text((i) => OM.fmtMonthShort(OM.parseMonth(o.months[i])));

    const area = d3.area().x((d, i) => x(i)).y0((d) => y(d[0])).y1((d) => y(d[1]));
    svg.append('g').selectAll('path').data(series).join('path')
      .attr('d', area)
      .style('fill', (d) => o.color(d.key))
      .style('fill-opacity', (d) => (o.focus && d.key !== o.focus ? 0.25 : 0.88))
      .style('stroke', 'var(--color-bg)').style('stroke-width', 0.6);
    svg.append('line').attr('x1', ml).attr('x2', W - mr).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-axis)');

    if (hasMs) {
      const g = svg.append('g');
      o.milestones.forEach((m) => {
        const i = o.months.indexOf(m.month); if (i < 0) return;
        const xx = x(i); const c = o.msColor(m.program);
        g.append('line').attr('x1', xx).attr('x2', xx).attr('y1', mt - 6).attr('y2', H - mb)
          .style('stroke', c).style('stroke-dasharray', '3 3').style('stroke-width', 1).style('opacity', 0.8);
        g.append('path').attr('d', d3.symbol(d3.symbolDiamond, 42)()).attr('transform', `translate(${xx},${mt - 9})`).style('fill', c);
      });
    }

    const rule = svg.append('line').attr('y1', mt).attr('y2', H - mb)
      .style('stroke', 'var(--cds-chart-reference)').style('visibility', 'hidden').style('pointer-events', 'none');
    const tip = OM.tip(host);
    svg.append('rect').attr('x', ml).attr('y', 0).attr('width', Math.max(0, W - mr - ml)).attr('height', H)
      .style('fill', 'transparent').style('touch-action', 'pan-y')
      .on('pointermove', (ev) => {
        const [px, py] = d3.pointer(ev, svg.node());
        const i = Math.max(0, Math.min(n - 1, Math.round(x.invert(px))));
        rule.attr('x1', x(i)).attr('x2', x(i)).style('visibility', 'visible');
        const d = data[i];
        const nodes = [OM.el('div', 'om-tip-h', OM.monthLabel(o.months[i]))];
        nodes.push(OM.tipRow(null, 'Total', o.valFmt(d3.sum(o.keys, (k) => d[k]))));
        o.keys.slice().reverse().forEach((k) => { if (d[k] > 0) nodes.push(OM.tipRow(o.color(k), o.label(k), o.valFmt(d[k]))); });
        (o.milestones || []).filter((m) => m.month === o.months[i]).forEach((m) => {
          nodes.push(OM.el('div', 'om-tip-m', '◆ ' + (o.progName ? o.progName(m.program) + ': ' : '') + m.milestone));
        });
        tip.show(nodes, x(i), py);
      })
      .on('pointerleave', () => { rule.style('visibility', 'hidden'); tip.hide(); });
  };

  // Value-chain activity strips for one or more operations
  OM.timeline = function (host, progIds) {
    host.replaceChildren();
    const all = OM.parse(dash.data('demand').data);
    const months = OM.months(all); const n = months.length;
    const stages = OM.sorted(dash.data('stages').data);
    const programs = (dash.data('programs').data || []).filter((p) => progIds.includes(p.program));
    const ms = dash.data('milestones').data || [];
    const cost = d3.rollup(all, (v) => d3.sum(v, (r) => r.cost), (r) => r.program, (r) => r.stage, (r) => r.month);
    const wfs = d3.rollup(all.filter((r) => r.system === 'WFS'), (v) => d3.sum(v, (r) => r.qty), (r) => r.program, (r) => r.stage, (r) => r.month);
    const stageMax = new Map();
    cost.forEach((byS) => byS.forEach((byM, s) => { stageMax.set(s, Math.max(stageMax.get(s) || 0, d3.max(Array.from(byM.values())) || 0)); }));
    const pName = new Map((dash.data('programs').data || []).map((p) => [p.program, p.name]));
    const sName = new Map(stages.map((s) => [s.stage, s.name]));

    const W = Math.max(260, host.clientWidth || 600);
    const ml = W < 480 ? 62 : 84, mr = 4, rowH = 12, gap = 3, head = 18;
    const cw = (W - ml - mr) / n;
    const blockH = 18 + 16 + stages.length * (rowH + gap) + 12;
    const H = head + programs.length * blockH;
    const svg = d3.select(host).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', 'Monthly activity by value-chain stage for ' + programs.map((p) => p.name).join(', '));

    months.forEach((m, i) => {
      if (!m.endsWith('-01')) return;
      const xx = ml + i * cw;
      svg.append('text').attr('class', 'om-lab').attr('x', xx + 2).attr('y', 11).text(m.slice(0, 4));
      svg.append('line').attr('x1', xx).attr('x2', xx).attr('y1', 2).attr('y2', H).style('stroke', 'var(--cds-chart-grid)');
    });

    programs.forEach((p, pi) => {
      const y0 = head + pi * blockH;
      const col = OM.programColor(p.program);
      svg.append('text').attr('x', 0).attr('y', y0 + 13)
        .style('fill', 'var(--color-fg)').style('font-size', '13px').style('font-weight', 500).style('font-family', 'var(--font-anthropic-sans)')
        .text(p.name + ' · ' + p.profile);
      const my = y0 + 26;
      svg.append('text').attr('class', 'om-lab').attr('x', ml - 6).attr('y', my).attr('dy', '0.32em').attr('text-anchor', 'end').text('Milestones');
      ms.filter((m) => m.program === p.program).forEach((m) => {
        const i = months.indexOf(m.month); if (i < 0) return;
        svg.append('path').datum({ t: 'ms', p: p.program, m: m.month, label: m.milestone })
          .attr('d', d3.symbol(d3.symbolDiamond, 64)()).attr('transform', `translate(${ml + (i + 0.5) * cw},${my})`)
          .style('fill', col).style('stroke', 'var(--color-bg)').style('cursor', 'default');
      });
      stages.forEach((s, si) => {
        const ry = y0 + 36 + si * (rowH + gap);
        svg.append('text').attr('class', 'om-lab').attr('x', ml - 6).attr('y', ry + rowH / 2).attr('dy', '0.32em').attr('text-anchor', 'end').text(s.name);
        svg.append('rect').attr('x', ml).attr('y', ry).attr('width', W - ml - mr).attr('height', rowH)
          .style('fill', 'var(--color-border-line)').style('opacity', 0.35);
        const mx = stageMax.get(s.stage) || 1;
        months.forEach((m, i) => {
          const v = (cost.get(p.program) && cost.get(p.program).get(s.stage) && cost.get(p.program).get(s.stage).get(m)) || 0;
          if (!v) return;
          const w = (wfs.get(p.program) && wfs.get(p.program).get(s.stage) && wfs.get(p.program).get(s.stage).get(m)) || 0;
          svg.append('rect').datum({ t: 'cell', p: p.program, s: s.stage, m, v, w })
            .attr('x', ml + i * cw).attr('y', ry).attr('width', Math.max(1, cw - 1)).attr('height', rowH)
            .style('fill', col).style('fill-opacity', 0.08 + 0.92 * Math.sqrt(v / mx));
        });
      });
    });

    const tip = OM.tip(host);
    svg.on('pointermove', (ev) => {
      const d = ev.target && ev.target.__data__;
      if (!d || !d.t) { tip.hide(); return; }
      const [px, py] = d3.pointer(ev, host);
      if (d.t === 'ms') {
        tip.show([OM.el('div', 'om-tip-h', pName.get(d.p) + ' · ' + OM.monthLabel(d.m)), OM.el('div', null, '◆ ' + d.label)], px, py);
      } else {
        tip.show([
          OM.el('div', 'om-tip-h', pName.get(d.p) + ' · ' + sName.get(d.s) + ' · ' + OM.monthLabel(d.m)),
          OM.tipRow(null, 'All support systems', '$' + OM.n(d.v) + 'k'),
          OM.tipRow(null, 'Workforce', OM.n(d.w) + ' FTE'),
        ], px, py);
      }
    });
    svg.on('pointerleave', () => tip.hide());
  };

  // ---------- header ----------
  dash.draw('lede', (el) => {
    const h = dash.data('headline');
    const row = h.status === 'ok' && Array.isArray(h.data) ? h.data[0] : null;
    if (!row) { el.textContent = '—'; return; }
    const k = el.getAttribute('data-k'); const v = row[k];
    if (v === null || v === undefined || v === '') el.textContent = '—';
    else if (k === 'volatile_swing') el.textContent = d3.format('.1f')(v);
    else el.textContent = typeof v === 'number' ? OM.n(v) : String(v);
  });

  dash.draw('programFilter', (el) => {
    const pr = dash.data('programs');
    const cur = OM.params().program;
    const opts = [{ v: '', l: 'All operations' }].concat(pr.status === 'ok' ? pr.data.map((p) => ({ v: p.program, l: p.name })) : []);
    el.replaceChildren(...opts.map((o) => {
      const b = OM.el('button', 'om-chip' + (o.v === cur ? ' is-on' : '')); b.type = 'button';
      if (o.v) { const i = OM.el('i'); i.style.background = OM.programColor(o.v); b.append(i); }
      b.append(document.createTextNode(o.l));
      b.setAttribute('aria-pressed', o.v === cur ? 'true' : 'false');
      b.addEventListener('click', () => dash.setParams({ program: o.v || null }));
      return b;
    }));
  });

  // ---------- operating model tab ----------
  dash.draw('matrix', (el) => {
    if (!OM.ready(el, ['cell_stats', 'demand', 'services', 'stages', 'systems'], '')) return;
    const P = OM.params();
    const all = OM.parse(dash.data('demand').data); const months = OM.months(all);
    const rows = P.program ? all.filter((r) => r.program === P.program) : all;
    const stages = OM.sorted(dash.data('stages').data); const systems = OM.sorted(dash.data('systems').data);
    const svc = new Map((dash.data('services').data || []).map((s) => [s.stage + '.' + s.system, s.service]));
    const cells = new Map((dash.data('cell_stats').data || []).map((c) => [c.key, c]));
    const monthly = d3.rollup(rows, (v) => d3.sum(v, (r) => r.qty), (r) => r.stage + '.' + r.system, (r) => r.month);

    const grid = OM.el('div', 'om-mx');
    grid.append(OM.el('div', 'om-mx-corner', 'Support system ↓   Value chain →'));
    stages.forEach((s) => { const h = OM.el('div', 'om-mx-stage'); h.append(OM.el('b', null, s.name), OM.el('span', null, s.full_name)); grid.append(h); });
    systems.forEach((sy, yi) => {
      const lab = OM.el('div', 'om-mx-sys'); lab.append(OM.el('b', null, sy.name), OM.el('span', null, sy.unit)); grid.append(lab);
      stages.forEach((s) => {
        const key = s.stage + '.' + sy.system; const c = cells.get(key);
        const b = OM.el('button', 'om-mx-cell'); b.type = 'button';
        b.append(OM.el('div', 'om-mx-svc', svc.get(key) || ''));
        if (c) {
          const pct = Math.round(5 + Math.min(c.share, 60) * 0.65);
          b.style.background = `color-mix(in srgb, ${OM.color(yi)} ${pct}%, var(--color-bg))`;
          const series = months.map((m) => (monthly.get(key) && monthly.get(key).get(m)) || 0);
          const mx = d3.max(series) || 1;
          const pts = series.map((v, i) => [(i / Math.max(1, series.length - 1)) * 100, 24 - (v / mx) * 21]);
          const NS = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(NS, 'svg');
          svg.setAttribute('viewBox', '0 0 100 26'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
          const path = document.createElementNS(NS, 'path');
          path.setAttribute('d', d3.line()(pts)); path.setAttribute('vector-effect', 'non-scaling-stroke');
          path.style.fill = 'none'; path.style.stroke = 'var(--color-fg)'; path.style.strokeWidth = '1.25';
          svg.append(path); b.append(svg);
          const v = OM.el('div', 'om-mx-val'); v.append('peak ');
          const num = OM.mark('b', 'cell_stats', 'peak', 'key=' + key, OM.n(c.peak));
          if (OM.isMoney(sy.system)) v.append('$', num, 'k'); else v.append(num, ' ' + OM.unitWord(sy.system));
          b.append(v);
          b.setAttribute('aria-label', `${sy.name} in ${s.name}: ${svc.get(key) || ''}. Peak ${OM.valFmt(sy.system)(c.peak)}. Open ${sy.name}.`);
        } else {
          b.classList.add('om-mx-empty'); b.append(OM.el('div', 'om-mx-val', 'no demand'));
        }
        b.addEventListener('click', () => { dash.setParams({ system: sy.system, group: 'stage' }); OM.goTab('systems'); });
        grid.append(b);
      });
    });
    el.replaceChildren(grid);
  });

  dash.draw('timeline', (el) => {
    if (!OM.ready(el, ['demand', 'milestones', 'programs', 'stages'], '')) return;
    const P = OM.params();
    const ids = (dash.data('programs').data || []).map((p) => p.program).filter((id) => !P.program || id === P.program);
    OM.timeline(el, ids);
  });

  // ---------- support systems tab ----------
  const sysRow = () => {
    const d = dash.data('systems');
    if (d.status !== 'ok') return null;
    return (d.data || []).find((s) => s.system === OM.params().system) || null;
  };

  dash.draw('systemPicker', (el) => {
    const d = dash.data('systems'); const cur = OM.params().system;
    const list = d.status === 'ok' ? OM.sorted(d.data) : [];
    el.replaceChildren(...list.map((s, i) => {
      const b = OM.el('button', 'om-chip' + (s.system === cur ? ' is-on' : '')); b.type = 'button';
      const dot = OM.el('i'); dot.style.background = OM.color(i); b.append(dot, document.createTextNode(s.name));
      b.setAttribute('aria-pressed', s.system === cur ? 'true' : 'false');
      b.addEventListener('click', () => dash.setParams({ system: s.system }));
      return b;
    }));
  });
  dash.draw('sysTitle', (el) => { const s = sysRow(); el.textContent = s ? s.name : '—'; });
  dash.draw('sysDesc', (el) => { const s = sysRow(); el.textContent = s ? `${s.description} Measured in ${s.unit}.` : '—'; });
  dash.draw('unitNote', (el) => { const s = sysRow(); el.textContent = s ? (OM.isMoney(s.system) ? '$k' : OM.unitWord(s.system)) : '—'; });

  dash.draw('kpi', (el) => {
    const k = el.getAttribute('data-k'); const d = dash.data('system_kpis');
    el.replaceChildren();
    if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'Couldn’t load' : '—'; return; }
    const sys = OM.params().system;
    const row = (d.data || []).find((r) => r.key === sys);
    if (!row) { el.textContent = '—'; return; }
    const where = 'key=' + sys; const v = row[k];
    if (k === 'peak_month' || k === 'low_month') { el.append('in ', OM.mark('span', 'system_kpis', k, where, v)); return; }
    if (k === 'swing') { el.append(OM.mark('span', 'system_kpis', k, where, v == null ? '—' : d3.format('.1f')(v)), '×'); return; }
    const num = OM.mark('span', 'system_kpis', k, where, OM.n(v));
    if (OM.isMoney(sys)) el.append('$', num, 'k'); else el.append(num, ' ' + OM.unitWord(sys));
  });

  dash.draw('sysChart', (el) => {
    if (!OM.ready(el, ['demand', 'milestones', 'programs', 'stages', 'systems'], '')) return;
    const P = OM.params();
    const all = OM.parse(dash.data('demand').data); const months = OM.months(all);
    const rows = all.filter((r) => r.system === P.system && (!P.program || r.program === P.program));
    const programs = dash.data('programs').data || [];
    const stages = OM.sorted(dash.data('stages').data);
    const stageOrder = new Map(stages.map((s, i) => [s.stage, i]));
    let keys, label, color, field;
    if (P.group === 'stage') {
      field = 'stage';
      keys = stages.map((s) => s.stage).filter((k) => rows.some((r) => r.stage === k));
      label = (k) => (stages.find((s) => s.stage === k) || {}).name || k;
      color = (k) => OM.color(stageOrder.get(k) || 0);
    } else if (P.group === 'resource') {
      field = 'resource';
      const rs = new Map(); rows.forEach((r) => { if (!rs.has(r.resource)) rs.set(r.resource, stageOrder.get(r.stage) || 0); });
      keys = Array.from(rs.keys()).sort((a, b) => rs.get(a) - rs.get(b) || a.localeCompare(b));
      label = (k) => k;
      color = (k) => OM.color(keys.indexOf(k));
    } else {
      field = 'program';
      keys = programs.map((p) => p.program).filter((k) => rows.some((r) => r.program === k));
      label = (k) => (programs.find((p) => p.program === k) || {}).name || k;
      color = (k) => OM.programColor(k);
    }
    const agg = d3.rollup(rows, (v) => d3.sum(v, (r) => r.qty), (r) => r[field], (r) => r.month);
    const ms = (dash.data('milestones').data || []).filter((m) => !P.program || m.program === P.program);
    const s = sysRow();
    el.replaceChildren();
    el.append(OM.legend(keys.map((k) => ({ label: label(k), color: color(k) })), 'Milestone'));
    const box = OM.el('div'); box.style.position = 'relative'; el.append(box);
    if (!keys.length) { box.append(OM.el('div', 'om-fail', 'No demand on this support system for the selected operations.')); return; }
    const pName = (id) => (programs.find((p) => p.program === id) || {}).name || id;
    OM.areaChart(box, {
      months, keys, height: 320,
      val: (k, m) => (agg.get(k) && agg.get(k).get(m)) || 0,
      color, label, milestones: ms, msColor: OM.programColor, progName: pName,
      valFmt: OM.valFmt(P.system), tickFmt: OM.tickFmt(P.system),
      aria: `Monthly ${s ? s.name : ''} demand, Jan 2027 to Dec 2029, stacked by ${P.group === 'stage' ? 'value-chain stage' : P.group}.`,
    });
  });

  dash.draw('needsBody', (el) => {
    const d = dash.data('program_needs');
    el.replaceChildren();
    const td = (cls, text) => OM.el('td', cls, text);
    if (d.status !== 'ok' || !Array.isArray(d.data) || !d.data.length) {
      const tr = OM.el('tr'); const c = td(null, d.status === 'error' ? 'This table couldn’t load its data.' : d.status === 'ok' ? 'No demand on this support system for the selected operations.' : '—');
      c.colSpan = 6; tr.append(c); el.append(tr); return;
    }
    d.data.forEach((r) => {
      const tr = OM.el('tr'); tr.setAttribute('data-key', r.key);
      const c0 = OM.el('td'); const i = OM.el('i'); i.style.background = OM.programColor(r.key);
      c0.append(i, document.createTextNode(r.program_name));
      tr.append(c0, td('n', OM.n(r.peak)), td(null, r.peak_month), td('n', OM.n(r.avg)), td('n', OM.n(r.low)), td(null, r.top_stage));
      el.append(tr);
    });
  });

  dash.draw('stageMix', (el) => {
    const d = dash.data('stage_mix');
    el.replaceChildren();
    if (d.status !== 'ok') { el.append(OM.el('div', 'om-fail', d.status === 'error' ? 'This part couldn’t load its data.' : '—')); return; }
    const stages = dash.data('stages').status === 'ok' ? OM.sorted(dash.data('stages').data) : [];
    const sys = OM.params().system;
    (d.data || []).forEach((r) => {
      const row = OM.el('div', 'om-mix-row');
      const l = OM.el('div', null, r.stage_name); l.append(OM.el('small', null, r.resources));
      const bar = OM.el('div', 'om-mix-bar'); const fill = OM.el('span');
      fill.style.width = Math.max(1, r.share) + '%';
      fill.style.background = OM.color(Math.max(0, stages.findIndex((s) => s.stage === r.key)));
      bar.append(fill);
      const v = OM.el('div', 'om-mix-v');
      const num = OM.mark('span', 'stage_mix', 'avg', 'key=' + r.key, OM.n(r.avg));
      if (OM.isMoney(sys)) v.append('$', num, 'k'); else v.append(num, ' ' + OM.unitWord(sys));
      v.append(' · ', OM.mark('span', 'stage_mix', 'share', 'key=' + r.key, String(r.share)), '%');
      row.append(l, bar, v); el.append(row);
    });
    if (!(d.data || []).length) el.append(OM.el('div', 'om-fail', 'No demand on this support system for the selected operations.'));
  });

  // ---------- operations tab ----------
  const opRow = () => {
    const d = dash.data('programs');
    if (d.status !== 'ok') return null;
    return (d.data || []).find((p) => p.program === OM.params().op) || (d.data || [])[0] || null;
  };

  dash.draw('opPicker', (el) => {
    const d = dash.data('programs'); const cur = OM.params().op;
    const list = d.status === 'ok' ? d.data : [];
    el.replaceChildren(...list.map((p) => {
      const b = OM.el('button', 'om-chip' + (p.program === cur ? ' is-on' : '')); b.type = 'button';
      const dot = OM.el('i'); dot.style.background = OM.programColor(p.program); b.append(dot, document.createTextNode(p.name));
      b.setAttribute('aria-pressed', p.program === cur ? 'true' : 'false');
      b.addEventListener('click', () => dash.setParams({ op: p.program }));
      return b;
    }));
  });

  dash.draw('opProfile', (el) => {
    const p = opRow();
    el.replaceChildren();
    if (!p) { el.textContent = '—'; return; }
    el.append(OM.el('h3', null, p.name));
    el.append(OM.el('p', 'om-profile-meta', `${p.commodity} · ${p.mine_type} · ${p.profile}`));
    el.append(OM.el('p', null, p.description));
    el.append(OM.el('h3', null, 'Milestones'));
    const ul = OM.el('ul', 'om-ms-list');
    const ms = dash.data('milestones');
    (ms.status === 'ok' ? ms.data : []).filter((m) => m.program === p.program).sort((a, b) => a.month.localeCompare(b.month)).forEach((m) => {
      const li = OM.el('li'); li.append(OM.el('span', null, OM.monthLabel(m.month)), OM.el('div', null, m.milestone)); ul.append(li);
    });
    el.append(ul);
  });

  dash.draw('opTimeline', (el) => {
    if (!OM.ready(el, ['demand', 'milestones', 'programs', 'stages'], '')) return;
    const p = opRow(); if (!p) return;
    OM.timeline(el, [p.program]);
  });

  dash.draw('opSmalls', (el) => {
    if (!OM.ready(el, ['op_kpis', 'demand', 'systems', 'stages', 'milestones', 'programs'], '')) return;
    const p = opRow(); if (!p) return;
    const all = OM.parse(dash.data('demand').data); const months = OM.months(all);
    const rows = all.filter((r) => r.program === p.program);
    const systems = OM.sorted(dash.data('systems').data);
    const stages = OM.sorted(dash.data('stages').data);
    const kp = new Map((dash.data('op_kpis').data || []).map((k) => [k.key, k]));
    const ms = (dash.data('milestones').data || []).filter((m) => m.program === p.program);
    const agg = d3.rollup(rows, (v) => d3.sum(v, (r) => r.qty), (r) => r.system, (r) => r.stage, (r) => r.month);
    el.replaceChildren();
    const usedStages = stages.filter((s) => rows.some((r) => r.stage === s.stage));
    const leg = OM.legend(usedStages.map((s) => ({ label: s.name, color: OM.color(stages.indexOf(s)) })), 'Milestone');
    leg.style.gridColumn = '1 / -1'; leg.style.marginBottom = '0';
    el.append(leg);
    const boxes = [];
    systems.forEach((sy) => {
      const card = OM.el('div', 'om-small');
      const h = OM.el('div', 'om-small-h'); h.append(OM.el('b', null, sy.name));
      const meta = OM.el('span'); const k = kp.get(sy.system);
      if (k) {
        meta.append('peak ');
        const num = OM.mark('b', 'op_kpis', 'peak', 'key=' + sy.system, OM.n(k.peak));
        if (OM.isMoney(sy.system)) meta.append('$', num, 'k'); else meta.append(num, ' ' + OM.unitWord(sy.system));
        meta.append(' · ', OM.mark('span', 'op_kpis', 'peak_month', 'key=' + sy.system, k.peak_month));
      } else meta.textContent = 'no demand';
      h.append(meta); card.append(h);
      const box = OM.el('div'); box.style.position = 'relative'; card.append(box);
      el.append(card); boxes.push([box, sy]);
    });
    boxes.forEach(([box, sy]) => {
      const bySt = agg.get(sy.system);
      if (!bySt) return;
      const keys = stages.map((s) => s.stage).filter((s) => bySt.has(s));
      OM.areaChart(box, {
        months, keys, height: 150, compact: true,
        val: (k, m) => (bySt.get(k) && bySt.get(k).get(m)) || 0,
        color: (k) => OM.color(stages.findIndex((s) => s.stage === k)),
        label: (k) => (stages.find((s) => s.stage === k) || {}).name || k,
        milestones: ms, msColor: OM.programColor,
        valFmt: OM.valFmt(sy.system), tickFmt: OM.tickFmt(sy.system),
        aria: `${p.name}: monthly ${sy.name} demand by value-chain stage, Jan 2027 to Dec 2029.`,
      });
    });
  });
})();
