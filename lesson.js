/* 課文排版：把 內容/data/lessons-*.js 的區塊排成圖文頁。影片課的圖解也用這裡。 */
window.Lesson = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const src = k => asset(`img/l/${k}.webp`), img = (k, alt = '', lazy = true) => { const [w, h] = ML_LIMG[k] || [4, 3]; return `<img src="${src(k)}" width="${w}" height="${h}" alt="${esc(alt)}" ${lazy ? 'loading="lazy"' : ''}>` };
  const pic = (k, alt) => `<button class="ph" data-ph="${k}" data-cap="${esc(alt)}" aria-label="放大看：${esc(alt)}">${img(k)}</button>`;
  const T = (x, y, t, o = '') => `<text x="${x}" y="${y}" ${o}>${t}</text>`;
  const SVG = {
    ply: () => { let s = ''; for (let i = 0; i < 5; i++) { const y = 20 + i * 24, x = 60 + i * 9; s += `<path d="M${x} ${y + 30}l50-26h150l-50 26z" fill="${i % 2 ? '#D9B68E' : '#EAD2B2'}" stroke="#8C6A4A"/>`; for (let k = 1; k < 6; k++) s += i % 2 ? `<path d="M${x + 150 / 6 * k} ${y + 30}l50-26" stroke="#A9825C" stroke-width=".8"/>` : `<path d="M${x + 50 / 6 * k} ${y + 30 - 26 / 6 * k}h150" stroke="#B8946C" stroke-width=".8"/>` } return ['0 0 340 160', s + T(12, 46, '直紋') + T(12, 72, '橫紋') + T(12, 98, '直紋')] },
    join: () => { const b = ['#EAD2B2', '#DDBD94', '#E6CBA6', '#D6B288']; let s = b.map((c, i) => `<rect x="14" y="${14 + i * 24}" width="140" height="24" fill="${c}" stroke="#8C6A4A"/><path d="M20 ${22 + i * 24}q40 8 128 0M20 ${30 + i * 24}q60-6 128 2" fill="none" stroke="#B8946C" stroke-width=".8"/>`).join(''); s += b.map((c, i) => { const y = 14 + i * 24, m = 240 + (i % 2 ? 24 : -20); return `<rect x="186" y="${y}" width="140" height="24" fill="${c}" stroke="#8C6A4A"/><path d="M${m} ${y}l10 4-10 4 10 4-10 4 10 4-10 4" fill="none" stroke="#7A4B2C" stroke-width="1.6"/>` }).join(''); return ['0 0 340 142', s + T(84, 132, '直拼', 'text-anchor="middle" class="b"') + T(256, 132, '指接', 'text-anchor="middle" class="b"')] },
    hide: () => ['0 0 340 170', `<path d="M20 50Q90 42 190 50L320 26V52L190 78H20z" fill="#B97A48"/><path d="M20 78H190L320 104V132L190 118H20z" fill="#DDB78E"/><path d="M20 50Q90 42 190 50L320 26" fill="none" stroke="#6B4226" stroke-width="3"/>${[40, 66, 92, 118, 144, 170].map(x => `<path d="M${x} 48v16" stroke="#6B4226" stroke-width="1.5"/>`).join('')}` + T(20, 32, '表面粒面、毛孔') + T(228, 20, '頭層皮', 'class="b"') + T(228, 156, '二層皮（榔皮）', 'class="b"')],
    fabric: () => ['0 0 340 150', [['#B98A64', '聚酯纖維', '耐磨、像麂皮'], ['#E3C9A8', '彈性纖維', '回彈、不易變形'], ['#F7F0E3', '棉', '柔軟、透氣']].map(([c, a, b], i) => `<path d="M16 ${46 + i * 38}l34-26h120l-34 26z" fill="${c}" stroke="#8C6A4A"/><path d="M16 ${46 + i * 38}v8h120v-8M136 ${54 + i * 38}l34-26v-8" fill="${c}" stroke="#8C6A4A"/>` + T(188, 36 + i * 38, a, 'class="b"') + T(188, 52 + i * 38, b)).join('')],
    leg: () => ['0 0 340 150', `<rect x="20" y="34" width="300" height="16" rx="4" fill="#D9B68E" stroke="#8C6A4A"/><path d="M28 50v76h12V50M300 50v76h12V50" fill="#C79A6B" stroke="#8C6A4A"/><path d="M164 50v62h12V50" fill="#C79A6B" stroke="#8C6A4A"/><path d="M8 126h324" stroke="#5A4435" stroke-width="2"/><path d="M196 112h22M196 126h22M207 112v14" stroke="#9A3B2A" stroke-width="1.6"/>` + T(208, 104, '留一點空間', 'fill="#9A3B2A" class="b"') + T(170, 22, '中央支撐腳', 'text-anchor="middle" class="b"') + `<path d="M170 26v20" stroke="#8C7663" stroke-dasharray="3 3"/>`],
    batch: () => ['0 0 340 130', [0, 1, 2].map(i => { const x = 50 + i * 110; return `<circle cx="${x}" cy="36" r="13" fill="${i ? '#D6C9B8' : '#5A4435'}"/><path d="M${x - 20} 76q20-34 40 0z" fill="${i ? '#D6C9B8' : '#5A4435'}"/>` + T(x, 122, i ? '在等' : '做滿 5 張', `text-anchor="middle" class="b"`) }).join('') + [0, 1, 2, 3, 4].map(k => `<rect x="${76 + k * 3}" y="${92 - k * 5}" width="26" height="18" fill="#F0DCCC" stroke="#80492B"/>`).join('')],
    single: () => ['0 0 340 130', [0, 1, 2].map(i => { const x = 50 + i * 110; return `<circle cx="${x}" cy="36" r="13" fill="#5A4435"/><path d="M${x - 20} 76q20-34 40 0z" fill="#5A4435"/><rect x="${x - 13}" y="84" width="26" height="18" fill="#DFE1D6" stroke="#474E3C"/>` + T(x, 122, '在做', 'text-anchor="middle" class="b"') + (i < 2 ? `<path d="M${x + 24} 92h56m-8-6l8 6-8 6" fill="none" stroke="#7D8471" stroke-width="2"/>` : '') }).join('')]
  };
  const X = '<path d="M8 8l48 48M56 8L8 56" stroke="#9A3B2A" stroke-width="4"/>', ICO = {
    alcohol: '<path d="M24 10h16v10l6 8v26H18V28l6-8z"/><path d="M24 38h16"/>', spray: '<path d="M22 26h18v30H22zM26 26V14h14l6 6H34v6M50 12l6-3M50 18h7M50 24l6 3"/>', pot: '<path d="M12 30h40v18a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6zM6 34h6M52 34h6M24 10q-4 5 0 10M34 10q-4 5 0 10M44 10q-4 5 0 10"/>',
    washer: '<path d="M14 8h36v48H14zM14 18h36"/><circle cx="32" cy="36" r="11"/>', dry: '<path d="M32 18a5 5 0 1 1 4-8M32 18v4L10 40h44L32 22M20 40v14h24V40"/>' };
  const B = {
    h: t => `<h2>${esc(t)}</h2>`, p: t => `<p>${esc(t)}</p>`,
    note: t => `<p class="nt">${esc(t)}</p>`, no: t => `<div class="nog"><b>不要這樣說</b>${esc(t)}</div>`, say: t => `<div class="sayg"><b>可以這樣跟客人說</b>「${esc(t)}」</div>`,
    pic: (k, c) => `<figure>${pic(k, c)}<figcaption>${esc(c)}</figcaption></figure>`,
    tiles: (n, L) => `<div class="ti n${n}">${L.map(([k, a, b, tag]) => `<div>${pic(k, a)}<b>${esc(a)}${tag ? `<em>${esc(tag)}</em>` : ''}</b>${b ? `<span>${esc(b)}</span>` : ''}</div>`).join('')}</div>`,
    rows: L => `<div class="rw">${L.map(([k, a, b, tag]) => `<div>${pic(k, a)}<p><b>${esc(a)}${tag ? `<em>${esc(tag)}</em>` : ''}</b>${esc(b)}</p></div>`).join('')}</div>`,
    bars: (u, m, L) => `<div class="bs"><small>單位：${esc(u)}</small>${L.map(([a, v, c]) => `<div><b>${esc(a)}<i>${v.toLocaleString()}</i></b><u><s style="width:${v / m * 100}%"></s></u><span>${esc(c)}</span></div>`).join('')}</div>`,
    rank: (a, z, L) => `<ol class="rk"><li class="e">${esc(a)}</li>${L.map(([t, s, on]) => `<li class="${on ? 'on' : ''}"><b>${esc(t)}</b><span>${esc(s)}</span></li>`).join('')}<li class="e">${esc(z)}</li></ol>`,
    facts: L => `<div class="fc">${L.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,
    chips: L => `<div class="cz">${L.map(t => `<span>${esc(t)}</span>`).join('')}</div>`,
    steps: L => `<ol class="st">${L.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`,
    do: (g, b) => `<div class="dn"><ul class="g">${g.map(t => `<li>${esc(t)}</li>`).join('')}</ul><ul class="b">${b.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`,
    cmp: (...L) => `<div class="cm">${L.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,
    cmp2: (a, b) => `<div class="cm two">${[a, b].map(([t, s], i) => `<div class="${i ? 'ok' : 'ng'}"><b>${esc(t)}</b><span>${esc(s)}</span></div>`).join('')}</div>`,
    flow: L => `<div class="fl">${L.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,
    pillars: L => `<div class="fc pl3">${L.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,
    trio: L => `<div class="tr">${L.map(([k, t]) => `<div><svg viewBox="0 0 64 64" fill="none" stroke="#5A4435" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICO[k]}${X}</svg><b>${esc(t)}</b></div>`).join('')}</div>`,
    stack: L => `<ol class="sk">${L.map(([k, a, b]) => `<li>${img(k, a)}<p><b>${esc(a)}</b>${esc(b)}</p></li>`).join('')}</ol>`,
    svg: (k, c) => { const [v, s] = SVG[k](); return `<figure class="dg"><svg viewBox="${v}" role="img" aria-label="${esc(c)}">${s}</svg><figcaption>${esc(c)}</figcaption></figure>` }
  };
  const block = ([k, ...a]) => B[k](...a);
  /* 一個標題加底下的內容，就是一頁 */
  const body = L => { let o = '', n = 0; for (const b of L) { if (b[0] === 'h' || ['no', 'say'].includes(b[0]) && n !== 2) { if (n) o += '</section>'; n = b[0] === 'h' ? 1 : 2; o += `<section class="${n === 1 ? 'pgx' : 'end'}">` } o += block(b) } return o + (n ? '</section>' : '') };
  return { block, body, img, src, has: id => window.ML_LESSONS?.[id] };
})();
