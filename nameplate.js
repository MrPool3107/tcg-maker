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
      const at = card.slot ?? i;
      const x = MARGIN_X_CM + (at % COLS) * CARD_W_CM;
      const y = MARGIN_Y_CM + Math.floor(at / COLS) * CARD_H_CM;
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
      ? [{ name: state.mergedFilename, pages: printable().map((sh) => sh.cards) }]
      : printable().map((sh) => ({ name: sh.filename, pages: [sh.cards] }));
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
      { charName: old.charName, formName: old.formName, subName: old.subName, subSide: old.subSide, slot: old.slot });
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

/* ========== ô độc lập, khóa trang, nhóm, Tổng trang / Tổng nhóm ========== */
const bySlot = (a, b) => a.slot - b.slot;
const cardAt = (sheet, slot) => sheet.cards.find((c) => c.slot === slot);
const newPage = () => ({ filename: "", isNew: true, locked: false, print: true, group: null, cards: [] });
const printable = () => state.sheets.filter((s) => s.locked && s.cards.length);

/* Dự án cũ chưa có vị trí ô: gán lần lượt theo thứ tự. */
function normalizeAll() {
  state.sheets.forEach((sheet) => {
    const used = new Set();
    const rest = sheet.cards.filter((c) => {
      const ok = Number.isInteger(c.slot) && c.slot >= 0 && c.slot < PER_FILE && !used.has(c.slot);
      if (ok) used.add(c.slot);
      return !ok;
    });
    rest.forEach((c) => {
      let slot = 0;
      while (used.has(slot)) slot += 1;
      c.slot = slot;
      used.add(slot);
    });
    sheet.cards.sort(bySlot);
  });
}

/* Trang mở khóa kế tiếp trong cùng nhóm; hết thì tạo trang mới cuối nhóm. */
function nextPage(sheet) {
  let i = state.sheets.indexOf(sheet) + 1;
  while (i < state.sheets.length && state.sheets[i].group == null) {
    if (!state.sheets[i].locked) return state.sheets[i];
    i += 1;
  }
  const page = newPage();
  state.sheets.splice(i, 0, page);
  return page;
}

/* Đặt thẻ vào ô; ô đã có thẻ thì đẩy về ô trống gần nhất, trang đầy thì tràn sang trang sau. */
function place(card, sheet, slot) {
  if (slot >= PER_FILE || sheet.locked) return place(card, nextPage(sheet), 0);
  let spill = null;
  if (cardAt(sheet, slot)) {
    const free = Array.from({ length: PER_FILE }, (_, i) => i).filter((i) => !cardAt(sheet, i))
      .sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot) || b - a);
    let target = free[0];
    if (target === undefined) {
      spill = cardAt(sheet, PER_FILE - 1);
      sheet.cards.splice(sheet.cards.indexOf(spill), 1);
      target = PER_FILE - 1;
    }
    if (target > slot) for (let i = target - 1; i >= slot; i -= 1) cardAt(sheet, i).slot = i + 1;
    else for (let i = target + 1; i <= slot; i += 1) cardAt(sheet, i).slot = i - 1;
  }
  card.slot = slot;
  sheet.cards.push(card);
  sheet.cards.sort(bySlot);
  if (spill) place(spill, nextPage(sheet), 0);
  return sheet;
}

function select(card) {
  const pos = card && locate(card.uid);
  if (pos) { state.active = pos.sheet; state.selected = pos.index; }
}
function commit(card) {
  select(card);
  render();
  scheduleSave();
}

function addCards(cards, sheet, slot) {
  snapshot();
  state.cards.push(...cards);
  let page = sheet;
  let at = slot;
  cards.forEach((card) => {
    place(card, page, at);
    page = state.sheets[locate(card.uid).sheet];
    at = card.slot + 1;
  });
  commit(cards[0]);
  notify(`Đã thêm ${cards.length} ảnh.`, "ok");
}

async function loadInto(files, sheet, slot) {
  const cards = await readCards(files);
  if (!cards.length) { notify("Không đọc được ảnh nào.", "error"); return; }
  addCards(cards, sheet, slot);
}

const baseLoad = loadFiles;
loadFiles = async (files, mode = "replace") => {
  if (mode === "replace" || !totalCards()) return baseLoad(files, "replace");
  let sheet = state.sheets[state.active];
  let slot = selectedCard() ? selectedCard().slot + 1 : 0;
  if (mode === "append") {
    sheet = state.sheets[state.sheets.length - 1];
    slot = sheet.cards.length ? Math.max(...sheet.cards.map((c) => c.slot)) + 1 : 0;
  }
  return loadInto(files, sheet, slot);
};

