/* Agència Digital — panell del professor: consulta i exportació dels resultats dels alumnes */
(function () {
  'use strict';
  const FN = location.pathname.replace(/[^/]*$/, '') + '.netlify/functions/';
  const API = FN + 'joc-resultats';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LESSONS = Object.keys(GD.lessons);
  const PKEY = 'agencia-digital-professor';

  let rows = new Map(); // clau "classe/id" → resum
  let sortKey = 'classe', sortDir = 1;

  function toast(msg, cls) {
    const t = document.createElement('div'); t.className = 'toast ' + (cls || ''); t.innerHTML = msg;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3500);
  }
  const normClass = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim().replace(/\s+/g, '-').replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  const fullName = (r) => `${r.nom || ''} ${r.cognom || ''}`.trim() || T('(sense nom)');
  const pctTxt = (v) => v == null ? '—' : v + ' %';
  const dateTxt = (d) => d ? new Date(d).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }) : '—';
  const avatar = (r) => { ART.setPlayer(r.aspecte); return ART.portrait('pau', 'n', { rank: Math.min(4, Math.floor((r.etapesCompletades || 0) / 2)) }); };

  function add(list, source) {
    let n = 0;
    list.forEach(r => {
      if (!r || !r.id) return;
      const k = `${r.classe || '—'}/${r.id}`;
      const prev = rows.get(k);
      if (!prev || new Date(r.actualitzat) >= new Date(prev.actualitzat)) { rows.set(k, Object.assign({}, r, { _font: source })); n++; }
    });
    render();
    return n;
  }

  const COLS = [
    ['alumne', T('Alumne'), r => fullName(r).toLowerCase()],
    ['classe', T('Classe'), r => r.classe || ''],
    ['nivell', T('Nivell'), r => r.nivell || 0],
    ['etapa', T('Etapa'), r => r.etapaActual || 0],
    ['capitols', T('Capítols'), r => r.capitolsCompletats || 0],
    ['llicons', T('Lliçons superades'), r => r.llicionsSuperades || 0],
    ['primer', T('1r intent'), r => r.mitjanaPrimerIntent || 0],
    ['millor', T('Millor'), r => r.mitjanaMillor || 0],
    ['projectes', T('Projectes'), r => projCount(r, 'passed') * 100 + projCount(r, 'pending') + projCount(r, 'auto')],
    ['webs', T('Webs'), r => r.websEntregades || 0],
    ['rep', T('Reputació'), r => r.reputacio || 0],
    ['diners', T('Liquiditat'), r => r.liquiditat || 0],
    ['final', T('Final'), r => r.final || ''],
    ['data', T('Actualitzat'), r => r.actualitzat || '']
  ];

  /* ===== Projectes reals ===== */
  // Estat d'un projecte d'un alumne: none, pending (per revisar), auto (corregit per la IA, per validar), changes, approved
  function projState(r, p) {
    const sub = (r.projectes || {})[p.id], rv = (r.revisions || {})[p.id];
    if (rv && rv.status === 'approved' && rv.by !== 'auto') return 'approved';
    if (!sub) return rv && rv.status === 'approved' ? 'auto' : 'none';
    if (rv && rv.status && rv.v >= sub.v) return rv.by === 'auto' ? 'auto' : rv.status === 'approved' ? 'approved' : 'changes';
    if (rv && rv.status === 'approved') return 'auto';
    return 'pending';
  }
  // Aprovat (pel professor o per la correcció automàtica): l'alumne pot continuar
  const isPassed = (r, p) => { const rv = (r.revisions || {})[p.id]; return !!(rv && rv.status === 'approved'); };
  const projCount = (r, st) => GD.projects.filter(p => st === 'passed' ? isPassed(r, p) : projState(r, p) === st).length;
  const PLB = () => ({ none: ['—', ''], pending: ['⏳', T('Per revisar')], auto: ['🤖', T('Corregit automàticament')], changes: ['✏️', T('Canvis demanats')], approved: ['✅', T('Aprovat')] });
  const link = (u) => u ? `<a href="${/^https?:\/\//i.test(u) ? esc(u) : '#'}" target="_blank" rel="noopener">${esc(u)}</a>` : '';
  const AUTO_ERR = () => ({ private: T('document privat'), folder: T('és una carpeta'), ai: T('servei d\'IA no disponible'), unreadable: T('no s\'ha pogut llegir'), empty: T('document buit') });

  /* ===== Dates d'entrega (js/data-entregues.js) ===== */
  const dayTxt = (d) => d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'numeric' });
  // Data límit i estat del termini d'una tasca per a un alumne
  function dueTag(r, id) {
    const due = GD.dueDate(normClass(r.classe), id); if (!due) return '';
    const sub = (r.projectes || {})[id], at = sub && new Date(sub.primer || sub.at);
    const st = at ? (at > due ? ['late', T('⏰ fora de termini')] : ['ok', T('a temps')]) : Date.now() > due ? ['late', T('⏰ no entregat')] : ['', ''];
    return `<br><small class="due-t ${st[0]}">📅 ${dayTxt(due)}${st[1] ? ' · ' + st[1] : ''}${r.retards && r.retards[id] ? ' · −' + r.retards[id].fine + ' €' : ''}</small>`;
  }
  function renderCalendar() {
    const G = Object.keys(GD.entregues || {}); if (!G.length) return;
    const ids = GD.gradable.map(p => p.id).filter(id => G.some(g => GD.entregues[g][id]));
    ids.sort((a, b) => String(GD.entregues[G[0]][a] || '9').localeCompare(String(GD.entregues[G[0]][b] || '9')));
    const now = Date.now();
    $('#cal').innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>${T('Tasca')}</th>${G.map(g => `<th>${esc(g)}</th>`).join('')}</tr></thead><tbody>
      ${ids.map(id => { const p = GD.gradableById(id); return `<tr><td>${esc(p.title)}<br><small class="muted">${esc(p.kind)}</small></td>${G.map(g => { const d = GD.dueDate(g, id); return `<td class="${d && d < now ? 'muted' : ''}">${d ? dayTxt(d) : '—'}</td>`; }).join('')}</tr>`; }).join('')}
      </tbody></table></div>
      <p class="muted small">${T('Si un alumne no entrega a temps, el client li reclama el {0} % del pagament màxim (com a mínim {1} €), perd {2} punts de confiança amb el client i {3} de reputació, i si l\'entrega més tard només cobra el {4} %. Les dates es canvien al fitxer js/data-entregues.js.', [GD.ENTREGA.finePct, GD.ENTREGA.fineMin, -GD.ENTREGA.trust, -GD.ENTREGA.rep, GD.ENTREGA.latePayPct])}</p>`;
  }

  function pendingTable(items, withGrade) {
    return `<div class="table-wrap"><table class="tbl"><thead><tr><th>${T('Alumne')}</th><th>${T('Projecte')}</th><th>${T('Versió')}</th><th>${T('Entregat')}</th>${withGrade ? `<th>${T('Nota')}</th>` : ''}<th></th></tr></thead><tbody>
      ${items.map(({ r, k, p, sub }) => { const rv = (r.revisions || {})[p.id] || {}; return `<tr><td><span class="ava-s">${avatar(r)}</span><b>${esc(fullName(r))}</b> <small class="muted">${esc(r.classe || '')}</small></td>
        <td>${esc(p.title)}<br><small class="muted">${esc(p.kind)} · ${p.web ? T('nivell {0}', [p.web]) : T('cap. {0}', [p.after])}${!withGrade && rv.autoError && rv.autoError.v >= sub.v ? ` · 🤖 ${esc((AUTO_ERR()[rv.autoError.reason] || rv.autoError.reason))}` : ''}</small></td><td>${sub.v}</td><td><small>${dateTxt(sub.at)}</small>${dueTag(r, p.id)}</td>
        ${withGrade ? `<td><b>${rv.grade != null ? rv.grade : '—'}</b> ${rv.status === 'approved' ? '✅' : '✏️'}</td>` : ''}
        <td>${r._font === 'servidor' ? `<button class="btn small ${withGrade ? '' : 'primary'}" data-review="${esc(k)}|${p.id}">${withGrade ? T('Validar') : T('Revisar')}</button>` : T('<small class="muted">només del servidor</small>')}</td></tr>`; }).join('')}
      </tbody></table></div>`;
  }
  function renderPending() {
    const pend = [], auto = [];
    rows.forEach((r, k) => GD.gradable.forEach(p => {
      const st = projState(r, p), sub = (r.projectes || {})[p.id];
      if (st === 'pending') pend.push({ r, k, p, sub });
      if (st === 'auto' && sub) auto.push({ r, k, p, sub });
    }));
    const byDate = (a, b) => String(a.sub.at).localeCompare(String(b.sub.at));
    pend.sort(byDate); auto.sort(byDate);
    $('#pendSec').hidden = !rows.size;
    $('#pend').innerHTML = (pend.length ? pendingTable(pend, false) : `<p class="muted">${T('No hi ha cap projecte pendent de revisar. 🎉')}</p>`)
      + (auto.length ? `<h4>${T('🤖 Corregits automàticament ({0}) · revisa\'ls i valida o modifica la nota', [auto.length])}</h4>${pendingTable(auto, true)}` : '');
  }

  function reviewModal(k, pid) {
    const r = rows.get(k), p = GD.gradableById(pid); if (!r || !p) return;
    const sub = (r.projectes || {})[pid] || {}, rv = (r.revisions || {})[pid];
    const auto = rv && rv.by === 'auto';
    const lv = (rv && rv.scores) || p.rubric.map(() => null);
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="modal-box wide">
      <div class="detail-h"><span class="ava-s">${avatar(r)}</span><div><small class="muted">${esc(fullName(r))} · ${esc(r.classe || '')}</small><h2 style="margin:0">${esc(p.title)}</h2>
        <p class="muted small" style="margin:0">${esc(p.kind)} · ${T('Versió {0}', [sub.v || '—'])} · ${dateTxt(sub.at)} · <a href="guia.html#${p.id}" target="_blank" rel="noopener">${T('📘 Guia del projecte')}</a></p></div></div>
      ${sub.url ? `<p>🔗 <b>${link(sub.url)}</b>${sub.url2 ? `<br>🔗 ${link(sub.url2)}` : ''}</p>` : `<p class="muted">${T('L\'alumne encara no l\'ha entregat.')}</p>`}
      ${sub.resum ? `<h4>${T('Resum de l\'alumne')}</h4><p class="pre">${esc(sub.resum)}</p>` : ''}
      ${sub.canvis ? `<h4>${T('Canvis respecte a la versió anterior')}</h4><p class="pre">${esc(sub.canvis)}</p>` : ''}
      ${sub.ia ? `<p class="small"><b>${T('Ús d\'IA:')}</b> ${esc(sub.ia)}</p>` : ''}
      ${rv && rv.autoError && rv.autoError.v >= (sub.v || 0) && !(rv.status && rv.v >= sub.v) ? `<div class="errors"><b>🤖 ${T('No s\'ha pogut fer la correcció automàtica:')}</b> ${esc(AUTO_ERR()[rv.autoError.reason] || rv.autoError.reason)}</div>` : ''}
      ${rv && rv.status ? `<div class="info"><b>${auto ? T('🤖 Correcció automàtica') : T('Revisió anterior')} (${rv.status === 'approved' ? T('aprovat') : T('canvis demanats')}${rv.grade != null ? ' · ' + rv.grade : ''}, ${dateTxt(rv.at)})</b>${auto ? `<p class="small muted">${T('La pots validar tal com està o modificar els nivells, la nota i els comentaris.')}</p>` : ''}</div>` : ''}
      <h4>${T('Rúbrica')}</h4>
      <div class="table-wrap"><table class="tbl rubric"><thead><tr><th>${T('Criteri')}</th>${GD.rubricLevels.map((l, i) => `<th title="${esc(l.d)}">${i} · ${esc(l.n)}</th>`).join('')}</tr></thead><tbody>
        ${p.rubric.map((c, i) => `<tr><td>${esc(c)}${rv && rv.comments && rv.comments[i] ? `<br><small class="muted">🤖 ${esc(rv.comments[i])}</small>` : ''}</td>${GD.rubricLevels.map((l, n) => `<td><input type="radio" name="crit${i}" value="${n}" ${lv[i] === n ? 'checked' : ''} aria-label="${esc(l.n)}"></td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <p class="small">${T('Nota segons la rúbrica:')} <b id="calc">—</b></p>
      <label class="fld">${T('Comentaris per a l\'alumne')}<textarea class="inp" id="fb" rows="7" maxlength="4000">${esc(rv && rv.feedback && (auto || rv.v >= sub.v) ? rv.feedback : '')}</textarea></label>
      <label class="fld" style="max-width:180px">${T('Nota (0–10)')}<input class="inp" id="grade" type="number" min="0" max="10" step="0.5" value="${rv && rv.grade != null ? rv.grade : ''}"></label>
      <div class="row-btns">
        <button class="btn primary" id="ok" ${sub.v ? '' : 'disabled'}>${auto && rv.status === 'approved' ? T('✅ Validar l\'aprovat') : T('✅ Aprovar')}</button>
        <button class="btn" id="chg" ${sub.v ? '' : 'disabled'}>${T('✏️ Demanar canvis')}</button>
        <button class="btn ghost" id="close">${T('Tancar')}</button></div></div>`;
    document.body.appendChild(d);
    const close = () => d.remove();
    d.querySelector('#close').onclick = close;
    d.onclick = (e) => { if (e.target === d) close(); };
    const levels = () => p.rubric.map((c, i) => { const x = d.querySelector(`input[name=crit${i}]:checked`); return x ? +x.value : null; });
    let gradeTouched = false;
    d.querySelector('#grade').oninput = () => { gradeTouched = true; };
    const recalc = () => {
      const L = levels();
      if (L.some(x => x == null)) { d.querySelector('#calc').textContent = T('marca tots els criteris'); return; }
      const g = GD.gradeFromLevels(L);
      d.querySelector('#calc').textContent = g;
      if (!gradeTouched) d.querySelector('#grade').value = g;
    };
    d.querySelectorAll('input[type=radio]').forEach(x => x.onchange = recalc);
    recalc();
    const send = async (status) => {
      let feedback = d.querySelector('#fb').value.trim();
      const L = levels();
      const miss = p.rubric.filter((c, i) => L[i] != null && L[i] < 2);
      if (status === 'changes') {
        if (!feedback && miss.length) feedback = `${T('Criteris a millorar:')}\n${miss.map(m => '- ' + m).join('\n')}`;
        if (!feedback) { toast(T('Escriu què ha de millorar l\'alumne.'), 'bad'); return; }
      }
      const g = d.querySelector('#grade').value;
      try {
        const { review } = await api({ action: 'review', password: $('#pw').value, classe: r.classe, id: r.id, task: pid, status, feedback, grade: g === '' ? null : Number(g), v: sub.v, scores: L.every(x => x != null) ? L : null });
        r.revisions = Object.assign({}, r.revisions, { [pid]: review });
        close(); render();
        toast(status === 'approved' ? T('Projecte aprovat') : T('Canvis demanats'), 'good');
      } catch (err) { toast(esc(err.message), 'bad'); }
    };
    d.querySelector('#ok').onclick = () => send('approved');
    d.querySelector('#chg').onclick = () => send('changes');
  }

  function render() {
    renderPending();
    const list = [...rows.values()];
    const col = COLS.find(c => c[0] === sortKey) || COLS[1];
    list.sort((a, b) => { const x = col[2](a), y = col[2](b); return (x > y ? 1 : x < y ? -1 : fullName(a).localeCompare(fullName(b))) * sortDir; });
    $('#csv').disabled = !list.length; $('#csvTemari').disabled = !list.length; $('#ajutTots').disabled = !list.some(r => r._font === 'servidor');
    const avg = (f) => { const v = list.map(f).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : '—'; };
    $('#stats').innerHTML = list.length ? `
      <div class="metric"><small>${T("Alumnes")}</small><b>${list.length}</b></div>
      <div class="metric"><small>${T("Nivell mitjà")}</small><b>${avg(r => r.nivell)}</b></div>
      <div class="metric"><small>${T("Capítols mitjans")}</small><b>${avg(r => r.capitolsCompletats)} / ${list[0].capitolsTotal || 37}</b></div>
      <div class="metric"><small>${T("Lliçons: 1r intent")}</small><b>${avg(r => r.mitjanaPrimerIntent)} %</b></div>
      <div class="metric"><small>${T("Han acabat el joc")}</small><b>${list.filter(r => r.final).length}</b></div>` : '';
    if (!list.length) { $('#tbl').innerHTML = T('<tr><td class="empty">Encara no hi ha resultats. Introdueix la contrasenya o afegeix fitxers d\'alumnes.</td></tr>'); return; }
    $('#tbl').innerHTML = `<thead><tr>${COLS.map(c => `<th data-sort="${c[0]}">${c[1]}${sortKey === c[0] ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}<th></th></tr></thead>
      <tbody>${list.map(r => {
        const k = `${r.classe || '—'}/${r.id}`;
        const cp = Math.round((r.capitolsCompletats || 0) / (r.capitolsTotal || 37) * 100);
        return `<tr>
          <td><span class="ava-s">${avatar(r)}</span><b>${esc(fullName(r))}</b><br><small class="muted">${esc(r.agencia || '')}</small></td>
          <td>${esc(r.classe || '')} ${r._font === 'fitxer' ? T('<span class="tag file">fitxer</span>') : ''}</td>
          <td><b>${r.nivell || 1}</b></td>
          <td>${r.etapaActual || 1} / 8</td>
          <td><span class="bar"><i style="width:${cp}%"></i></span>${r.capitolsCompletats || 0}</td>
          <td>${r.llicionsSuperades || 0} / ${r.llicionsTotal || LESSONS.length}</td>
          <td>${pctTxt(r.mitjanaPrimerIntent)}</td>
          <td>${pctTxt(r.mitjanaMillor)}</td>
          <td><b>${projCount(r, 'passed')}</b>/${GD.projects.length}${projCount(r, 'pending') ? ` <span class="tag file">⏳ ${projCount(r, 'pending')}</span>` : ''}${projCount(r, 'auto') ? ` <span class="tag">🤖 ${projCount(r, 'auto')}</span>` : ''}${r.fallides ? ` <span class="tag" title="${esc(T('Fallides'))}">💸 ${r.fallides}</span>` : ''}</td>
          <td>${r.websEntregades ? `<b>${r.websEntregades}</b>/${GD.webLevels.length}` : '—'}</td>
          <td>${r.reputacio ?? '—'}</td>
          <td>${r.liquiditat != null ? r.liquiditat.toLocaleString(LOCALE) + ' €' : '—'}</td>
          <td>${esc(r.final ? r.final.replace(/^\S+ \d — /, '') : '—')}</td>
          <td><small>${dateTxt(r.actualitzat)}</small></td>
          <td style="white-space:nowrap"><button class="btn small" data-detail="${esc(k)}">${T("Detall")}</button> ${r._font === 'servidor' ? `<button class="btn small" data-ajut="${esc(k)}" title="${esc(T('Donar diners'))}">💶</button> ` : ''}${r._font === 'servidor' ? `<button class="btn small danger" data-del="${esc(k)}" title="Esborrar">✕</button>` : ''}</td>
        </tr>`;
      }).join('')}</tbody>`;
  }

  function detail(k) {
    const r = rows.get(k); if (!r) return;
    const d = document.createElement('div'); d.className = 'modal';
    const ll = r.llicons || {};
    d.innerHTML = `<div class="modal-box wide">
      <div class="detail-h"><span class="ava-s">${avatar(r)}</span><div><h2 style="margin:0">${esc(fullName(r))}</h2><p class="muted" style="margin:0">${esc(r.classe || '')} · ${esc(r.agencia || '')} ${T("· Nivell")} ${r.nivell} ${T("· Camí")} ${esc(r.cami || '—')}</p></div></div>
      <div class="metrics">
        <div class="metric"><small>${T("Capítols")}</small><b>${r.capitolsCompletats} / ${r.capitolsTotal}</b></div>
        <div class="metric"><small>${T("Lliçons superades")}</small><b>${r.llicionsSuperades} / ${r.llicionsTotal}</b></div>
        <div class="metric"><small>${T("Mitjana 1r intent")}</small><b>${pctTxt(r.mitjanaPrimerIntent)}</b></div>
        <div class="metric"><small>${T("Campanyes bones")}</small><b>${r.campanyesBones || 0} / ${r.campanyes || 0}</b></div>
        <div class="metric"><small>${T("Final")}</small><b style="font-size:.9em">${esc(r.final || T('Encara no'))}</b></div>
        <div class="metric ${r.fallides ? 'bad' : ''}"><small>${T("Fallides")}</small><b>${r.fallides || 0}</b></div>
      </div>
      <h4>${T("📚 Lliçons")}</h4>
      <table class="tbl"><thead><tr><th>${T("Lliçó")}</th><th>${T("Àrea")}</th><th>${T("1r intent")}</th><th>${T("Millor")}</th><th>${T("Intents")}</th></tr></thead><tbody>
        ${LESSONS.map(id => { const q = ll[id], l = GD.lessons[id]; return `<tr><td>${esc(l.title)}</td><td><small>${esc(GD.areas[l.area])}</small></td><td>${q ? q.first + '/' + q.total : '—'}</td><td>${q ? q.best + '/' + q.total : '—'}</td><td>${q ? q.tries : 0}</td></tr>`; }).join('')}
      </tbody></table>
      <h4>${T('📋 Projectes reals')}</h4>
      <table class="tbl"><thead><tr><th>${T('Projecte')}</th><th>${T('Estat')}</th><th>${T('Enllaç')}</th><th>${T('Nota')}</th><th></th></tr></thead><tbody>
        ${GD.projects.map(p => { const st = projState(r, p), sub = (r.projectes || {})[p.id], rv = (r.revisions || {})[p.id]; return `<tr><td>${esc(p.title)}<br><small class="muted">${T('cap. {0}', [p.after])}</small></td><td>${PLB()[st].join(' ')}${sub ? `<br><small class="muted">v${sub.v} · ${dateTxt(sub.at)}</small>` : ''}${dueTag(r, p.id)}</td><td>${sub ? link(sub.url) : '—'}</td><td>${rv && rv.grade != null ? rv.grade : '—'}</td><td>${sub && r._font === 'servidor' ? `<button class="btn small" data-review="${esc(k)}|${p.id}">${T('Revisar')}</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table>
      <h4>${T('🛠️ Taller web')}</h4>
      ${(r.webPlataformes || []).length ? `<p class="small">${T('Plataformes triades:')} ${r.webPlataformes.map(k => esc(GD.webPlatforms[k] ? GD.webPlatforms[k].n : k)).join(', ')}</p>` : ''}
      <table class="tbl"><thead><tr><th>${T('Nivell')}</th><th>${T('Encàrrec')}</th><th>${T('Plataforma')}</th><th>${T('Enllaç')}</th><th>${T('Nota')}</th></tr></thead><tbody>
        ${GD.webLevels.map(L => { const w = (r.webs || {})[L.n]; return `<tr><td>${L.n}</td><td>${esc(L.title)}${w && w.reflection ? `<br><small class="muted">${esc(w.reflection)}</small>` : ''}${w && w.note ? `<br><small>📝 ${esc(w.note)}</small>` : ''}${dueTag(r, 'web-' + L.n)}</td><td>${w ? esc(GD.webPlatforms[w.platform] ? GD.webPlatforms[w.platform].n : w.platform) : '—'}</td><td>${w ? `<a href="${/^https?:\/\//i.test(w.url) ? esc(w.url) : '#'}" target="_blank" rel="noopener">${esc(w.url)}</a>${w.reachable === false ? ' ⚠️' : ''}` : '—'}</td><td>${(() => { const rv = (r.revisions || {})['web-' + L.n]; return rv && rv.status ? `<b>${rv.grade != null ? rv.grade : '—'}</b> ${rv.status === 'approved' ? '✅' : '✏️'}${rv.by === 'auto' ? ' 🤖' : ''}` : w && w.v ? '⏳' : '—'; })()}</td></tr>`; }).join('')}
      </tbody></table>
      <h4>${T('💶 Diners del professor')}</h4>
      ${(r.ajuts || []).length ? `<table class="tbl"><tbody>${r.ajuts.slice().reverse().map(a => `<tr><td>${dateTxt(a.at)}</td><td><b>${a.import > 0 ? '+' : ''}${a.import.toLocaleString(LOCALE)} €</b></td><td>${esc(a.motiu || '—')}</td></tr>`).join('')}</tbody></table>` : `<p class="small muted">${T('Encara no li has donat diners.')}</p>`}
      ${r._font === 'servidor' ? `<div class="row-btns" style="justify-content:flex-start"><button class="btn small" data-ajut="${esc(k)}">💶 ${T('Donar diners')}</button></div>` : ''}
      <h4>${T("🛒 Millores de l'agència")}</h4>
      <p class="small">${(r.millores || []).map(id => { const u = GD.upgradeById(id); return u ? `${u.i} ${esc(u.n)}` : esc(id); }).join(' · ') || '—'}</p>
      ${r.fallides ? `<p class="small err">💸 ${T('Fallides: {0}', [r.fallides])}${(r.fallidesDetall || []).map(f => ` · ${T('setmana {0}, nivell {1}', [f.setmana, f.nivell])}`).join('')}</p>` : ''}
      <h4>${T("🧭 Habilitats i coneixement")}</h4>
      <p class="small">${Object.entries(r.habilitats || {}).map(([k, v]) => `${esc(k)}: <b>${v}</b>`).join(' · ')}</p>
      <p class="small">${Object.entries(r.coneixement || {}).filter(([, v]) => v).map(([k, v]) => `${esc(GD.areas[k] || k)}: <b>${v}</b>`).join(' · ') || '—'}</p>
      <h4>${T("📜 Decisions clau")}</h4>
      <ul class="history">${(r.decisions || []).map(t => `<li class="key">${esc(t)}</li>`).join('') || '<li>—</li>'}</ul>
      <div class="row-btns"><button class="btn primary" id="close">${T("Tancar")}</button></div></div>`;
    document.body.appendChild(d);
    d.querySelector('#close').onclick = () => d.remove();
    d.onclick = (e) => { if (e.target === d) d.remove(); };
  }

  /* ===== Diners del professor ===== */
  // Dona (o treu, amb un import negatiu) diners a un alumne o a tots els alumnes de la llista. El joc els cobra en uns minuts.
  function ajutModal(keys) {
    const list = keys.map(k => rows.get(k)).filter(r => r && r._font === 'servidor');
    if (!list.length) return;
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="modal-box"><h3>💶 ${list.length === 1 ? T('Donar diners a {0}', [esc(fullName(list[0]))]) : T('Donar diners a {0} alumnes', [list.length])}</h3>
      <p class="small muted">${T('Els rebran al joc la propera vegada que l\'obrin (en un minut si ja hi són), amb un avís i una línia a l\'historial. Un import negatiu en treu.')}</p>
      <label class="small">${T('Import (€)')}<input class="inp" id="ajImp" type="number" step="10" min="-100000" max="100000" value="500"></label>
      <div class="row-btns" style="justify-content:flex-start;margin:0 0 10px">${[100, 250, 500, 1000, 2000].map(v => `<button class="btn small" data-v="${v}">${v.toLocaleString(LOCALE)} €</button>`).join('')}</div>
      <label class="small">${T('Motiu (el veurà l\'alumne)')}<input class="inp" id="ajMot" maxlength="140" placeholder="${esc(T('Per exemple: Premi a la millor campanya de la classe'))}"></label>
      ${list.length > 1 ? `<p class="small">${list.map(r => esc(fullName(r))).join(', ')}</p>` : ''}
      <p class="err small" id="ajErr"></p>
      <div class="row-btns"><button class="btn" id="ajNo">${T('Cancel·lar')}</button><button class="btn primary" id="ajOk">💶 ${T('Enviar')}</button></div></div>`;
    document.body.appendChild(d);
    const imp = d.querySelector('#ajImp'); imp.focus(); imp.select();
    d.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { imp.value = b.dataset.v; });
    d.querySelector('#ajNo').onclick = () => d.remove();
    d.onclick = (e) => { if (e.target === d) d.remove(); };
    d.querySelector('#ajOk').onclick = async (e) => {
      const v = Math.round(Number(imp.value)), motiu = d.querySelector('#ajMot').value.trim();
      if (!Number.isFinite(v) || !v || Math.abs(v) > 100000) { d.querySelector('#ajErr').textContent = T('Escriu un import entre −100.000 i 100.000 €, diferent de 0.'); return; }
      if (list.length > 1 && !confirm(T('Segur que vols enviar {0} a cada un dels {1} alumnes?', [v.toLocaleString(LOCALE) + ' €', list.length]))) return;
      e.target.disabled = true;
      try {
        await api({ action: 'ajut', password: $('#pw').value, import: v, motiu, alumnes: list.map(r => ({ classe: r.classe, id: r.id })) });
        const at = new Date().toISOString();
        list.forEach(r => { r.ajuts = (r.ajuts || []).concat({ id: 'local-' + at, import: v, motiu, at }); });
        d.remove(); document.querySelectorAll('.modal').forEach(m => m.remove());
        toast(list.length === 1 ? T('💶 Enviat: {0} a {1}', [v.toLocaleString(LOCALE) + ' €', esc(fullName(list[0]))]) : T('💶 Enviat: {0} a {1} alumnes', [v.toLocaleString(LOCALE) + ' €', list.length]), 'good');
      } catch (err) { e.target.disabled = false; d.querySelector('#ajErr').textContent = err.message; }
    };
  }

  async function api(body) {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
    return j;
  }

  async function load() {
    const pw = $('#pw').value; const classe = normClass($('#cls').value);
    $('#cls').value = classe;
    if (!pw) { $('#pw').focus(); return; }
    $('#msg').innerHTML = T('Carregant…');
    try {
      const { results } = await api({ action: 'list', password: pw, classe });
      try { sessionStorage.setItem(PKEY, JSON.stringify({ pw, classe })); } catch (e) { }
      [...rows.keys()].forEach(k => { if (rows.get(k)._font === 'servidor') rows.delete(k); });
      add(results, 'servidor');
      $('#msg').innerHTML = `<span class="pos">✔ ${T(results.length === 1 ? '{0} alumne' : '{0} alumnes', [results.length])} ${classe ? T('a la classe ') + esc(classe) : T('en total')}.</span>`;
      loadMarket(pw, classe);
    } catch (e) { $('#msg').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    loadEcon();
    loadAccounts();
  }

  // Mercat entre agències (només amb una classe concreta)
  async function loadMarket(pw, classe) {
    $('#mktSec').hidden = !classe;
    if (!classe) return;
    try {
      const r = await fetch(FN + 'joc-classe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'teacher', password: pw, classe }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const nm = (p) => esc(j.names[p] || p);
      const ST = { pending: T('⏳ En negociació'), accepted: T('✅ Tancat'), rejected: T('❌ Rebutjat'), cancelled: T('🚫 Anul·lat'), expired: T('⌛ Caducat') };
      $('#mkt').innerHTML = (j.offers.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>${T('Data')}</th><th>${T('Contracta')}</th><th>${T('Fa la feina')}</th><th>${T('Servei')}</th><th>${T('Preu')}</th><th>${T('Contraofertes')}</th><th>${T('Estat')}</th></tr></thead><tbody>
        ${j.offers.map(o => { const sv = GD.serviceById(o.kind); return `<tr><td><small>${dateTxt(o.updated)}</small></td><td>${nm(o.buyer)}</td><td>${nm(o.seller)}</td><td>${sv ? sv.i + ' ' + esc(sv.n) : esc(o.kind)}</td><td>${o.price.toLocaleString(LOCALE)} €</td><td>${o.rounds}</td><td>${ST[o.status] || o.status}</td></tr>`; }).join('')}
        </tbody></table></div>` : `<p class="muted">${T('Encara no hi ha cap tracte.')}</p>`)
        + (j.recs.length ? `<p class="small"><b>${T('Recomanacions:')}</b> ${j.recs.map(([a, b]) => `${nm(a)} → ${nm(b)}`).join(' · ')}</p>` : '');
    } catch (e) { $('#mkt').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }


  /* ===== Economia de la classe (joc-economia, base de dades) ===== */
  const EAPI = FN + 'joc-economia';
  let ecoData = null;
  async function eapi(body) {
    const r = await fetch(EAPI, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ password: $('#pw').value, classe: normClass($('#cls').value) }, body)) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 404) throw new Error(T('L\'economia validada pel servidor encara no està activada (vegeu economia-servidor/README.md).'));
    if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
    return j;
  }
  const eur = (n) => (+n || 0).toLocaleString(LOCALE) + ' €';
  const MOTIU = () => ({
    'ja-cobrat': T('Ja s\'havia cobrat'), 'supera-limit': T('Supera el màxim permès'), 'sense-nota': T('Sense nota aprovada al servidor'),
    'limit-diari': T('Supera el límit diari'), 'inici-repetit': T('Capital inicial repetit'), 'inici-import': T('Capital inicial incorrecte'),
    'reinici-sense-fallida': T('Reinici sense fallida'), 'despesa-massa-gran': T('Despesa massa gran'), tipus: T('Tipus no permès'), ref: T('Referència no vàlida'), import: T('Import no vàlid')
  });
  const TIPUS_NOM = () => ({
    inici: T('Capital inicial'), reinici: T('Reinici després de fallida'), capitol: T('Capítol'), clients: T('Clients setmanals'), encarrec: T('Encàrrec'),
    projecte: T('Projecte'), web: T('Web'), botiguer: T('Botiguer del barri'), mercat: T('Mercat'), gimnas: T('Agència rival'), despesa: T('Despesa'), estudi: T('Estudi'), altre: T('Altres'),
    impost: T('Impost'), premi: T('Premi'), missio: T('Missió'), combat: T('Combat')
  });
  async function loadEcon() {
    const classe = normClass($('#cls').value);
    $('#ecoSec').hidden = !classe;
    if (!classe) return;
    $('#eco').innerHTML = `<p class="muted">${T('Carregant…')}</p>`;
    try { ecoData = await eapi({ action: 'admin-estat' }); renderEcon(); }
    catch (e) { $('#eco').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
  function renderEcon() {
    const d = ecoData, M = MOTIU(), TN = TIPUS_NOM();
    const pend = d.jugadors.filter(j => !j.aprovat && !j.bloquejat);
    const tr = d.config.impost.trams.map(t => `${t.des.toLocaleString(LOCALE)} € → ${t.pct} %`).join(' · ');
    const audit = d.auditoria.ok ? `<span class="pos">✔ ${T('Auditoria correcta: els saldos coincideixen amb el llibre comptable.')}</span>` : `<span class="err">⚠ ${T('Hi ha diferències entre els saldos i el llibre comptable.')}</span>`;
    $('#eco').innerHTML = `
      <div class="stats">
        <div class="metric"><small>${T('Alumnes')}</small><b>${d.jugadors.length}</b></div>
        <div class="metric"><small>${T('Per validar')}</small><b>${pend.length}</b></div>
        <div class="metric"><small>${T('Guardiola comuna')}</small><b>${eur(d.guardiola.saldo)}</b></div>
        <div class="metric"><small>${T('Impostos recaptats')}</small><b>${eur(d.guardiola.impostos)}</b></div>
      </div>
      <p class="small">${audit}</p>
      <h4>${T('Alumnes')} ${pend.length ? `<button class="btn small primary" data-eco-all>${T('✔ Validar tots els pendents')}</button>` : ''}</h4>
      ${d.jugadors.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>${T('Alumne')}</th><th>${T('Agència')}</th><th>${T('Saldo')}</th><th>${T('Impostos')}</th><th>${T('Moviments')}</th><th>${T('Rebutjats')}</th><th>${T('Estat')}</th><th></th></tr></thead><tbody>
        ${d.jugadors.map(j => `<tr><td>${esc(j.nom || j.pid)}</td><td>${esc(j.agencia)}</td><td>${eur(j.saldo)}</td><td>${eur(j.impostos)}</td><td><a href="#" data-eco-mov="${j.pid}">${j.moviments}</a></td><td>${j.rebutjats}</td>
          <td>${j.bloquejat ? T('🚫 Bloquejat') : j.aprovat ? T('✅ Validat') : T('⏳ Pendent')}</td>
          <td style="white-space:nowrap">${!j.aprovat || j.bloquejat ? `<button class="btn small primary" data-eco-ap="${j.pid}|1|0">${T('Validar')}</button>` : ''} ${!j.bloquejat ? `<button class="btn small" data-eco-ap="${j.pid}|${j.aprovat ? 1 : 0}|1">${T('Bloquejar')}</button>` : ''}</td></tr>`).join('')}
        </tbody></table></div>` : `<p class="muted">${T('Encara no s\'ha connectat cap alumne d\'aquesta classe.')}</p>`}
      <h4>${T('Impostos')}</h4>
      <p class="small">${T('Trams actuals (marginals):')} <b>${tr}</b></p>
      <div class="form-row">
        <label><span>${T('Trams (des de € : %), separats per comes')}</span><input class="inp" id="ecoTrams" value="${d.config.impost.trams.map(t => t.des + ':' + t.pct).join(', ')}"></label>
        <label><span>${T('Capital inicial')}</span><input class="inp" id="ecoIni" type="number" min="0" max="100000" value="${d.config.inicial}"></label>
        <label style="flex:none"><span>${T('Validar alumnes automàticament')}</span><input type="checkbox" id="ecoAuto" ${d.config.autoaprovar ? 'checked' : ''}></label>
        <button class="btn small primary" id="ecoSave">${T('Desar')}</button>
      </div>
      <p class="muted small">${T('Exemple: «0:5, 2000:10, 5000:20» vol dir un 5 % fins a 2.000 €, un 10 % de 2.000 a 5.000 € i un 20 % a partir de 5.000 €. Màxim un 50 % per tram.')}</p>
      <h4>${T('Guardiola comuna')}</h4>
      ${d.guardiola.historial.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>${T('Data')}</th><th>${T('Alumne')}</th><th>${T('Concepte')}</th><th>${T('Import')}</th><th>${T('Saldo')}</th></tr></thead><tbody>
        ${d.guardiola.historial.map(h => `<tr><td><small>${dateTxt(h.at)}</small></td><td>${esc(h.nom)}</td><td>${TN[h.tipus] || esc(h.tipus)} <small class="muted">${esc(String(h.ref || '').replace(/^(\w+):/, (m, k) => (TN[k] || k) + ' · '))}</small></td><td>${eur(h.import)}</td><td>${eur(h.saldo)}</td></tr>`).join('')}
        </tbody></table></div>` : `<p class="muted">${T('La guardiola encara és buida.')}</p>`}
      ${d.rebutjats.length ? `<h4>${T('Operacions rebutjades')}</h4><div class="table-wrap"><table class="tbl"><thead><tr><th>${T('Data')}</th><th>${T('Alumne')}</th><th>${T('Tipus')}</th><th>${T('Referència')}</th><th>${T('Import')}</th><th>${T('Motiu')}</th></tr></thead><tbody>
        ${d.rebutjats.map(r => `<tr><td><small>${dateTxt(r.creat_at)}</small></td><td>${esc(r.nom || r.pid)}</td><td>${TN[r.tipus] || esc(r.tipus)}</td><td>${esc(r.ref)}</td><td>${eur(r.import_demanat)}</td><td>${M[r.motiu] || esc(r.motiu)}</td></tr>`).join('')}
        </tbody></table></div>` : ''}
      ${d.admin.length ? `<details><summary class="small">${T('Registre de canvis del professorat')}</summary><ul class="small">${d.admin.map(a => `<li>${dateTxt(a.creat_at)} · ${esc(a.accio)} · <code>${esc(JSON.stringify(a.detall))}</code></li>`).join('')}</ul></details>` : ''}`;
  }
  async function ecoMovs(pid) {
    try {
      const { moviments } = await eapi({ action: 'admin-moviments', pid });
      const TN = TIPUS_NOM(), j = ecoData.jugadors.find(x => x.pid === pid);
      const m = document.createElement('div'); m.className = 'modal';
      m.innerHTML = `<div class="modal-box wide"><h3>${T('Llibre comptable de {0}', [esc(j ? j.nom || pid : pid)])}</h3>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>${T('Data')}</th><th>${T('Concepte')}</th><th>${T('Brut')}</th><th>${T('Impost')}</th><th>${T('Net')}</th><th>${T('Saldo')}</th></tr></thead><tbody>
        ${moviments.map(r => `<tr><td><small>${dateTxt(r.creat_at)}</small></td><td>${TN[r.tipus] || esc(r.tipus)} <small class="muted">${esc(r.ref)}</small></td><td>${eur(r.brut)}</td><td>${eur(r.impost)}</td><td>${eur(r.net)}</td><td>${eur(r.saldo_final)}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${T('Cap moviment.')}</td></tr>`}
        </tbody></table></div><div class="row-btns"><button class="btn" data-close>${T('Tancar')}</button></div></div>`;
      m.onclick = (e) => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); };
      document.body.appendChild(m);
    } catch (e) { toast(esc(e.message), 'bad'); }
  }
  async function ecoClick(e) {
    const ap = e.target.closest('[data-eco-ap]');
    if (ap) { const [pid, a, b] = ap.dataset.ecoAp.split('|'); try { await eapi({ action: 'admin-aprovar', pid, aprovat: a === '1', bloquejat: b === '1' }); await loadEcon(); } catch (err) { toast(esc(err.message), 'bad'); } return true; }
    if (e.target.closest('[data-eco-all]')) {
      try { for (const j of ecoData.jugadors.filter(x => !x.aprovat && !x.bloquejat)) await eapi({ action: 'admin-aprovar', pid: j.pid, aprovat: true, bloquejat: false }); toast(T('Alumnes validats')); await loadEcon(); } catch (err) { toast(esc(err.message), 'bad'); }
      return true;
    }
    const mv = e.target.closest('[data-eco-mov]'); if (mv) { e.preventDefault(); ecoMovs(mv.dataset.ecoMov); return true; }
    if (e.target.closest('#ecoReload')) { loadEcon(); return true; }
    if (e.target.closest('#ecoSave')) {
      const trams = $('#ecoTrams').value.split(',').map(x => x.trim()).filter(Boolean).map(x => { const [des, pct] = x.split(':').map(Number); return { des, pct }; }).sort((a, b) => a.des - b.des);
      const ini = +$('#ecoIni').value;
      try {
        await eapi({ action: 'admin-config', clau: 'impost', valor: { trams } });
        if (ini !== ecoData.config.inicial) await eapi({ action: 'admin-config', clau: 'inicial', valor: ini });
        if ($('#ecoAuto').checked !== !!ecoData.config.autoaprovar) await eapi({ action: 'admin-config', clau: 'autoaprovar', valor: $('#ecoAuto').checked });
        toast(T('Configuració desada')); await loadEcon();
      } catch (err) { toast(esc(err.message), 'bad'); }
      return true;
    }
    return false;
  }


  /* ===== Comptes dels alumnes (joc-compte) ===== */
  let accData = [];
  async function accApi(body) {
    const r = await fetch(FN + 'joc-compte', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ password: $('#pw').value }, body)) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
    return j;
  }
  async function loadAccounts() {
    $('#accSec').hidden = false;
    $('#acc').innerHTML = `<p class="muted">${T('Carregant…')}</p>`;
    try { accData = (await accApi({ action: 'admin-comptes' })).comptes; renderAccounts(); }
    catch (e) { $('#acc').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
  function renderAccounts() {
    const filtre = normClass($('#cls').value);
    const list = accData.filter(a => !filtre || a.classe === filtre);
    const groups = [...new Set(accData.map(a => a.classe))].sort();
    $('#acc').innerHTML = `<p class="small">${T('Grups amb alumnes:')} ${groups.map(g => `<b>${esc(g)}</b> (${accData.filter(a => a.classe === g).length})`).join(' · ') || '—'}</p>
      ${filtre ? `<p class="muted small">${T('Es mostren només els alumnes del grup {0}. Deixa el codi de classe buit per veure\'ls tots.', [esc(filtre)])}</p>` : ''}
      ${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>${T('Alumne')}</th><th>${T('Usuari')}</th><th>${T('Grup')}</th><th>${T('Darrera connexió')}</th><th></th></tr></thead><tbody>
        ${list.map(a => `<tr><td>${esc(a.nom)}</td><td><code>${esc(a.usuari)}</code></td><td><b>${esc(a.classe)}</b></td><td><small>${dateTxt(a.darrer)}</small></td>
          <td style="white-space:nowrap"><button class="btn small" data-acc-grup="${esc(a.usuari)}">🏷️ ${T('Canviar grup')}</button> <button class="btn small" data-acc-pw="${esc(a.usuari)}">🔑 ${T('Nova contrasenya')}</button></td></tr>`).join('')}
        </tbody></table></div>` : `<p class="muted">${T('Encara no hi ha cap compte.')}</p>`}
      <datalist id="accGroups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist>`;
  }
  function accModal(title, label, value, okLabel, onOk, type) {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<form class="modal-box"><h3>${title}</h3><label class="small"><b>${label}</b><input class="inp" id="am" ${type === 'pw' ? 'type="text" autocomplete="off"' : 'list="accGroups"'} value="${esc(value || '')}" required></label>
      <p class="err small" id="amErr"></p><div class="row-btns"><button class="btn primary" type="submit">${okLabel}</button><button class="btn" type="button" id="amN">${T('Cancel·lar')}</button></div></form>`;
    document.body.appendChild(d);
    const inp = d.querySelector('#am'); inp.focus(); inp.select();
    d.querySelector('#amN').onclick = () => d.remove();
    d.querySelector('form').onsubmit = async (e) => { e.preventDefault(); try { await onOk(inp.value.trim()); d.remove(); } catch (ex) { d.querySelector('#amErr').textContent = ex.message; } };
  }
  async function accClick(e) {
    const g = e.target.closest('[data-acc-grup]');
    if (g) {
      const a = accData.find(x => x.usuari === g.dataset.accGrup);
      accModal(T('Canviar el grup de {0}', [esc(a.nom)]), T('Grup nou (codi de classe)'), a.classe, T('Canviar'), async (v) => {
        const c = normClass(v); if (!c) throw new Error(T('Escriu un codi de grup.'));
        const j = await accApi({ action: 'admin-grup', usuari: a.usuari, classe: c });
        toast(T('{0} ara és al grup {1}.', [esc(a.nom), esc(j.compte.classe)]));
        load();
      });
      return true;
    }
    const p = e.target.closest('[data-acc-pw]');
    if (p) {
      const a = accData.find(x => x.usuari === p.dataset.accPw);
      const sug = Math.random().toString(36).slice(2, 8);
      accModal(T('Nova contrasenya per a {0}', [esc(a.nom)]), T('Contrasenya nova (com a mínim 6 caràcters). Apunta-la i dona-la a l\'alumne:'), sug, T('Desar'), async (v) => {
        await accApi({ action: 'admin-contrasenya', usuari: a.usuari, nova: v });
        toast(T('Contrasenya canviada. L\'alumne ja pot entrar amb la nova.'));
      }, 'pw');
      return true;
    }
    if (e.target.closest('#accReload')) { loadAccounts(); return true; }
    return false;
  }

  // CSV per a Excel: separador «;», BOM UTF-8 i una columna per lliçó
  /* ===== Temari: a quin punt pertany cada contingut ===== */
  const tag = (codes) => (codes && codes.length ? `[${codes.join(', ')}] ` : '');
  const QL = () => ({ 1: T('Bona'), 0.5: T('Regular'), 0: T('Dolenta') });
  // Totes les decisions puntuades de les missions del temari, en ordre
  const TM_CHOICES = Object.values(GD.chapters).filter(ch => ch.temari).flatMap(ch => ch.steps.filter(st => st.t === 'choice' && st.key && st.opts.some(o => o.q != null)).map(st => ({ key: st.key, ch, prompt: st.prompt })));
  // Llista de tot el que ha fet un alumne, amb els punts del temari i una puntuació en %
  function temariItems(r) {
    const C = GD.codes, out = [], ll = r.llicons || {};
    LESSONS.forEach(id => { const q = ll[id]; if (q) out.push({ codes: C.lessons[id] || [], tipus: T('Lliçó'), nom: GD.lessons[id].title, res: T('1r intent {0}/{1} · millor {2}/{1} · {3} intents', [q.first, q.total, q.best, q.tries]), pct: Math.round(q.best / q.total * 100) }); });
    GD.projects.forEach(p => { const st = projState(r, p), rv = (r.revisions || {})[p.id]; if (st !== 'none') out.push({ codes: C.projects[p.id] || [], tipus: T('Projecte real'), nom: p.title, res: PLB()[st][1] + (rv && rv.grade != null ? ' · ' + T('Nota: {0}', [rv.grade]) : ''), pct: rv && rv.grade != null ? rv.grade * 10 : null }); });
    TM_CHOICES.forEach(c => { const d = (r.decisionsTemari || {})[c.key]; if (d) out.push({ codes: c.ch.codes || [], tipus: T('Missió del temari'), nom: `${c.ch.id} ${c.ch.title} · ${c.prompt}`, res: QL()[d.q], pct: Math.round(d.q * 100) }); });
    GD.webLevels.forEach(L => { const w = (r.webs || {})[L.n]; if (w) out.push({ codes: C.web[L.n] || [], tipus: T('Taller web'), nom: T('Nivell {0}: {1}', [L.n, L.title]), res: w.url, pct: 100 }); });
    const M = r.mon || {};
    Object.entries(M.accions || {}).forEach(([k, a]) => out.push({ codes: C.actions[k] || [], tipus: T('Acció al món'), nom: k, res: `${a.score}/${a.max}`, pct: Math.round(a.score / a.max * 100) }));
    Object.entries(M.problemes || {}).forEach(([k, v]) => out.push({ codes: C.problems[k] || [], tipus: T('Botiguer del món'), nom: k, res: v, pct: v === 'ok' ? 100 : v === 'mig' ? 50 : 0 }));
    return out;
  }
  function codePct(items, code) {
    const v = items.filter(i => i.codes.includes(code) && i.pct != null).map(i => i.pct);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : '';
  }
  // CSV llarg: una fila per alumne, contingut i punt del temari (ideal per a taules dinàmiques)
  function exportTemariCsv() {
    const list = [...rows.values()].sort((a, b) => (a.classe || '').localeCompare(b.classe || '') || fullName(a).localeCompare(fullName(b)));
    const cell = (v) => { const s = v == null ? '' : String(v); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [[T('Classe'), T('Alumne'), T('Bloc'), T('Punt del temari'), T('Títol del punt'), T('Tipus de contingut'), T('Contingut'), T('Resultat'), T('Puntuació (%)')].map(cell).join(';')];
    // Una fila per punt del temari i contingut, ordenades per punt (1.1, 1.2... 1.10) dins de cada alumne
    const ord = (c) => { const [b, n] = c.split('.').map(Number); return (b || 99) * 100 + (n || 0); };
    list.forEach(r => temariItems(r).flatMap(it => (it.codes.length ? it.codes : ['—']).map(c => [c, it])).sort((x, y) => ord(x[0]) - ord(y[0]))
      .forEach(([c, it]) => lines.push([r.classe, fullName(r), c.split('.')[0], c, c === '—' ? T("Complementari: gestió de l'agència") : GD.temariTitle(c), it.tipus, it.nom, it.res, it.pct == null ? '' : it.pct].map(cell).join(';'))));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); const cls = normClass($('#cls').value);
    a.href = URL.createObjectURL(blob); a.download = `agencia-digital_temari${cls ? '_' + cls : ''}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function exportCsv() {
    const list = [...rows.values()].sort((a, b) => (a.classe || '').localeCompare(b.classe || '') || fullName(a).localeCompare(fullName(b)));
    const head = [T('Classe'), T('Nom'), T('Cognom'), T('Agència'), T('Perfil'), T('Nivell'), T('Etapa actual'), T('Etapes completades'), T('Capítols completats'), T('Capítols totals'), T('Capítol en curs'),
      T('Lliçons superades'), T('Lliçons totals'), T('Mitjana 1r intent (%)'), T('Mitjana millor (%)'), T('Reputació'), T('Liquiditat (€)'), T('Clients'), T('Equip'), T('Camí'), T('Final'),
      T('Campanyes bones'), T('Campanyes'), T('Setmana de joc'), T('Iniciat'), T('Darrera actualització'), T('Decisions clau'), T('Projectes aprovats'), T('Fallides'), T('Webs entregades'), T('Plataformes web'),
      ...GD.temari.map(([c, t]) => T('Temari {0} · {1} (%)', [c, t])),
      ...GD.projects.flatMap(p => { const tg = tag(GD.codes.projects[p.id]); return [tg + T('{0} · estat', [p.title]), tg + T('{0} · nota', [p.title]), tg + T('{0} · enllaç', [p.title])]; }),
      ...TM_CHOICES.map(c => tag(c.ch.codes) + T('Missió {0} · {1}', [c.ch.id, c.prompt])),
      ...GD.webLevels.flatMap(L => { const tg = tag(GD.codes.web[L.n]); return [tg + T('Web {0} · plataforma', [L.n]), tg + T('Web {0} · enllaç', [L.n])]; }),
      ...LESSONS.flatMap(id => { const tg = tag(GD.codes.lessons[id]); return [tg + T("{0} · 1r intent", [GD.lessons[id].title]), tg + T("{0} · millor", [GD.lessons[id].title])]; })];
    const cell = (v) => { const s = v == null ? '' : String(v); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [head.map(cell).join(';')];
    list.forEach(r => {
      const ll = r.llicons || {};
      lines.push([r.classe, r.nom, r.cognom, r.agencia, r.perfil, r.nivell, r.etapaActual, r.etapesCompletades, r.capitolsCompletats, r.capitolsTotal, r.capitolActual,
        r.llicionsSuperades, r.llicionsTotal, r.mitjanaPrimerIntent, r.mitjanaMillor, r.reputacio, r.liquiditat, r.clients, r.equip, r.cami, r.final,
        r.campanyesBones, r.campanyes, r.setmana, dateTxt(r.iniciat), dateTxt(r.actualitzat), (r.decisions || []).join(' | '), projCount(r, 'passed'), r.fallides || 0, r.websEntregades || 0, (r.webPlataformes || []).join(', '),
        ...(() => { const it = temariItems(r); return GD.temari.map(([c]) => codePct(it, c)); })(),
        ...GD.projects.flatMap(p => { const st = projState(r, p), sub = (r.projectes || {})[p.id], rv = (r.revisions || {})[p.id]; return [st === 'none' ? '' : PLB()[st][1], rv && rv.grade != null ? rv.grade : '', sub ? sub.url : '']; }),
        ...TM_CHOICES.map(c => { const d = (r.decisionsTemari || {})[c.key]; return d ? QL()[d.q] : ''; }),
        ...GD.webLevels.flatMap(L => { const w = (r.webs || {})[L.n]; return w ? [w.platform, w.url] : ['', '']; }),
        ...LESSONS.flatMap(id => ll[id] ? [`${ll[id].first}/${ll[id].total}`, `${ll[id].best}/${ll[id].total}`] : ['', ''])].map(cell).join(';'));
    });
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    const cls = normClass($('#cls').value);
    a.href = URL.createObjectURL(blob);
    a.download = `agencia-digital_resultats${cls ? '_' + cls : ''}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  $('#load').onclick = load;
  $('#pw').onkeydown = $('#cls').onkeydown = (e) => { if (e.key === 'Enter') load(); };
  $('#csv').onclick = exportCsv;
  $('#csvTemari').onclick = exportTemariCsv;
  $('#files').onchange = async (e) => {
    const list = [];
    for (const f of e.target.files) {
      try { const j = JSON.parse(await f.text()); if (j && j.id) list.push(j); else throw 0; }
      catch (err) { toast(T("El fitxer {0} no és un fitxer de resultats vàlid", [esc(f.name)]), 'bad'); }
    }
    const n = add(list, 'fitxer');
    if (n) toast(T("{0} alumne{1} afegit{2} des de fitxer", [n, n === 1 ? '' : 's', n === 1 ? '' : 's']), 'good');
    e.target.value = '';
  };
  document.addEventListener('click', async (e) => {
    if (await ecoClick(e)) return;
    if (await accClick(e)) return;
    const th = e.target.closest('th[data-sort]');
    if (th) { if (sortKey === th.dataset.sort) sortDir *= -1; else { sortKey = th.dataset.sort; sortDir = 1; } render(); return; }
    const det = e.target.closest('[data-detail]'); if (det) { detail(det.dataset.detail); return; }
    const aj = e.target.closest('[data-ajut]'); if (aj) { ajutModal([aj.dataset.ajut]); return; }
    if (e.target.closest('#ajutTots')) { ajutModal([...rows.keys()]); return; }
    const rvb = e.target.closest('[data-review]');
    if (rvb) { const [k, pid] = rvb.dataset.review.split('|'); document.querySelectorAll('.modal').forEach(m => m.remove()); reviewModal(k, pid); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      const r = rows.get(del.dataset.del);
      if (!r || !confirm(T("Vols esborrar els resultats de {0}? No es pot desfer.", [fullName(r)]))) return;
      try { await api({ action: 'delete', password: $('#pw').value, classe: r.classe, id: r.id }); rows.delete(del.dataset.del); render(); toast(T('Resultats esborrats')); }
      catch (err) { toast(esc(err.message), 'bad'); }
    }
  });

  try { const s = JSON.parse(sessionStorage.getItem(PKEY) || 'null'); if (s) { $('#pw').value = s.pw; $('#cls').value = s.classe || ''; load(); } } catch (e) { }
  translateDom();
  renderCalendar();
  document.title = T('Panell del professor') + ' · Agència Digital';
  $('#langs').innerHTML = LANGS.map(([k, n]) => `<button class="${k === LANG ? 'on' : ''}" data-lang="${k}">${n}</button>`).join('');
  $('#langs').onclick = (e) => { const b = e.target.closest('[data-lang]'); if (b && b.dataset.lang !== LANG) setLang(b.dataset.lang); };
  render();
})();
