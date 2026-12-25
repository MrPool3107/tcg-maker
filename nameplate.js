/* Khung tên bậc thang. Nạp SAU app.js; ảnh PNG này dùng cho cả xem trước và PDF. */
const PL = { px: 600 / 2.54, w: 6, h: 1.1, top: 0.1, step: 0.3 };
/* Hướng thẻ lưu kèm trong subSide ("before-h") để không phải sửa app.js. */
const isWide = (card) => String(card.subSide || "").endsWith("-h");
const isAfter = (card) => String(card.subSide || "").startsWith("after");
const artSize = (card) => (isWide(card) ? { w: 9, h: 5.45 } : { w: 6, h: 8.3 });
/* Kích thước khung tên (cm); h gồm 0,1 cm chừa cho bóng đổ. */
const geo = (card) => (isWide(card)
  ? { h: 0.85, step: 0.2, main: [0.42, 0.28], status: [0.22, 0.15], sub: [0.18, 0.15] }
  : { h: 1.1, step: 0.3, main: [0.6, 0.3], status: [0.3, 0.17], sub: [0.25, 0.17] });
const PL_FONT = '800 100px "Montserrat", Arial, sans-serif';

function plateFit(ctx, parts, maxW) {
  let k = 1, sp = 0.02, sx = 1;
  const sizes = () => parts.map((p) => Math.max(p.min, p.cap * k));
  const width = () => sizes().reduce((sum, cap, i) => {
    ctx.font = PL_FONT.replace("100px", `${(cap / 0.7) * PL.px}px`);
    ctx.letterSpacing = `${sp * PL.px}px`;
    return sum + ctx.measureText(parts[i].text).width / PL.px;
  }, 0) + 0.15 * (parts.length - 1);
  if (width() > maxW) sp = 0;
  while (width() * sx > maxW && sx > 0.7) sx -= 0.02;
  while (width() * sx > maxW && sizes().some((c, i) => c > parts[i].min)) k -= 0.03;
  const overflow = width() * sx > maxW + 0.001;
  if (overflow) sx = maxW / width();
  return { caps: sizes(), sp, sx, width: width() * sx, overflow };
}

function plateText(ctx, parts, fit, x, base) {
  parts.forEach((p, i) => {
    ctx.save();
    ctx.font = PL_FONT.replace("100px", `${(fit.caps[i] / 0.7) * PL.px}px`);
    ctx.letterSpacing = `${fit.sp * PL.px}px`;
    ctx.translate(x * PL.px, base * PL.px);
    ctx.scale(fit.sx, 1);
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.025 * PL.px;
    ctx.strokeStyle = "#555";
    ctx.strokeText(p.text, 0, 0);
    ctx.fillStyle = "#f0f0f0";
    ctx.fillText(p.text, 0, 0);
    x += (ctx.measureText(p.text).width / PL.px + 0.15) * fit.sx;
    ctx.restore();
  });
}

function drawStrip(card) {
  const W = isWide(card) ? 9 : 6;
  const g = geo(card);
  const up = (v) => String(v || "").trim().toLocaleUpperCase("vi");
  const main = up(card.charName), status = up(card.formName), sub = up(card.subName);
  const after = !!sub && isAfter(card);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * PL.px);
  canvas.height = Math.round(g.h * PL.px);
  const ctx = canvas.getContext("2d");
  const P = PL.px, t = PL.top, low = t + g.step, bottom = g.h;