duplicateSelected = async () => {
  const old = selectedCard();
  if (!old || state.sheets[state.active].locked) return;
  const sheet = state.sheets[state.active];
  const copy = await createCardFromBlob(old.blob, old.fileName, { ...old, slot: null });
  if (!copy) { notify("Không nhân bản được thẻ này.", "error"); return; }
  addCards([copy], sheet, old.slot + 1);
};

deleteSelected = async () => {
  const card = selectedCard();
  if (!card || state.sheets[state.active].locked) return;
  const ok = await confirmDialog({ title: "Xóa thẻ?", message: "Ô này sẽ để trống. Có thể Hoàn tác.", confirmText: "Xóa thẻ", danger: true });
  if (!ok) return;
  snapshot();
  const sheet = state.sheets[state.active];
  sheet.cards.splice(sheet.cards.indexOf(card), 1);
  state.selected = 0;
  if (!totalCards()) { showHero(); scheduleSave(); return; }
  commit(sheet.cards[0]);
};

function moveTo(uid, sheet, slot) {
  const from = locate(uid);
  if (!from || sheet.locked || state.sheets[from.sheet].locked) return;
  const source = state.sheets[from.sheet];
  const card = source.cards[from.index];
  if (source === sheet && card.slot === slot) return;
  snapshot();
  source.cards.splice(from.index, 1);
  place(card, sheet, slot);
  commit(card);
}

moveSelected = (delta) => {
  const sheet = state.sheets[state.active], card = selectedCard();
  const slot = card && card.slot + delta;
  if (!card || sheet.locked || slot < 0 || slot >= PER_FILE) return;
  snapshot();
  const other = cardAt(sheet, slot);
  if (other) other.slot = card.slot;
  card.slot = slot;
  sheet.cards.sort(bySlot);
  commit(card);
};
reorderCard = (from, to) => {
  const sheet = state.sheets[state.active];
  if (sheet.cards[from] && sheet.cards[to]) moveTo(sheet.cards[from].uid, sheet, sheet.cards[to].slot);
};
moveCardToSheet = (from, index) => {
  const card = state.sheets[state.active].cards[from], target = state.sheets[index];
  if (!card || !target) return;
  if (target.locked) { notify(`Trang ${index + 1} đang khóa.`, "error"); renderEditor(); return; }
  let slot = 0;
  while (cardAt(target, slot)) slot += 1;
  moveTo(card.uid, target, Math.min(slot, PER_FILE - 1));
};

/* Chỉ in trang đã khóa và được đánh dấu In. */
namesReady = () => {
  const pages = printable();
  if (!pages.length) return { ok: false, reason: "Tích Chọn in ít nhất một trang để xuất." };
  if (state.exportMode === "merged") {
    return state.mergedFilename.trim()
      ? { ok: true, reason: `Sẽ in ${pages.length}/${state.sheets.length} trang vào 1 file.` }
      : { ok: false, reason: "Đặt tên cho file PDF gộp trước khi xuất." };
  }
  const names = pages.map((s) => s.filename.trim().toLowerCase());
  if (names.some((n) => !n)) return { ok: false, reason: "Đặt tên cho từng trang sẽ in." };
  if (new Set(names).size !== names.length) return { ok: false, reason: "Mỗi file cần một tên khác nhau." };
  return { ok: true, reason: `Sẵn sàng xuất ${pages.length} file PDF.` };
};

