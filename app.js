(function () {
  const HUB = window.ML_HUB;
  if (!HUB) return;

  const STORAGE_KEY = 'mrliving_training_hub_v5';
  const LEGACY_KEYS = ['mrliving_exam_nordic_120_v4', 'mrliving_exam_nordic_96_v3'];

  const state = {
    view: 'learn', // 'learn' | 'quiz' | 'ref' | 'weak'
    stageFilter: 'all',
    learnSearch: '',
    activeModuleId: null,
    moduleCardTag: 'all',
    moduleCardSearch: '',

    // Reference tab
    refTab: 'kb', // 'kb' | 'mat'
    kbTopic: 'all',
    matTopic: 'all',

    // Composer & Quiz state
    composerOpen: false,
    selectedModuleIds: new Set(),
    roundSize: 10,
    activePreset: 'newbie_mix',
    layout: 'focus', // 'focus' | 'list'
    items: [],
    displayOrder: [],
    answers: {},
    submitted: false,
    cursor: 0,

    // Persistent progress
    seenIds: new Set(),
    masteredIds: new Set(),
    wrongIds: new Set(),
    readModuleIds: new Set(),
    customVideos: {}, // { [moduleId]: [{ title, url }] }
    perfectStreak: 0,
    history: []
  };

  function qKey(id) {
    return String(id);
  }

  function loadProgress() {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        for (const k of LEGACY_KEYS) {
          raw = localStorage.getItem(k);
          if (raw) break;
        }
      }
      if (!raw) return;
      const p = JSON.parse(raw);
      state.seenIds = new Set((p.seenIds || []).map(qKey));
      state.masteredIds = new Set((p.masteredIds || []).map(qKey));
      state.wrongIds = new Set((p.wrongIds || []).map(qKey));
      state.readModuleIds = new Set(p.readModuleIds || []);
      state.customVideos = p.customVideos || {};
      state.perfectStreak = p.perfectStreak || 0;
      state.history = Array.isArray(p.history) ? p.history.slice(-16) : [];
    } catch (e) {
      // ignore storage errors
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        seenIds: [...state.seenIds],
        masteredIds: [...state.masteredIds],
        wrongIds: [...state.wrongIds],
        readModuleIds: [...state.readModuleIds],
        customVideos: state.customVideos,
        perfectStreak: state.perfectStreak,
        history: state.history.slice(-16)
      }));
    } catch (e) {
      // ignore
    }
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function parseYouTubeId(url) {
    if (!url) return null;
    const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function openLightbox(src, caption) {
    document.getElementById('ml-img-lightbox')?.remove();
    const ov = document.createElement('div');
    ov.id = 'ml-img-lightbox';
    ov.className = 'img-lightbox';
    ov.innerHTML = `
      <button type="button" class="img-lightbox-close">✕ 關閉</button>
      <img src="${esc(src)}" alt="${esc(caption)}" />
      ${caption ? `<div class="img-lightbox-cap">${esc(caption)}</div>` : ''}
    `;
    const close = () => { ov.remove(); document.removeEventListener('keydown', onEsc); };
    const onEsc = e => { if (e.key === 'Escape') close(); };
    ov.addEventListener('click', e => { if (e.target === ov || e.target.classList.contains('img-lightbox-close')) close(); });
    document.addEventListener('keydown', onEsc);
    document.body.appendChild(ov);
  }

  function getModuleStats(mod) {
    const qs = mod.questions || [];
    const total = qs.length;
    let mastered = 0;
    let wrong = 0;
    let seen = 0;
    for (const q of qs) {
      const k = qKey(q.id);
      if (state.masteredIds.has(k)) mastered++;
      if (state.wrongIds.has(k)) wrong++;
      if (state.seenIds.has(k)) seen++;
    }
    const pct = total ? Math.round((mastered / total) * 100) : 0;
    return { total, mastered, wrong, seen, pct };
  }

  function smartPickFromPool(pool, count) {
    const wrong = shuffle(pool.filter(q => state.wrongIds.has(qKey(q.id))));
    const unseen = shuffle(pool.filter(q => !state.wrongIds.has(qKey(q.id)) && !state.seenIds.has(qKey(q.id))));
    const seenNotMastered = shuffle(pool.filter(q => !state.wrongIds.has(qKey(q.id)) && state.seenIds.has(qKey(q.id)) && !state.masteredIds.has(qKey(q.id))));
    const mastered = shuffle(pool.filter(q => !state.wrongIds.has(qKey(q.id)) && state.masteredIds.has(qKey(q.id))));
    return [...wrong, ...unseen, ...seenNotMastered, ...mastered].slice(0, count);
  }

  function buildWeightedSelection(moduleIds, count) {
    const ids = [...moduleIds];
    if (!ids.length) return [];
    const perModPools = ids.map(id => {
      const m = HUB.getModule(id);
      if (!m || !m.questions || !m.questions.length) return [];
      return m.questions.map(q => Object.assign({}, q, {
        moduleId: m.id,
        moduleTitle: m.shortTitle || m.title,
        moduleBadge: m.badge,
        storeScope: m.storeScope || 'all'
      }));
    }).filter(p => p.length > 0);

    if (!perModPools.length) return [];
    if (perModPools.length === 1) {
      return smartPickFromPool(perModPools[0], count);
    }

    // Balanced draw across selected modules so every picked module is represented!
    const baseQuota = Math.max(1, Math.floor(count / perModPools.length));
    const picked = [];
    const pickedKeys = new Set();

    for (const pool of shuffle(perModPools)) {
      const take = smartPickFromPool(pool, baseQuota);
      for (const q of take) {
        if (picked.length < count && !pickedKeys.has(qKey(q.id))) {
          picked.push(q);
          pickedKeys.add(qKey(q.id));
        }
      }
    }

    if (picked.length < count) {
      const rest = perModPools.flat().filter(q => !pickedKeys.has(qKey(q.id)));
      const extra = smartPickFromPool(rest, count - picked.length);
      picked.push(...extra);
    }
    return shuffle(picked);
  }

  function prepareRoundItems(rawList) {
    return rawList.map(q => {
      const indexed = q.options.map((text, i) => ({ text, isCorrect: i === q.answer }));
      const finalOpts = shuffle(indexed);
      return Object.assign({}, q, {
        idKey: qKey(q.id),
        renderedOptions: finalOpts.map(o => o.text),
        renderedAnswer: finalOpts.findIndex(o => o.isCorrect)
      });
    });
  }

  function computeDisplayOrder() {
    if (!state.submitted) return state.items.slice();
    const wrongs = state.items.filter(it => state.answers[it.idKey] !== it.renderedAnswer);
    const rights = state.items.filter(it => state.answers[it.idKey] === it.renderedAnswer);
    return [...wrongs, ...rights];
  }

  function startCustomRound(opts) {
    const o = opts || {};
    let picked = [];
    if (o.wrongOnly) {
      const all = HUB.getAllQuestions({ moduleIds: o.moduleIds || null });
      const wrongPool = all.filter(q => state.wrongIds.has(qKey(q.id)));
      picked = shuffle(wrongPool).slice(0, o.size || 20);
      state.activePreset = 'wrong';
    } else {
      const ids = o.moduleIds ? [...o.moduleIds] : [...state.selectedModuleIds];
      if (!ids.length) {
        alert('請先至少勾選 1 個要考的課程模組！');
        return;
      }
      state.selectedModuleIds = new Set(ids);
      if (o.size) state.roundSize = o.size;
      if (o.preset) state.activePreset = o.preset;
      picked = buildWeightedSelection(ids, state.roundSize);
    }

    state.items = prepareRoundItems(picked);
    state.answers = {};
    state.submitted = false;
    state.cursor = 0;
    state.displayOrder = computeDisplayOrder();
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function applyPreset(presetId) {
    state.activePreset = presetId;
    if (presetId === 'newbie_mix') {
      state.selectedModuleIds = new Set(HUB.getNewbieIds());
      state.roundSize = 10;
      startCustomRound({ moduleIds: [...state.selectedModuleIds], size: 10, preset: 'newbie_mix' });
    } else if (presetId === 'monthly_current') {
      state.selectedModuleIds = new Set(['monthly-2026-11']);
      state.roundSize = 10;
      startCustomRound({ moduleIds: ['monthly-2026-11'], size: 10, preset: 'monthly_current' });
    } else if (presetId === 'all_stores_mix') {
      state.selectedModuleIds = new Set(HUB.getDefaultMixIds());
      state.roundSize = 20;
      startCustomRound({ moduleIds: [...state.selectedModuleIds], size: 20, preset: 'all_stores_mix' });
    } else if (presetId === 'wrong') {
      startCustomRound({ wrongOnly: true, size: 20 });
    }
  }

  function updateHeader() {
    const allMain = HUB.getAllQuestions({ excludeTaoyuan: true });
    const allWithTy = HUB.getAllQuestions();
    const total = allMain.length;
    const masteredMain = allMain.filter(q => state.masteredIds.has(qKey(q.id))).length;
    const seenMain = allMain.filter(q => state.seenIds.has(qKey(q.id))).length;
    const wrongAll = allWithTy.filter(q => state.wrongIds.has(qKey(q.id))).length;

    const numEl = document.getElementById('mastery-num');
    const metaEl = document.getElementById('mastery-meta');
    const subEl = document.getElementById('hero-sub-desc');
    const wrongPill = document.getElementById('wrong-tab-badge');
    const wrongPreset = document.getElementById('preset-wrong-count');

    if (numEl) numEl.textContent = `${masteredMain} / ${total}`;
    if (metaEl) metaEl.textContent = `已看 ${seenMain} · 連滿 ${state.perfectStreak}`;
    if (subEl) {
      const newbieCount = HUB.getAllQuestions({ moduleIds: HUB.getNewbieIds() }).length;
      const monthlyCount = (HUB.getModule('monthly-2026-11')?.questions || []).length;
      const tyCount = HUB.getAllQuestions({ moduleIds: HUB.getModules('taoyuan').map(m => m.id) }).length;
      subEl.innerHTML = `全門市共 <strong>${total} 題</strong>（新人 7 天核心 ${newbieCount} 題 ＋ 月度考核 ${monthlyCount} 題），另有桃園店專屬 <strong>${tyCount} 題</strong>獨立隔離。隨時按階段讀、自由組卷考，交卷錯題自動置頂！`;
    }
    if (wrongPill) {
      wrongPill.textContent = wrongAll > 0 ? `(${wrongAll})` : '';
    }
    if (wrongPreset) {
      wrongPreset.textContent = wrongAll;
    }
  }

  function setView(v) {
    state.view = v;
    const map = {
      learn: 'learn-view',
      quiz: 'quiz-view',
      ref: 'ref-view',
      weak: 'weak-view'
    };
    for (const [k, elId] of Object.entries(map)) {
      const sec = document.getElementById(elId);
      const tab = document.getElementById(`tab-${k}`);
      if (sec) sec.classList.toggle('hidden', k !== v);
      if (tab) tab.classList.toggle('active', k === v);
    }
    const qCtrl = document.getElementById('quiz-controls');
    if (qCtrl) qCtrl.classList.toggle('hidden', v !== 'quiz');

    if (v === 'learn') renderLearnView();
    if (v === 'quiz') { renderComposer(); renderQuiz(); }
    if (v === 'ref') renderRefView();
    if (v === 'weak') renderWeakView();
    updateHeader();
  }

  // ==================== 1. LEARN VIEW (Roadmap + Module Reader) ====================
  function renderLearnView() {
    const root = document.getElementById('learn-view');
    if (!root) return;

    if (state.activeModuleId) {
      renderModuleReader(root, state.activeModuleId);
      return;
    }

    const newbieDone = HUB.NEWBIE_PLAN.filter(s => {
      if (s.moduleId === '__NEWBIE_EXAM__') return state.perfectStreak > 0;
      const m = HUB.getModule(s.moduleId);
      if (!m) return false;
      const st = getModuleStats(m);
      return state.readModuleIds.has(m.id) || st.pct >= 60;
    }).length;

    const kw = state.learnSearch.trim().toLowerCase();

    let html = `
      <div class="card plan-card">
        <div class="plan-head">
          <div>
            <span class="hub-badge olive">新人 7 天必讀路線</span>
            <h2 class="plan-title" style="margin-top:6px;">照表走完五大核心，基礎概念直接打通</h2>
            <p class="hub-sub-note">點任何一天就能直接看濃縮知識卡；讀完按底部的「考這單元」，馬上驗收！</p>
          </div>
          <div style="text-align:right;">
            <div style="font-size:12px;color:var(--ink-3);">7 天完成進度</div>
            <div class="tabular" style="font-size:20px;font-weight:700;color:var(--olive-dark);">${newbieDone} / ${HUB.NEWBIE_PLAN.length}</div>
          </div>
        </div>
        <div class="plan-grid">
          ${HUB.NEWBIE_PLAN.map(step => {
            if (step.moduleId === '__NEWBIE_EXAM__') {
              return `
                <button type="button" class="plan-step exam-step" data-open-exam="newbie_mix">
                  <div class="plan-step-top">
                    <span class="plan-day">${esc(step.day)}</span>
                    <span class="plan-status">🎯 滿分驗收</span>
                  </div>
                  <div class="plan-step-name">新人五大核心綜合考</div>
                  <div class="plan-step-desc">${esc(step.focus)}</div>
                </button>`;
            }
            const m = HUB.getModule(step.moduleId);
            if (!m) return '';
            const st = getModuleStats(m);
            const isDone = state.readModuleIds.has(m.id) || st.pct >= 60;
            return `
              <button type="button" class="plan-step ${isDone ? 'done' : ''}" data-open-module="${esc(m.id)}">
                <div class="plan-step-top">
                  <span class="plan-day">${esc(step.day)}</span>
                  <span class="plan-status tabular">${isDone ? '✓ 已讀' : `題庫 ${st.total} 題`} · 掌握 ${st.pct}%</span>
                </div>
                <div class="plan-step-name">${esc(m.shortTitle)}</div>
                <div class="plan-step-desc">${esc(step.focus)}</div>
              </button>`;
          }).join('')}
        </div>
      </div>

      <div class="card search-box">
        <div class="search-row">
          <input id="learn-search-input" class="search-input" type="search" value="${esc(state.learnSearch)}" placeholder="搜尋課程模組或關鍵字（例：陶板、Astor、Audrey、排骨架、格蕾、瑪黑…）" />
          <button id="learn-search-clear" class="ghost-btn" type="button">清除</button>
        </div>
        <div class="topic-pills">
          <button class="topic-btn ${state.stageFilter === 'all' ? 'active' : ''}" data-stage="all" type="button">全部區域</button>
          <button class="topic-btn ${state.stageFilter === 'newbie' ? 'active' : ''}" data-stage="newbie" type="button">新人必讀（5 核心）</button>
          <button class="topic-btn ${state.stageFilter === 'monthly' ? 'active' : ''}" data-stage="monthly" type="button">月度考核</button>
          <button class="topic-btn ${state.stageFilter === 'taoyuan' ? 'active' : ''}" data-stage="taoyuan" type="button">桃園店專屬</button>
        </div>
      </div>
    `;

    for (const stage of HUB.STAGES) {
      if (state.stageFilter !== 'all' && state.stageFilter !== stage.id) continue;
      let mods = HUB.getModules(stage.id);
      if (kw) {
        mods = mods.filter(m => {
          const hay = [
            m.title, m.shortTitle, m.subtitle, m.summary?.oneLiner, m.summary?.analogy,
            ...(m.summary?.redFlags || []),
            ...(m.cards || []).map(c => c.title + ' ' + (c.tip || '') + ' ' + (c.rows || []).map(r => r.text).join(' '))
          ].join(' ').toLowerCase();
          return hay.includes(kw);
        });
      }
      if (!mods.length) continue;

      html += `
        <div class="card stage-block ${stage.id === 'taoyuan' ? 'taoyuan-block' : ''}">
          <div class="stage-header">
            <div>
              <span class="hub-badge ${stage.accent}">${esc(stage.badge)}</span>
              <h2 style="margin-top:6px;">${esc(stage.title)}</h2>
              <p class="hub-sub-note">${esc(stage.desc)}</p>
            </div>
          </div>
          <div class="module-grid">
            ${mods.map(m => {
              const st = getModuleStats(m);
              const read = state.readModuleIds.has(m.id);
              const vidCount = (m.videos || []).length + ((state.customVideos[m.id] || []).length);
              return `
                <div class="module-card">
                  <div class="module-card-top">
                    <span class="hub-badge ${stage.accent}">${esc(m.day || m.badge)}</span>
                    <span class="tabular" style="font-size:12px;color:var(--ink-3);">${read ? '✓ 已讀' : `約 ${m.estimatedMin || 10} 分鐘`}</span>
                  </div>
                  <h3 class="module-card-title">${esc(m.title)}</h3>
                  <p class="module-card-sub">${esc(m.subtitle)}</p>
                  <div class="module-card-meta tabular">
                    <span>📝 ${st.total} 題</span>
                    <span>📊 掌握 ${st.pct}%</span>
                    ${st.wrong > 0 ? `<span style="color:var(--berry);font-weight:700;">錯題 ${st.wrong}</span>` : ''}
                    ${vidCount > 0 ? `<span>▶️ 影片 ${vidCount}</span>` : ''}
                  </div>
                  <div class="dash-mini-bar"><div class="dash-mini-fill" style="width:${st.pct}%;"></div></div>
                  <div class="module-card-actions">
                    <button type="button" class="ghost-btn" data-open-module="${esc(m.id)}">📖 讀重點</button>
                    <button type="button" class="primary-btn" data-quiz-module="${esc(m.id)}">🎯 考 10 題</button>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>
      `;
    }

    root.innerHTML = html;

    // Bind events
    const sInput = document.getElementById('learn-search-input');
    if (sInput) {
      sInput.addEventListener('input', e => {
        state.learnSearch = e.target.value;
        renderLearnView();
        const fresh = document.getElementById('learn-search-input');
        if (fresh) { fresh.focus(); fresh.setSelectionRange(fresh.value.length, fresh.value.length); }
      });
    }
    const sClear = document.getElementById('learn-search-clear');
    if (sClear) sClear.addEventListener('click', () => { state.learnSearch = ''; renderLearnView(); });

    root.querySelectorAll('[data-stage]').forEach(btn => {
      btn.addEventListener('click', () => { state.stageFilter = btn.dataset.stage; renderLearnView(); });
    });
    root.querySelectorAll('[data-open-module]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeModuleId = btn.dataset.openModule;
        state.moduleCardTag = 'all';
        state.moduleCardSearch = '';
        renderLearnView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    root.querySelectorAll('[data-quiz-module]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mid = btn.dataset.quizModule;
        startCustomRound({ moduleIds: [mid], size: 10, preset: 'custom' });
      });
    });
    root.querySelectorAll('[data-open-exam]').forEach(btn => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.openExam));
    });
  }

  function renderModuleReader(root, moduleId) {
    const m = HUB.getModule(moduleId);
    if (!m) { state.activeModuleId = null; renderLearnView(); return; }
    const st = getModuleStats(m);
    const isRead = state.readModuleIds.has(m.id);
    const accent = m.stage === 'taoyuan' ? 'slate' : (m.stage === 'monthly' ? 'walnut' : 'olive');

    const allVideos = [
      ...(m.videos || []).map((v, i) => Object.assign({}, v, { _builtin: true, _idx: i })),
      ...((state.customVideos[m.id] || []).map((v, i) => Object.assign({}, v, { _builtin: false, _idx: i })))
    ];

    const tags = ['all', ...new Set((m.cards || []).map(c => c.tag).filter(Boolean))];
    const kw = state.moduleCardSearch.trim().toLowerCase();
    const filteredCards = (m.cards || []).filter(c => {
      if (state.moduleCardTag !== 'all' && c.tag !== state.moduleCardTag) return false;
      if (!kw) return true;
      const hay = [c.title, c.tag, c.priceOrSpec, c.tip, ...(c.rows || []).map(r => r.badge + ' ' + r.text)].join(' ').toLowerCase();
      return hay.includes(kw);
    });

    root.innerHTML = `
      <div class="reader-shell">
        <div class="card reader-bar">
          <button id="reader-back-btn" type="button" class="ghost-btn">← 回學習地圖</button>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="reader-mark-btn" type="button" class="${isRead ? 'chip-btn active' : 'ghost-btn'}">${isRead ? '✓ 已標記讀完' : '標記本單元已讀'}</button>
            <button id="reader-quiz-btn" type="button" class="primary-btn">🎯 直接考這單元 10 題</button>
          </div>
        </div>

        <div class="card reader-hero">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="hub-badge ${accent}">${esc(m.day || m.badge)}</span>
            <span class="hub-badge ${m.storeScope === 'taoyuan' ? 'slate' : 'olive'}">${m.storeScope === 'taoyuan' ? '桃園店專屬（預設不混全門市考）' : '全門市適用'}</span>
            <span class="tabular" style="font-size:12.5px;color:var(--ink-3);">題庫 ${st.total} 題 · 已掌握 ${st.pct}%</span>
          </div>
          <h2>${esc(m.title)}</h2>
          <p class="hub-sub-note">資料來源：${esc(m.sourceRef || '公司官方培訓簡報')}</p>

          ${m.summary ? `
            <div class="one-liner-box"><strong>一句話抓核心：</strong>${esc(m.summary.oneLiner)}</div>
            ${m.summary.analogy ? `<div class="analogy-box"><strong>💡 白話比喻：</strong>${esc(m.summary.analogy)}</div>` : ''}
            ${m.summary.faces ? `
              <div class="faces-grid">
                <div class="face-pill"><strong>功能面｜解決什麼困擾</strong>${esc(m.summary.faces.func)}</div>
                <div class="face-pill"><strong>情感面｜用起來的感覺</strong>${esc(m.summary.faces.emo)}</div>
                <div class="face-pill"><strong>經濟面｜為什麼划算</strong>${esc(m.summary.faces.econ)}</div>
              </div>` : ''}
          ` : ''}
        </div>

        ${m.summary?.redFlags?.length ? `
          <div class="card notes-card red-card">
            <h2>必踩紅燈與客訴預防針</h2>
            <div class="redflags-list">
              ${m.summary.redFlags.map(r => `<div class="redflag-row">${esc(r)}</div>`).join('')}
            </div>
          </div>` : ''}

        <!-- YouTube Video Slot -->
        <div class="card video-slot">
          <div class="video-slot-head">
            <div>
              <h3>▶️ 教學影片區（YouTube 槽位）</h3>
              <p class="hub-sub-note">未來只要把產品／開箱／操作 YouTube 連結貼進來，就能直接在這裡邊看邊學。</p>
            </div>
            <button id="toggle-video-form" type="button" class="ghost-btn">+ 貼上 YouTube 連結</button>
          </div>
          <div id="video-add-box" class="hidden">
            <div class="video-add-form">
              <input id="vid-title-input" type="text" placeholder="影片標題（例：泡芙 3.0 零靠牆操作示範）" />
              <input id="vid-url-input" type="url" placeholder="貼上 YouTube 網址（https://youtu.be/...）" />
              <button id="vid-save-btn" type="button" class="primary-btn" style="padding:8px 14px;border-radius:12px;">加入影片</button>
            </div>
          </div>
          ${allVideos.length ? `
            <div class="video-list">
              ${allVideos.map(v => {
                const yid = parseYouTubeId(v.url);
                return `
                  <div class="video-card">
                    ${yid ? `
                      <div class="video-frame-wrap">
                        <iframe src="https://www.youtube-nocookie.com/embed/${esc(yid)}" title="${esc(v.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
                      </div>` : ''}
                    <div class="video-card-body">
                      <a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" class="video-card-title" style="text-decoration:none;">${esc(v.title || '教學影片')} ↗</a>
                      ${!v._builtin ? `<button type="button" class="ghost-btn" data-del-vid="${v._idx}" style="padding:4px 9px;font-size:12px;">移除</button>` : ''}
                    </div>
                  </div>`;
              }).join('')}
            </div>` : `<div class="hub-sub-note" style="padding:8px 12px;border-radius:12px;background:rgba(255,253,250,0.55);border:1px dashed var(--line-strong);">目前尚未掛載影片 — 點右上角「+ 貼上 YouTube 連結」可隨時新增本機播放清單，或交給我寫進正式模組。</div>`}
        </div>

        ${m.legacyHtml ? `
          <div class="card search-box">
            <div class="search-row">
              <input id="legacy-note-search" class="search-input" type="search" placeholder="秒搜本單元（例如：LWG、獨立筒、楊謹華、腳凳、盤腿、越南…）" />
              <button id="legacy-note-clear" class="ghost-btn" type="button">清除</button>
            </div>
          </div>
          <div id="legacy-notes-wrap" style="display:flex;flex-direction:column;gap:16px;">${m.legacyHtml}</div>
        ` : `
          <div class="card search-box">
            <div class="search-row">
              <input id="mod-card-search" class="search-input" type="search" value="${esc(state.moduleCardSearch)}" placeholder="秒搜本單元重點卡關鍵字…" />
              <button id="mod-card-clear" class="ghost-btn" type="button">清除</button>
            </div>
            <div class="topic-pills">
              ${tags.map(t => `<button type="button" class="topic-btn ${state.moduleCardTag === t ? 'active' : ''}" data-card-tag="${esc(t)}">${t === 'all' ? '全部卡片' : esc(t)}</button>`).join('')}
            </div>
          </div>

          <div class="study-grid two-col">
            ${filteredCards.map(c => `
              <div class="mini-card">
                <div class="mini-head">
                  <span class="mini-title">${esc(c.title)}</span>
                  ${c.priceOrSpec ? `<span class="mini-price">${esc(c.priceOrSpec)}</span>` : ''}
                </div>
                <div class="kv-list">
                  ${(c.rows || []).map(r => `
                    <div class="kv-row">
                      <span class="kv-badge ${esc(r.kind || 'mat')}">${esc(r.badge)}</span>
                      <span>${esc(r.text)}</span>
                    </div>`).join('')}
                </div>
                ${(c.images && c.images.length) ? `
                  <div class="card-gallery">
                    ${c.images.map(im => `
                      <figure class="card-fig" data-zoom-src="${esc(im.src)}" data-zoom-cap="${esc(im.caption || c.title)}">
                        <img src="${esc(im.src)}" alt="${esc(im.caption || c.title)}" loading="lazy" />
                        ${im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : ''}
                      </figure>`).join('')}
                  </div>` : ''}
                ${c.tip ? `<div class="tip-box">${esc(c.tip)}</div>` : ''}
              </div>`).join('') || '<div class="card" style="padding:20px;text-align:center;color:var(--ink-3);">沒有符合關鍵字的重點卡</div>'}
          </div>
        `}

        <div class="card reader-bar" style="justify-content:center;">
          <button id="reader-bottom-quiz" type="button" class="primary-btn" style="padding:12px 24px;">🎯 讀完了！馬上考「${esc(m.shortTitle)}」10 題</button>
        </div>
      </div>
    `;

    // Bind reader events
    document.getElementById('reader-back-btn')?.addEventListener('click', () => {
      state.activeModuleId = null;
      renderLearnView();
    });
    document.getElementById('reader-mark-btn')?.addEventListener('click', () => {
      if (state.readModuleIds.has(m.id)) state.readModuleIds.delete(m.id);
      else state.readModuleIds.add(m.id);
      saveProgress();
      renderLearnView();
    });
    const launchModQuiz = () => {
      state.readModuleIds.add(m.id);
      saveProgress();
      startCustomRound({ moduleIds: [m.id], size: 10, preset: 'custom' });
    };
    document.getElementById('reader-quiz-btn')?.addEventListener('click', launchModQuiz);
    document.getElementById('reader-bottom-quiz')?.addEventListener('click', launchModQuiz);

    // YouTube video slot handlers
    document.getElementById('toggle-video-form')?.addEventListener('click', () => {
      document.getElementById('video-add-box')?.classList.toggle('hidden');
    });
    document.getElementById('vid-save-btn')?.addEventListener('click', () => {
      const title = document.getElementById('vid-title-input')?.value.trim() || '教學影片';
      const url = document.getElementById('vid-url-input')?.value.trim() || '';
      if (!url || !/^https?:\/\//i.test(url)) {
        alert('請貼上有效的 http/https YouTube 影片連結！');
        return;
      }
      state.customVideos[m.id] = state.customVideos[m.id] || [];
      state.customVideos[m.id].push({ title, url });
      saveProgress();
      renderLearnView();
    });
    root.querySelectorAll('[data-del-vid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delVid);
        if (Array.isArray(state.customVideos[m.id])) {
          state.customVideos[m.id].splice(idx, 1);
          saveProgress();
          renderLearnView();
        }
      });
    });

    // Search/filter inside cards
    const cardSearch = document.getElementById('mod-card-search');
    if (cardSearch) {
      cardSearch.addEventListener('input', e => {
        state.moduleCardSearch = e.target.value;
        renderLearnView();
        const fresh = document.getElementById('mod-card-search');
        if (fresh) { fresh.focus(); fresh.setSelectionRange(fresh.value.length, fresh.value.length); }
      });
    }
    document.getElementById('mod-card-clear')?.addEventListener('click', () => {
      state.moduleCardSearch = '';
      renderLearnView();
    });
    root.querySelectorAll('[data-card-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.moduleCardTag = btn.dataset.cardTag;
        renderLearnView();
      });
    });
    root.querySelectorAll('[data-zoom-src]').forEach(fig => {
      fig.addEventListener('click', () => openLightbox(fig.dataset.zoomSrc, fig.dataset.zoomCap || ''));
    });

    // Legacy HTML search (for monthly-2026-11)
    const legSearch = document.getElementById('legacy-note-search');
    if (legSearch) {
      const doFilter = () => {
        const q = legSearch.value.trim().toLowerCase();
        document.querySelectorAll('#legacy-notes-wrap .note-section').forEach(sec => {
          let vis = 0;
          sec.querySelectorAll('.searchable').forEach(el => {
            const ok = !q || el.textContent.toLowerCase().includes(q);
            el.classList.toggle('hidden', !ok);
            if (ok) vis++;
          });
          sec.classList.toggle('hidden', vis === 0);
        });
      };
      legSearch.addEventListener('input', doFilter);
      document.getElementById('legacy-note-clear')?.addEventListener('click', () => { legSearch.value = ''; doFilter(); });
    }
  }

  // ==================== 2. QUIZ VIEW (Modular Composer + Engine) ====================
  function renderComposer() {
    const box = document.getElementById('composer-panel');
    if (!box) return;

    const allWithTy = HUB.getAllQuestions();
    const wrongAll = allWithTy.filter(q => state.wrongIds.has(qKey(q.id))).length;
    const selectedPoolCount = HUB.getAllQuestions({ moduleIds: [...state.selectedModuleIds] }).length;

    const groupsHtml = HUB.STAGES.map(st => {
      const mods = HUB.getModules(st.id);
      if (!mods.length) return '';
      return `
        <div>
          <div class="composer-group-title">${esc(st.title)}</div>
          <div class="composer-pills">
            ${mods.map(m => {
              const sel = state.selectedModuleIds.has(m.id);
              const qLen = (m.questions || []).length;
              return `
                <button type="button" class="mod-pick-btn ${m.stage === 'taoyuan' ? 'taoyuan-pick' : ''} ${sel ? 'selected' : ''}" data-toggle-mod="${esc(m.id)}">
                  <span>${sel ? '✓' : '+'} ${esc(m.shortTitle)}</span>
                  <span class="mod-pick-count tabular">(${qLen})</span>
                </button>`;
            }).join('')}
          </div>
        </div>`;
    }).join('');

    box.innerHTML = `
      <div class="composer-presets">
        <button type="button" class="chip-btn ${state.activePreset === 'newbie_mix' ? 'active' : ''}" data-preset="newbie_mix">🌱 新人 7 天核心（10 題）</button>
        <button type="button" class="chip-btn ${state.activePreset === 'monthly_current' ? 'active' : ''}" data-preset="monthly_current">🗓️ 11 月新品 × 12 月檔期（10 題）</button>
        <button type="button" class="chip-btn ${state.activePreset === 'all_stores_mix' ? 'active' : ''}" data-preset="all_stores_mix">🔥 全門市大混考（20 題）</button>
        <button type="button" class="chip-btn wrong-chip ${state.activePreset === 'wrong' ? 'active' : ''}" data-preset="wrong">錯題重考 (<span id="preset-wrong-count" class="tabular">${wrongAll}</span>)</button>
      </div>

      <div class="composer-toggle-row">
        <span class="hub-sub-note">目前範圍：<strong>${state.activePreset === 'wrong' ? '我的錯題本' : `${state.selectedModuleIds.size} 個模組（共 ${selectedPoolCount} 題可抽）`}</strong></span>
        <button id="toggle-composer-btn" type="button" class="ghost-btn" style="padding:6px 12px;font-size:12.5px;">${state.composerOpen ? '收合自訂組卷 ▲' : '🎛️ 自由勾選模組組卷 ▼'}</button>
      </div>

      <div class="${state.composerOpen ? '' : 'hidden'}">
        <div class="composer-groups">${groupsHtml}</div>
        <div class="composer-footer" style="margin-top:12px;">
          <div class="size-pills">
            ${[10, 20, 30].map(n => `<button type="button" class="chip-btn ${state.roundSize === n ? 'active' : ''}" data-round-size="${n}" style="padding:6px 12px;font-size:12.5px;">${n} 題${n === 10 ? '（一題 10 分）' : (n === 20 ? '（一題 5 分）' : '')}</button>`).join('')}
          </div>
          <button id="start-custom-quiz-btn" type="button" class="primary-btn" style="padding:9px 18px;">開始組合測驗（${Math.min(state.roundSize, selectedPoolCount)} 題）</button>
        </div>
      </div>
    `;

    box.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });
    document.getElementById('toggle-composer-btn')?.addEventListener('click', () => {
      state.composerOpen = !state.composerOpen;
      renderComposer();
    });
    box.querySelectorAll('[data-toggle-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleMod;
        if (state.selectedModuleIds.has(id)) state.selectedModuleIds.delete(id);
        else state.selectedModuleIds.add(id);
        state.activePreset = 'custom';
        renderComposer();
      });
    });
    box.querySelectorAll('[data-round-size]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.roundSize = Number(btn.dataset.roundSize);
        renderComposer();
      });
    });
    document.getElementById('start-custom-quiz-btn')?.addEventListener('click', () => {
      state.composerOpen = false;
      startCustomRound({ moduleIds: [...state.selectedModuleIds], size: state.roundSize, preset: 'custom' });
    });
  }

  function updateQuizProgress() {
    const total = state.items.length;
    const answered = Object.keys(state.answers).length;
    const remaining = Math.max(0, total - answered);
    const pct = total === 0 ? 0 : Math.round((answered / total) * 100);

    const status = document.getElementById('progress-status');
    const sub = document.getElementById('progress-sub');
    if (status) {
      status.textContent = state.submitted ? `已完成作答 · 共 ${total} 題` : `作答進度 ${answered} / ${total}`;
    }
    if (sub) {
      sub.textContent = state.submitted
        ? '錯題已自動排在最上方'
        : (remaining === 0 ? '全部作答完成，可以交卷！' : `還差 ${remaining} 題`);
    }
    const fill = document.getElementById('progress-bar');
    if (fill) {
      fill.style.width = `${pct}%`;
      fill.classList.toggle('full', remaining === 0 && total > 0);
    }

    const dots = document.getElementById('jump-dots');
    if (dots) {
      dots.innerHTML = '';
      state.displayOrder.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dot tabular';
        const chosen = state.answers[item.idKey];
        if (!state.submitted && state.layout === 'focus' && idx === state.cursor) btn.classList.add('current');
        if (state.submitted) {
          btn.classList.add(chosen === item.renderedAnswer ? 'ok' : 'bad');
        } else if (chosen !== undefined) {
          btn.classList.add('answered');
        }
        btn.textContent = idx + 1;
        btn.addEventListener('click', () => jumpToItem(idx));
        dots.appendChild(btn);
      });
    }

    const remEl = document.getElementById('submit-remaining');
    if (remEl) {
      remEl.textContent = remaining === 0 ? '全部填完囉，按下交卷看分數！' : `還有 ${remaining} 題未作答`;
    }
    const sBtn = document.getElementById('submit-btn');
    if (sBtn) sBtn.textContent = remaining === 0 ? '立即交卷算分' : `交卷（尚餘 ${remaining} 題）`;
  }

  function jumpToItem(idx) {
    if (state.layout === 'focus' && !state.submitted) {
      state.cursor = idx;
      renderQuiz();
    } else {
      const item = state.displayOrder[idx];
      const el = item && document.getElementById(`card-${item.idKey}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function createQuestionCard(item, idx, isFocusView) {
    const letters = ['A', 'B', 'C', 'D'];
    const chosen = state.answers[item.idKey];
    const isCorrect = state.submitted && chosen === item.renderedAnswer;
    const isWrong = state.submitted && chosen !== item.renderedAnswer;

    const card = document.createElement('article');
    card.id = `card-${item.idKey}`;
    card.className = `card q-card${isCorrect ? ' is-correct' : ''}${isWrong ? ' is-wrong' : ''}`;

    const chipHtml = isCorrect
      ? '<span class="result-chip ok">答對</span>'
      : isWrong
      ? '<span class="result-chip bad">答錯 · 必看解析</span>'
      : '';

    const meta = document.createElement('div');
    meta.className = 'q-meta';
    meta.innerHTML = `
      <span class="q-index tabular">第 ${idx + 1} / ${state.displayOrder.length} 題</span>
      <span class="cat-badge ${item.storeScope === 'taoyuan' ? 'promo' : 'product'}">${esc(item.moduleTitle || item.cat)}</span>
      <span class="sub-tag">${esc(item.sub || '')}</span>
      <span class="type-tag">${esc(item.type || '選擇題')}</span>
      ${chipHtml}
    `;
    card.appendChild(meta);

    const title = document.createElement('h2');
    title.className = 'q-title';
    title.textContent = item.q;
    card.appendChild(title);

    const optsWrap = document.createElement('div');
    optsWrap.className = 'options';

    item.renderedOptions.forEach((optText, oIdx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      const selected = chosen === oIdx;
      const right = oIdx === item.renderedAnswer;

      if (!state.submitted && selected) btn.classList.add('selected');
      if (state.submitted) {
        btn.disabled = true;
        if (right) btn.classList.add('correct');
        else if (selected) btn.classList.add('wrong');
      }

      btn.innerHTML = `<span class="opt-letter">${letters[oIdx]}</span><span class="opt-text">${esc(optText)}</span>`;
      if (!state.submitted) {
        btn.addEventListener('click', () => {
          state.answers[item.idKey] = oIdx;
          if (isFocusView && state.cursor < state.displayOrder.length - 1) {
            renderQuiz();
            setTimeout(() => {
              if (!state.submitted && state.cursor === idx) {
                state.cursor = idx + 1;
                renderQuiz();
              }
            }, 220);
          } else {
            renderQuiz();
          }
        });
      }
      optsWrap.appendChild(btn);
    });
    card.appendChild(optsWrap);

    if (state.submitted) {
      const exp = document.createElement('div');
      exp.className = `explain-box ${isCorrect ? 'ok' : 'bad'}`;
      const headText = isWrong
        ? `你選了 ${chosen === undefined ? '未作答' : letters[chosen]}，正確答案是 ${letters[item.renderedAnswer]}｜錯在哪裡：`
        : `完全正確（${letters[item.renderedAnswer]}）｜核心觀念：`;
      exp.innerHTML = `<div class="explain-head">${esc(headText)}</div><div>${esc(item.explain)}</div>`;
      card.appendChild(exp);
    }

    if (isFocusView && !state.submitted) {
      const nav = document.createElement('div');
      nav.className = 'focus-nav';

      const prev = document.createElement('button');
      prev.type = 'button';
      prev.className = 'ghost-btn';
      prev.textContent = '← 上一題';
      prev.disabled = idx === 0;
      prev.addEventListener('click', () => { state.cursor = Math.max(0, idx - 1); renderQuiz(); });

      const hint = document.createElement('span');
      hint.className = 'kbd-hint';
      hint.textContent = '鍵盤 1–4 選答案 · Enter 交卷';

      const next = document.createElement('button');
      next.type = 'button';
      if (idx === state.displayOrder.length - 1) {
        next.className = 'primary-btn';
        next.textContent = '交卷算分';
        next.addEventListener('click', submitQuiz);
      } else {
        next.className = 'ghost-btn';
        next.textContent = '下一題 →';
        next.addEventListener('click', () => { state.cursor = Math.min(state.displayOrder.length - 1, idx + 1); renderQuiz(); });
      }
      nav.append(prev, hint, next);
      card.appendChild(nav);
    }

    return card;
  }

  function renderQuiz() {
    const container = document.getElementById('quiz-container');
    const empty = document.getElementById('empty-state');
    const prog = document.getElementById('progress-panel');
    const submitBar = document.getElementById('submit-bar');
    const resultPanel = document.getElementById('result-panel');
    if (!container) return;

    container.innerHTML = '';

    if (state.items.length === 0) {
      empty?.classList.remove('hidden');
      prog?.classList.add('hidden');
      submitBar?.classList.add('hidden');
      resultPanel?.classList.add('hidden');
      return;
    }

    empty?.classList.add('hidden');
    prog?.classList.remove('hidden');
    submitBar?.classList.toggle('hidden', state.submitted);

    if (!state.submitted && state.layout === 'focus') {
      const idx = Math.min(state.cursor, state.displayOrder.length - 1);
      state.cursor = idx;
      container.appendChild(createQuestionCard(state.displayOrder[idx], idx, true));
    } else if (state.submitted) {
      const wrongs = state.displayOrder.filter(it => state.answers[it.idKey] !== it.renderedAnswer);
      const rights = state.displayOrder.filter(it => state.answers[it.idKey] === it.renderedAnswer);
      if (wrongs.length > 0) {
        const hdBad = document.createElement('div');
        hdBad.className = 'section-divider bad';
        hdBad.textContent = `❌ 本次答錯（共 ${wrongs.length} 題 · 已優先置頂）`;
        container.appendChild(hdBad);
        wrongs.forEach((item, i) => container.appendChild(createQuestionCard(item, i, false)));
      }
      if (rights.length > 0) {
        const hdOk = document.createElement('div');
        hdOk.className = 'section-divider ok';
        hdOk.textContent = `✓ 本次答對（共 ${rights.length} 題）`;
        container.appendChild(hdOk);
        rights.forEach((item, i) => container.appendChild(createQuestionCard(item, wrongs.length + i, false)));
      }
    } else {
      state.displayOrder.forEach((item, idx) => container.appendChild(createQuestionCard(item, idx, false)));
    }

    updateQuizProgress();
    renderResults();
  }

  function renderResults() {
    const panel = document.getElementById('result-panel');
    if (!panel) return;
    if (!state.submitted || state.items.length === 0) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');

    const total = state.items.length;
    const wrongItems = state.displayOrder.filter(it => state.answers[it.idKey] !== it.renderedAnswer);
    const correct = total - wrongItems.length;
    const score = Math.round((correct / total) * 100);
    const passed = score === 100;

    // Group breakdown by module
    const stats = {};
    state.items.forEach(item => {
      const k = item.moduleTitle || item.cat;
      if (!stats[k]) stats[k] = { ok: 0, total: 0 };
      stats[k].total++;
      if (state.answers[item.idKey] === item.renderedAnswer) stats[k].ok++;
    });

    const stamp = document.getElementById('result-stamp');
    stamp.textContent = passed ? '🎉 100 分通關！穩穩過關' : `距離滿分只差 ${wrongItems.length} 題`;
    stamp.className = `result-stamp ${passed ? 'pass' : 'fail'}`;

    const scoreEl = document.getElementById('result-score');
    scoreEl.textContent = `${score} 分`;
    scoreEl.className = `result-score tabular ${passed ? 'pass' : 'fail'}`;

    document.getElementById('result-detail').textContent = passed
      ? `全對 ${correct} / ${total} 題，太穩了！換一組新題或挑戰其他模組，確保實戰零失誤。`
      : `答對 ${correct} / ${total} 題。答錯的 ${wrongItems.length} 題已經排在最上面，看完解析直接「重考本次錯題」！`;

    const bd = document.getElementById('category-breakdown');
    bd.innerHTML = '';
    Object.entries(stats).forEach(([label, s]) => {
      const pct = Math.round((s.ok / s.total) * 100);
      const box = document.createElement('div');
      box.className = 'bd-box';
      box.innerHTML = `<div class="bd-label">${esc(label)}</div><div class="bd-val tabular">${s.ok} / ${s.total} <span style="font-size:12px;color:var(--ink-3);font-weight:500;">(${pct}%)</span></div>`;
      bd.appendChild(box);
    });

    const wl = document.getElementById('wrong-summary-list');
    const wj = document.getElementById('wrong-jumps');
    if (wrongItems.length > 0) {
      wl.classList.remove('hidden');
      wj.innerHTML = '';
      wrongItems.forEach((item, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'wrong-jump-btn';
        b.textContent = `第 ${idx + 1} 題 · ${item.moduleTitle} / ${item.sub || ''}`;
        b.addEventListener('click', () => {
          document.getElementById(`card-${item.idKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        wj.appendChild(b);
      });
    } else {
      wl.classList.add('hidden');
    }

    document.getElementById('retry-wrong-btn')?.classList.toggle('hidden', wrongItems.length === 0);
  }

  function submitQuiz() {
    const unanswered = state.items.filter(i => state.answers[i.idKey] === undefined).length;
    if (unanswered > 0 && !confirm(`還有 ${unanswered} 題還沒作答，未答題會直接計錯。確定現在交卷嗎？`)) {
      return;
    }

    state.submitted = true;
    let correct = 0;
    state.items.forEach(item => {
      state.seenIds.add(item.idKey);
      if (state.answers[item.idKey] === item.renderedAnswer) {
        correct++;
        state.masteredIds.add(item.idKey);
        state.wrongIds.delete(item.idKey);
      } else {
        state.wrongIds.add(item.idKey);
      }
    });

    const total = state.items.length;
    const score = Math.round((correct / total) * 100);
    if (score === 100) state.perfectStreak++;
    else state.perfectStreak = 0;

    const now = new Date();
    const dateStr = `${now.getMonth() + 1}/${now.getDate()}`;
    const labelMap = { newbie_mix: '新人', monthly_current: '月度', all_stores_mix: '混考', wrong: '錯題', custom: '自訂' };
    state.history.push({ score, total, date: dateStr, mode: labelMap[state.activePreset] || '自訂' });

    saveProgress();
    state.displayOrder = computeDisplayOrder();
    updateHeader();
    renderComposer();
    renderQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ==================== 3. REFERENCE VIEW (指標 + 材質學 100% 完整保留) ====================
  let refInitialized = false;
  function renderRefView() {
    const kbWrap = document.getElementById('ref-kb-wrap');
    const matWrap = document.getElementById('ref-mat-wrap');
    if (!refInitialized && kbWrap && matWrap && HUB.reference) {
      kbWrap.innerHTML = HUB.reference.kbHtml || '';
      matWrap.innerHTML = HUB.reference.matHtml || '';
      bindRefControls();
      refInitialized = true;
    }
    if (kbWrap) kbWrap.classList.toggle('hidden', state.refTab !== 'kb');
    if (matWrap) matWrap.classList.toggle('hidden', state.refTab !== 'mat');
    document.getElementById('ref-tab-kb')?.classList.toggle('active', state.refTab === 'kb');
    document.getElementById('ref-tab-mat')?.classList.toggle('active', state.refTab === 'mat');
  }

  function bindRefControls() {
    // KB search & topics
    const kbSearch = document.getElementById('kb-search');
    const filterKb = () => {
      const kw = (kbSearch?.value || '').trim().toLowerCase();
      document.querySelectorAll('#ref-kb-wrap .kb-section').forEach(sec => {
        const okTopic = state.kbTopic === 'all' || sec.dataset.kb === state.kbTopic;
        let vis = 0;
        sec.querySelectorAll('.kb-item').forEach(el => {
          const hit = !kw || el.textContent.toLowerCase().includes(kw);
          el.classList.toggle('hidden', !hit);
          if (hit) vis++;
        });
        sec.classList.toggle('hidden', !okTopic || vis === 0);
      });
    };
    kbSearch?.addEventListener('input', filterKb);
    document.getElementById('kb-clear')?.addEventListener('click', () => { if (kbSearch) kbSearch.value = ''; filterKb(); });
    document.querySelectorAll('#ref-kb-wrap [data-kb-topic]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.kbTopic = btn.dataset.kbTopic;
        document.querySelectorAll('#ref-kb-wrap [data-kb-topic]').forEach(b => b.classList.toggle('active', b === btn));
        filterKb();
      });
    });

    // MAT search & topics
    const matSearch = document.getElementById('mat-search');
    const filterMat = () => {
      const kw = (matSearch?.value || '').trim().toLowerCase();
      document.querySelectorAll('#ref-mat-wrap .mat-section').forEach(sec => {
        const okTopic = state.matTopic === 'all' || sec.dataset.mat === state.matTopic;
        let vis = 0;
        sec.querySelectorAll('.mat-item').forEach(el => {
          const hit = !kw || el.textContent.toLowerCase().includes(kw);
          el.classList.toggle('hidden', !hit);
          if (hit) vis++;
        });
        sec.classList.toggle('hidden', !okTopic || vis === 0);
      });
    };
    matSearch?.addEventListener('input', filterMat);
    document.getElementById('mat-clear')?.addEventListener('click', () => { if (matSearch) matSearch.value = ''; filterMat(); });
    document.querySelectorAll('#ref-mat-wrap [data-mat-topic]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.matTopic = btn.dataset.matTopic;
        document.querySelectorAll('#ref-mat-wrap [data-mat-topic]').forEach(b => b.classList.toggle('active', b === btn));
        filterMat();
      });
    });
  }

  // ==================== 4. WEAKNESS DASHBOARD ====================
  function renderWeakView() {
    const root = document.getElementById('weak-view');
    if (!root) return;

    const allWithTy = HUB.getAllQuestions();
    const totalWrongs = allWithTy.filter(q => state.wrongIds.has(qKey(q.id))).length;

    let html = `
      <div class="card dash-card">
        <div class="plan-head">
          <div>
            <span class="hub-badge ${totalWrongs > 0 ? 'berry' : 'olive'}">${totalWrongs > 0 ? `目前待清錯題 ${totalWrongs} 題` : '目前錯題全清！'}</span>
            <h2 class="plan-title" style="margin-top:6px;">各模組掌握度與錯題儀表板</h2>
            <p class="hub-sub-note">點單一模組可以「專攻該單元錯題」或「再練 10 題」，直到每個模組都變綠燈！</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${totalWrongs > 0 ? `<button id="dash-drill-all-wrong" type="button" class="primary-btn">🔥 一次清除全部錯題 (${totalWrongs})</button>` : ''}
            <button id="dash-reset-progress" type="button" class="ghost-btn" style="font-size:12.5px;">重設學習紀錄</button>
          </div>
        </div>
    `;

    for (const st of HUB.STAGES) {
      const mods = HUB.getModules(st.id);
      if (!mods.length) continue;
      html += `<div style="margin-top:6px;"><div class="composer-group-title">${esc(st.title)}</div><div style="display:flex;flex-direction:column;gap:10px;">`;
      for (const m of mods) {
        const s = getModuleStats(m);
        html += `
          <div class="dash-row">
            <div class="dash-row-top">
              <div>
                <strong>${esc(m.title)}</strong>
                <div class="hub-sub-note tabular">精熟 ${s.mastered} / ${s.total} 題（${s.pct}%） · 已看 ${s.seen} 題${s.wrong > 0 ? ` · <span style="color:var(--berry);font-weight:700;">錯題 ${s.wrong} 題</span>` : ' · 零錯題'}</div>
              </div>
              <div class="dash-row-actions">
                ${s.wrong > 0 ? `<button type="button" class="chip-btn wrong-chip active" data-dash-wrong="${esc(m.id)}" style="padding:6px 11px;font-size:12.5px;">清錯題 (${s.wrong})</button>` : ''}
                <button type="button" class="ghost-btn" data-dash-quiz="${esc(m.id)}" style="padding:6px 11px;font-size:12.5px;">練 10 題</button>
                <button type="button" class="ghost-btn" data-dash-read="${esc(m.id)}" style="padding:6px 11px;font-size:12.5px;">看重點</button>
              </div>
            </div>
            <div class="dash-mini-bar"><div class="dash-mini-fill" style="width:${s.pct}%;"></div></div>
          </div>`;
      }
      html += `</div></div>`;
    }

    if (state.history.length > 0) {
      html += `
        <div class="history-panel" style="margin-top:8px;">
          <div class="history-title"><span>最近測驗分數紀錄（近 ${state.history.length} 次）</span><span class="tabular">連續滿分：${state.perfectStreak} 次</span></div>
          <div class="history-bars">
            ${state.history.slice(-12).map(h => `
              <div class="h-bar">
                <div class="h-score tabular ${h.score === 100 ? 'pass' : 'fail'}">${h.score}</div>
                <div class="h-track"><div class="h-fill ${h.score === 100 ? 'pass' : 'fail'}" style="height:${Math.max(8, h.score)}%"></div></div>
                <div class="h-meta tabular">${esc(h.mode)}<br/>${esc(h.date)}</div>
              </div>`).join('')}
          </div>
        </div>`;
    }

    html += `</div>`;
    root.innerHTML = html;

    document.getElementById('dash-drill-all-wrong')?.addEventListener('click', () => {
      startCustomRound({ wrongOnly: true, size: 30 });
    });
    document.getElementById('dash-reset-progress')?.addEventListener('click', () => {
      if (!confirm('確定要清空所有作答與已讀紀錄嗎？（不會刪除自訂 YouTube 影片連結）')) return;
      state.seenIds.clear();
      state.masteredIds.clear();
      state.wrongIds.clear();
      state.readModuleIds.clear();
      state.perfectStreak = 0;
      state.history = [];
      saveProgress();
      updateHeader();
      renderWeakView();
    });
    root.querySelectorAll('[data-dash-wrong]').forEach(btn => {
      btn.addEventListener('click', () => startCustomRound({ wrongOnly: true, moduleIds: [btn.dataset.dashWrong], size: 20 }));
    });
    root.querySelectorAll('[data-dash-quiz]').forEach(btn => {
      btn.addEventListener('click', () => startCustomRound({ moduleIds: [btn.dataset.dashQuiz], size: 10, preset: 'custom' }));
    });
    root.querySelectorAll('[data-dash-read]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeModuleId = btn.dataset.dashRead;
        setView('learn');
      });
    });
  }

  // ==================== BOOTSTRAP ====================
  function bindGlobalEvents() {
    document.getElementById('tab-learn')?.addEventListener('click', () => { state.activeModuleId = null; setView('learn'); });
    document.getElementById('tab-quiz')?.addEventListener('click', () => setView('quiz'));
    document.getElementById('tab-ref')?.addEventListener('click', () => setView('ref'));
    document.getElementById('tab-weak')?.addEventListener('click', () => setView('weak'));

    document.getElementById('ref-tab-kb')?.addEventListener('click', () => { state.refTab = 'kb'; renderRefView(); });
    document.getElementById('ref-tab-mat')?.addEventListener('click', () => { state.refTab = 'mat'; renderRefView(); });

    document.getElementById('layout-focus')?.addEventListener('click', () => {
      state.layout = 'focus';
      document.getElementById('layout-focus')?.classList.add('active');
      document.getElementById('layout-list')?.classList.remove('active');
      renderQuiz();
    });
    document.getElementById('layout-list')?.addEventListener('click', () => {
      state.layout = 'list';
      document.getElementById('layout-list')?.classList.add('active');
      document.getElementById('layout-focus')?.classList.remove('active');
      renderQuiz();
    });

    document.getElementById('new-round-btn')?.addEventListener('click', () => {
      if (state.activePreset === 'wrong') startCustomRound({ wrongOnly: true, size: 20 });
      else startCustomRound({ moduleIds: [...state.selectedModuleIds], size: state.roundSize, preset: state.activePreset });
    });
    document.getElementById('submit-btn')?.addEventListener('click', submitQuiz);
    document.getElementById('next-round-btn')?.addEventListener('click', () => {
      startCustomRound({ moduleIds: [...state.selectedModuleIds], size: state.roundSize, preset: state.activePreset });
    });
    document.getElementById('retry-wrong-btn')?.addEventListener('click', () => {
      const wrongList = state.displayOrder.filter(it => state.answers[it.idKey] !== it.renderedAnswer);
      if (!wrongList.length) return;
      state.items = prepareRoundItems(wrongList);
      state.answers = {};
      state.submitted = false;
      state.cursor = 0;
      state.displayOrder = computeDisplayOrder();
      renderQuiz();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    document.getElementById('empty-back-btn')?.addEventListener('click', () => applyPreset('newbie_mix'));

    document.addEventListener('keydown', e => {
      if (state.view !== 'quiz' || state.submitted || state.layout !== 'focus' || !state.displayOrder.length) return;
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      const key = e.key.toLowerCase();
      const map = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
      if (key in map) {
        const item = state.displayOrder[state.cursor];
        if (!item) return;
        state.answers[item.idKey] = map[key];
        renderQuiz();
      } else if (key === 'enter') {
        submitQuiz();
      }
    });
  }

  function init() {
    loadProgress();
    // Default selected quiz modules = Newbie 5 core
    state.selectedModuleIds = new Set(HUB.getNewbieIds());
    if (!state.selectedModuleIds.size) {
      state.selectedModuleIds = new Set(HUB.getDefaultMixIds());
    }
    // Prepare an initial round silently so switching to Quiz is instant
    const initPicked = buildWeightedSelection([...state.selectedModuleIds], state.roundSize);
    state.items = prepareRoundItems(initPicked);
    state.displayOrder = computeDisplayOrder();

    bindGlobalEvents();
    updateHeader();
    setView('learn');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