const S = isWide(card) ? 2.25 : 1.5;
const slantEnd = S + g.step;
  const mx = (x) => (after ? W - x : x) * P;

   ctx.beginPath();
  [[0, low], [S, low], [slantEnd, t], [W, t], [W, bottom], [0, bottom]]
    .forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](mx(x), y * P));
  ctx.closePath();
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 0.05 * P;
  ctx.shadowOffsetY = -0.05 * P;
  const fill = ctx.createLinearGradient(0, t * P, 0, bottom * P);
  fill.addColorStop(0, "#2e2e2e");
  fill.addColorStop(0.35, "#0b0b0b");
  fill.addColorStop(1, "#1c1c1c");
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();

  /* Viền sáng cạnh trên (theo đoạn xéo) và cạnh dưới, đậm nhạt dần. */
  const edge = (points, width, stops) => {
    const g = ctx.createLinearGradient(mx(0), 0, mx(W), 0);
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](mx(x), y * P));
    ctx.strokeStyle = g;
    ctx.lineWidth = width * P;
    ctx.stroke();
  };
  edge([[0, low + 0.018], [S, low + 0.018], [slantEnd, t + 0.018], [W, t + 0.018]], 0.036,
      [[0, "#777"], [0.3, "#e8e8e8"], [1, "#555"]]);
  edge([[0, bottom - 0.035], [W, bottom - 0.035]], 0.022,
    [[0, "#333"], [0.5, "#999"], [1, "#333"]]);

  let overflow = false;
  if (sub) {
    const parts = [{ text: sub, cap: g.sub[0], min: g.sub[1] }];
    const fit = plateFit(ctx, parts, S - 0.16);
    overflow = fit.overflow;
    const center =after ? W - S / 2 : S / 2;
    plateText(ctx, parts, fit, center - fit.width / 2, low + (bottom - low) / 2 + fit.caps[0] / 2);
  }
  const parts = [];
  /* Dấu chồng (Ầ, Ỗ…) cần thêm khoảng trên: thu chữ một chút và hạ đường chân. */
  const stacked = /[\u0300-\u036f]{2}/.test((main + status).normalize("NFD"));
  const fitCap = stacked ? 0.86 : 1;
  if (main) parts.push({ text: main, cap: g.main[0] * fitCap, min: g.main[1] });
  if (status) parts.push({ text: status, cap: g.status[0], min: g.status[1] });
  if (after) parts.reverse();
  if (parts.length) {
const left = after ? 0.1 : slantEnd + 0.05, right = after ? W - slantEnd - 0.05 : W - 0.1;    
const fit = plateFit(ctx, parts, right - left);
    overflow = overflow || fit.overflow;
    let x = (left + right - fit.width) / 2;
    if (!sub) x = Math.min(Math.max(W / 2 - fit.width / 2, left), right - fit.width);
    plateText(ctx, parts, fit, x, t + (bottom - t) / 2 + fit.caps[0] / 2 + (stacked ? 0.04 : 0));
  }
  return { canvas, overflow };
}

/* Thẻ ngang: ghép ảnh + khung tên (9 x 6 cm) rồi xoay 90° cho vừa ô 6 x 9 cm. */
function wideCard(card) {
  const k = 300 / 2.54;
  const out = document.createElement("canvas");
  out.width = Math.round(6 * k);
  out.height = Math.round(9 * k);
  const ctx = out.getContext("2d");
  ctx.translate(0, out.height);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 9 * k, 6 * k);
  const crop = cropFrom(card);
  const art = document.createElement("canvas");
  art.width = Math.round(9 * k);
  art.height = Math.round(5.45 * k);
  const actx = art.getContext("2d");
  actx.drawImage(card.img, crop.x, crop.y, crop.w, crop.h, 0, 0, art.width, art.height);
  if (state.exportColor === "bw") applyBwLutToContext(actx, art.width, art.height, state.bw);
  ctx.drawImage(art, 0, 0);
  ctx.lineWidth = 0.02 * k;
  ctx.strokeRect(0, 0, 9 * k, 6 * k);
  ctx.drawImage(drawStrip(card).canvas, 0, (6 - geo(card).h) * k, 9 * k, geo(card).h * k);
  return out.toDataURL("image/png");
}

function renderPlate(card) {
  const strip = drawStrip(card);
  return {
    overflow: strip.overflow,
    get url() { return strip.canvas.toDataURL("image/png"); },
    get png() { return (isWide(card) ? wideCard(card) : this.url).split(",")[1]; },
  };
}

baseCrop = (card) => {
  const ratio = artSize(card).w / artSize(card).h;
  return card.iw / card.ih > ratio
    ? { bw: card.ih * ratio, bh: card.ih }
    : { bw: card.iw, bh: card.iw / ratio };
};