document.head.insertAdjacentHTML("beforeend", `<style>
  .ov { position:fixed; inset:0; z-index:80; overflow:auto; background:var(--panel, #f7f4ee); padding:16px 16px 40px; }
  .ov-bar, .ov-body { max-width:1200px; margin:0 auto; }
  .ov-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:14px; }
  .gr-head { display:flex; gap:8px; align-items:center; margin:18px 0 10px; padding-top:10px; border-top:3px solid var(--border-strong); }
  .gr-head input { flex:1; min-width:0; max-width:320px; font-weight:700; }
  .sp-pages { display:grid; gap:18px; grid-template-columns:repeat(auto-fill,minmax(290px,1fr)); align-items:start; }
  .sp-page { border:2px solid var(--border-strong); border-radius:12px; padding:10px; }
  .sp-head { display:flex; flex-wrap:wrap; gap:6px; justify-content:space-between; align-items:center; margin-bottom:8px; font-size:13px; font-weight:700; }
  .sp-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:14px; }
  .sp-page.locked .sp-grid { gap:0; }
  .sp-cell { position:relative; aspect-ratio:2/3; padding:0; border:1px solid var(--border-strong); background:var(--panel); overflow:hidden; cursor:pointer; }
  .sp-cell.empty { border-style:dashed; font-size:24px; color:var(--muted); }
  .sp-cell img { display:block; width:100%; height:100%; object-fit:contain; pointer-events:none; }
  .sp-page.locked .sp-cell { cursor:default; }
  .sp-page.locked .sp-cell.wide img { position:absolute; left:50%; top:50%; width:150%; height:auto; max-width:none; transform:translate(-50%,-50%) rotate(-90deg); }
  .sp-cell:not(:disabled):hover { box-shadow:0 0 0 2px var(--accent); }
  .sp-cell.over { outline:3px dashed var(--accent); background:rgba(154,52,24,.12); }
  .sp-cell.picked { outline:3px solid var(--accent); }
  .sp-cell.dim { opacity:.18; }
  .sp-cell i { position:absolute; top:2px; left:2px; font-style:normal; font-size:11px; padding:0 4px; background:#111; color:#fff; border-radius:3px; }
  .sp-actions { position:sticky; bottom:0; display:flex; flex-wrap:wrap; gap:8px; justify-content:center; align-items:center;
    padding:10px; margin:14px auto 0; max-width:1200px; background:var(--panel); border:1px solid var(--border-strong); border-radius:12px; }
  .gr-row { display:flex; justify-content:space-between; width:100%; margin-bottom:8px; padding:14px; text-align:left;
    border:1px solid var(--border-strong); border-radius:12px; background:var(--panel); cursor:pointer; }
  .add-box { display:flex; flex-direction:column; gap:10px; }
  .add-box textarea { width:100%; box-sizing:border-box; }
</style>`);

let currentView = "page", picking = false, movingUid = null, dragUid = null, ovFilter = "all";
const picked = new Set();
const thumbs = new Map();

function thumb(card) {
  const bw = state.bw.enabled ? currentBwSignature() : "";
  const key = [card.uid, card.zoom, card.panX, card.panY, card.charName, card.formName, card.subName, card.subSide, bw].join("§");
  if (thumbs.has(key)) return thumbs.get(key);
  const k = 40, size = artSize(card), H = isWide(card) ? 6 : 9;
  const canvas = document.createElement("canvas");
  canvas.width = size.w * k;
  canvas.height = H * k;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const crop = cropFrom(card);
  ctx.drawImage(card.img, crop.x, crop.y, crop.w, crop.h, 0, 0, size.w * k, size.h * k);
  if (bw) applyBwLutToContext(ctx, canvas.width, Math.round(size.h * k), state.bw);
  ctx.drawImage(drawStrip(card).canvas, 0, (H - geo(card).h) * k, size.w * k, geo(card).h * k);
  const url = canvas.toDataURL("image/jpeg", 0.85);
  thumbs.set(key, url);
  return url;
}

const viewButtons = () => [["all", "⊞ Tổng trang"], ["groups", "☰ Tổng nhóm"], ["page", "▣ Chỉnh thẻ"]]
  .map(([key, label]) => `<button type="button" class="tab ${currentView === key ? "active" : ""}" data-view="${key}">${label}</button>`).join("");
const bindViews = (root) => root.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));
function showView(view) {
  currentView = view;
  if (view === "page") { document.querySelector(".ov")?.remove(); render(); }
  else openBoard();
}

function groups() {
  const list = [];
  state.sheets.forEach((sheet, s) => {
    if (!list.length || sheet.group != null) list.push({ name: sheet.group, first: s, pages: [] });
    list[list.length - 1].pages.push([sheet, s]);
  });
  return list;
}

function change(fn) {
  snapshot();
  fn();
  normalizeAll();
  state.active = clamp(state.active, 0, state.sheets.length - 1);
  state.selected = 0;
  render();
  scheduleSave();
}

