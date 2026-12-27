'use strict';
const CHIAVE = 'allenamenti';
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const piani = {};
let D;            // dati salvati: { cicli:[{id,piano,inizio}], attivo, log:{'ciclo|settimana|giorno':seduta}, backup }
let settVista;    // settimana mostrata nella home

// ---------- date ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daIso = s => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g, 12); };
const lunedi = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
const dataIt = s => daIso(s).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: '2-digit' });

// ---------- dati ----------
function salva() {
  try { localStorage.setItem(CHIAVE, JSON.stringify(D)); }
  catch { alert('Attenzione: il telefono non è riuscito a salvare. Fai un backup dalla pagina Piano.'); }
}
const ciclo = () => D.cicli.find(c => c.id === D.attivo);
const piano = () => piani[ciclo().piano];
const settOggi = () => Math.min(piano().settimane, Math.max(1, Math.round((lunedi(new Date()) - lunedi(daIso(ciclo().inizio))) / 6048e5) + 1));
const fase = s => piano().fasi.find(f => s >= f.da && s <= f.a) || {};
const kSeduta = (s, g) => `${D.attivo}|${s}|${g}`;
function schedaDi(g, s, seduta) {
  if (!g.schede) return null;
  const auto = g.schede.findIndex(x => s >= x.da && s <= x.a);
  return g.schede[seduta?.scheda ?? (auto < 0 ? g.schede.length - 1 : auto)];
}
const nSerie = (e, s) => fase(s).scarico ? Math.ceil(e.serie / 2) : e.serie;
const vuoto = o => !o || Object.values(o).every(v => Array.isArray(v) ? v.every(vuoto) : !v);

function stato(g, s) {
  const x = D.log[kSeduta(s, g.id)];
  if (g.schede) {
    const es = schedaDi(g, s, x).esercizi;
    return { fatti: es.filter(e => (x?.es?.[e.id]?.serie || []).filter(r => r?.reps).length >= nSerie(e, s)).length, tot: es.length, iniziata: es.some(e => !vuoto(x?.es?.[e.id])) };
  }
  const fatte = (g.attivita || []).filter(a => { const y = x?.att?.[a.id]; return y && y.fatta !== 'No' && (y.fatta || y.durata); }).length;
  return { fatti: fatte, tot: g.attivita.filter(a => !a.intervalli).length, iniziata: fatte > 0 };
}

// tutte le volte in cui un esercizio è stato registrato, dalla più recente
function storia(id, esclusa) {
  return Object.entries(D.log).filter(([k, x]) => k !== esclusa && (x.es?.[id]?.serie || []).some(r => r?.reps))
    .map(([k, x]) => ({ k, data: x.data, sett: k.split('|')[1], ...x.es[id] })).sort((a, b) => b.data.localeCompare(a.data));
}
function riassunto(serie) {
  const r = serie.filter(x => x?.reps);
  const stesso = r.every(x => x.kg === r[0].kg);
  const c = x => x.kg ? (/^[\d.,]+$/.test(x.kg) ? x.kg + ' kg' : x.kg) + ' × ' : '';
  return stesso ? c(r[0]) + r.map(x => x.reps).join(', ') + (r[0].kg ? '' : ' rip.') : r.map(x => c(x) + x.reps).join(' · ');
}