cropFrom = (card) => {
  const { bw, bh } = baseCrop(card);
  const w = Math.min(bw / card.zoom, card.iw);
  const h = Math.min(bh / card.zoom, card.ih);
  const maxX = Math.max(0, card.iw - w);
  const maxY = Math.max(0, card.ih - h);
  return { x: maxX * (card.panX + 1) / 2, y: maxY * (card.panY + 1) / 2, w, h, maxX, maxY };
};

cardDpi = (card) => {
  const crop = cropFrom(card), size = artSize(card);
  return Math.round(Math.min(crop.w / (size.w / 2.54), crop.h / (size.h / 2.54)));
};

formatCardName = (card) => [isAfter(card) ? "" : card.subName, card.charName,
  card.formName, isAfter(card) ? card.subName : ""]
  .map((v) => String(v || "").trim()).filter(Boolean).join(" ");

fitAllNameLabels = () => {};

updateCardNameLabel = (card) => {
  const plate = renderPlate(card);
  document.querySelectorAll(`[data-name="${card.uid}"]`).forEach((label) => {
    const el = label.closest(".card");
    el.querySelector(".namebox").style.display = "none";
    const photo = el.querySelector(".photo");
    Object.assign(photo.style, { position: "absolute", left: "0", top: "0", width: "100%",
      height: `${(8.3 / 9) * 100}%`, overflow: "hidden" });
    let img = el.querySelector(".plate");
    if (!img) {
      img = document.createElement("img");
      img.className = "plate";
      img.draggable = false;
      img.style.cssText = `position:absolute;left:0;bottom:0;width:100%;height:${(PL.h / 9) * 100}%;pointer-events:none`;
      el.appendChild(img);
    }
    const wide = isWide(card);
    img.style.height = wide ? "100%" : `${(PL.h / 9) * 100}%`;
    img.src = wide ? wideCard(card) : plate.url;
  });
  if (selectedCard() && selectedCard().uid === card.uid) {
    const preview = document.getElementById("combined-name-preview");
    if (preview) preview.textContent = formatCardName(card) || "(trống)";
    const big = document.getElementById("plate-preview");
    if (big) big.style.backgroundImage = `url(${plate.url})`;
    const warn = document.getElementById("plate-warn");
    if (warn) warn.textContent = plate.overflow ? "Tên quá dài, chữ đang bị ép. Bạn nên viết tắt." : "";
  }
};

document.head.insertAdjacentHTML("beforeend", `<style>
  #stage { max-width:1760px; }
  .toolbar { align-items:center; }
  .toolbar #bw-panel-slot { flex:1; min-width:0; }
  .toolbar .bw-panel { margin:0; }
  .bw-panel:not(.open) .bw-sliders, .bw-panel:not(.open) .bw-hint { display:none; }
  .workspace { grid-template-columns:minmax(0,1fr) minmax(280px,360px) minmax(280px,340px); }
  .preview-col { position:sticky; top:14px; background:var(--panel); border:1px solid var(--border); border-radius:14px; padding:14px; }
  .preview-col .editor-frame { width:min(100%,290px); background:#fff; }
  .preview-col .editor-frame.wide { width:100%; }
  .plate-view { position:absolute; left:0; bottom:0; width:100%; pointer-events:none; z-index:5; }
  .plate-view #plate-preview { position:absolute; inset:0; background-size:100% 100%; }
  .pf { position:relative; width:100%; margin-top:6px; }
  .pf-bg { position:absolute; inset:0; background:#151515; }
  .pf-cell { position:absolute; display:flex; align-items:center; }
  .pf-cell span { display:none; }
  .pf input { width:100%; min-width:0; border:0; background:transparent; color:#f0f0f0; text-align:center; text-transform:uppercase;
    font:800 12px Montserrat, Arial, sans-serif; padding:2px; text-overflow:ellipsis; }
  .pf input::placeholder { color:#777; font-size:10px; }
  .pf:focus-within { display:flex; flex-direction:column; gap:6px; aspect-ratio:auto !important; }
  .pf:focus-within .pf-bg { display:none; }
  .pf:focus-within .pf-cell { position:static !important; width:auto !important; height:auto !important; flex-direction:column; align-items:stretch; }
  .pf:focus-within span { display:block; font-size:11px; color:var(--muted); }
  .pf:focus-within input { background:#151515; text-align:left; font-size:16px; padding:9px 10px; border-radius:8px; }
  .pf:focus-within input:focus { outline:2px solid var(--accent); }
  .export-left { flex-direction:row; align-items:flex-end; flex-wrap:wrap; gap:14px; }
  .export-left .file-names { flex:1; }
  .workspace .sheet-wrap { min-width:0; }
  @media (max-width:1180px) {
    #stage { padding-left:14px; padding-right:14px; }
    .workspace { gap:12px; grid-template-columns:minmax(220px,1fr) minmax(250px,1fr) minmax(230px,280px); }
  }
  @media (max-width:820px) {
    .workspace { grid-template-columns:1fr; }
    .preview-col, .workspace .editor { position:static; }
  }
</style>`);