function pageHtml(sheet, s) {
  const locked = !!sheet.locked;
  const cells = Array.from({ length: PER_FILE }, (_, slot) => {
    const card = cardAt(sheet, slot);
    if (!card) return `<button type="button" class="sp-cell empty" data-cell="${s},${slot}" ${locked ? "disabled" : ""} aria-label="Thêm ảnh vào ô ${slot + 1}">${locked ? "" : "＋"}</button>`;
    const on = !locked && picked.has(card.uid);
    const dim = !locked && ovFilter !== "all" && isWide(card) !== (ovFilter === "wide");
    return `<button type="button" class="sp-cell ${isWide(card) ? "wide" : ""} ${on ? "picked" : ""} ${dim ? "dim" : ""}" data-cell="${s},${slot}"
      draggable="${!locked}" aria-label="Trang ${s + 1}, ô ${slot + 1}" aria-pressed="${on}"><img alt="" src="${thumb(card)}">${locked ? "" : `<i>${picking ? (on ? "☑ " : "☐ ") : ""}${slot + 1}</i>`}</button>`;
  }).join("");
  return `<section class="sp-page ${locked ? "locked" : ""}">
    <div class="sp-head"><span>Trang ${s + 1} · ${sheet.cards.length}/9</span>
      ${!sheet.cards.length && state.sheets.length > 1 ? `<button type="button" class="btn-quiet btn-sm" data-drop-page="${s}">✕ Bỏ trang</button>` : ""}
      ${groupSelect(s)}
      <label class="print-tick"><input type="checkbox" data-lock="${s}" ${locked ? "checked" : ""} ${locked || sheet.cards.length ? "" : "disabled"}> ${locked ? "🔒 Sẽ in" : "Chọn in"}</label></div>
    <div class="sp-grid">${cells}</div></section>`;
}

/* Chọn nhóm đích cho một trang (chỉ hiện khi có từ 2 nhóm). */
function groupSelect(s) {
  const list = groups();
  if (list.length < 2) return "";
  return `<select data-move-page="${s}" aria-label="Chuyển trang ${s + 1} sang nhóm"><option value="">Chuyển nhóm…</option>${list
    .map((g) => (g.pages.some(([, i]) => i === s) ? "" : `<option value="${g.first}">${esc(g.name?.trim() || "Chưa đặt tên nhóm")}</option>`)).join("")}</select>`;
}

function movePageToGroup(index, first) {
  const page = state.sheets[index], head = state.sheets[first];
  state.sheets.splice(index, 1);
  const next = state.sheets[index];
  if (page.group != null && next && next.group == null) next.group = page.group;
  /* Đặt vào cuối nhóm đích. */
  let at = head === page ? index : state.sheets.indexOf(head) + 1;
  while (at < state.sheets.length && state.sheets[at].group == null) at += 1;
  page.group = null;
  state.sheets.splice(at, 0, page);
}

