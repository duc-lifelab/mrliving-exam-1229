'use strict';
/* 登入 → 讀內容清單 → 依序載入題庫、課文、畫面。
   跟門市接待小工具在同一個網域，登入狀態共用：那邊登入過，這裡就不用再登入。 */
(async () => {
  const C = window.APP_CONFIG, app = document.getElementById('app'), LOCAL = new URLSearchParams(location.search).get('preview') === '1';
  const sb = LOCAL ? null : window.supabase?.createClient(C.supabaseUrl.trim(), C.supabaseAnonKey.trim(), { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  const session = async () => { try { return (await sb.auth.getSession()).data?.session } catch { return null } };
  const say = (t, b = '') => { app.innerHTML = `<p class="empty"></p>${b}`; app.firstChild.textContent = t };
  const login = () => new Promise(ok => {
    app.innerHTML = `<div class="login"><form class="card" novalidate><img src="icon-180.png" alt=""><h1>門市培訓</h1><p>用門市接待小工具的同一組帳號登入</p>
      <label for="em">帳號</label><input id="em" type="email" inputmode="email" autocomplete="username" autocapitalize="off"><label for="pw">密碼</label><input id="pw" type="password" autocomplete="current-password">
      <p class="er" role="alert" hidden></p><button class="btn main full" type="submit">登入</button><small>忘記密碼請找朕彰</small></form></div>`;
    const f = app.querySelector('form'), er = app.querySelector('.er'), b = app.querySelector('button'), bad = t => { er.textContent = t; er.hidden = false; b.disabled = false; b.textContent = '登入' };
    f.onsubmit = async e => {
      e.preventDefault(); const email = f.em.value.trim(), password = f.pw.value; if (!email || !password) return bad('請輸入帳號和密碼');
      er.hidden = true; b.disabled = true; b.textContent = '登入中…';
      const { error } = await sb.auth.signInWithPassword({ email, password }).catch(error => ({ error })); if (error) return bad(/invalid login/i.test(error.message) ? '帳號或密碼不對，再確認一次' : '連不上，請檢查網路再試'); ok();
    };
  });
  async function locker() {
    const sw = navigator.serviceWorker; if (!sw || !window.caches) throw Error('這個瀏覽器開不了，請用 Safari 或 Chrome 的一般視窗（不要用無痕）');
    sw.addEventListener('message', async e => { if (e.data?.type !== 'mr-auth' || !e.ports[0]) return; const s = await session(); e.ports[0].postMessage(s ? { token: s.access_token, base: C.supabaseUrl.trim(), key: C.supabaseAnonKey.trim(), bucket: C.bucket, folder: C.folder } : null) });
    sw.startMessages(); await sw.register('sw.js', { updateViaCache: 'none' }); await sw.ready;
    if (!sw.controller) await new Promise(ok => { sw.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 4000) });
    if (!sw.controller) { if (sessionStorage.getItem('mt.sw')) throw Error('還沒接上，請把這一頁關掉重開'); sessionStorage.setItem('mt.sw', '1'); location.reload(); await new Promise(() => { }) }
    sessionStorage.removeItem('mt.sw');
  }
  const js = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('內容沒載完，請重新整理')); document.head.append(s) });
  try {
    if (!LOCAL) { if (!sb) throw Error('連不上登入服務，請重新整理'); if (!await session()) await login(); say('載入中…'); await locker() }
    const r = await fetch('c/manifest.json', { cache: 'no-cache' }); if (!r.ok) throw Error(r.status === 401 || r.status === 400 ? '登入過期了，請重新登入' : '內容還沒準備好，稍後再試');
    const M = await r.json(); window.asset = p => `c/${p}?v=${M.files[p] || 0}`;
    for (const p of M.scripts) await js(asset(p));
    const v = document.querySelector('script[src*="boot.js"]').src.split('?')[1] || '';
    window.signOut = sb && (async () => { await sb.auth.signOut({ scope: 'local' }).catch(() => { }); await caches.delete('mr-training-1'); location.href = location.pathname });
    for (const p of ['lesson.js', 'course.js', 'app.js']) await js(`${p}?${v}`);
    if (!LOCAL) { const box = await caches.open('mr-training-1'), keep = new Set([...Object.keys(M.files).map(p => new URL(asset(p), location.href).href), new URL('c/manifest.json', location.href).href]); for (const q of await box.keys()) if (!keep.has(q.url)) box.delete(q) }
  } catch (e) { say(e.message, LOCAL ? '' : '<p style="text-align:center"><button class="btn line" id="again">重新登入</button></p>'); const b = document.getElementById('again'); if (b) b.onclick = async () => { await sb?.auth.signOut({ scope: 'local' }).catch(() => { }); location.reload() } }
})();
