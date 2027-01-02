(function () {
  const existing = window.ML_HUB || {};
  const modules = Array.isArray(existing.modules) ? existing.modules : [];
  const reference = existing.reference || { kbHtml: '', matHtml: '' };

  const STAGES = [
    {
      id: 'newbie',
      title: '階段一｜新人 7 天必讀核心',
      badge: '新人必讀',
      desc: '先把五大核心基底打通（材質概念、MCM、北歐、沙發、拳頭商品），不死背零碎規格，先懂原理與場景。',
      accent: 'olive'
    },
    {
      id: 'monthly',
      title: '階段二｜每月新品 × 當期檔期',
      badge: '月度考核',
      desc: '每個月持續掛載的新品培訓與當期活動規則，既有 11 月新品 × 12 月檔期完整保留在這裡。',
      accent: 'walnut'
    },
    {
      id: 'taoyuan',
      title: '門市限定｜桃園店專屬（預設不混入全門市考試）',
      badge: '桃園限定',
      desc: '桃園店專屬寄賣、限定新品與門市限定活動獨立歸檔，其他門市刷題時不會考到；需要時可手動勾選。',
      accent: 'slate'
    }
  ];

  const NEWBIE_PLAN = [
    { day: 'Day 1', moduleId: 'core-01-materials', focus: '四大風格＋木材／石材陶板／布皮／五金底層語言' },
    { day: 'Day 2', moduleId: 'core-02-mcm', focus: 'MCM 辨識 DNA、四大主力系列與客訴預防針' },
    { day: 'Day 3', moduleId: 'core-03-nordic', focus: '北歐現代 vs 侘寂、白橡／櫻桃木、餐桌寬度與收納' },
    { day: 'Day 4–5', moduleId: 'core-04-sofa', focus: '沙發五層結構、貓抓布／真皮／電動款與試坐帶看' },
    { day: 'Day 6', moduleId: 'core-05-hero', focus: '床墊記憶棉、枕頭克重、格蕾聯名與全空間拳頭爆款' },
    { day: 'Day 7', moduleId: '__NEWBIE_EXAM__', focus: '五大核心隨機混考驗收（目標 100 分通關！）' }
  ];

  window.ML_HUB = {
    version: '2.0.0',
    modules,
    reference,
    STAGES,
    NEWBIE_PLAN,
    registerModule(mod) {
      const idx = this.modules.findIndex(m => m.id === mod.id);
      if (idx >= 0) this.modules[idx] = mod;
      else this.modules.push(mod);
    },
    getModules(stageId) {
      const list = stageId ? this.modules.filter(m => m.stage === stageId) : this.modules.slice();
      return list.sort((a, b) => (a.order || 99) - (b.order || 99));
    },
    getModule(id) {
      return this.modules.find(m => m.id === id) || null;
    },
    getAllQuestions(opts) {
      const o = opts || {};
      const allowedIds = o.moduleIds ? new Set(o.moduleIds) : null;
      const out = [];
      for (const m of this.modules) {
        if (allowedIds && !allowedIds.has(m.id)) continue;
        if (!allowedIds && o.excludeTaoyuan && m.storeScope === 'taoyuan') continue;
        for (const q of (m.questions || [])) {
          out.push(Object.assign({}, q, {
            moduleId: m.id,
            moduleTitle: m.shortTitle || m.title,
            moduleBadge: m.badge,
            storeScope: m.storeScope || 'all'
          }));
        }
      }
      return out;
    },
    getDefaultMixIds() {
      return this.modules.filter(m => m.defaultInMix !== false).map(m => m.id);
    },
    getNewbieIds() {
      return this.getModules('newbie').map(m => m.id);
    }
  };
})();