function openBoard() {
  const old = document.querySelector(".ov");
  const scroll = old?.dataset.view === currentView ? old.scrollTop : 0;
  old?.remove();
  const ov = document.createElement("div");
  ov.className = "ov";
  ov.dataset.view = currentView;
  const chip = (key, label) => `<button type="button" class="btn-quiet btn-sm ${ovFilter === key ? "active" : ""}" data-filter="${key}">${label}</button>`;
  const list = groups();
  const title = (g) => (g.name == null || !g.name.trim() ? "Chưa đặt tên nhóm" : g.name);
  ov.innerHTML = currentView === "groups"
    ? `<div class="ov-bar">${viewButtons()}</div><div class="ov-body">${list.map((g, i) => `
        <button type="button" class="gr-row" data-jump="${i}"><strong>${esc(title(g))}</strong>
        <span>${g.pages.length} trang · ${g.pages.reduce((n, [p]) => n + p.cards.length, 0)} thẻ ›</span></button>`).join("")}</div>`
    : `<div class="ov-bar">${viewButtons()}${chip("all", "Tất cả")}${chip("tall", "▯ Dọc")}${chip("wide", "▭ Ngang")}
        <button type="button" class="btn-quiet btn-sm ${picking ? "active" : ""}" data-act="pick">☑ Chọn nhiều</button>
        <button type="button" class="btn-quiet btn-sm" data-act="page">+ Trang</button>
        <button type="button" class="btn-quiet btn-sm" data-act="group">+ Nhóm</button>
        <button type="button" class="btn-quiet btn-sm" data-act="undo" ${undoStack.length ? "" : "disabled"}>↶ Hoàn tác</button>
        <button type="button" class="btn btn-sm" data-act="export">🖨 Xuất PDF (${printable().length})</button></div>
      <div class="ov-body">${list.map((g, i) => `
        <div class="gr-head" id="group-${i}"><input type="text" data-group="${g.first}" maxlength="40" value="${esc(g.name ?? "")}" placeholder="Tên nhóm" aria-label="Tên nhóm">
          <button type="button" class="btn-quiet btn-sm" data-add-in="${g.first}">+ Trang trong nhóm</button>
          ${g.first > 0 ? `<button type="button" class="btn-quiet btn-sm" data-merge="${g.first}">Bỏ đường chia</button>` : ""}</div>
        <div class="sp-pages">${g.pages.map(([p, s]) => pageHtml(p, s)).join("")}</div>`).join("")}</div>
      ${picked.size ? `<div class="sp-actions"><strong>Đã chọn ${picked.size} thẻ</strong>
        ${picked.size === 1 ? `<button type="button" class="btn-quiet btn-sm ${movingUid == null ? "" : "active"}" data-act="move">${movingUid == null ? "⇢ Chuyển vị trí" : "Chạm vào ô muốn đến"}</button>` : ""}
        <button type="button" class="btn-quiet btn-sm" data-act="dup">Nhân bản</button>
        <button type="button" class="btn-quiet btn-sm" data-act="tall">▯ Dọc</button>
        <button type="button" class="btn-quiet btn-sm" data-act="wide">▭ Ngang</button>
        <input type="text" id="sp-sub" maxlength="32" placeholder="Bổ nghĩa" aria-label="Bổ nghĩa">
        <select id="sp-side" aria-label="Vị trí bổ nghĩa"><option value="before">Bên trái</option><option value="after">Bên phải</option></select>
        <button type="button" class="btn-quiet btn-sm" data-act="sub">Áp bổ nghĩa</button>
        <button type="button" class="btn-danger btn-sm" data-act="del">Xóa</button>
        <button type="button" class="btn-quiet btn-sm" data-act="clear">Bỏ chọn</button></div>` : ""}`;

  const on = (sel, type, fn) => ov.querySelectorAll(sel).forEach((el) => el.addEventListener(type, (e) => fn(el, e)));
  bindViews(ov);
  on("[data-jump]", "click", (el) => { showView("all"); document.getElementById(`group-${el.dataset.jump}`)?.scrollIntoView({ behavior: "smooth" }); });
  on("[data-filter]", "click", (el) => { ovFilter = el.dataset.filter; openBoard(); });
  on("[data-act]", "click", (el) => act(el.dataset.act));
  on("[data-group]", "change", (el) => change(() => { state.sheets[el.dataset.group].group = el.value; }));
  on("[data-merge]", "click", (el) => change(() => { state.sheets[el.dataset.merge].group = null; }));
  on("[data-add-in]", "click", (el) => change(() => {
    let i = Number(el.dataset.addIn) + 1;
    while (i < state.sheets.length && state.sheets[i].group == null) i += 1;
    state.sheets.splice(i, 0, newPage());
  }));
  on("[data-move-page]", "change", (el) => {
    if (el.value !== "") change(() => movePageToGroup(Number(el.dataset.movePage), Number(el.value)));
  });
  on("[data-lock]", "change", (el) => change(() => {
    const sheet = state.sheets[el.dataset.lock];
    sheet.locked = !sheet.locked;
    sheet.cards.forEach((c) => picked.delete(c.uid));
  }));
  on("[data-drop-page]", "click", (el) => change(() => {
    const [gone] = state.sheets.splice(Number(el.dataset.dropPage), 1);
    const next = state.sheets[el.dataset.dropPage];
    if (gone.group != null && next && next.group == null) next.group = gone.group;
  }));

  on("[data-cell]", "click", (el) => {
    const [s, slot] = el.dataset.cell.split(",").map(Number);
    const sheet = state.sheets[s], card = cardAt(sheet, slot);
    if (sheet.locked) return;
    if (movingUid != null) {
      const uid = movingUid;
      movingUid = null;
      picked.clear();
      moveTo(uid, sheet, slot);
      openBoard();
    } else if (!card) openAdd(sheet, slot);
    else if (picking) {
      if (!picked.delete(card.uid)) picked.add(card.uid);
      openBoard();
    } else {
      currentView = "page";
      ov.remove();
      commit(card);
    }
  });
  on("[data-cell]", "dragstart", (el, e) => {
    const [s, slot] = el.dataset.cell.split(",").map(Number);
    dragUid = cardAt(state.sheets[s], slot).uid;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/x-tcg-card", String(dragUid));
  });
  on("[data-cell]", "dragend", () => { dragUid = null; });
  const accepts = (el, e) => !el.closest(".locked") && (dragUid != null || e.dataTransfer.types.some((t) => t === "Files" || t === "text/uri-list" || t === "text/plain"));
  on("[data-cell]", "dragover", (el, e) => {
    if (!accepts(el, e)) return;
    e.preventDefault();
    el.classList.add("over");
  });
  on("[data-cell]", "dragleave", (el) => el.classList.remove("over"));
  on("[data-cell]", "drop", (el, e) => {
    if (!accepts(el, e)) return;
    e.preventDefault();
    e.stopPropagation();
    el.classList.remove("over");
    const [s, slot] = el.dataset.cell.split(",").map(Number);
    const sheet = state.sheets[s];
    if (dragUid != null) {
      const uid = dragUid;
      dragUid = null;
      moveTo(uid, sheet, slot);
      return;
    }
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) { loadInto(files, sheet, slot); return; }
    addLinks(e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain"), sheet, slot);
  });
  document.body.appendChild(ov);
  ov.scrollTop = scroll;
}