/* Đưa thanh B&W lên cùng hàng với các tab, thanh trượt gom vào nút "Chỉnh". */
let bwOpen = false;
const baseBindBw = bindBwEvents;
bindBwEvents = () => {
  baseBindBw();
  const slot = document.getElementById("bw-panel-slot");
  const toolbar = stage.querySelector(".toolbar");
  if (toolbar && slot.parentElement !== toolbar) toolbar.appendChild(slot);
  if (!state.bw.enabled) return;
  const panel = slot.querySelector(".bw-panel");
  panel.classList.toggle("open", bwOpen);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-quiet btn-sm";
  btn.textContent = "Chỉnh ▾";
  btn.addEventListener("click", () => { bwOpen = panel.classList.toggle("open"); });
  slot.querySelector(".bw-presets").appendChild(btn);
};

const baseRenderEditor = renderEditor;
renderEditor = () => {
  baseRenderEditor();
  const card = selectedCard();
  if (!card) return;
  const editor = document.getElementById("editor");
  const q = (sel) => editor.querySelector(sel);
  q(".name-fields").remove();
  q(".name-preview-line").remove();
  const wide = isWide(card), after = isAfter(card);
  const W = wide ? 9 : 6, H = wide ? 6 : 9;

  /* Cột xem trước nằm giữa trang A4 và cột công cụ. */
  let col = document.querySelector(".preview-col");
  if (!col) {
    col = document.createElement("section");
    col.className = "preview-col";
    editor.before(col);
  }
  col.innerHTML = "";
  const frame = q(".editor-frame");
  col.append(q(".source-meta"), q(".editor-frame-wrap"));
  frame.classList.toggle("wide", wide);
  frame.style.aspectRatio = `${W} / ${H}`;
  frame.insertAdjacentHTML("beforeend",
    `<div class="plate-view" style="height:${(geo(card).h / H) * 100}%"><div id="plate-preview"></div></div>`);

  /* Khung nhập: cùng hình bậc thang, bấm vào thì tách thành 3 hàng. */
  const form = document.createElement("div");
  form.className = "pf";
  form.style.aspectRatio = `${W} / ${PL.h}`;
  form.innerHTML = '<div class="pf-bg"></div>';
  const low = ((PL.top + PL.step) / PL.h) * 100, top = (PL.top / PL.h) * 100;
  form.firstChild.style.clipPath = `polygon(${[[0, low], [1.5, low], [1.8, top], [W, top], [W, 100], [0, 100]]
    .map(([x, y]) => `${((after ? W - x : x) / W) * 100}% ${y}%`).join(",")})`;
  const cells = [["sub-name", "subName", "bổ nghĩa", 0, 1.5, 0.4, 0.7],
    ["char-name", "charName", "tên chính", 1.8, W - 3.2, 0.1, 1],
    ["form-name", "formName", "trạng thái", W - 1.4, 1.35, 0.1, 1]];
  if (after) cells.reverse();
  cells.forEach(([id, key, hint, x, w, y, h]) => {
    const cell = document.createElement("label");
    cell.className = "pf-cell";
    cell.innerHTML = `<span>${hint}</span><input type="text" maxlength="32" autocomplete="off">`;
    Object.assign(cell.style, { left: `${((after ? W - x - w : x) / W) * 100}%`, width: `${(w / W) * 100}%`,
      top: `${(y / PL.h) * 100}%`, height: `${(h / PL.h) * 100}%` });
    const input = cell.querySelector("input");
    input.id = id;
    input.placeholder = hint;
    input.value = card[key] || "";
    let saved = false;
    input.addEventListener("focus", () => { saved = false; });
    input.addEventListener("input", () => {
      if (!saved) { snapshot(); saved = true; }
      card[key] = input.value;
      updateCardNameLabel(card);
      scheduleSave();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); jumpToNextCard(true); }
      if (e.key === "Escape") input.blur();
    });
    form.appendChild(cell);
  });
  col.append(form);
  col.insertAdjacentHTML("beforeend", '<p id="plate-warn" class="hint" role="status"></p>');

  q(".editor-head").insertAdjacentHTML("afterend", `
    <p class="section-label">Hướng và khung</p>
    <div class="editor-actions">
      <button type="button" class="btn-quiet btn-sm ${wide ? "" : "active"}" data-orient="">▯ Dọc</button>
      <button type="button" class="btn-quiet btn-sm ${wide ? "active" : ""}" data-orient="-h">▭ Ngang</button>
      <button type="button" class="btn-quiet btn-sm" id="flip-side">⇄ Đảo chiều</button>
      <button type="button" class="btn-quiet btn-sm" id="apply-sub">Áp bổ nghĩa cho cả trang</button>
    </div>
    <p class="section-label">Ảnh</p>`);
  q(".zoom-row + .hint").textContent = "Kéo ảnh ở khung xem trước để căn. Cuộn chuột để phóng to, thu nhỏ.";

  const setSide = (side) => {
    snapshot();
    card.subSide = side;
    scheduleSave();
    render();
  };
  document.getElementById("flip-side").addEventListener("click",
    () => setSide((after ? "before" : "after") + (wide ? "-h" : "")));
  editor.querySelectorAll("[data-orient]").forEach((btn) => btn.addEventListener("click",
    () => setSide((after ? "after" : "before") + btn.dataset.orient)));
  document.getElementById("apply-sub").addEventListener("click", () => {
    snapshot();
    state.sheets[state.active].cards.forEach((c) => {
      c.subName = card.subName;
      c.subSide = (after ? "after" : "before") + (isWide(c) ? "-h" : "");
    });
    scheduleSave();
    render();
    notify("Đã áp bổ nghĩa cho cả trang.", "ok");
  });
  updateCardNameLabel(card);
};