// ---------- settimana ----------
function vistaSettimana() {
  const p = piano(), s = settVista ??= settOggi(), f = fase(s), corrente = s === settOggi();
  const oggi = p.giorni[(new Date().getDay() + 6) % 7].id;
  const inizio = lunedi(daIso(ciclo().inizio)); inizio.setDate(inizio.getDate() + (s - 1) * 7);
  app.innerHTML = `<header class="testa"><p>${esc(p.nome)}</p>
    <div class="sett"><button data-sett="-1" aria-label="Settimana precedente" ${s <= 1 ? 'disabled' : ''}>‹</button>
    <div><h1>Settimana ${s} di ${p.settimane}</h1><p>dal ${esc(dataIt(iso(inizio)))}</p></div>
    <button data-sett="1" aria-label="Settimana successiva" ${s >= p.settimane ? 'disabled' : ''}>›</button></div></header>
    ${f.nome ? `<section class="fase"><h2>${esc(f.nome)}</h2><p>${esc(f.obiettivo)}</p>
      <details><summary>Indicazioni della fase</summary><p>${esc(f.indicazioni)}</p><p><b>Trazioni:</b> ${esc(f.trazioni)}</p><p><b>Intervalli:</b> ${esc(f.intervalli)}</p></details></section>` : ''}
    ${p.giorni.map(g => {
      const cl = corrente && g.id === oggi ? ' oggi' : '';
      if (!g.schede && !g.attivita) return `<div class="giorno riposo${cl}"><span class="disco">${esc(g.giorno.slice(0, 3))}</span><b>${esc(g.nome)}${cl ? ' · oggi' : ''}</b></div>`;
      const t = stato(g, s), ok = t.fatti >= t.tot;
      return `<a class="giorno c-${g.id}${cl}" href="#/s/${s}/${g.id}"><span class="disco">${esc(g.giorno.slice(0, 3))}</span>
        <span><h3>${esc(g.nome)}</h3><span class="mut">${esc(g.durata)}${cl ? ' · oggi' : ''}</span></span>
        <span class="conto ${ok ? 'fatto' : ''}">${ok ? 'Fatto' : t.iniziata ? `${t.fatti}/${t.tot}` : '›'}</span></a>`;
    }).join('')}`;
}