async function addLinks(text, sheet, slot) {
  const links = extractLinks(text);
  if (!links.length) { notify("Không thấy link ảnh nào.", "error"); return; }
  notify(`Đang tải ${links.length} ảnh…`);
  const files = [];
  const errors = [];
  for (const link of links) {
    try { files.push(await fetchImageFile(link)); } catch (err) { errors.push(err.message); }
  }
  if (errors.length) notify(`Lỗi ${errors.length} link (trang nguồn có thể chặn).`, "error", 5500);
  if (files.length) loadInto(files, sheet, slot);
}

function openAdd(sheet, slot) {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `<div class="modal-card add-box" role="dialog" aria-modal="true"><h3>Thêm vào ô ${slot + 1}</h3>
    <button type="button" class="btn" data-a="file">Chọn ảnh từ máy</button>
    <textarea rows="3" placeholder="Hoặc dán link ảnh https://..."></textarea>
    <div class="modal-actions"><button type="button" class="btn-quiet" data-a="close">Hủy</button>
    <button type="button" class="btn-primary" data-a="link">Tải link</button></div></div>`;
  overlay.addEventListener("click", (e) => {
    const a = e.target.dataset?.a;
    if (e.target !== overlay && !a) return;
    const text = overlay.querySelector("textarea").value;
    overlay.remove();
    if (a === "file") pickFiles(true, (files) => loadInto(files, sheet, slot));
    if (a === "link") addLinks(text, sheet, slot);
  });
  document.body.appendChild(overlay);
}

let busy = false;
async function act(name) {
  if (name === "pick") { picking = !picking; movingUid = null; if (!picking) picked.clear(); openBoard(); return; }
  if (name === "clear") { picked.clear(); movingUid = null; openBoard(); return; }
  if (name === "undo") { picked.clear(); movingUid = null; undo(); return; }
  if (name === "move") { movingUid = movingUid == null ? [...picked][0] : null; openBoard(); return; }
  if (name === "page") { change(() => state.sheets.push(newPage())); return; }
  if (name === "group") { change(() => state.sheets.push({ ...newPage(), group: "" })); return; }
  if (name === "export") { openExport(); return; }
  const chosen = state.sheets.filter((s) => !s.locked).flatMap((s) => s.cards).filter((c) => picked.has(c.uid));
  if (!chosen.length || busy) return;
  busy = true;
  try {
    if (name === "dup") {
      const copies = [];
      for (const card of chosen) {
        const copy = await createCardFromBlob(card.blob, card.fileName, { ...card, slot: null });
        if (copy) copies.push([card, copy]);
      }
      picked.clear();
      change(() => copies.reverse().forEach(([card, copy]) => {
        state.cards.push(copy);
        place(copy, state.sheets[locate(card.uid).sheet], card.slot + 1);
      }));
    } else if (name === "del") {
      picked.clear();
      change(() => state.sheets.forEach((s) => { s.cards = s.cards.filter((c) => !chosen.includes(c)); }));
      if (!totalCards()) { document.querySelector(".ov")?.remove(); showHero(); }
    } else {
      const text = document.getElementById("sp-sub").value.trim();
      const side = document.getElementById("sp-side").value;
      change(() => chosen.forEach((card) => {
        const suffix = name === "tall" ? "" : name === "wide" ? "-h" : (isWide(card) ? "-h" : "");
        if (name === "sub") card.subName = text;
        card.subSide = (name === "sub" ? side : (isAfter(card) ? "after" : "before")) + suffix;
      }));
    }
  } finally {
    busy = false;
  }
}