/* Kéo / phóng ảnh trên thẻ ngang thì cập nhật lại xem trước trang. */
const baseLayoutAll = layoutAll;
let wideTimer = null;
layoutAll = () => {
  baseLayoutAll();
  const card = selectedCard();
  if (!card || !isWide(card)) return;
  clearTimeout(wideTimer);
  wideTimer = setTimeout(() => updateCardNameLabel(card), 120);
};

document.fonts.load(PL_FONT, "AĐẾỮ").then(() => {
  state.sheets[state.active]?.cards.forEach(updateCardNameLabel);
});

document.head.insertAdjacentHTML("beforeend", `<style>
  #plate-input { display: grid; height: 56px; background: #111; }
  #plate-input input { box-sizing: border-box; width: 100%; min-width: 0; height: 100%; margin: 0;
    padding: 0 6px; border: 0; border-radius: 0; background: transparent; color: #fff;
    font: 800 13px Montserrat, Arial, sans-serif; text-transform: uppercase; text-align: center; }
  #plate-input #sub-name { height: 70%; align-self: end; font-size: 11px; }
  #plate-input #form-name { border-left: 1px dashed #777; font-size: 11px; }
  #plate-input input:focus { outline: 2px solid #d0104c; outline-offset: -3px; }
</style>`);

/* Thanh B&W: cập nhật cả xem trước thẻ ngang. */
const baseRefreshBw = refreshBwPreviews;
refreshBwPreviews = () => {
  baseRefreshBw();
  state.sheets[state.active]?.cards.filter(isWide).forEach(updateCardNameLabel);
};

/* ---------- xuất PDF ngay trong trình duyệt (không cần Python) ---------- */
const pdfLib = document.createElement("script");
pdfLib.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
document.head.appendChild(pdfLib);