// ---------- seduta ----------
function rigaSerie(e, i, r = {}) {
  const kg = e.carico === 'nessuno' ? '' : e.carico === 'testo'
    ? `<label><input class="txt" id="${e.id}-${i}-kg" data-es="${e.id}" data-i="${i}" data-c="kg" value="${esc(r.kg)}" placeholder="Elastico" aria-label="Elastico, serie ${i + 1}" autocomplete="off"></label>`
    : `<label><input id="${e.id}-${i}-kg" data-es="${e.id}" data-i="${i}" data-c="kg" value="${esc(r.kg)}" inputmode="decimal" aria-label="Carico in kg, serie ${i + 1}" autocomplete="off"><span>kg</span></label>`;
  return `<div class="riga ${kg ? '' : 'solo'}"><b>${i + 1}</b>${kg}<label><input id="${e.id}-${i}-reps" data-es="${e.id}" data-i="${i}" data-c="reps" value="${esc(r.reps)}" inputmode="numeric" aria-label="Ripetizioni, serie ${i + 1}" autocomplete="off"><span>rip.</span></label></div>`;
}
const rir = t => /^\d/.test(t) ? 'RIR ' + t : t;
function cartaEsercizio(e, s, k) {
  const x = D.log[k]?.es?.[e.id] || {}, n = Math.max(nSerie(e, s), x.serie?.length || 0), f = fase(s);
  const u = storia(e.id, k)[0];
  const max = Number((e.reps.match(/^\d+-(\d+)/) || [])[1]);
  const su = u && !f.scarico && max && e.carico === 'kg' && u.serie.filter(r => r?.reps).length >= e.serie && u.serie.every(r => !r?.reps || Number(r.reps) >= max);
  return `<section class="es" id="es-${e.id}"><h3>${esc(e.nome)}</h3>
    <p class="dose">${nSerie(e, s)} × ${esc(e.reps)} · ${esc(rir(f.scarico ? f.rir : e.rir))} · rec. ${esc(e.recupero)}</p>
    <p class="mut">${esc(e.tecnica)}</p><p class="mut">Riferimento: ${esc(e.riferimento)}</p>
    ${u ? `<div class="ultima"><p><b>Ultima volta</b> (${esc(dataIt(u.data))}): ${esc(riassunto(u.serie))}${u.rir ? `, RIR ${esc(u.rir)}` : ''}</p>${vuoto({ s: x.serie || [] }) ? `<button data-copia="${e.id}">Copia</button>` : ''}</div>` : ''}
    ${su ? '<p class="su">Limite alto raggiunto in tutte le serie: se il RIR era quello previsto, aumenta il carico.</p>' : ''}
    ${Array.from({ length: n }, (_, i) => rigaSerie(e, i, x.serie?.[i])).join('')}
    <details ${x.rir || x.recupero || x.note ? 'open' : ''}><summary>RIR, recupero e note</summary><div class="altro"><div class="due">
      <label>RIR ultima serie<input id="${e.id}-rir" data-es="${e.id}" data-c="rir" value="${esc(x.rir)}" inputmode="decimal" autocomplete="off"></label>
      <label>Recupero<input id="${e.id}-rec" data-es="${e.id}" data-c="recupero" value="${esc(x.recupero)}" autocomplete="off"></label></div>
      <label>Tecnica e note<textarea id="${e.id}-note" data-es="${e.id}" data-c="note" rows="2">${esc(x.note)}</textarea></label>
      <button data-serie="${e.id}">Aggiungi una serie</button></div></details></section>`;
}
function cartaAttivita(a, s, k) {
  const x = D.log[k]?.att?.[a.id] || {};
  const c = (campo, et) => `<label>${et}<input id="${a.id}-${campo}" data-att="${a.id}" data-c="${campo}" value="${esc(x[campo])}" inputmode="decimal" autocomplete="off"></label>`;
  return `<section class="es"><h3>${esc(a.nome)}</h3>${a.intervalli ? `<p class="mut">Al posto della Zone 2, non in aggiunta. ${esc(fase(s).intervalli)}</p>` : ''}
    <div class="altro"><div><label>Completata?</label><div class="scelta">${['Sì', 'Parziale', 'No'].map(v => `<button data-fatta="${a.id}" data-v="${v}" aria-pressed="${x.fatta === v}">${v}</button>`).join('')}</div></div>
    ${c('durata', 'Durata (min)')}<div class="due">${c('fc', 'FC media (bpm)')}${c('rpe', 'RPE (1-10)')}</div>
    <label>Note<textarea id="${a.id}-note" data-att="${a.id}" data-c="note" rows="2">${esc(x.note)}</textarea></label></div></section>`;
}
let qui; // seduta aperta: { s, g, k }
function vistaSeduta(s, gid) {
  const g = piano().giorni.find(x => x.id === gid && (x.schede || x.attivita));
  if (!g || !(s >= 1 && s <= piano().settimane)) { location.replace('#/'); return; }
  const k = kSeduta(s, gid), x = D.log[k], sc = schedaDi(g, s, x);
  qui = { s, g, k };
  app.innerHTML = `<div class="c-${gid}"><header class="barra"><a href="#/" aria-label="Torna alla settimana">‹</a><h2>${esc(g.nome)}</h2><span class="conto" id="conto"></span></header>
    ${fase(s).scarico ? '<p class="avviso">Settimana di scarico: circa metà delle serie, RIR 3-4, nessun cedimento.</p>' : ''}
    <section class="pad pila" style="margin:0"><p>${esc(g.giorno)}, settimana ${s}. ${esc(g.indicazioni)}</p>
      <label>Data dell'allenamento<input type="date" id="data" value="${esc(x?.data || iso(new Date()))}"></label>
      ${g.schede?.length > 1 ? `<div><label>Scheda</label><div class="scelta">${g.schede.map((y, i) => `<button data-scheda="${i}" aria-pressed="${y === sc}">${esc(y.nome)}</button>`).join('')}</div></div>` : ''}</section>
    ${sc ? sc.esercizi.map(e => cartaEsercizio(e, s, k)).join('') : g.attivita.map(a => cartaAttivita(a, s, k)).join('')}
    ${sc ? `<section class="pad"><label>Energia (1-5)</label><div class="scelta">${[1, 2, 3, 4, 5].map(n => `<button data-energia="${n}" aria-pressed="${x?.energia === n}">${n}</button>`).join('')}</div></section>` : ''}
    <p class="pad mut">Tutto si salva da solo mentre scrivi.</p></div>`;
  conto();
}
function conto() { const t = stato(qui.g, qui.s); document.getElementById('conto').textContent = `${Math.min(t.fatti, t.tot)}/${t.tot}`; }
const seduta = () => D.log[qui.k] ??= { data: document.getElementById('data').value || iso(new Date()) };
const voce = (tipo, id) => (seduta()[tipo] ??= {})[id] ??= {};
const esCorrente = id => schedaDi(qui.g, qui.s, D.log[qui.k]).esercizi.find(e => e.id === id);
function rifai(id) {
  const aperto = document.querySelector(`#es-${id} details`).open;
  document.getElementById('es-' + id).outerHTML = cartaEsercizio(esCorrente(id), qui.s, qui.k);
  document.querySelector(`#es-${id} details`).open ||= aperto;
  conto();
}
const numero = v => v.trim().replace('.', ',');