/* Mỗi lần vẽ lại: chuẩn hóa vị trí ô và làm mới bảng đang mở. */
const baseRender = render;
render = () => {
  normalizeAll();
  state.selected = clamp(state.selected, 0, Math.max(0, state.sheets[state.active].cards.length - 1));
  baseRender();
  const tabs = stage.querySelector(".tabs");
  tabs.insertAdjacentHTML("afterbegin", viewButtons());
  bindViews(tabs);
  if (currentView !== "page") openBoard();
};
const heroBeforeBoard = showHero;
showHero = () => {
  document.querySelector(".ov")?.remove();
  currentView = "page";
  heroBeforeBoard();
};

/* Trang khóa: không cho chỉnh ở màn Chỉnh thẻ. */
const editorBeforeLock = renderEditor;
renderEditor = () => {
  editorBeforeLock();
  const sheet = state.sheets[state.active];
  if (!sheet?.locked || !selectedCard()) return;
  const col = document.querySelector(".preview-col");
  const editor = document.getElementById("editor");
  [col, editor].forEach((root) => root.querySelectorAll("button, input, select").forEach((el) => { el.disabled = true; }));
  col.querySelector(".editor-frame").style.pointerEvents = "none";
  col.insertAdjacentHTML("afterbegin", '<p class="hint">🔒 Trang này đã khóa. Bỏ tích Chọn in ở Tổng trang để chỉnh.</p>');
};

/* ---------- bảng xuất PDF: danh sách trang, tên file, xem trước ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
  .print-tick { display:flex; gap:5px; align-items:center; cursor:pointer; }
  .modal-card.ex { width:min(920px,100%); max-width:920px; max-height:90vh; overflow:auto; }
  .ex-row { display:flex; flex-wrap:wrap; gap:10px; margin-bottom:10px; }
  .ex-names label { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:6px; font-size:13px; }
  .ex-names span { min-width:150px; }
  .ex-names input { flex:1; min-width:140px; }
  .ex-preview { display:grid; gap:14px; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); margin:12px 0; }
  .ex-preview figure { margin:0; }
  .ex-preview canvas { display:block; width:100%; background:#fff; border:1px solid var(--border-strong); }
  .ex-preview figcaption { font-size:12px; color:var(--muted); margin-top:4px; }
</style>`);

/* Thanh dưới cùng chỉ còn một nút mở bảng xuất. */
renderExportBar = () => {
  exportBar.hidden = false;
  exportBar.innerHTML = `<div class="export-inner" style="justify-content:flex-end">
    <button type="button" class="btn-primary" id="open-export">Xuất PDF (${printable().length} trang)…</button></div>`;
  exportBar.querySelector("button").addEventListener("click", openExport);
};

/* Vẽ một tờ A4 đúng vị trí như khi xuất. */
async function drawPreview(canvas, sheet) {
  const k = 30;
  canvas.width = 21 * k;
  canvas.height = Math.round(29.7 * k);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const load = (b64, type) => loadImage(`data:image/${type};base64,${b64}`);
  for (const card of sheet.cards) {
    const x = (MARGIN_X_CM + (card.slot % COLS) * CARD_W_CM) * k;
    const y = (MARGIN_Y_CM + Math.floor(card.slot / COLS) * CARD_H_CM) * k;
    const plate = renderPlate(card);
    if (isWide(card)) {
      ctx.drawImage(await load(plate.png, "png"), x, y, CARD_W_CM * k, CARD_H_CM * k);
      continue;
    }
    ctx.drawImage(await load(renderCardBitmap(card), "jpeg"), x, y, CARD_W_CM * k, 8.3 * k);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#222";
    ctx.strokeRect(x, y, CARD_W_CM * k, CARD_H_CM * k);
    ctx.drawImage(await load(plate.png, "png"), x, y + (CARD_H_CM - PL.h) * k, CARD_W_CM * k, PL.h * k);
  }
  ctx.beginPath();
  for (let c = 0; c <= COLS; c += 1) {
    const x = (MARGIN_X_CM + c * CARD_W_CM) * k;
    [[MARGIN_Y_CM - 0.85, MARGIN_Y_CM - 0.2], [MARGIN_Y_CM + GRID_H_CM + 0.2, MARGIN_Y_CM + GRID_H_CM + 0.85]]
      .forEach(([a, b]) => { ctx.moveTo(x, a * k); ctx.lineTo(x, b * k); });
  }
  for (let row = 0; row <= ROWS; row += 1) {
    const y = (MARGIN_Y_CM + row * CARD_H_CM) * k;
    [[MARGIN_X_CM - 0.85, MARGIN_X_CM - 0.2], [MARGIN_X_CM + GRID_W_CM + 0.2, MARGIN_X_CM + GRID_W_CM + 0.85]]
      .forEach(([a, b]) => { ctx.moveTo(a * k, y); ctx.lineTo(b * k, y); });
  }
  ctx.strokeStyle = "#222";
  ctx.stroke();
}