function buildPdf(pages) {
  const pdf = new window.jspdf.jsPDF({ unit: "cm", format: "a4", compress: true });
  pages.forEach((cards, page) => {
    if (page) pdf.addPage();
    cards.forEach((card, i) => {
      const x = MARGIN_X_CM + (i % COLS) * CARD_W_CM;
      const y = MARGIN_Y_CM + Math.floor(i / COLS) * CARD_H_CM;
      const plate = renderPlate(card);
      pdf.setDrawColor(20).setLineWidth(0.02);
      if (isWide(card)) {
        pdf.addImage(plate.png, "PNG", x, y, CARD_W_CM, CARD_H_CM, undefined, "FAST");
        return;
      }
      pdf.addImage(renderCardBitmap(card), "JPEG", x, y, CARD_W_CM, 8.3);
      pdf.rect(x, y, CARD_W_CM, CARD_H_CM);
      pdf.addImage(plate.png, "PNG", x, y + CARD_H_CM - PL.h, CARD_W_CM, PL.h, undefined, "FAST");
    });
    /* dấu cắt ngoài lề */
    pdf.setDrawColor(40).setLineWidth(0.016);
    for (let c = 0; c <= COLS; c += 1) {
      const x = MARGIN_X_CM + c * CARD_W_CM;
      pdf.line(x, MARGIN_Y_CM - 0.85, x, MARGIN_Y_CM - 0.2);
      pdf.line(x, MARGIN_Y_CM + GRID_H_CM + 0.2, x, MARGIN_Y_CM + GRID_H_CM + 0.85);
    }
    for (let row = 0; row <= ROWS; row += 1) {
      const y = MARGIN_Y_CM + row * CARD_H_CM;
      pdf.line(MARGIN_X_CM - 0.85, y, MARGIN_X_CM - 0.2, y);
      pdf.line(MARGIN_X_CM + GRID_W_CM + 0.2, y, MARGIN_X_CM + GRID_W_CM + 0.85, y);
    }
  });
  return pdf;
}

exportPdfs = async () => {
  if (!namesReady().ok || state.exporting) return;
  if (!window.jspdf) {
    notify("Chưa tải được thư viện PDF. Kiểm tra mạng rồi tải lại trang.", "error");
    return;
  }
  state.exporting = true;
  refreshExportState();
  try {
    await document.fonts.load(PL_FONT, "AĐẾỮ");
    const jobs = state.exportMode === "merged"
      ? [{ name: state.mergedFilename, pages: state.sheets.map((sh) => sh.cards) }]
      : state.sheets.map((sh) => ({ name: sh.filename, pages: [sh.cards] }));
    jobs.forEach((job) => buildPdf(job.pages)
      .save(`${job.name.trim().replace(/\.pdf$/i, "").replace(/[<>:"/\\|?*]/g, "-")}.pdf`));
    notify(`Đã xuất ${jobs.length} file PDF.`, "ok");
  } catch (err) {
    notify("Không tạo được PDF.", "error", 5000);
  } finally {
    state.exporting = false;
    refreshExportState();
  }
};

/* ---------- điện thoại: khóa ảnh, chuyển thẻ, xoay ảnh ---------- */
const isTouch = window.matchMedia("(pointer: coarse)").matches;
let unlockedUid = null;

document.head.insertAdjacentHTML("beforeend", `<style>
  .card-nav { display:none; }
  .editor-frame.locked { touch-action:auto; cursor:default; }
  @media (max-width:920px), (pointer:coarse) {
    .export-bar { position:static; }
    #stage { padding-bottom:16px; }
    body { padding-bottom:84px; }
    .card-nav:not([hidden]) { display:flex; position:fixed; left:0; right:0; bottom:0; z-index:50; gap:8px; align-items:center;
      padding:10px 12px calc(10px + env(safe-area-inset-bottom, 0px)); background:var(--panel); border-top:1px solid var(--border-strong); }
    .card-nav button { flex:1; min-height:44px; }
    .card-nav span { min-width:62px; text-align:center; font-size:13px; }
    .toast-root { bottom:90px; }
  }
  @media (max-width:920px) { .workspace .preview-col { order:-1; } }
</style>`);
document.querySelector('meta[name="viewport"]').content = "width=device-width, initial-scale=1, viewport-fit=cover";