app.addEventListener('input', ev => {
  const t = ev.target, d = t.dataset;
  if (d.es) {
    const x = voce('es', d.es);
    if (d.i) { const r = (x.serie ??= []); for (let j = 0; j <= d.i; j++) r[j] ??= {}; r[d.i][d.c] = d.c === 'kg' && t.inputMode === 'decimal' ? numero(t.value) : t.value.trim(); }
    else x[d.c] = t.value;
  } else if (d.att) voce('att', d.att)[d.c] = t.value;
  else return;
  salva(); conto();
});
app.addEventListener('change', ev => {
  const t = ev.target, d = t.dataset;
  if (d.c === 'kg' && t.value.trim()) { // il carico si ripete nelle serie successive ancora vuote
    const x = voce('es', d.es), v = x.serie[d.i].kg;
    for (let j = Number(d.i) + 1, el; (el = document.getElementById(`${d.es}-${j}-kg`)); j++) {
      if (el.value) break;
      el.value = v; (x.serie[j] ??= {}).kg = v;
    }
    salva();
  }
  if (t.id === 'data' && t.value) { seduta().data = t.value; salva(); }
  if (t.id === 'inizio' && t.value) { ciclo().inizio = iso(lunedi(daIso(t.value))); settVista = undefined; salva(); vistaPiano(); }
  if (t.id === 'ciclo') { D.attivo = t.value; settVista = undefined; salva(); vistaPiano(); }
  if (t.id === 'importa' && t.files[0]) importa(t.files[0]);
});
app.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.sett) { settVista += Number(d.sett); vistaSettimana(); }
  else if (d.copia) {
    const e = esCorrente(d.copia), n = nSerie(e, qui.s);
    voce('es', d.copia).serie = storia(d.copia, qui.k)[0].serie.filter(r => r?.reps).slice(0, n).map(r => ({ ...r }));
    salva(); rifai(d.copia);
  } else if (d.serie) {
    const x = voce('es', d.serie), n = Math.max(nSerie(esCorrente(d.serie), qui.s), x.serie?.length || 0);
    x.serie ??= []; for (let j = 0; j <= n; j++) x.serie[j] ??= {};
    if (x.serie[n - 1]?.kg) x.serie[n].kg = x.serie[n - 1].kg;
    salva(); rifai(d.serie); document.getElementById(`${d.serie}-${n}-reps`).focus();
  } else if (d.fatta) {
    const x = voce('att', d.fatta); x.fatta = x.fatta === d.v ? '' : d.v;
    for (const y of b.parentElement.children) y.setAttribute('aria-pressed', y.dataset.v === x.fatta);
    salva(); conto();
  } else if (d.energia) {
    const x = seduta(), n = Number(d.energia); x.energia = x.energia === n ? 0 : n;
    for (const y of b.parentElement.children) y.setAttribute('aria-pressed', Number(y.dataset.energia) === x.energia);
    salva();
  } else if (d.scheda) { seduta().scheda = Number(d.scheda); salva(); vistaSeduta(qui.s, qui.g.id); }
  else if (b.id === 'nuovo') {
    const p = document.getElementById('nuovo-piano').value, i = document.getElementById('nuovo-inizio').value;
    if (!i) return alert('Scegli la data di inizio.');
    if (!confirm(`Iniziare "${piani[p].nome}"? Gli allenamenti già registrati restano nello storico.`)) return;
    const id = 'c' + Date.now(); D.cicli.push({ id, piano: p, inizio: iso(lunedi(daIso(i))) }); D.attivo = id; settVista = undefined; salva(); location.hash = '#/';
  } else if (b.id === 'esporta') {
    D.backup = iso(new Date()); salva();
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' }));
    a.download = `allenamenti-${D.backup}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); vistaPiano();
  }
});

// ---------- storico ----------
function vistaStorico(id) {
  const nomi = new Map(), attivita = new Map();
  for (const p of Object.values(piani)) for (const g of p.giorni) {
    for (const s of g.schede || []) for (const e of s.esercizi) if (!nomi.has(e.id)) nomi.set(e.id, e.nome);
    for (const a of g.attivita || []) attivita.set(a.id, a.nome);
  }
  const fatti = [...nomi].filter(([i]) => storia(i).length);
  const cardio = Object.entries(D.log).flatMap(([k, x]) => Object.entries(x.att || {}).filter(([, y]) => !vuoto(y)).map(([i, y]) => ({ i, k, data: x.data, ...y }))).sort((a, b) => b.data.localeCompare(a.data));
  if (id && nomi.has(id)) {
    app.innerHTML = `<header class="barra" style="--c:var(--rosso);--ct:#fff"><a href="#/storico" aria-label="Torna allo storico">‹</a><h2>${esc(nomi.get(id))}</h2></header><section class="pad">
      ${storia(id).map(r => `<div class="reg"><span class="mut">${esc(dataIt(r.data))}<br>Sett. ${esc(r.sett)}</span><div><b>${esc(riassunto(r.serie))}</b>${r.rir ? `<br>RIR ${esc(r.rir)}` : ''}${r.recupero ? `<br>Recupero ${esc(r.recupero)}` : ''}${r.note ? `<br>${esc(r.note)}` : ''}</div></div>`).join('') || '<p>Nessuna registrazione.</p>'}</section>`;
    return;
  }
  app.innerHTML = `<header class="testa"><h1>Storico</h1></header><section class="pad">
    ${!fatti.length && !cardio.length ? '<p>Qui troverai carichi e ripetizioni di ogni esercizio, dopo il primo allenamento registrato.</p>' : ''}
    ${fatti.map(([i, n]) => { const u = storia(i)[0]; return `<a class="reg" style="text-decoration:none;grid-template-columns:1fr auto" href="#/storico/${i}"><span><h3>${esc(n)}</h3><span class="mut">${esc(dataIt(u.data))}: ${esc(riassunto(u.serie))}</span></span><span class="conto">›</span></a>`; }).join('')}
    ${cardio.length ? `<h2 style="margin-top:28px">Cardio e abilità</h2>${cardio.map(r => `<div class="reg"><span class="mut">${esc(dataIt(r.data))}</span><div><b>${esc(attivita.get(r.i) || r.i)}</b>${[r.fatta && `Completata: ${r.fatta.toLowerCase()}`, r.durata && `${r.durata} min`, r.fc && `FC ${r.fc}`, r.rpe && `RPE ${r.rpe}`, r.note].filter(Boolean).map(t => `<br>${esc(t)}`).join('')}</div></div>`).join('')}` : ''}</section>`;
}

// ---------- piano e backup ----------
function vistaPiano() {
  const p = piano(), c = ciclo();
  app.innerHTML = `<header class="testa"><h1>${esc(p.nome)}</h1><p>${p.settimane} settimane. ${esc(p.obiettivi)}</p></header><section class="pad">
    <div class="pila" style="margin-top:0">${D.cicli.length > 1 ? `<label>Piano in corso<select id="ciclo">${D.cicli.map(x => `<option value="${esc(x.id)}" ${x.id === c.id ? 'selected' : ''}>${esc(piani[x.piano].nome)}, dal ${esc(dataIt(x.inizio))}</option>`).join('')}</select></label>` : ''}
      <label>Lunedì della settimana 1<input type="date" id="inizio" value="${esc(c.inizio)}"></label></div>
    <h2>Note di programmazione</h2>${p.note.map(n => `<div class="nota"><b>${esc(n.titolo)}</b><p>${esc(n.testo)}</p></div>`).join('')}
    <h2 style="margin-top:28px">Backup</h2><div class="pila"><p>Gli allenamenti sono salvati solo su questo telefono. Scarica ogni tanto una copia. ${D.backup ? `Ultima copia: ${esc(dataIt(D.backup))}.` : 'Nessuna copia ancora scaricata.'}</p>
      <button id="esporta">Scarica una copia</button><label>Ripristina da una copia<input type="file" id="importa" accept=".json,application/json"></label></div>
    <h2>Inizia un nuovo piano</h2><div class="pila"><label>Piano<select id="nuovo-piano">${Object.values(piani).map(x => `<option value="${esc(x.id)}">${esc(x.nome)} (${x.settimane} settimane)</option>`).join('')}</select></label>
      <label>Data di inizio<input type="date" id="nuovo-inizio"></label><button id="nuovo">Inizia</button></div></section>`;
}
async function importa(file) {
  try {
    const n = JSON.parse(await file.text());
    if (!Array.isArray(n.cicli) || !n.log || typeof n.log !== 'object' || !n.cicli.some(c => c.id === n.attivo) || !n.cicli.every(c => piani[c.piano] && c.inizio)
      || !Object.values(n.log).every(x => /^\d{4}-\d\d-\d\d$/.test(x?.data))) throw 0;
    if (confirm(`La copia contiene ${Object.keys(n.log).length} allenamenti e sostituirà i ${Object.keys(D.log).length} presenti ora. Continuare?`)) { D = n; settVista = undefined; salva(); }
  } catch { alert('Questo file non è una copia valida.'); }
  vistaPiano();
}

// ---------- avvio ----------
function vai() {
  const [, a, b, c] = location.hash.split('/');
  if (a === 's') vistaSeduta(Number(b), c); else if (a === 'storico') vistaStorico(b); else if (a === 'piano') vistaPiano(); else vistaSettimana();
  const attuale = a === 'storico' || a === 'piano' ? '#/' + a : '#/';
  for (const l of document.querySelectorAll('#nav a')) l.toggleAttribute('aria-current', l.getAttribute('href') === attuale);
  scrollTo(0, 0);
}
(async () => {
  try {
    for (const id of await (await fetch('piani/elenco.json')).json()) piani[id] = await (await fetch(`piani/${id}.json`)).json();
    D = JSON.parse(localStorage.getItem(CHIAVE));
    if (!D) { D = { cicli: [{ id: 'c1', piano: Object.keys(piani)[0], inizio: iso(lunedi(new Date())) }], attivo: 'c1', log: {} }; salva(); }
    addEventListener('hashchange', vai); vai();
    // riaprendo l'app dopo giorni la settimana si riallinea a oggi
    let giorno = iso(new Date());
    document.addEventListener('visibilitychange', () => { if (!document.hidden && giorno !== iso(new Date())) { giorno = iso(new Date()); settVista = undefined; vai(); } });
    navigator.storage?.persist?.();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  } catch (e) { app.innerHTML = '<p class="pad">Non riesco ad aprire l\'app. Controlla la connessione e riprova.</p>'; console.error(e); }
})();