let previewRun = 0;
function openExport() {
  document.querySelector(".ex-overlay")?.remove();
  const pages = printable();
  if (!pages.length) { notify("Tích Chọn in ít nhất một trang trước.", "error"); return; }
  const merged = state.exportMode === "merged";
  const groupOf = (sheet) => groups().find((g) => g.pages.some(([p]) => p === sheet))?.name?.trim() || "";
  const label = (sheet) => `Trang ${state.sheets.indexOf(sheet) + 1}${groupOf(sheet) ? ` · ${groupOf(sheet)}` : ""}`;
  const seg = (attr, value, current, text) => `<button type="button" class="${value === current ? "active" : ""}" ${attr}="${value}">${text}</button>`;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay ex-overlay";
  overlay.innerHTML = `<div class="modal-card ex" role="dialog" aria-modal="true" aria-label="Xuất PDF">
    <h3>Xuất PDF · ${pages.length} trang</h3>
    <div class="ex-row">
      <div class="segmented">${seg("data-mode", "separate", state.exportMode, "In từng trang")}${seg("data-mode", "merged", state.exportMode, "Gộp 1 file")}</div>
      <div class="segmented">${seg("data-color", "color", state.exportColor, "Màu gốc")}${seg("data-color", "bw", state.exportColor, "Trắng đen")}</div>
      ${merged ? "" : '<button type="button" class="btn-quiet btn-sm" data-suggest>Gợi ý tên</button>'}
    </div>
    <div class="ex-names">${merged
      ? `<label><span>Tên file gộp</span><input type="text" data-merged maxlength="80" value="${esc(state.mergedFilename)}"></label>`
      : pages.map((p, i) => `<label><span>${esc(label(p))}</span><input type="text" data-page="${i}" maxlength="80" placeholder="Tên file" value="${esc(p.filename)}"></label>`).join("")}</div>
    <div class="ex-preview">${pages.map((p, i) => `<figure><canvas></canvas><figcaption>${merged ? `Tờ ${i + 1}/${pages.length} · ` : ""}${esc(label(p))}</figcaption></figure>`).join("")}</div>
    <p class="hint" data-status></p>
    <div class="modal-actions"><button type="button" class="btn-quiet" data-close>Đóng</button>
      <button type="button" class="btn-primary" data-go>Xuất PDF</button></div></div>`;
  const q = (sel) => overlay.querySelector(sel);
  const refresh = () => {
    const status = namesReady();
    q("[data-status]").textContent = status.reason;
    q("[data-go]").disabled = !status.ok;
  };
  const on = (sel, type, fn) => overlay.querySelectorAll(sel).forEach((el) => el.addEventListener(type, () => fn(el)));
  on("[data-mode]", "click", (el) => { state.exportMode = el.dataset.mode; scheduleSave(); openExport(); });
  on("[data-color]", "click", (el) => { state.exportColor = el.dataset.color; scheduleSave(); openExport(); });
  on("[data-merged]", "input", (el) => { state.mergedFilename = el.value; refresh(); scheduleSave(); });
  on("[data-page]", "input", (el) => { pages[el.dataset.page].filename = el.value; refresh(); scheduleSave(); });
  on("[data-suggest]", "click", () => {
    pages.forEach((p) => {
      if (!p.filename.trim()) p.filename = `${groupOf(p).replace(/[<>:"/\\|?*]/g, "-") || "tcg"}-trang-${state.sheets.indexOf(p) + 1}`;
    });
    scheduleSave();
    openExport();
  });
  on("[data-close]", "click", () => overlay.remove());
  on("[data-go]", "click", () => exportPdfs());
  document.body.appendChild(overlay);
  refresh();
  previewRun += 1;
  const run = previewRun;
  (async () => {
    await document.fonts.load(PL_FONT, "AĐẾỮ").catch(() => {});
    const canvases = overlay.querySelectorAll("canvas");
    for (let i = 0; i < pages.length && run === previewRun && overlay.isConnected; i += 1) {
      await drawPreview(canvases[i], pages[i]);
    }
  })();
}