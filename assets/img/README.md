# 網站教學圖片存放區（`assets/img/`）

學員在知識卡片上看到的實際圖片（商品實拍、結構剖面圖、材質紋理對照、五金／排骨架示意圖）統一放這裡，建議依模組分資料夾：

```text
assets/img/
├── core-01-materials/   # 例：wood-grain.webp、sintered-stone.jpg、bed-slat-leg.jpg
├── core-02-mcm/         # 例：mcm-leg-brass.jpg、audrey-hinge-80.jpg
├── core-03-nordic/
├── core-04-sofa/        # 例：sofa-5-layers.jpg、zero-wall-demo.jpg
├── core-05-hero/
└── taoyuan-marais/
```

## 圖片壓縮與安全鐵律
1. **輕量載入**：寬度壓在 `900～1200 px` 以內，優先轉 `.webp` 或壓縮 `.jpg`（單張建議 `<= 180 KB`），確保手機行動網路秒開。
2. **去敏防呆**：截圖或從簡報抽圖時，**不可包含**內部折扣碼、成本價、門市內部營收數字、客人個資或外部老師姓名／浮水印。
3. **卡片掛載寫法**：在 `data/modules/<module>.js` 的任一張 `cards[]` 裡加上：
   ```js
   images: [
     { src: 'assets/img/core-04-sofa/sofa-5-layers.webp', caption: '沙發五層內部結構剖面示意' }
   ]
   ```
   網站會自動渲染圓角縮圖、圖說與點擊放大燈箱（Lightbox）。