const nav = document.createElement("nav");
nav.className = "card-nav";
nav.hidden = true;
nav.innerHTML = '<button type="button" class="btn-quiet" data-step="-1">‹ Trước</button><span></span><button type="button" class="btn" data-step="1">Sau ›</button>';
document.body.appendChild(nav);

function stepCard(delta) {
  const all = state.sheets.flatMap((sh, s) => sh.cards.map((_, i) => [s, i]));
  const now = all.findIndex(([s, i]) => s === state.active && i === state.selected);
  const next = all[now + delta];
  if (!next) return;
  document.activeElement?.blur();
  [state.active, state.selected] = next;
  render();
  document.querySelector(".preview-col")?.scrollIntoView({ block: "start" });
}
nav.querySelectorAll("[data-step]").forEach((btn) => btn.addEventListener("click", () => stepCard(Number(btn.dataset.step))));

/* Xoay tạo thẻ mới với ảnh đã xoay, nên Hoàn tác được và được lưu vào bản nháp. */
let rotating = false;
async function rotateImage() {
  const old = selectedCard();
  if (!old || rotating) return;
  rotating = true;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = old.ih;
    canvas.height = old.iw;
    const ctx = canvas.getContext("2d");
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(old.img, 0, 0);
    const type = old.blob.type === "image/jpeg" ? "image/jpeg" : "image/png";
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.95));
    const fresh = blob && await createCardFromBlob(blob, old.fileName,
      { charName: old.charName, formName: old.formName, subName: old.subName, subSide: old.subSide });
    if (!fresh) {
      notify("Không xoay được ảnh này.", "error");
      return;
    }
    snapshot();
    state.cards.push(fresh);
    state.sheets[state.active].cards[state.selected] = fresh;
    render();
    scheduleSave();
  } finally {
    rotating = false;
  }
}

const editorBeforeMobile = renderEditor;
renderEditor = () => {
  editorBeforeMobile();
  const card = selectedCard();
  if (!card) return;
  const all = state.sheets.flatMap((sh) => sh.cards);
  nav.hidden = false;
  nav.querySelector("span").textContent = `${all.indexOf(card) + 1}/${all.length}`;

  const frame = document.querySelector(".editor-frame");
  const wrap = frame.parentElement;
  const tools = document.createElement("div");
  tools.className = "editor-actions";
  tools.style.cssText = "justify-content:center;margin-bottom:8px";
  tools.innerHTML = '<button type="button" class="btn-quiet btn-sm" id="rotate-img">↻ Xoay ảnh</button>';
  wrap.after(tools);
  tools.querySelector("#rotate-img").addEventListener("click", rotateImage);
  if (!isTouch) return;

  /* Trên màn cảm ứng ảnh khóa sẵn, vuốt qua chỉ cuộn trang. */
  const lock = document.createElement("button");
  lock.type = "button";
  tools.prepend(lock);
  const apply = () => {
    const locked = unlockedUid !== card.uid;
    frame.classList.toggle("locked", locked);
    lock.className = `btn-quiet btn-sm ${locked ? "" : "active"}`;
    lock.textContent = locked ? "🔒 Chỉnh ảnh" : "✓ Xong, khóa ảnh";
    const zoom = document.getElementById("zoom");
    if (zoom) zoom.disabled = locked;
  };
  lock.addEventListener("click", () => {
    unlockedUid = unlockedUid === card.uid ? null : card.uid;
    apply();
  });
  wrap.addEventListener("pointerdown", (e) => {
    if (unlockedUid !== card.uid) e.stopPropagation();
  }, true);
  apply();
};

const baseShowHero = showHero;
showHero = () => {
  nav.hidden = true;
  baseShowHero();
};

