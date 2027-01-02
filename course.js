/* 影片課：影片播到哪一段，下面那一段就亮起來；點任何一段，影片就跳過去 */
window.Course = (() => {
  const KEY = 'mrliving_training_course_v1';
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {} } catch { }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch { } };
  const rec = id => saved[id] ||= { t: 0, done: [], at: 0 };
  const clock = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}` };
  const long = s => `${Math.floor(s / 3600)} 小時 ${Math.round(s % 3600 / 60)} 分`;
  const at = (c, t) => { let i = 0; c.list.forEach((s, k) => { if (t >= s.t - .25) i = k }); return i };
  const pct = c => Math.round(rec(c.id).done.length / c.list.length * 100);

  let api; const loadApi = () => api ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok(); window.onYouTubeIframeAPIReady = ok;
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; no() }; document.head.append(s); setTimeout(no, 12000);
  });

  /* Claude 網址不能嵌 YouTube：改成點段落就從那一秒打開 YouTube，看完自己打勾 */
  const OUT = !!window.ML_NO_EMBED || location.protocol === 'file:';

  function open(c, root, { ic, esc, head, quiz }) {
    const yt = s => `https://www.youtube.com/watch?v=${c.yt}&t=${Math.floor(s)}s`;
    /* 可以嵌影片時是按鈕，不能嵌時是真的連結 */
    const hit = (s, cls, label, inner) => OUT ? `<a class="${cls}" data-seek="${s.i}" href="${yt(s.t)}" target="_blank" rel="noopener" aria-label="${label}">${inner}</a>` : `<button class="${cls}" data-seek="${s.i}" aria-label="${label}">${inner}</button>`;
    const r = rec(c.id), smooth = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
    let cur = -1, t = r.t || 0, follow = true, player = null, ready = false, dead = false, timer, last = null, sheet = null;
    root.className = 'nodock course';
    root.innerHTML = `${head(c.title, '#/company')}<main class="wrap">
      <div class="cv">${OUT ? '' : '<div class="pl"><div id="yt"></div><div class="off"><span>影片載入中…</span></div></div>'}
        <div class="nowb"><div class="b"><small></small><b></b></div>${OUT ? `<a class="btn main" data-now target="_blank" rel="noopener">${ic.play}播放</a>` : ''}<button class="btn soft" data-toc>目錄</button></div>
        <div class="tl" aria-hidden="true">${c.parts.map((p, i) => `<i style="flex:${(c.parts[i + 1]?.start ?? c.dur) - p.start}"><u style="width:0"></u></i>`).join('')}</div><div style="height:8px"></div></div>
      <div class="notes">${c.parts.map(p => `<h2 class="un">${esc(p.name)}</h2>${c.list.filter(s => s.p === p.n).map(s => `<section class="sg" data-i="${s.i}">${hit(s, 'h', `從 ${clock(s.t)} 播放：${esc(s.title)}`, `<b>${esc(s.title)}</b><span class="dn" hidden>${ic.ok}</span><span class="tm">${ic.play}${clock(s.t)}</span>`)}${window.ML_VIS?.[c.id + '/' + s.id] ? `<div class="vis">${Lesson.block(ML_VIS[c.id + '/' + s.id])}</div>` : ''}<ul>${s.pts.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${OUT ? `<button class="seen" data-seen="${s.i}"></button>` : ''}</section>`).join('')}`).join('')}${quiz ? `<button class="btn main full" style="margin:24px 0 8px" data-quiz="${quiz}">看完了，做小考核</button>` : ''}</div>
    </main><button class="btn back2" data-back2 hidden>回到正在講的</button>`;
    const $ = (q, e = root) => e.querySelector(q), sg = [...root.querySelectorAll('.sg')], bars = [...root.querySelectorAll('.tl u')], cv = $('.cv');
    const size = new ResizeObserver(() => root.style.setProperty('--cvh', cv.offsetHeight + 'px')); size.observe(cv);

    /* 隔太遠就直接跳，近的才滑過去 */
    const go = (i, how = smooth) => { const el = sg[i]; if (el) el.scrollIntoView({ block: 'start', behavior: Math.abs(el.getBoundingClientRect().top) > innerHeight * 2 ? 'auto' : how }) };
    const marks = () => sg.forEach((el, i) => { const on = r.done.includes(c.list[i].id), b = $('.seen', el); $('.dn', el).hidden = !on; if (b) { b.textContent = on ? '取消看完' : '標記看完'; b.setAttribute('aria-pressed', on) } });
    const free = () => { if (!follow || sheet) return; follow = false; $('.back2').hidden = false };
    const lock = () => { follow = true; $('.back2').hidden = true };
    function paint(how) {
      const i = at(c, t), s = c.list[i];
      bars.forEach((b, k) => { const a = c.parts[k].start, z = c.parts[k + 1]?.start ?? c.dur; b.style.width = Math.max(0, Math.min(1, (t - a) / (z - a))) * 100 + '%' });
      $('.nowb small').textContent = `${clock(t)} / ${clock(c.dur)}　${c.parts[s.p].name}`;
      if (OUT) $('[data-now]').href = yt(t);
      if (i === cur) return; cur = i; $('.nowb b').textContent = s.title;
      sg.forEach((el, k) => { el.classList.toggle('live', k === i); k === i ? el.setAttribute('aria-current', 'true') : el.removeAttribute('aria-current') });
      if (follow && how !== 'stay') go(i, how);
    }
    function tick() {
      if (!ready || dead) return; const n = player.getCurrentTime?.(); if (n == null) return;
      const playing = player.getPlayerState() === 1;
      /* 正常往下播、跨過段落尾巴，才算看完；用跳的不算 */
      if (playing && last != null && n > last && n - last < 4) c.list.forEach(s => { if (last < s.end - 1 && n >= s.end - 1 && !r.done.includes(s.id)) { r.done.push(s.id); marks() } });
      last = n; if (!playing && player.getPlayerState() !== 2) return;
      t = n; r.t = t; if (playing) { r.at = Date.now(); if (Date.now() - (tick.k || 0) > 3000) { tick.k = Date.now(); keep() } } paint();
    }
    function seek(i) {
      const s = c.list[i]; t = s.t; last = null; r.t = t; r.at = Date.now(); keep(); lock(); paint(); go(i);
      if (ready) { player.seekTo(t, true); player.playVideo() }
    }
    const fail = () => { if (gone) return; dead = true; ready = false; const o = $('.off'); o.hidden = false; o.style.zIndex = 2; o.style.background = 'var(--main-d)'; o.innerHTML = `<span>這裡沒辦法播放，改在 YouTube 看。<br>點下面的段落，會從那一段開始。</span><a class="btn soft" target="_blank" rel="noopener" href="${yt(t)}">在 YouTube 打開</a>` };
    function toc() {
      sheet = document.createElement('div'); sheet.className = 'sheet';
      sheet.innerHTML = `<div role="dialog" aria-modal="true" aria-label="課程目錄"><div class="top"><h2>目錄</h2><button class="ib" data-x aria-label="關閉">${ic.x}</button></div>${c.parts.map(p => `<h3 class="un">${esc(p.name)}</h3>${c.list.filter(s => s.p === p.n).map(s => hit(s, `toc ${s.i === cur ? 'live' : ''}`, `從 ${clock(s.t)} 播放：${esc(s.title)}`, `<span>${clock(s.t)}</span>${esc(s.title)}${r.done.includes(s.id) ? ic.ok : ''}`)).join('')}`).join('')}</div>`;
      const shut = () => { sheet?.remove(); sheet = null; removeEventListener('keydown', esck); $('[data-toc]')?.focus({ preventScroll: true }) }, esck = e => e.key === 'Escape' && shut();
      sheet.onclick = e => { const b = e.target.closest('[data-seek]'); if (b) { const i = +b.dataset.seek; setTimeout(() => { shut(); seek(i) }) } else if (e.target === sheet || e.target.closest('[data-x]')) shut() };
      addEventListener('keydown', esck); root.append(sheet); $('.toc.live', sheet)?.scrollIntoView({ block: 'center' }); $('[data-x]', sheet).focus({ preventScroll: true });
    }
    const click = e => { const b = e.target.closest('button,a'); if (!b || b.closest('.sheet')) return;
      if (b.dataset.seen) { const id = c.list[+b.dataset.seen].id, k = r.done.indexOf(id); k < 0 ? r.done.push(id) : r.done.splice(k, 1); r.at = Date.now(); keep(); marks() } else if (b.dataset.seek) seek(+b.dataset.seek); else if ('toc' in b.dataset) toc(); else if ('back2' in b.dataset) { lock(); go(cur) } };
    root.addEventListener('click', click);
    const hand = e => { if (!e.target.closest?.('.sheet,.pl')) free() }, keys = e => { if (['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) free() };
    const grab = e => { if (e.target === document.documentElement) free() };   // 電腦版拖右邊捲軸
    addEventListener('wheel', hand, { passive: true }); addEventListener('touchmove', hand, { passive: true }); addEventListener('keydown', keys); addEventListener('mousedown', grab);

    let gone = false; marks(); scrollTo(0, 0); paint(t ? 'auto' : 'stay');
    if (!OUT) loadApi().then(() => {
      if (gone) return;
      player = new YT.Player('yt', { host: 'https://www.youtube-nocookie.com', videoId: c.yt, playerVars: { playsinline: 1, rel: 0, start: Math.floor(t) }, events: { onReady: () => { if (gone) return; ready = true; $('.off').hidden = true; }, onError: fail, onStateChange: e => { if (e.data === 0) { const s = c.list.at(-1); if (!r.done.includes(s.id)) { r.done.push(s.id); marks() } r.t = 0; keep() } } } });
    }).catch(fail);
    timer = setInterval(tick, 500);
    return () => { gone = true; clearInterval(timer); keep(); size.disconnect(); root.removeEventListener('click', click); removeEventListener('wheel', hand); removeEventListener('touchmove', hand); removeEventListener('keydown', keys); removeEventListener('mousedown', grab); try { player?.destroy() } catch { } };
  }
  return { open, rec, pct, long, clock, at };
})();
