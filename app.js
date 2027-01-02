const HUB = window.ML_HUB, COURSES = window.ML_COURSES, app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = (d, o = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${o}>${d}</svg>`;
/* 圖示：前面幾個直接用接待小工具的，後面幾個照同一種線條補畫 */
const ic = {
  book: I('<path d="M12 6.500C10 5 7 4.500 4 5v13.500c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500V20"/>'), user: I('<circle cx="12" cy="8.500" r="3.800"/><path d="M4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500"/>'),
  back: I('<path d="M15 5l-7 7 7 7"/>'), x: I('<path d="M6 6l12 12M18 6L6 18"/>'), find: I('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'), ok: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="3"'), down: I('<path d="M7 10l5 5 5-5"/>'),
  go: I('<path d="M9 5l7 7-7 7"/>', 'class="go"'), play: I('<path d="M8 5.500v13l10.500-6.500z"/>'),
  exam: I('<path d="M6 5h12v15H6zM9.500 3.500h5V6.500h-5zM9 13l2.200 2.200L15.200 11"/>'), more: I('<path d="M5 4.500h10l4 4V19.500H5zM8.500 11h7M8.500 15h7M15 4.500v4h4"/>'),
  sofa: I('<path d="M6 11V7.500A1.500 1.500 0 0 1 7.500 6h9A1.500 1.500 0 0 1 18 7.500V11M4 11.500a1.500 1.500 0 0 1 3 0V14h10v-2.500a1.500 1.500 0 0 1 3 0V17.500H4zM6 17.500V19.500M18 17.500V19.500"/>'), film: I('<path d="M4 5.500h16v11H4zM10.500 8.500v5l4-2.500zM8.500 20h7"/>')
};
const $ = (q, e = app) => e.querySelector(q), $$ = (q, e = app) => [...e.querySelectorAll(q)];

/* ── 作答紀錄：跟現在線上的考核網站共用同一份，不清空、不改格式 ── */
const KEY = 'mrliving_training_hub_v5', OLD = ['mrliving_exam_nordic_120_v4'];
let raw = {}; try { raw = JSON.parse(localStorage.getItem(KEY) || OLD.map(k => localStorage.getItem(k)).find(Boolean) || '{}') || {} } catch { }
const set = k => new Set((raw[k] || []).map(String));
const P = { seen: set('seenIds'), good: set('masteredIds'), bad: set('wrongIds'), read: set('readModuleIds'), streak: raw.perfectStreak || 0, hist: Array.isArray(raw.history) ? raw.history : [] };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...raw, seenIds: [...P.seen], masteredIds: [...P.good], wrongIds: [...P.bad], readModuleIds: [...P.read], perfectStreak: P.streak, history: P.hist.slice(-16) })) } catch { } };

const mods = s => HUB.getModules(s), name = m => m.shortTitle || m.title;
const allQ = ids => HUB.getAllQuestions(ids ? { moduleIds: ids } : undefined);
const badQ = () => allQ().filter(q => P.bad.has(String(q.id)));
const stat = m => { const n = m.questions.length, g = m.questions.filter(q => P.good.has(String(q.id))).length; return { n, g, p: n ? Math.round(g / n * 100) : 0 } };
const month = () => mods('monthly').sort((a, b) => b.id.localeCompare(a.id))[0];
const courseQuiz = id => mods('company').find(m => m.course === id);
const isDone = m => P.read.has(m.id) || stat(m).p >= 60;
const PLAN = HUB.NEWBIE_PLAN.map(d => ({ ...d, m: HUB.getModule(d.moduleId) }));
const passed = () => P.hist.some(h => h.mode === '新人' && h.score === 100);
const planDone = () => PLAN.filter(d => d.m ? isDone(d.m) : passed()).length;

/* ── 外框 ── */
const TABS = [['', 'book', '學習'], ['exam', 'exam', '考試'], ['more', 'more', '補充']];
const dock = on => `<nav class="dock" aria-label="選單"><div class="wrap">${TABS.map(([k, i, t]) => { const n = k === 'exam' ? badQ().length : 0; return `<a href="#/${k}" class="${k === on ? 'on' : ''}" ${k === on ? 'aria-current="page"' : ''} ${n ? `aria-label="${t}，${n} 題錯題"` : ''}>${ic[i]}${n ? `<em>${n}</em>` : ''}<span>${t}</span></a>` }).join('')}</div></nav>`;
const head = (t, back) => `<header><div class="wrap row">${back != null ? `<button class="ib" data-go="${back}" aria-label="返回">${ic.back}</button>` : '<img class="logo" src="icon-180.png" alt="">'}<h1>${esc(t)}</h1></div></header>`;
const page = (t, body, { tab = '', back, bar } = {}) => { app.className = bar ? 'nodock' : ''; app.innerHTML = head(t, back) + `<main class="wrap">${body}</main>` + (bar ? `<div class="bar"><div class="wrap">${bar}</div></div>` : dock(tab)) };
const pg = p => `<div class="pg"><i style="width:${p}%"></i></div>`;
const row = (go, b, small, left = '', right = '') => `<button class="vcard" data-go="${go}">${left}<span class="b"><b>${b}</b><small>${small}</small></span>${right}${ic.go}</button>`;

/* ── 學習 ── */
function home() {
  const c = COURSES.filter(c => Course.rec(c.id).at && Course.pct(c) < 100).sort((a, b) => Course.rec(b.id).at - Course.rec(a.id).at)[0], d = PLAN.find(d => d.m ? !isDone(d.m) : !passed());
  const nx = c ? [`#/course/${c.id}`, `接著看・${c.title}`, c.list[Course.at(c, Course.rec(c.id).t)].title] : d ? [d.m ? `#/unit/${d.m.id}/newbie` : '#/newbie', `接著學・${d.day}`, d.m ? name(d.m) : '新人綜合考'] : null;
  const pm = [...mods('newbie'), ...mods('monthly')], n = planDone();
  const z = (go, i, b, s, p) => `<button class="zone" data-go="${go}"><span class="zi">${ic[i]}</span><span><b>${b}</b><small>${s}</small></span>${ic.go}${pg(p)}</button>`;
  page('門市培訓', `${nx ? `<button class="next" data-go="${nx[0]}"><span class="b"><small>${esc(nx[1])}</small><b>${esc(nx[2])}</b></span>${ic.go}</button>` : ''}
    ${z('#/newbie', 'user', '新人', `七天照順序學，完成 ${n}／${PLAN.length}`, n / PLAN.length * 100)}
    ${z('#/product', 'sofa', '產品資訊', `依類別查，每月新品也在這裡`, pm.reduce((a, m) => a + stat(m).p, 0) / pm.length)}
    ${z('#/company', 'film', '公司內部培訓', `影片課和重點整理，${COURSES.length} 門`, COURSES.reduce((a, c) => a + Course.pct(c), 0) / COURSES.length)}
    <p class="links"><a href="${esc(APP_CONFIG.tool)}">門市接待小工具</a>${window.signOut ? '<button data-out>登出</button>' : ''}</p>`);
}
function newbie() {
  page('新人', `<p class="lead">每天讀一個單元，讀完就考。</p>${PLAN.map(d => { const ok = d.m ? isDone(d.m) : passed(), n = d.day.replace('Day ', ''); return d.m ? row(`#/unit/${d.m.id}/newbie`, esc(name(d.m)), esc(d.focus), `<span class="day ${ok ? 'ok' : ''}">${ok ? ic.ok : `第<em>${n}</em>天`}</span>`) : `<button class="vcard" data-quiz="newbie"><span class="day ${ok ? 'ok' : ''}">${ok ? ic.ok : `第<em>${n}</em>天`}</span><span class="b"><b>新人綜合考</b><small>五個單元混著考，目標 100 分</small></span>${ic.go}</button>` }).join('')}`, { back: '#/' });
}
const cardHit = (c, k) => [c.title, c.tag, c.priceOrSpec, c.tip, ...(c.rows || []).map(r => r.badge + r.text)].join(' ').toLowerCase().includes(k);
/* 示意圖：data/images.js 用「重點卡 id」或「標題開頭」對應 */
const IMG = window.ML_IMAGES || {}, IMK = Object.keys(IMG).filter(k => !/-card-\d+$/.test(k));
const figs = (id, t = '') => { const k = id && IMG[id] ? id : IMK.find(k => t.replace(/^[^\p{L}\p{N}]+/u, '').startsWith(k)), L = IMG[k]; return L ? `<div class="figs ${L.length === 1 ? 'one' : ''}">${L.map((i, n) => `<button class="fig" data-fig="${esc(k)}" data-at="${n}" aria-label="放大看：${esc(i.caption)}"><img loading="lazy" src="${asset(i.src.replace('assets/', ''))}" width="${i.w}" height="${i.h}" alt=""><span>${esc(i.caption)}</span></button>`).join('')}</div>` : '' };
const kcard = (c, from = '', open = false) => `<details class="kc" ${open ? 'open' : ''}><summary><span class="b"><b>${esc(c.title)}</b><small>${esc(from || c.priceOrSpec || c.tag)}</small></span>${ic.down}</summary><div class="kv">${figs(c.id, c.title)}${(c.rows || []).map(r => `<div class="r ${esc(r.kind)}"><b class="k">${esc(r.badge)}</b>${esc(r.text)}</div>`).join('')}${c.tip ? `<div class="tip">${esc(c.tip.replace(/^💬\s*/, ''))}</div>` : ''}</div></details>`;
const searchBox = ph => `<div class="search">${ic.find}<input type="search" id="q" placeholder="${ph}" aria-label="${ph}" autocomplete="off" enterkeyhint="search"></div>`;
/* 注音還在選字時不要更新畫面 */
const onType = (el, fn) => { let c = false; el.addEventListener('compositionstart', () => c = true); el.addEventListener('compositionend', () => { c = false; fn(el.value.trim().toLowerCase()) }); el.addEventListener('input', () => { if (!c) fn(el.value.trim().toLowerCase()) }) };
function product() {
  const r = m => row(`#/unit/${m.id}/product`, esc(name(m)), Lesson.has(m.id) ? `${Lesson.has(m.id).length} 課・${m.questions.length} 題` : m.cards?.length ? `${m.cards.length} 張重點卡・${m.questions.length} 題` : `複習總表・${m.questions.length} 題`, '', isDone(m) ? '<span class="tag ok">讀過</span>' : '');
  const list = `<h2 class="sec">依類別</h2>${mods('newbie').map(r).join('')}<h2 class="sec">每月新品與檔期</h2>${mods('monthly').map(r).join('')}<h2 class="sec">桃園店限定</h2>${mods('taoyuan').map(r).join('')}<p class="lead">其他門市不用讀，也不會考到。</p>`;
  page('產品資訊', `${searchBox('找產品、材質，例如 泡芙')}<div id="r">${list}</div>`, { back: '#/' });
  onType($('#q'), k => {
    if (!k) return void ($('#r').innerHTML = list); const h = [];
    for (const m of HUB.modules) { const L = Lesson.has(m.id) || []; L.forEach((l, i) => { if (Lesson.text(l).includes(k) || (m.cards || []).some(c => c.id === l.id && cardHit(c, k))) h.push(row(`#/lesson/${m.id}/${i}/product`, esc(l.t), esc(name(m)))) }); (m.cards || []).forEach(c => { if (!L.some(l => l.id === c.id) && cardHit(c, k)) h.push(kcard(c, name(m))) }) }
    $('#r').innerHTML = h.slice(0, 40).join('') || '<p class="empty">課文裡沒有這個詞，換個說法試試。</p>' });
}
const quizRow = id => { const m = courseQuiz(id); if (!m) return ''; const s = stat(m); return `<button class="vcard cq" data-quiz="${m.id}"><span class="b"><b>小考核</b><small>每次 10 題，${s.g ? `已答對 ${s.g}／${s.n} 題` : '考觀念，不考數字'}</small></span>${s.g === s.n ? '<span class="tag ok">過關</span>' : ''}${ic.go}</button>` };
function company() {
  page('公司內部培訓', COURSES.map(c => `<button class="vc" data-go="#/course/${c.id}"><div class="im">${ic.film}<img src="https://i.ytimg.com/vi/${c.yt}/hqdefault.jpg" alt="" onerror="this.remove()"><span>${Course.long(c.dur)}</span></div><div class="tx"><b>${esc(c.title)}</b><small>${esc(c.sub)}</small><small>${c.parts.length} 個單元，看完 ${Course.rec(c.id).done.length}／${c.list.length} 段</small>${pg(Course.pct(c))}</div></button>${quizRow(c.id)}`).join(''), { back: '#/' });
}
/* 舊的複習表、速查表是整塊 HTML，拆成一張張可以收合的卡 */
function blocks(html) {
  const d = new DOMParser().parseFromString(html || '', 'text/html'); d.querySelectorAll('button,input,.search-box,script').forEach(e => e.remove());
  const clean = e => { e.querySelectorAll('[style]').forEach(x => x.removeAttribute('style')); return e.innerHTML };
  return [...d.querySelectorAll('.notes-card')].map(s => ({ t: (s.querySelector('h2')?.textContent || '').trim(), red: s.classList.contains('red-card'), k: s.dataset.kb || s.dataset.mat || '', items: [...s.querySelectorAll('.mini-card,.note-item')].map(e => e.matches('.note-item') ? { note: clean(e).replace(/❌\s*/g, ''), x: e.textContent } : { t: e.querySelector('.mini-title')?.textContent.trim() || '', s: e.querySelector('.mini-price')?.textContent.trim() || '', rows: [...e.querySelectorAll('.kv-row')].map(r => [r.querySelector('.kv-badge')?.textContent.trim() || '', clean(r.querySelector('.kv-badge')?.nextElementSibling || r), r.querySelector('.kv-badge.err') ? 'err' : '']), x: e.textContent }) }));
}
const bcard = i => i.note ? `<li>${i.note}</li>` : `<details class="kc"><summary><span class="b"><b>${esc(i.t)}</b><small>${esc(i.s)}</small></span>${ic.down}</summary><div class="kv">${figs('', i.t)}${i.rows.map(([b, h, e]) => `<div class="r ${e}"><b class="k">${esc(b)}</b>${h}</div>`).join('')}</div></details>`;
const bsec = s => { const n = s.items.filter(i => i.note), m = s.items.filter(i => !i.note); return `${n.length ? `<section class="card ${s.red ? 'warn' : ''}"><h2>${esc(s.t)}</h2><ul>${n.map(bcard).join('')}</ul></section>` : `<h2 class="sec">${esc(s.t)}</h2>`}${m.map(bcard).join('')}` };
const lcard = (id, l, i, from, no = `第 ${i + 1} 課`) => `<button data-go="#/lesson/${id}/${i}/${from}">${Lesson.img(l.cover, '', i > 3)}<span><small>${no}${P.read.has(l.id) ? '　讀過' : ''}</small><b>${esc(l.t)}</b></span></button>`;
/* 課末的「文字重點」：有重點卡就用重點卡，沒有就從原本的複習表把對應的幾格帶進來 */
let KB = null; const kb = () => KB ||= [...blocks(HUB.reference.kbHtml), ...blocks(HUB.reference.matHtml)];
const bare = t => t.replace(/^[^\p{L}\p{N}]+/u, '');
const full = i => `<h3>${esc(bare(i.t))}</h3>${i.s ? `<p class="ks">${esc(i.s)}</p>` : ''}${i.rows.map(([b, h, e]) => `<div class="r ${e}"><b class="k">${esc(b)}</b>${h}</div>`).join('')}`;
const keep = (m, l) => {
  const c = (m.cards || []).find(c => c.id === l.id); if (c) return (c.rows || []).map(r => `<div class="r ${esc(r.kind)}"><b class="k">${esc(r.badge)}</b>${esc(r.text)}</div>`).join('');
  const on = t => (l.kb || []).some(k => bare(t).startsWith(k));
  return (m.legacyHtml ? blocks(m.legacyHtml) : kb()).map(s => on(s.t) ? s.items.map(i => i.note ? `<div class="r">${i.note}</div>` : full(i)).join('') : s.items.filter(i => !i.note && on(i.t)).map(full).join('')).join('');
};
function unit(id, from = 'product') {
  const m = HUB.getModule(id); if (!m) return location.replace('#/'); const LS = Lesson.has(id), s = m.summary, tags = [...new Set((m.cards || []).map(c => c.tag))], f = s?.faces;
  if (LS) return page(name(m), `${s ? `<section class="card"><p class="say">${esc(s.oneLiner)}</p></section>` : ''}<div class="ll">${LS.map((l, i) => lcard(id, l, i, from)).join('')}</div>${s?.redFlags?.length ? `<section class="card warn"><h2>千萬別這樣說</h2><ul>${s.redFlags.map(r => `<li>${esc(r.replace(/^❌\s*/, ''))}</li>`).join('')}</ul></section>` : ''}`,
    { back: from === 'newbie' ? '#/newbie' : '#/product', bar: `<button class="btn main grow" data-quiz="${id}">考這個單元</button>` });
  page(name(m), `${s ? `<section class="card"><p class="say">${esc(s.oneLiner)}</p><p class="an">${esc(s.analogy)}</p>${f ? [['功能', f.func], ['情感', f.emo], ['經濟', f.econ]].map(([a, b]) => `<div class="face"><b>${a}</b><span>${esc(b)}</span></div>`).join('') : ''}</section>` : ''}
    ${s?.redFlags?.length ? `<section class="card warn"><h2>千萬別這樣說</h2><ul>${s.redFlags.map(r => `<li>${esc(r.replace(/^❌\s*/, ''))}</li>`).join('')}</ul></section>` : ''}
    ${m.cards?.length ? `<h2 class="sec">重點卡</h2><div class="filters">${['全部', ...tags].map((t, i) => `<button class="chip ${i ? '' : 'on'}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div><div id="cs">${m.cards.map(c => kcard(c)).join('')}</div>` : ''}${blocks(m.legacyHtml).map(bsec).join('')}`,
    { back: from === 'newbie' ? '#/newbie' : '#/product', bar: `<button class="btn ${P.read.has(id) ? 'soft' : 'line'}" data-read="${id}">${P.read.has(id) ? ic.ok + '讀完了' : '標記讀完'}</button><button class="btn main grow" data-quiz="${id}">考這個單元</button>` });
  $$('[data-tag]').forEach(b => b.onclick = () => { $$('[data-tag]').forEach(x => x.classList.toggle('on', x === b)); $('#cs').innerHTML = m.cards.filter(c => b.dataset.tag === '全部' || c.tag === b.dataset.tag).map(c => kcard(c)).join('') });
}

/* 圖文課：按「下一課」就算讀過這一課；全部讀過，這個單元就算讀完 */
function lesson(id, n, from = 'product') {
  const ref = id === 'ref', m = ref ? { id } : HUB.getModule(id), L = m && Lesson.has(id), l = L?.[+n]; if (!l) return location.replace('#/product');
  const k = keep(m, l), last = +n === L.length - 1;
  page(l.t, `<article class="ls"><div class="cvx">${Lesson.img(l.cover, '', false)}<p>${esc(l.lead)}</p></div>${Lesson.body(l.body)}${k ? `<details class="kc"><summary><span class="b"><b>文字重點</b><small>考前複習用，寫得比較細</small></span>${ic.down}</summary><div class="kv">${k}</div></details>` : ''}</article>`,
    { back: ref ? '#/more' : `#/unit/${id}/${from}`, bar: `<button class="btn line" data-go="#/lesson/${id}/${+n - 1}/${from}" ${+n ? '' : 'disabled'}>上一課</button><button class="btn main grow" data-nl>${!last ? '下一課' : ref ? '讀完了' : '讀完了，去考試'}</button>` });
  $('[data-nl]').onclick = e => { e.stopPropagation(); P.read.add(l.id); if (!ref && L.every(x => P.read.has(x.id))) P.read.add(id); save(); if (last && !ref) return start(id); const to = last ? '#/more' : `#/lesson/${id}/${+n + 1}/${from}`; if (!last) pos[to] = 0; location.hash = to };
}

/* ── 考試 ── */
const pool = { ids: new Set(HUB.getDefaultMixIds()), n: 10 };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
/* 出題順序：錯題 → 沒看過 → 看過還不熟 → 已經會的；每個單元平均出 */
function draw(ids, n) {
  const rank = q => { const k = String(q.id); return P.bad.has(k) ? 0 : !P.seen.has(k) ? 1 : P.good.has(k) ? 3 : 2 }, L = shuffle(ids).map(i => shuffle(allQ([i])).sort((a, b) => rank(a) - rank(b))).filter(l => l.length), out = [];
  while (out.length < n && L.some(l => l.length)) for (const l of L) if (out.length < n && l.length) out.push(l.shift()); return shuffle(out);
}
let Q = null;
function start(kind) {
  const ids = kind === 'newbie' ? HUB.getNewbieIds() : kind === 'month' ? [month().id] : kind === 'all' ? HUB.getDefaultMixIds() : kind === 'mine' ? [...pool.ids] : [kind];
  const list = kind === 'bad' ? shuffle(badQ()).slice(0, 20) : kind === 'again' ? shuffle(Q.list.filter(q => q.pick !== q.right)) : draw(ids, kind === 'all' ? 20 : kind === 'mine' ? pool.n : 10);
  if (!list.length) return;
  const label = { newbie: '新人', month: '月度', all: '混考', bad: '錯題', again: '錯題' }[kind] || (HUB.getModule(kind)?.course ? name(HUB.getModule(kind)) : '自訂');
  Q = { label, i: 0, end: false, from: Q && kind === 'again' ? Q.from : location.hash || '#/exam', list: list.map(q => { const o = shuffle(q.options.map((t, i) => ({ t, ok: i === q.answer }))); return { ...q, opts: o.map(x => x.t), right: o.findIndex(x => x.ok), pick: null } }) };
  location.hash === '#/quiz' ? route() : location.hash = '#/quiz';
}
function exam() {
  const b = badQ().length, m = month(), e = (k, t, s, off) => `<button class="vcard" data-quiz="${k}" ${off ? 'disabled style="opacity:.55"' : ''}><span class="b"><b>${t}</b><small>${s}</small></span>${off ? '' : ic.go}</button>`;
  page('考試', `${e('newbie', '新人綜合考', '五個基礎單元，10 題')}${e('month', '當月考核', `${esc(name(m))}，10 題`)}${e('all', '全部混考', '所有產品單元，20 題，不含桃園店限定')}${mods('company').map(m => e(m.id, `${esc(name(m))}小考核`, '公司內部培訓，10 題')).join('')}${e('bad', '重考錯題', b ? `還有 ${b} 題，答對就會移除` : '目前沒有錯題', !b)}${b ? row('#/wrong', '看錯題解析', '先看懂再重考') : ''}
    <section class="card" style="margin-top:18px"><h2>自己選範圍</h2><div class="pick">${HUB.STAGES.flatMap(s => mods(s.id)).map(m => `<button class="chip ${pool.ids.has(m.id) ? 'on' : ''}" aria-pressed="${pool.ids.has(m.id)}" data-pick="${m.id}">${esc(name(m))}</button>`).join('')}</div><p class="lb">題數</p><div class="pick">${[10, 20, 30].map(n => `<button class="chip ${pool.n === n ? 'on' : ''}" aria-pressed="${pool.n === n}" data-n="${n}">${n} 題</button>`).join('')}</div><button class="btn main full" style="margin-top:16px" data-quiz="mine" ${pool.ids.size ? '' : 'disabled'}>${pool.ids.size ? '開始考試' : '先選至少一個單元'}</button></section>
    ${P.hist.length ? `<section class="card"><h2>最近成績</h2>${P.hist.slice(-5).reverse().map(h => `<div class="hist num"><span>${esc(h.date)}　${esc(h.mode)}，${esc(h.total)} 題</span><b>${esc(h.score)} 分</b></div>`).join('')}</section>` : ''}`, { tab: 'exam' });
}
const ABCD = 'ABCD';
function quiz() {
  if (!Q) return location.replace('#/exam'); if (Q.end) return result();
  const q = Q.list[Q.i], n = Q.list.length, left = Q.list.filter(x => x.pick == null).length, last = Q.i === n - 1;
  page(`${Q.label}考試`, `<div class="qp" aria-hidden="true">${Q.list.map((x, i) => `<i class="${i === Q.i ? 'c' : x.pick != null ? 'a' : ''}"></i>`).join('')}</div><div class="qh num"><span>第 ${Q.i + 1}／${n} 題</span><span>${esc(q.moduleTitle)}</span></div><h2 class="qt">${esc(q.q)}</h2>${q.opts.map((o, i) => `<button class="opt ${q.pick === i ? 'on' : ''}" aria-pressed="${q.pick === i}" data-o="${i}"><i>${ABCD[i]}</i><span>${esc(o)}</span></button>`).join('')}`,
    { back: Q.from === '#/quiz' ? '#/exam' : Q.from, bar: `<button class="btn line" data-mv="-1" ${Q.i ? '' : 'disabled'}>上一題</button>${last ? `<button class="btn main grow" data-hand>${left ? `還有 ${left} 題沒答` : '交卷'}</button>` : '<button class="btn main grow" data-mv="1">下一題</button>'}` });
}
function hand() {
  const left = Q.list.findIndex(q => q.pick == null); if (left >= 0) { Q.i = left; return quiz(), scrollTo(0, 0) }
  Q.end = true; let ok = 0; Q.list.forEach(q => { const k = String(q.id); P.seen.add(k); if (q.pick === q.right) { ok++; P.good.add(k); P.bad.delete(k) } else { P.bad.add(k); P.good.delete(k) } });
  Q.score = Math.round(ok / Q.list.length * 100); Q.ok = ok; P.streak = Q.score === 100 ? P.streak + 1 : 0; const d = new Date(); P.hist.push({ score: Q.score, total: Q.list.length, date: `${d.getMonth() + 1}/${d.getDate()}`, mode: Q.label }); save(); quiz(); scrollTo(0, 0);
}
const answer = q => `<details class="kc" ${q.pick !== q.right ? 'open' : ''}><summary><span class="b"><b>${esc(q.q)}</b><small>${esc(q.moduleTitle)}</small></span>${ic.down}</summary><div class="kv">${q.opts.map((o, i) => i === q.right || i === q.pick ? `<div class="opt ${i === q.right ? 'yes' : 'no'}"><i>${ABCD[i]}</i><span>${esc(o)}</span></div>` : '').join('')}<div class="ex"><b>為什麼</b>${esc(q.explain)}</div></div></details>`;
function result() {
  const w = Q.list.filter(q => q.pick !== q.right), g = Q.list.filter(q => q.pick === q.right);
  page('成績', `<section class="card score ${w.length ? '' : 'ok'}"><b class="num">${Q.score} 分</b>${w.length ? `答對 ${Q.ok}／${Q.list.length} 題，先看懂下面這 ${w.length} 題` : `${Q.list.length} 題全對，這個範圍過關了`}</section>${w.length ? `<h2 class="sec">答錯的</h2>${w.map(answer).join('')}` : ''}${g.length ? `<h2 class="sec">答對的</h2>${g.map(answer).join('')}` : ''}`, { back: '#/exam', bar: `<button class="btn ${w.length ? 'line' : 'main grow'}" data-go="#/exam">回考試</button>${w.length ? '<button class="btn main grow" data-quiz="again">重考錯題</button>' : ''}` });
}
function wrong() {
  const b = badQ(); page('錯題解析', b.length ? b.map(q => answer({ ...q, opts: q.options, right: q.answer, pick: q.answer })).join('') : '<p class="empty">目前沒有錯題。</p>', b.length ? { back: '#/exam', bar: '<button class="btn main grow" data-quiz="bad">重考錯題</button>' } : { back: '#/exam', tab: 'exam' });
}

/* ── 補充 ── */
let kbg = '', kbq = '';
function more() {
  const R = Lesson.has('ref'), gs = [...new Set(R.map(l => l.g))];
  const list = () => {
    const hit = R.map((l, i) => [l, i]).filter(([l]) => kbq ? Lesson.text(l).includes(kbq) || keep({}, l).toLowerCase().includes(kbq) : !kbg || l.g === kbg);
    $('#r').innerHTML = !hit.length ? '<p class="empty">查不到這個詞，換個說法試試。</p>' : (kbq ? [''] : kbg ? [kbg] : gs).map(g => `${g && !kbg ? `<h2 class="sec">${esc(g)}</h2>` : ''}<div class="ll">${hit.filter(([l]) => !g || l.g === g).map(([l, i]) => lcard('ref', l, i, 'more', esc(l.g))).join('')}</div>`).join('') };
  page('補充', `${searchBox('查名詞、材質，例如 耐磨')}<div class="filters">${['', ...gs].map(g => `<button class="chip ${g === kbg ? 'on' : ''}" data-k="${esc(g)}">${esc(g || '全部')}</button>`).join('')}</div><div id="r"></div>`, { tab: 'more' });
  $('#q').value = kbq; list(); onType($('#q'), k => { kbq = k; list() }); $$('[data-k]').forEach(b => b.onclick = () => { kbg = b.dataset.k; kbq = $('#q').value = ''; $$('[data-k]').forEach(x => x.classList.toggle('on', x === b)); list() });
}

/* ── 切換頁面 ── */
let leave = null; const pos = {}; let here = null;
function route() {
  leave?.(); leave = null; app.style.removeProperty('--cvh'); const h = location.hash || '#/', [, a = '', b, c] = h.split('/');
  const co = a === 'course' && COURSES.find(c => c.id === b);
  if (co) leave = Course.open(co, app, { ic, esc, head, quiz: courseQuiz(co.id)?.id }); else ({ newbie, product, company, exam, quiz, wrong, more, unit: () => unit(b, c), lesson: () => lesson(b, c, h.split('/')[4]) }[a] || home)();
  document.title = ($('h1')?.textContent || '') === '門市培訓' ? '門市培訓' : `${$('h1')?.textContent}｜門市培訓`; here = h; if (!co) scrollTo(0, pos[h] && a !== 'quiz' ? pos[h] : 0);
}
addEventListener('scroll', () => { if (here) pos[here] = scrollY }, { passive: true });
app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.go != null) { const up = b.classList.contains('ib'); if (!up) pos[d.go] = 0; location.hash = d.go }
  else if (d.quiz) start(d.quiz);
  else if (d.read) { P.read.has(d.read) ? P.read.delete(d.read) : P.read.add(d.read); save(); const on = P.read.has(d.read); b.className = `btn ${on ? 'soft' : 'line'}`; b.innerHTML = on ? ic.ok + '讀完了' : '標記讀完' }
  else if (d.pick) { pool.ids.has(d.pick) ? pool.ids.delete(d.pick) : pool.ids.add(d.pick); exam() }
  else if (d.n) { pool.n = +d.n; exam() }
  else if (d.o != null) { const q = Q.list[Q.i], i = Q.i; q.pick = +d.o; quiz(); if (i < Q.list.length - 1) setTimeout(() => { if (Q && !Q.end && Q.i === i && location.hash === '#/quiz') { Q.i++; quiz(); scrollTo(0, 0) } }, 260) }
  else if (d.mv) { Q.i += +d.mv; quiz(); scrollTo(0, 0) }
  else if ('hand' in d) hand();
  else if ('out' in d) { if (confirm('要登出嗎？接待小工具也會一起登出。')) window.signOut() }
});
addEventListener('hashchange', route);
app.addEventListener('click', e => { const l = e.target.closest('a[href^="#/"]'); if (l) { e.preventDefault(); location.hash = l.getAttribute('href') } });
/* 發佈新版時頁面會自動重整：考到一半的題目要留著 */
const hot = window.claude?.hot, boot = d => { if (d?.Q) Q = d.Q; if (d?.h && !location.hash) { location.hash = d.h; return } route() };
hot?.snapshot?.(() => ({ Q, h: location.hash })); hot?.ready ? hot.ready(boot) : boot(hot?.data);