/* ---------- tổng quan tất cả trang + lọc dọc / ngang ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
  .ov { position:fixed; inset:0; z-index:80; overflow:auto; background:var(--panel, #f7f4ee); padding:16px 16px 40px; }
  .ov-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; max-width:1200px; margin:0 auto 14px; }
  .ov-bar .ov-close { margin-left:auto; }
  .ov-pages { display:grid; gap:18px; max-width:1200px; margin:0 auto; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); }
  .ov-pages h3 { margin:0 0 6px; font-size:13px; }
  .ov-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:3px; }
  .ov-cell { position:relative; aspect-ratio:2/3; padding:0; border:1px dashed var(--border-strong); background:var(--panel); overflow:hidden; }
  button.ov-cell { border-style:solid; cursor:pointer; }
  .ov-cell.current { outline:3px solid var(--accent); outline-offset:-3px; }
  .ov-cell.dim { opacity:.18; }
  .ov-cell img { width:100%; height:100%; object-fit:cover; display:block; }
  .ov-cell b { position:absolute; top:2px; right:2px; padding:0 4px; font-size:12px; background:#111; color:#fff; border-radius:3px; }
  .ov-cell small { position:absolute; left:0; right:0; bottom:0; padding:2px; font-size:10px; background:#111; color:#fff;
    white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
</style>`);

let ovFilter = "all";
function openOverview() {
  document.querySelector(".ov")?.remove();
  const cards = state.sheets.flatMap((sh) => sh.cards);
  const wideCount = cards.filter(isWide).length;
  const chip = (key, label) => `<button type="button" class="btn-quiet btn-sm ${ovFilter === key ? "active" : ""}" data-filter="${key}">${label}</button>`;
  const ov = document.createElement("div");
  ov.className = "ov";
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-label", "Tổng quan các trang");
  ov.innerHTML = `
    <div class="ov-bar">
      ${chip("all", `Tất cả ${cards.length}`)}${chip("tall", `▯ Dọc ${cards.length - wideCount}`)}${chip("wide", `▭ Ngang ${wideCount}`)}
      <button type="button" class="btn-quiet btn-sm ov-close">Đóng ✕</button>
    </div>
    <div class="ov-pages">${state.sheets.map((sheet, s) => `
      <section>
        <h3>Trang ${s + 1} · ${sheet.cards.length}/9${sheet.filename.trim() ? ` · ${esc(sheet.filename.trim())}` : ""}</h3>
        <div class="ov-grid">${Array.from({ length: 9 }, (_, i) => {
          const card = sheet.cards[i];
          if (!card) return '<div class="ov-cell"></div>';
          const dim = ovFilter !== "all" && isWide(card) !== (ovFilter === "wide");
          const current = s === state.active && i === state.selected;
          const name = formatCardName(card);
          return `<button type="button" class="ov-cell ${dim ? "dim" : ""} ${current ? "current" : ""}" data-go="${s},${i}"
            aria-label="Trang ${s + 1}, thẻ ${i + 1}"><img alt="" loading="lazy" src="${cardDisplayUrl(card)}"><b>${isWide(card) ? "▭" : "▯"}</b>${name ? `<small>${esc(name)}</small>` : ""}</button>`;
        }).join("")}</div>
      </section>`).join("")}
    </div>`;
  ov.querySelector(".ov-close").addEventListener("click", () => ov.remove());
  ov.querySelectorAll("[data-filter]").forEach((btn) => btn.addEventListener("click", () => {
    ovFilter = btn.dataset.filter;
    const top = ov.scrollTop;
    openOverview();
    document.querySelector(".ov").scrollTop = top;
  }));
  ov.querySelectorAll("[data-go]").forEach((btn) => btn.addEventListener("click", () => {
    [state.active, state.selected] = btn.dataset.go.split(",").map(Number);
    ov.remove();
    render();
    document.querySelector(".preview-col")?.scrollIntoView({ block: "nearest" });
  }));
  document.body.appendChild(ov);
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelector(".ov")?.remove(); });

const editorBeforeOverview = renderEditor;
renderEditor = () => {
  editorBeforeOverview();
  const tabs = stage.querySelector(".tabs");
  if (!tabs || tabs.querySelector(".ov-open")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "tab ov-open";
  btn.textContent = "▦ Tất cả trang";
  btn.addEventListener("click", openOverview);
  tabs.prepend(btn);
};