/* ── 圖片放大：左右滑換張，點圖放大再滑動看細節 ── */
const box = document.createElement('dialog'); box.className = 'lb-box'; document.body.append(box);
function zoom(L, at) {
  if (!L) return;
  box.innerHTML = `<div class="lbh"><b></b><button aria-label="關閉">${ic.x}</button></div><div class="lbs">${L.map(i => `<div class="lbi"><img src="${i.url || asset(i.src.replace('assets/', ''))}" alt="${esc(i.caption)}"></div>`).join('')}</div>`;
  const s = box.querySelector('.lbs'), t = box.querySelector('.lbh b'), tell = () => { const n = Math.min(L.length - 1, Math.round(s.scrollLeft / (s.clientWidth || 1))); t.textContent = L[n].caption + (L.length > 1 ? `　${n + 1}／${L.length}` : '') };
  box.showModal(); s.scrollLeft = at * s.clientWidth; tell(); s.onscroll = tell;
  box.querySelectorAll('.lbi').forEach(e => e.onclick = () => { const r = s.scrollLeft; e.classList.toggle('big'); s.scrollLeft = r });
  box.querySelector('.lbh button').onclick = () => box.close();
}
box.addEventListener('keydown', e => { const s = box.querySelector('.lbs'), d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) s.scrollBy({ left: d * s.clientWidth }) });
addEventListener('hashchange', () => box.open && box.close());
app.addEventListener('click', e => { const f = e.target.closest('[data-fig]'); if (f) return zoom(IMG[f.dataset.fig], +f.dataset.at); const h = e.target.closest('[data-ph]'); if (h) { const L = $$('[data-ph]'); zoom(L.map(b => ({ url: Lesson.src(b.dataset.ph), caption: b.dataset.cap })), L.indexOf(h)) } });
