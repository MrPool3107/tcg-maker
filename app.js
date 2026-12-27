/* ---------- hằng số & bố cục A4 dọc 3x3 ---------- */

const PER_FILE = 9;
const COLS = 3;
const ROWS = 3;
const PAGE_W_CM = 21.0;
const PAGE_H_CM = 29.7;
const CARD_W_CM = 6.0;
const CARD_H_CM = 9.0;
const NAME_H_CM = 1.0;
const IMG_H_CM = CARD_H_CM - 0.7;
const GRID_W_CM = COLS * CARD_W_CM;   // 18.0 cm
const GRID_H_CM = ROWS * CARD_H_CM;   // 27.0 cm
const MARGIN_X_CM = (PAGE_W_CM - GRID_W_CM) / 2; // 1.5 cm
const MARGIN_Y_CM = (PAGE_H_CM - GRID_H_CM) / 2; // 1.35 cm

const PHOTO_RATIO = CARD_W_CM / IMG_H_CM; // 6 / 8
const PORTRAIT_PX = { w: 709, h: 980 };   // ~300 DPI cho 6x8 cm
const LOW_DPI_THRESHOLD = 200;
const MAX_UNDO = 40;

const DB_NAME = "tcg-maker-db";
const DB_VERSION = 1;
const DB_STORE = "draft";
const DB_KEY = "current";

const BW_PRESETS = {
  plain: {
    label: "Mặc định",
    hint: "Chỉ chuyển trắng đen thuần (luminance chuẩn), chưa kéo sáng vùng tối hay tương phản.",
    gamma: 1.0,
    brightness: 0,
    contrast: 1.0,
    shadowLift: 0.0,
  },
  soft: {
    label: "Nhẹ",
    hint: "Giảm tương phản nhẹ, giữ nền trắng sạch, phù hợp ảnh đủ sáng.",
    gamma: 1.08,
    brightness: 2,
    contrast: 0.94,
    shadowLift: 0.04,
  },
  shadow: {
    label: "Nâng vùng tối",
    hint: "Kéo sáng các mảng đỏ sẫm, tím, xanh đậm để giữ chi tiết khi in laser.",
    gamma: 1.48,
    brightness: 4,
    contrast: 1.02,
    shadowLift: 0.08,
  },
  separate: {
    label: "Tách mảng đậm",
    hint: "Giảm gắt vùng tối nhất để các lớp màu gần đen không dính bệt vào nhau.",
    gamma: 1.28,
    brightness: 6,
    contrast: 0.96,
    shadowLift: 0.14,
  },
};

const SLOTS = (() => {
  const list = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      list.push({
        left: ((MARGIN_X_CM + col * CARD_W_CM) / PAGE_W_CM) * 100,
        top: ((MARGIN_Y_CM + row * CARD_H_CM) / PAGE_H_CM) * 100,
        width: (CARD_W_CM / PAGE_W_CM) * 100,
        height: (CARD_H_CM / PAGE_H_CM) * 100,
      });
    }
  }
  return list;
})();

/* ---------- state ---------- */

const state = {
  cards: [],          // kho tất cả thẻ trong phiên (giữ cả thẻ đã xóa để Hoàn tác)
  sheets: [],         // [{ filename, isNew, cards: [card, ...] }]
  active: 0,
  selected: 0,
  nextId: 1,
  exporting: false,
  keepCrop: false,
  exportMode: "separate",   // "separate" | "merged"
  mergedFilename: "",
  exportColor: "color",     // "color" | "bw"
  bw: {
    enabled: false,
    preset: "plain",
    gamma: BW_PRESETS.plain.gamma,
    brightness: BW_PRESETS.plain.brightness,
    contrast: BW_PRESETS.plain.contrast,
    shadowLift: BW_PRESETS.plain.shadowLift,
  },
};

const undoStack = [];
const redoStack = [];
let bwCacheKey = "";
let bwTimer = null;
let saveTimer = null;
let textSnapTimer = null;
let dragCardIndex = null;

/* ---------- DOM ---------- */

const createBtn = document.getElementById("create-btn");
const fileInput = document.getElementById("file-input");
const importJsonBtn = document.getElementById("import-json-btn");
const exportJsonBtn = document.getElementById("export-json-btn");
const jsonInput = document.getElementById("json-input");
const saveStatus = document.getElementById("save-status");
const stage = document.getElementById("stage");
const exportBar = document.getElementById("export-bar");
const toastRoot = document.getElementById("toast-root");

createBtn.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  const files = [...fileInput.files];
  fileInput.value = "";
  if (files.length) loadFiles(files, "replace");
});
importJsonBtn.addEventListener("click", () => jsonInput.click());
jsonInput.addEventListener("change", () => {
  const file = jsonInput.files[0];
  jsonInput.value = "";
  if (file) importProjectJson(file);
});
exportJsonBtn.addEventListener("click", exportProjectJson);

/* ---------- tiện ích ---------- */

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

function formatCardName(card) {
  const a = String(card.charName || "").trim();
  const b = String(card.formName || "").trim();
  if (a && b) return `${a} ${b}`;
  return a || b;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Không đọc được ảnh"));
    img.src = url;
  });
}

function totalCards() {
  return state.sheets.reduce((n, sheet) => n + sheet.cards.length, 0);
}

function activeCardsSet() {
  const set = new Set();
  state.sheets.forEach((s) => s.cards.forEach((c) => set.add(c.uid)));
  return set;
}

function locate(uid) {
  for (let s = 0; s < state.sheets.length; s += 1) {
    const i = state.sheets[s].cards.findIndex((card) => card.uid === uid);
    if (i >= 0) return { sheet: s, index: i };
  }
  return null;
}

function selectedCard() {
  const sheet = state.sheets[state.active];
  if (!sheet) return null;
  return sheet.cards[state.selected] || null;
}

function splitLabel() {
  return state.sheets.map((sheet) => sheet.cards.length).join(" + ");
}

function pickFiles(multiple, cb) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.multiple = multiple;
  input.addEventListener("change", () => {
    const files = [...input.files];
    if (files.length) cb(files);
  });
  input.click();
}

function notify(message, kind = "info", duration = 3600) {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = message;
  toastRoot.appendChild(el);
  setTimeout(() => el.remove(), duration);
}

function confirmDialog({ title, message, confirmText = "Đồng ý", cancelText = "Hủy", danger = false }) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
        <h3>${esc(title)}</h3>
        <p class="modal-desc">${esc(message)}</p>
        <div class="modal-actions">
          <button type="button" class="btn-quiet" data-act="cancel">${esc(cancelText)}</button>
          <button type="button" class="${danger ? "btn-danger" : "btn-primary"}" data-act="ok">${esc(confirmText)}</button>
        </div>
      </div>
    `;
    const close = (result) => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
    };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close(false);
    });
    overlay.querySelector('[data-act="cancel"]').addEventListener("click", () => close(false));
    overlay.querySelector('[data-act="ok"]').addEventListener("click", () => close(true));
    document.body.appendChild(overlay);
    overlay.querySelector('[data-act="ok"]').focus();
  });
}

function isTextField(target) {
  return !!target && (target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && target.type === "text"));
}

/* ---------- Undo / Redo ---------- */

function serializeSnapshot() {
  return JSON.stringify({
    sheets: state.sheets.map((sheet) => ({
      filename: sheet.filename,
      isNew: !!sheet.isNew,
      locked: !!sheet.locked,
      print: sheet.print !== false,
      group: sheet.group ?? null,
      uids: sheet.cards.map((card) => card.uid),
    })),
    params: state.cards.map((c) => ({
      uid: c.uid,
      charName: c.charName,
      formName: c.formName,
      subName: c.subName,
      subSide: c.subSide,
      slot: c.slot,
      zoom: c.zoom,
      panX: c.panX,
      panY: c.panY,
    })),
    active: state.active,
    selected: state.selected,
  });
}

function snapshot() {
  if (textSnapTimer) {
    clearTimeout(textSnapTimer);
    textSnapTimer = null;
  }
  undoStack.push(serializeSnapshot());
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  redoStack.length = 0;
  updateUndoButtons();
}

function restoreSnapshot(raw) {
  const snap = JSON.parse(raw);
  const byId = new Map(state.cards.map((c) => [c.uid, c]));
  snap.params.forEach((p) => {
    const card = byId.get(p.uid);
    if (card) Object.assign(card, p);
  });
  state.sheets = snap.sheets.map((s) => ({
    filename: s.filename,
    isNew: s.isNew,
    locked: !!s.locked,
    print: s.print !== false,
    group: s.group ?? null,
    cards: s.uids.map((id) => byId.get(id)).filter(Boolean),
  }));
  if (!state.sheets.length) {
    state.active = 0;
    state.selected = 0;
    showHero();
    scheduleSave();
    return;
  }
  state.active = clamp(snap.active, 0, state.sheets.length - 1);
  state.selected = clamp(snap.selected, 0, Math.max(0, state.sheets[state.active].cards.length - 1));
  render();
  scheduleSave();
}

function undo() {
  const raw = undoStack.pop();
  if (!raw) return;
  redoStack.push(serializeSnapshot());
  restoreSnapshot(raw);
}

function redo() {
  const raw = redoStack.pop();
  if (!raw) return;
  undoStack.push(serializeSnapshot());
  restoreSnapshot(raw);
}

function updateUndoButtons() {
  const u = document.getElementById("undo-btn");
  const r = document.getElementById("redo-btn");
  if (u) {
    u.disabled = !undoStack.length;
    u.textContent = `↶ Hoàn tác${undoStack.length ? ` (${undoStack.length})` : ""}`;
  }
  if (r) {
    r.disabled = !redoStack.length;
    r.textContent = `↷ Làm lại${redoStack.length ? ` (${redoStack.length})` : ""}`;
  }
}

document.addEventListener("keydown", (event) => {
  const mod = event.ctrlKey || event.metaKey;
  if (mod && !event.shiftKey && event.key.toLowerCase() === "z") {
    if (isTextField(event.target)) return;
    event.preventDefault();
    undo();
  } else if ((mod && event.shiftKey && event.key.toLowerCase() === "z") || (mod && event.key.toLowerCase() === "y")) {
    if (isTextField(event.target)) return;
    event.preventDefault();
    redo();
  }
});

/* ---------- B&W LUT (dùng chung 100% cho preview & xuất PDF) ---------- */

function currentBwSignature() {
  const b = state.bw;
  return `${b.enabled ? 1 : 0}|${b.gamma.toFixed(2)}|${b.brightness}|${b.contrast.toFixed(2)}|${b.shadowLift.toFixed(2)}`;
}

function buildBwLut(bw) {
  const lut = new Uint8ClampedArray(256);
  const invGamma = 1 / clamp(bw.gamma, 0.5, 2.5);
  const contrast = clamp(bw.contrast, 0.5, 1.8);
  const bright = bw.brightness / 255;
  const lift = clamp(bw.shadowLift, 0, 0.3);
  for (let i = 0; i < 256; i += 1) {
    let t = i / 255;
    // Nâng vùng tối mượt (shadow lift / toe curve) để mảng đỏ sẫm, tím, xanh đậm không bệt đen
    if (lift > 0) {
      t = t + lift * Math.pow(1 - t, 2.2);
      if (t > 1) t = 1;
    }
    t = Math.pow(t, invGamma);
    t = (t - 0.5) * contrast + 0.5 + bright;
    lut[i] = Math.round(clamp(t, 0, 1) * 255);
  }
  return lut;
}

function applyBwLutToContext(ctx, width, height, bw) {
  const lut = buildBwLut(bw);
  const imageData = ctx.getImageData(0, 0, width, height);
  const px = imageData.data;
  for (let i = 0; i < px.length; i += 4) {
    const gray = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    const v = lut[clamp(gray, 0, 255)];
    px[i] = v;
    px[i + 1] = v;
    px[i + 2] = v;
  }
  ctx.putImageData(imageData, 0, 0);
}

function cardDisplayUrl(card) {
  if (state.bw.enabled && card._bwUrl && card._bwSig === bwCacheKey) {
    return card._bwUrl;
  }
  return card.url;
}

function ensureBwPreviewForCard(card) {
  if (!state.bw.enabled) return;
  const sig = currentBwSignature();
  if (card._bwUrl && card._bwSig === sig) return;
  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(card.iw, card.ih));
  const w = Math.max(1, Math.round(card.iw * scale));
  const h = Math.max(1, Math.round(card.ih * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(card.img, 0, 0, w, h);
  applyBwLutToContext(ctx, w, h, state.bw);
  card._bwUrl = canvas.toDataURL("image/jpeg", 0.88);
  card._bwSig = sig;
}

function refreshBwPreviews() {
  bwCacheKey = currentBwSignature();
  if (!state.bw.enabled) {
    document.querySelectorAll("[data-frame] img").forEach((img) => {
      const card = state.cards.find((c) => String(c.uid) === img.closest("[data-frame]").dataset.frame);
      if (card && img.src !== card.url) img.src = card.url;
    });
    return;
  }
  const visible = new Set();
  const sheet = state.sheets[state.active];
  if (sheet) sheet.cards.forEach((c) => visible.add(c));
  const sel = selectedCard();
  if (sel) visible.add(sel);
  visible.forEach((card) => ensureBwPreviewForCard(card));
  document.querySelectorAll("[data-frame] img").forEach((img) => {
    const uid = img.closest("[data-frame]").dataset.frame;
    const card = state.cards.find((c) => String(c.uid) === uid);
    if (!card) return;
    const target = cardDisplayUrl(card);
    if (img.src !== target) img.src = target;
  });
}

function scheduleBwRefresh() {
  if (bwTimer) clearTimeout(bwTimer);
  bwTimer = setTimeout(() => {
    bwTimer = null;
    refreshBwPreviews();
  }, 24);
}

/* ---------- hình học crop & DPI ---------- */

function baseCrop(card) {
  let bw;
  let bh;
  if (card.iw / card.ih > PHOTO_RATIO) {
    bh = card.ih;
    bw = card.ih * PHOTO_RATIO;
  } else {
    bw = card.iw;
    bh = card.iw / PHOTO_RATIO;
  }
  return { bw, bh };
}

function cropFrom(card) {
  const { bw, bh } = baseCrop(card);
  let w = bw / card.zoom;
  let h = bh / card.zoom;
  if (w > card.iw) {
    w = card.iw;
    h = w / PHOTO_RATIO;
  }
  if (h > card.ih) {
    h = card.ih;
    w = h * PHOTO_RATIO;
  }
  const maxX = Math.max(0, card.iw - w);
  const maxY = Math.max(0, card.ih - h);
  return {
    x: maxX * (card.panX + 1) / 2,
    y: maxY * (card.panY + 1) / 2,
    w,
    h,
    maxX,
    maxY,
  };
}

function cardDpi(card) {
  const crop = cropFrom(card);
  const dpiW = crop.w / (CARD_W_CM / 2.54);
  const dpiH = crop.h / (IMG_H_CM / 2.54);
  return Math.round(Math.min(dpiW, dpiH));
}

/* ---------- đọc ảnh & nạp file ---------- */

async function createCardFromBlob(blob, fileName, extra = {}) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    return {
      uid: state.nextId++,
      fileName: fileName || "image.jpg",
      blob,
      url,
      img,
      charName: extra.charName || "",
      formName: extra.formName || "",
      subName: extra.subName || "",
      subSide: extra.subSide || "before",
      slot: Number.isInteger(extra.slot) ? extra.slot : null,
      zoom: typeof extra.zoom === "number" ? extra.zoom : 1,
      panX: typeof extra.panX === "number" ? extra.panX : 0,
      panY: typeof extra.panY === "number" ? extra.panY : 0,
      iw: img.naturalWidth,
      ih: img.naturalHeight,
      _bwUrl: null,
      _bwSig: "",
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    return null;
  }
}

async function readCards(files) {
  const cards = [];
  for (const file of files) {
    const card = await createCardFromBlob(file, file.name);
    if (card) cards.push(card);
  }
  return cards;
}

function disposeAllCards() {
  state.cards.forEach((card) => URL.revokeObjectURL(card.url));
  state.cards = [];
  undoStack.length = 0;
  redoStack.length = 0;
}

/**
 * mode: "replace" | "append" | "insert"
 */
async function loadFiles(files, mode = "replace") {
  if (mode !== "replace" && !totalCards()) mode = "replace";
  const cards = await readCards(files);
  if (!cards.length) {
    notify("Không đọc được ảnh nào. Dùng JPG, PNG, WEBP hoặc BMP.", "error");
    return;
  }

  if (mode === "replace") {
    if (totalCards()) {
      const ok = await confirmDialog({
        title: "Làm lại từ đầu?",
        message: "Toàn bộ tên thẻ, khung crop và tên file hiện tại sẽ được thay thế bằng ảnh mới.",
        confirmText: "Làm lại",
        danger: true,
      });
      if (!ok) {
        cards.forEach((c) => URL.revokeObjectURL(c.url));
        return;
      }
    }
    disposeAllCards();
    state.cards = cards;
    state.sheets = [];
    for (let i = 0; i < cards.length; i += PER_FILE) {
      state.sheets.push({ filename: "", isNew: false, cards: cards.slice(i, i + PER_FILE) });
    }
    state.active = 0;
    state.selected = 0;
    render();
    scheduleSave();
    notify(`Đã nạp ${cards.length} ảnh (${state.sheets.length} trang).`, "ok");
    return;
  }

  snapshot();
  state.cards.push(...cards);

  if (mode === "append") {
    const queue = [...cards];
    const last = state.sheets[state.sheets.length - 1];
    while (last.cards.length < PER_FILE && queue.length) last.cards.push(queue.shift());
    while (queue.length) {
      state.sheets.push({ filename: "", isNew: true, cards: queue.splice(0, PER_FILE) });
    }
  } else {
    const sheet = state.sheets[state.active];
    const at = Math.min(state.selected + 1, sheet.cards.length);
    sheet.cards.splice(at, 0, ...cards);
    const overflow = sheet.cards.splice(PER_FILE);
    const extra = [];
    while (overflow.length) {
      extra.push({ filename: "", isNew: true, cards: overflow.splice(0, PER_FILE) });
    }
    state.sheets.splice(state.active + 1, 0, ...extra);
  }

  const pos = locate(cards[0].uid);
  state.active = pos.sheet;
  state.selected = pos.index;
  render();
  scheduleSave();
  notify(`Đã thêm ${cards.length} ảnh.`, "ok");
}

async function replaceSelectedImage(file) {
  const [fresh] = await readCards([file]);
  if (!fresh) {
    notify("Không đọc được ảnh này.", "error");
    return;
  }
  const old = selectedCard();
  snapshot();
  fresh.charName = old.charName;
  fresh.formName = old.formName;
  fresh.subName = old.subName;
  fresh.subSide = old.subSide;
  fresh.slot = old.slot;
  if (state.keepCrop) {
    fresh.zoom = old.zoom;
    fresh.panX = old.panX;
    fresh.panY = old.panY;
  }
  state.cards.push(fresh);
  state.sheets[state.active].cards[state.selected] = fresh;
  render();
  scheduleSave();
  notify("Đã đổi ảnh cho ô đang chọn.", "ok");
}

async function duplicateSelected() {
  const old = selectedCard();
  if (!old) return;
  const copy = await createCardFromBlob(old.blob, old.fileName, {
    charName: old.charName,
    formName: old.formName,
    subName: old.subName,
    subSide: old.subSide,
    slot: old.slot,
    zoom: old.zoom,
    panX: old.panX,
    panY: old.panY,
  });
  if (!copy) {
    notify("Không nhân bản được thẻ này.", "error");
    return;
  }
  snapshot();
  state.cards.push(copy);
  const sheet = state.sheets[state.active];
  sheet.cards.splice(state.selected + 1, 0, copy);
  const overflow = sheet.cards.splice(PER_FILE);
  if (overflow.length) {
    state.sheets.splice(state.active + 1, 0, { filename: "", isNew: true, cards: overflow });
  }
  const pos = locate(copy.uid);
  state.active = pos.sheet;
  state.selected = pos.index;
  render();
  scheduleSave();
  notify("Đã nhân bản thẻ.", "ok");
}

/* ---------- thêm ảnh từ link ---------- */

function extractLinks(text) {
  const found = String(text || "").match(/https?:\/\/[^\s<>"']+/gi) || [];
  return [...new Set(found)];
}

function fileNameFromUrl(url, mime) {
  let base = "";
  try {
    base = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || "");
  } catch (err) {
    base = "";
  }
  if (!base) base = "anh-tu-link";
  if (!/\.[a-z0-9]{2,5}$/i.test(base)) {
    const ext = (mime.split("/")[1] || "jpg").replace("jpeg", "jpg").split("+")[0];
    base += `.${ext}`;
  }
  return base;
}

async function fetchImageFile(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch (err) {
    throw new Error("Link không hợp lệ");
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error("Chỉ nhận link http/https");

  const attempts = [
    ["trực tiếp", () => fetch(url.href, { mode: "cors", referrerPolicy: "no-referrer" })],
    ["qua server", () => fetch(`/api/fetch-image?url=${encodeURIComponent(url.href)}`)],
  ];
  const errors = [];
  for (const [label, run] of attempts) {
    try {
      const res = await run();
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        if (label === "qua server") {
          try {
            const errJson = await res.json();
            if (errJson.error) detail = errJson.error;
          } catch (e) { /* ignore */ }
        }
        errors.push(`${label}: ${detail}`);
        continue;
      }
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) {
        errors.push(`${label}: không phải file ảnh`);
        continue;
      }
      return new File([blob], fileNameFromUrl(url, blob.type), { type: blob.type });
    } catch (err) {
      errors.push(`${label}: bị chặn hoặc lỗi mạng`);
    }
  }
  throw new Error(errors.join(" · "));
}

function closeLinkDialog() {
  const dialog = document.getElementById("link-dialog");
  if (dialog) dialog.remove();
}

function openLinkDialog({ mode, text = "" } = {}) {
  closeLinkDialog();
  const hasProject = totalCards() > 0;
  const startMode = hasProject ? (mode || "append") : "replace";
  const overlay = document.createElement("div");
  overlay.id = "link-dialog";
  overlay.className = "modal-overlay";
  const radio = (value, label) => `
    <label>
      <input type="radio" name="link-mode" value="${value}" ${startMode === value ? "checked" : ""}>
      <span>${label}</span>
    </label>`;
  overlay.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true">
      <h3>Thêm ảnh từ link</h3>
      <p class="modal-desc">Mỗi dòng một link ảnh (.jpg, .png, .webp…). Server sẽ tự tải hộ nếu trang gốc chặn CORS.</p>
      <textarea id="link-text" rows="5" placeholder="https://...">${esc(text)}</textarea>
      ${hasProject ? `
        <div class="modal-radios">
          ${radio("append", "Nối vào cuối")}
          ${radio("insert", "Chèn sau ô đang chọn")}
          ${radio("swap", "Đổi ảnh của ô đang chọn (chỉ 1 link)")}
        </div>` : ""}
      <p class="modal-status" id="link-status"></p>
      <div class="modal-actions">
        <button type="button" class="btn-quiet" id="link-cancel">Hủy</button>
        <button type="button" class="btn-primary" id="link-go">Tải ảnh</button>
      </div>
    </div>
  `;
  const status = overlay.querySelector("#link-status");
  const goBtn = overlay.querySelector("#link-go");
  overlay.querySelector("#link-cancel").addEventListener("click", closeLinkDialog);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeLinkDialog(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLinkDialog(); });

  goBtn.addEventListener("click", async () => {
    const links = extractLinks(overlay.querySelector("#link-text").value);
    if (!links.length) {
      status.classList.add("error");
      status.textContent = "Chưa có link http/https nào.";
      return;
    }
    const chosen = hasProject ? overlay.querySelector('input[name="link-mode"]:checked').value : "replace";
    if (chosen === "swap" && links.length > 1) {
      status.classList.add("error");
      status.textContent = "Đổi ảnh chỉ nhận 1 link.";
      return;
    }
    status.classList.remove("error");
    goBtn.disabled = true;
    const files = [];
    const failed = [];
    for (let i = 0; i < links.length; i += 1) {
      status.textContent = `Đang tải ${i + 1}/${links.length}…`;
      try {
        files.push(await fetchImageFile(links[i]));
      } catch (err) {
        failed.push({ url: links[i], reason: err.message });
      }
    }
    goBtn.disabled = false;
    const report = failed.map((f) => `• ${f.url.slice(0, 56)}${f.url.length > 56 ? "…" : ""}\n  ${f.reason}`).join("\n");
    if (!files.length) {
      status.classList.add("error");
      status.textContent = `Không tải được ảnh nào:\n${report}`;
      return;
    }
    closeLinkDialog();
    if (chosen === "swap") await replaceSelectedImage(files[0]);
    else await loadFiles(files, chosen);
    if (failed.length) notify(`Đã thêm ${files.length} ảnh, lỗi ${failed.length} link.`, "error", 5500);
  });

  document.body.appendChild(overlay);
  overlay.querySelector("#link-text").focus();
}

/* ---------- thao tác cấu trúc ---------- */

async function deleteSelected() {
  const card = selectedCard();
  if (!card) return;
  const label = formatCardName(card) || card.fileName;
  const ok = await confirmDialog({
    title: "Xóa thẻ?",
    message: `Xóa thẻ "${label}" khỏi trang ${state.active + 1}? (Có thể Hoàn tác bằng Ctrl+Z)`,
    confirmText: "Xóa thẻ",
    danger: true,
  });
  if (!ok) return;
  snapshot();
  const sheet = state.sheets[state.active];
  sheet.cards.splice(state.selected, 1);
  if (!sheet.cards.length) {
    state.sheets.splice(state.active, 1);
    if (!state.sheets.length) {
      state.active = 0;
      state.selected = 0;
      showHero();
      scheduleSave();
      return;
    }
    state.active = clamp(state.active, 0, state.sheets.length - 1);
    state.selected = 0;
  } else {
    state.selected = clamp(state.selected, 0, sheet.cards.length - 1);
  }
  render();
  scheduleSave();
}

function moveSelected(delta) {
  const sheet = state.sheets[state.active];
  const to = state.selected + delta;
  if (to < 0 || to >= sheet.cards.length) return;
  snapshot();
  const [card] = sheet.cards.splice(state.selected, 1);
  sheet.cards.splice(to, 0, card);
  state.selected = to;
  render();
  scheduleSave();
}

function reorderCard(fromIdx, toIdx) {
  const sheet = state.sheets[state.active];
  if (fromIdx === toIdx || fromIdx == null || toIdx < 0 || toIdx >= sheet.cards.length) return;
  snapshot();
  const [card] = sheet.cards.splice(fromIdx, 1);
  sheet.cards.splice(toIdx, 0, card);
  state.selected = toIdx;
  render();
  scheduleSave();
}

function moveCardToSheet(fromIdx, targetSheet) {
  if (targetSheet === state.active || !state.sheets[targetSheet]) return;
  const dest = state.sheets[targetSheet];
  if (dest.cards.length >= PER_FILE) {
    notify(`Trang ${targetSheet + 1} đã đủ ${PER_FILE} ảnh.`, "error");
    renderEditor();
    return;
  }
  snapshot();
  const src = state.sheets[state.active];
  const [card] = src.cards.splice(fromIdx, 1);
  dest.cards.push(card);
  let nextActive = targetSheet;
  if (!src.cards.length) {
    state.sheets.splice(state.active, 1);
    if (targetSheet > state.active) nextActive -= 1;
  }
  state.active = nextActive;
  state.selected = state.sheets[nextActive].cards.length - 1;
  render();
  scheduleSave();
}

function jumpToNextCard(focusChar = true) {
  const sheet = state.sheets[state.active];
  if (state.selected < sheet.cards.length - 1) {
    state.selected += 1;
    renderSheetSelection();
    renderEditor();
    layoutAll();
  } else if (state.active < state.sheets.length - 1) {
    state.active += 1;
    state.selected = 0;
    render();
  } else {
    notify("Đã đến thẻ cuối cùng.");
    return;
  }
  if (focusChar) {
    const el = document.getElementById("char-name");
    if (el) el.focus();
  }
}

/* ---------- render ---------- */

function renderCropMarksHtml() {
  const gap = 0.2;
  const len = 0.65;
  const parts = [];
  const xL = (MARGIN_X_CM / PAGE_W_CM) * 100;
  const xR = ((MARGIN_X_CM + GRID_W_CM) / PAGE_W_CM) * 100;
  const yT = (MARGIN_Y_CM / PAGE_H_CM) * 100;
  const yB = ((MARGIN_Y_CM + GRID_H_CM) / PAGE_H_CM) * 100;
  const lenV = (len / PAGE_H_CM) * 100;
  const gapV = (gap / PAGE_H_CM) * 100;
  const lenH = (len / PAGE_W_CM) * 100;
  const gapH = (gap / PAGE_W_CM) * 100;

  for (let col = 0; col <= COLS; col += 1) {
    const x = ((MARGIN_X_CM + col * CARD_W_CM) / PAGE_W_CM) * 100;
    parts.push(`<div class="crop-mark v" style="left:${x}%;top:${yT - gapV - lenV}%;height:${lenV}%"></div>`);
    parts.push(`<div class="crop-mark v" style="left:${x}%;top:${yB + gapV}%;height:${lenV}%"></div>`);
  }
  for (let row = 0; row <= ROWS; row += 1) {
    const y = ((MARGIN_Y_CM + row * CARD_H_CM) / PAGE_H_CM) * 100;
    parts.push(`<div class="crop-mark h" style="top:${y}%;left:${xL - gapH - lenH}%;width:${lenH}%"></div>`);
    parts.push(`<div class="crop-mark h" style="top:${y}%;left:${xR + gapH}%;width:${lenH}%"></div>`);
  }
  return parts.join("");
}

function renderBwPanelHtml() {
  const b = state.bw;
  const presetInfo = BW_PRESETS[b.preset] || BW_PRESETS.plain;
  return `
    <section class="bw-panel">
      <div class="bw-row">
        <label class="bw-switch">
          <input type="checkbox" id="bw-toggle" ${b.enabled ? "checked" : ""}>
          <span>Xem trước trắng đen (B&amp;W)</span>
        </label>
        <div class="bw-presets">
          ${Object.entries(BW_PRESETS).map(([key, p]) => `
            <button type="button" class="btn-quiet btn-sm ${b.preset === key && b.enabled ? "active" : ""}" data-bw-preset="${key}">
              ${esc(p.label)}
            </button>
          `).join("")}
        </div>
        ${b.enabled ? `<p class="bw-hint" id="bw-hint">${esc(presetInfo.hint)}</p>` : `<p class="bw-hint">Bật B&amp;W để xem trước và tinh chỉnh chống bệt đen khi in laser.</p>`}
      </div>
      ${b.enabled ? `
        <div class="bw-sliders">
          <label class="bw-slider-label">
            <span class="bw-slider-head"><span>Vùng tối (Gamma)</span><strong id="bw-gamma-val">${b.gamma.toFixed(2)}</strong></span>
            <input type="range" id="bw-gamma" min="0.70" max="2.00" step="0.02" value="${b.gamma}">
          </label>
          <label class="bw-slider-label">
            <span class="bw-slider-head"><span>Tách vùng đậm (Shadow Lift)</span><strong id="bw-lift-val">${Math.round(b.shadowLift * 100)}%</strong></span>
            <input type="range" id="bw-lift" min="0" max="0.25" step="0.01" value="${b.shadowLift}">
          </label>
          <label class="bw-slider-label">
            <span class="bw-slider-head"><span>Độ sáng</span><strong id="bw-bright-val">${b.brightness > 0 ? `+${b.brightness}` : b.brightness}</strong></span>
            <input type="range" id="bw-bright" min="-30" max="30" step="1" value="${b.brightness}">
          </label>
          <label class="bw-slider-label">
            <span class="bw-slider-head"><span>Tương phản</span><strong id="bw-contrast-val">${b.contrast.toFixed(2)}</strong></span>
            <input type="range" id="bw-contrast" min="0.70" max="1.40" step="0.02" value="${b.contrast}">
          </label>
        </div>
      ` : ""}
    </section>
  `;
}

function render() {
  const count = totalCards();
  const fileCount = state.sheets.length;
  exportJsonBtn.disabled = count === 0;
  stage.innerHTML = `
    <div class="summary">
      <strong>${count} ảnh → ${fileCount} trang (${splitLabel()})</strong>
      <span>A4 dọc · 3×3 thẻ đứng 6×9 cm · lề trái/phải 1,5 cm, trên/dưới 1,35 cm. Kéo thẻ để đổi vị trí.</span>
    </div>
    <div class="toolbar">
      <div class="tabs">
        ${state.sheets.map((sheet, index) => `
          <button type="button" class="tab ${index === state.active ? "active" : ""}" data-tab="${index}">
            Trang ${index + 1} · ${sheet.cards.length}/${PER_FILE}${sheet.filename.trim() ? ` · ${esc(sheet.filename.trim())}` : ""}${sheet.isNew ? '<span class="tab-dot" title="Trang mới chưa đặt tên"></span>' : ""}
          </button>
        `).join("")}
      </div>
    </div>
    <div id="bw-panel-slot">${renderBwPanelHtml()}</div>
    <div class="workspace">
      <div class="sheet-column">
        <div class="sheet-wrap"><div class="sheet" id="sheet"></div></div>
        <div class="sheet-caption">Khi in chọn <strong>Actual Size / 100%</strong> để giữ đúng kích thước 6 × 9 cm.</div>
      </div>
      <aside class="editor" id="editor"></aside>
    </div>
  `;
  bindTabEvents();
  bindBwEvents();
  renderSheet();
  renderEditor();
  renderExportBar();
  layoutAll();
  refreshBwPreviews();
}

function bindTabEvents() {
  stage.querySelectorAll("[data-tab]").forEach((button) => {
    const idx = Number(button.dataset.tab);
    button.addEventListener("click", () => {
      state.active = idx;
      state.selected = 0;
      render();
    });
    button.addEventListener("dragover", (e) => {
      if (dragCardIndex == null || idx === state.active) return;
      e.preventDefault();
      button.classList.add("drag-over");
    });
    button.addEventListener("dragleave", () => button.classList.remove("drag-over"));
    button.addEventListener("drop", (e) => {
      if (dragCardIndex == null || idx === state.active) return;
      e.preventDefault();
      e.stopPropagation();
      button.classList.remove("drag-over");
      const from = dragCardIndex;
      dragCardIndex = null;
      moveCardToSheet(from, idx);
    });
  });
}

function bindBwEvents() {
  const toggle = document.getElementById("bw-toggle");
  if (toggle) {
    toggle.addEventListener("change", () => {
      state.bw.enabled = toggle.checked;
      state.exportColor = toggle.checked ? "bw" : "color";
      rerenderBwAndExport();
      scheduleSave();
    });
  }
  stage.querySelectorAll("[data-bw-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.bwPreset;
      const p = BW_PRESETS[key];
      if (!p) return;
      state.bw.enabled = true;
      state.bw.preset = key;
      state.bw.gamma = p.gamma;
      state.bw.brightness = p.brightness;
      state.bw.contrast = p.contrast;
      state.bw.shadowLift = p.shadowLift;
      state.exportColor = "bw";
      rerenderBwAndExport();
      scheduleSave();
    });
  });
  const bindSlider = (id, key, valId, fmt) => {
    const input = document.getElementById(id);
    if (!input) return;
    input.addEventListener("input", () => {
      state.bw[key] = Number(input.value);
      const valEl = document.getElementById(valId);
      if (valEl) valEl.textContent = fmt(state.bw[key]);
      scheduleBwRefresh();
      scheduleSave();
    });
  };
  bindSlider("bw-gamma", "gamma", "bw-gamma-val", (v) => v.toFixed(2));
  bindSlider("bw-lift", "shadowLift", "bw-lift-val", (v) => `${Math.round(v * 100)}%`);
  bindSlider("bw-bright", "brightness", "bw-bright-val", (v) => (v > 0 ? `+${v}` : `${v}`));
  bindSlider("bw-contrast", "contrast", "bw-contrast-val", (v) => v.toFixed(2));
}

function rerenderBwAndExport() {
  const slot = document.getElementById("bw-panel-slot");
  if (slot) {
    slot.innerHTML = renderBwPanelHtml();
    bindBwEvents();
  }
  renderExportBar();
  refreshBwPreviews();
}

function renderSheetSelection() {
  const sheetEl = document.getElementById("sheet");
  if (!sheetEl) return;
  sheetEl.querySelectorAll(".card").forEach((cardEl) => {
    cardEl.classList.toggle("selected", Number(cardEl.dataset.card) === state.selected);
  });
}

function renderSheet() {
  const sheet = state.sheets[state.active];
  const sheetEl = document.getElementById("sheet");
  const cardsHtml = SLOTS.map((slot, index) => {
    const card = sheet.cards.find((c) => c.slot === index);
    const at = sheet.cards.indexOf(card);
    const box = `left:${slot.left}%;top:${slot.top}%;width:${slot.width}%;height:${slot.height}%`;
    if (!card) {
      return `<div class="card empty" style="${box}"><div class="photo"></div><div class="namebox"></div></div>`;
    }
    const dpi = cardDpi(card);
    const lowDpi = dpi < LOW_DPI_THRESHOLD;
    return `
      <article class="card ${at === state.selected ? "selected" : ""}" data-card="${at}" draggable="true" style="${box}">
        <div class="photo" data-frame="${card.uid}">
          <img alt="" src="${cardDisplayUrl(card)}" draggable="false">
        </div>
        <div class="namebox"><span class="name-text placeholder" data-name="${card.uid}">Tên</span></div>
        <span class="card-index">${index + 1}</span>
        ${lowDpi ? `<span class="card-dpi-dot" title="Độ phân giải thấp (~${dpi} DPI)"></span>` : ""}
      </article>
    `;
  }).join("");
  sheetEl.innerHTML = renderCropMarksHtml() + cardsHtml;

  sheetEl.querySelectorAll("[data-card]").forEach((el) => {
    const idx = Number(el.dataset.card);
    el.addEventListener("click", () => {
      state.selected = idx;
      renderSheetSelection();
      renderEditor();
      layoutAll();
      refreshBwPreviews();
    });
    el.addEventListener("dragstart", (e) => {
      dragCardIndex = idx;
      el.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/x-tcg-card", String(idx));
    });
    el.addEventListener("dragend", () => {
      dragCardIndex = null;
      el.classList.remove("dragging");
      sheetEl.querySelectorAll(".drag-over").forEach((x) => x.classList.remove("drag-over"));
    });
    el.addEventListener("dragover", (e) => {
      if (dragCardIndex == null || dragCardIndex === idx) return;
      e.preventDefault();
      el.classList.add("drag-over");
    });
    el.addEventListener("dragleave", () => el.classList.remove("drag-over"));
    el.addEventListener("drop", (e) => {
      if (dragCardIndex == null) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove("drag-over");
      const from = dragCardIndex;
      dragCardIndex = null;
      reorderCard(from, idx);
    });
  });

  sheet.cards.forEach((card) => updateCardNameLabel(card));
}

function updateCardNameLabel(card) {
  const full = formatCardName(card);
  document.querySelectorAll(`[data-name="${card.uid}"]`).forEach((el) => {
    el.textContent = full || "TÊN trạng thái";
    el.classList.toggle("placeholder", !full);
  });
  const preview = document.getElementById("combined-name-preview");
  if (preview && selectedCard() && selectedCard().uid === card.uid) {
    preview.textContent = full || "(trống)";
  }
  fitAllNameLabels();
}

function fitAllNameLabels() {
  const sheetEl = document.getElementById("sheet");
  if (!sheetEl || !sheetEl.clientWidth) return;
  // Tỷ lệ px trên màn hình so với pt thực trên tờ A4 (21 cm = 595.28 pt)
  const pxPerPt = sheetEl.clientWidth / (PAGE_W_CM * 72 / 2.54);
  const maxPx = 9.5 * pxPerPt;
  const minPx = 5.5 * pxPerPt;

  sheetEl.querySelectorAll(".name-text").forEach((el) => {
    const box = el.parentElement;
    if (!box) return;
    const availH = box.clientHeight - 2;
    let size = maxPx;
    el.style.fontSize = `${size}px`;
    while (size > minPx && el.scrollHeight > availH + 1) {
      size -= Math.max(0.4, 0.5 * pxPerPt);
      el.style.fontSize = `${Math.max(minPx, size)}px`;
    }
  });
}

function updateDpiBadge(card) {
  const dpi = cardDpi(card);
  const badge = document.getElementById("dpi-badge");
  if (badge) {
    badge.textContent = dpi >= LOW_DPI_THRESHOLD ? `~${dpi} DPI · Tốt` : `~${dpi} DPI · Hơi mờ`;
    badge.classList.toggle("low", dpi < LOW_DPI_THRESHOLD);
  }
}

function renderEditor() {
  const card = selectedCard();
  if (!card) return;
  const sheet = state.sheets[state.active];
  const editor = document.getElementById("editor");
  const otherSheets = state.sheets
    .map((s, i) => ({ s, i }))
    .filter(({ i }) => i !== state.active);
  const dpi = cardDpi(card);

  editor.innerHTML = `
    <div class="editor-head">
      <div>
        <p class="kicker">Trang ${state.active + 1} · ô ${card.slot + 1}/${PER_FILE}</p>
        <h2>Chỉnh thẻ</h2>
      </div>
      <div class="editor-actions">
        <button type="button" class="btn-quiet btn-sm" id="undo-btn" title="Hoàn tác (Ctrl+Z)"></button>
        <button type="button" class="btn-quiet btn-sm" id="redo-btn" title="Làm lại (Ctrl+Shift+Z)"></button>
      </div>
    </div>

    <div class="name-fields">
      <label class="field">Tên nhân vật (TỰ IN HOA)
        <input id="char-name" type="text" maxlength="32" placeholder="vd: OUJA" value="${esc(card.charName)}">
      </label>
      <label class="field">Trạng thái (chữ thường)
        <input id="form-name" type="text" maxlength="32" placeholder="vd: base" value="${esc(card.formName)}">
      </label>
    </div>
    <p class="name-preview-line">
      <span>In trên thẻ: <strong id="combined-name-preview">${esc(formatCardName(card) || "(trống)")}</strong></span>
      <span>Enter → thẻ sau</span>
    </p>

    <div class="source-meta">
      <span class="source-name" title="${esc(card.fileName)}">${esc(card.fileName)} (${card.iw}×${card.ih})</span>
      <span class="dpi-badge ${dpi < LOW_DPI_THRESHOLD ? "low" : ""}" id="dpi-badge">~${dpi} DPI · ${dpi >= LOW_DPI_THRESHOLD ? "Tốt" : "Hơi mờ"}</span>
    </div>

    <div class="editor-frame-wrap">
      <div class="editor-frame" data-frame="${card.uid}">
        <img alt="" src="${cardDisplayUrl(card)}" draggable="false">
        <div class="thirds-grid"></div>
      </div>
    </div>

    <div class="zoom-row">
      <label>
        <span>Phóng to <strong id="zoom-label">${Math.round(card.zoom * 100)}%</strong></span>
        <input id="zoom" type="range" min="1" max="4" step="0.01" value="${card.zoom}">
      </label>
      <button type="button" class="btn-quiet btn-sm" id="reset-crop">Căn giữa</button>
    </div>
    <p class="hint">Kéo ảnh để căn khung (tự khớp tỷ lệ 6:8). Cuộn chuột để phóng to/thu nhỏ.</p>

    <hr class="editor-divider">
    <p class="section-label">Thêm / Đổi / Xóa</p>
    <div class="editor-actions">
      <button type="button" class="btn-quiet btn-sm" id="add-append">+ Thêm cuối</button>
      <button type="button" class="btn-quiet btn-sm" id="add-insert">+ Chèn sau ô này</button>
      <button type="button" class="btn-quiet btn-sm" id="add-link">+ Từ link</button>
      <button type="button" class="btn-quiet btn-sm" id="dup-card">Nhân bản</button>
      <button type="button" class="btn-quiet btn-sm" id="swap-image">Đổi ảnh</button>
      <button type="button" class="btn-danger btn-sm" id="delete-card">Xóa thẻ</button>
    </div>
    <label class="check-row">
      <input type="checkbox" id="keep-crop" ${state.keepCrop ? "checked" : ""}>
      <span>Đổi ảnh: giữ zoom và khung crop cũ</span>
    </label>

    <p class="section-label">Vị trí</p>
    <div class="editor-actions">
      <button type="button" class="btn-quiet btn-sm" id="move-prev" ${card.slot === 0 ? "disabled" : ""}>← Lùi</button>
      <button type="button" class="btn-quiet btn-sm" id="move-next" ${card.slot >= PER_FILE - 1 ? "disabled" : ""}>Tiến →</button>
      ${otherSheets.length ? `
        <select id="move-sheet">
          <option value="">Chuyển trang…</option>
          ${otherSheets.map(({ s, i }) => `
            <option value="${i}" ${s.cards.length >= PER_FILE ? "disabled" : ""}>Trang ${i + 1} (${s.cards.length}/${PER_FILE})</option>
          `).join("")}
        </select>` : ""}
    </div>
  `;

  updateUndoButtons();

  const charInput = document.getElementById("char-name");
  const formInput = document.getElementById("form-name");
  const queueTextSnap = () => {
    if (!textSnapTimer) {
      undoStack.push(serializeSnapshot());
      if (undoStack.length > MAX_UNDO) undoStack.shift();
      redoStack.length = 0;
      updateUndoButtons();
    }
    clearTimeout(textSnapTimer);
    textSnapTimer = setTimeout(() => { textSnapTimer = null; }, 700);
  };

  charInput.addEventListener("input", () => {
    queueTextSnap();
    const pos = charInput.selectionStart;
    const upper = charInput.value.toUpperCase();
    if (charInput.value !== upper) {
      charInput.value = upper;
      charInput.setSelectionRange(pos, pos);
    }
    card.charName = upper;
    updateCardNameLabel(card);
    scheduleSave();
  });
  formInput.addEventListener("input", () => {
    queueTextSnap();
    const pos = formInput.selectionStart;
    const lower = formInput.value.toLowerCase();
    if (formInput.value !== lower) {
      formInput.value = lower;
      formInput.setSelectionRange(pos, pos);
    }
    card.formName = lower;
    updateCardNameLabel(card);
    scheduleSave();
  });
  charInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      formInput.focus();
    }
  });
  formInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      jumpToNextCard(true);
    }
  });

  const zoom = document.getElementById("zoom");
  let zoomSnapped = false;
  zoom.addEventListener("pointerdown", () => { zoomSnapped = false; });
  zoom.addEventListener("input", () => {
    if (!zoomSnapped) {
      snapshot();
      zoomSnapped = true;
    }
    card.zoom = Number(zoom.value);
    document.getElementById("zoom-label").textContent = `${Math.round(card.zoom * 100)}%`;
    layoutAll();
    updateDpiBadge(card);
    scheduleSave();
  });

  document.getElementById("reset-crop").addEventListener("click", () => {
    snapshot();
    card.zoom = 1;
    card.panX = 0;
    card.panY = 0;
    zoom.value = "1";
    document.getElementById("zoom-label").textContent = "100%";
    layoutAll();
    updateDpiBadge(card);
    scheduleSave();
  });

  bindEditorDrag(editor.querySelector(".editor-frame"), card);

  document.getElementById("undo-btn").addEventListener("click", undo);
  document.getElementById("redo-btn").addEventListener("click", redo);
  document.getElementById("add-append").addEventListener("click", () => pickFiles(true, (files) => loadFiles(files, "append")));
  document.getElementById("add-insert").addEventListener("click", () => pickFiles(true, (files) => loadFiles(files, "insert")));
  document.getElementById("add-link").addEventListener("click", () => openLinkDialog({ mode: "append" }));
  document.getElementById("dup-card").addEventListener("click", duplicateSelected);
  document.getElementById("swap-image").addEventListener("click", () => pickFiles(false, (files) => replaceSelectedImage(files[0])));
  document.getElementById("delete-card").addEventListener("click", deleteSelected);
  document.getElementById("keep-crop").addEventListener("change", (e) => { state.keepCrop = e.target.checked; });
  document.getElementById("move-prev").addEventListener("click", () => moveSelected(-1));
  document.getElementById("move-next").addEventListener("click", () => moveSelected(1));
  const moveSheet = document.getElementById("move-sheet");
  if (moveSheet) {
    moveSheet.addEventListener("change", () => {
      if (moveSheet.value !== "") moveCardToSheet(state.selected, Number(moveSheet.value));
    });
  }
}

function bindEditorDrag(frame, card) {
  let wheelSnapTimer = null;
  frame.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    frame.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY, crop: cropFrom(card), snapped: false };
    const move = (ev) => {
      if (!start.snapped && (Math.abs(ev.clientX - start.x) > 2 || Math.abs(ev.clientY - start.y) > 2)) {
        snapshot();
        start.snapped = true;
      }
      const rect = frame.getBoundingClientRect();
      const scale = rect.width / frame.clientWidth;
      const crop = start.crop;
      const dx = (ev.clientX - start.x) / scale;
      const dy = (ev.clientY - start.y) / scale;
      const px = frame.clientWidth / crop.w;
      const nextX = clamp(crop.x - dx / px, 0, crop.maxX);
      const nextY = clamp(crop.y - dy / px, 0, crop.maxY);
      card.panX = crop.maxX ? (nextX / crop.maxX) * 2 - 1 : 0;
      card.panY = crop.maxY ? (nextY / crop.maxY) * 2 - 1 : 0;
      layoutAll();
    };
    const up = () => {
      frame.removeEventListener("pointermove", move);
      frame.removeEventListener("pointerup", up);
      if (start.snapped) scheduleSave();
    };
    frame.addEventListener("pointermove", move);
    frame.addEventListener("pointerup", up);
  });

  frame.addEventListener("wheel", (event) => {
    event.preventDefault();
    if (!wheelSnapTimer) snapshot();
    clearTimeout(wheelSnapTimer);
    wheelSnapTimer = setTimeout(() => { wheelSnapTimer = null; }, 500);
    card.zoom = clamp(card.zoom * (event.deltaY > 0 ? 0.96 : 1.04), 1, 4);
    const zoom = document.getElementById("zoom");
    if (zoom) zoom.value = String(card.zoom);
    const label = document.getElementById("zoom-label");
    if (label) label.textContent = `${Math.round(card.zoom * 100)}%`;
    layoutAll();
    updateDpiBadge(card);
    scheduleSave();
  }, { passive: false });
}

function layoutFrame(frame, card) {
  const crop = cropFrom(card);
  const img = frame.querySelector("img");
  if (!img || !frame.clientWidth) return false;
  const scale = frame.clientWidth / crop.w;
  img.style.width = `${card.iw * scale}px`;
  img.style.height = `${card.ih * scale}px`;
  img.style.left = `${-crop.x * scale}px`;
  img.style.top = `${-crop.y * scale}px`;
  return true;
}

function layoutAll() {
  let waiting = false;
  document.querySelectorAll("[data-frame]").forEach((frame) => {
    const card = state.cards.find((item) => String(item.uid) === frame.dataset.frame);
    if (!card || !layoutFrame(frame, card)) waiting = true;
  });
  fitAllNameLabels();
  if (waiting) requestAnimationFrame(layoutAll);
}

window.addEventListener("resize", layoutAll);

/* ---------- xuất PDF ---------- */

function namesReady() {
  if (state.exportMode === "merged") {
    if (!state.mergedFilename.trim()) {
      return { ok: false, reason: "Đặt tên cho file PDF gộp trước khi xuất." };
    }
    return { ok: true, reason: `Sẵn sàng xuất 1 file (${state.sheets.length} trang).` };
  }
  const names = state.sheets.map((sheet) => sheet.filename.trim());
  if (names.some((name) => !name)) return { ok: false, reason: "Đặt tên cho từng file trước khi xuất." };
  const keys = names.map((name) => name.toLowerCase());
  if (new Set(keys).size !== keys.length) return { ok: false, reason: "Mỗi file cần một tên khác nhau." };
  return { ok: true, reason: `Sẵn sàng xuất ${state.sheets.length} file PDF.` };
}

function renderExportBar() {
  exportBar.hidden = false;
  const isMerged = state.exportMode === "merged";
  exportBar.innerHTML = `
    <div class="export-inner">
      <div class="export-left">
        <div class="export-options">
          <div class="segmented" role="group" aria-label="Chế độ xuất file">
            <button type="button" class="${!isMerged ? "active" : ""}" data-exp-mode="separate">Tách từng file (9 thẻ/file)</button>
            <button type="button" class="${isMerged ? "active" : ""}" data-exp-mode="merged">Gộp 1 file nhiều trang</button>
          </div>
          <div class="segmented" role="group" aria-label="Màu xuất PDF">
            <button type="button" class="${state.exportColor === "color" ? "active" : ""}" data-exp-color="color">Màu gốc</button>
            <button type="button" class="${state.exportColor === "bw" ? "active" : ""}" data-exp-color="bw">Trắng đen (B&amp;W)</button>
          </div>
          ${!isMerged ? `<button type="button" class="btn-quiet btn-sm" id="auto-name-btn">Gợi ý tên nhanh</button>` : ""}
        </div>
        <div class="file-names">
          ${isMerged ? `
            <label class="single">Tên file PDF gộp (${state.sheets.length} trang · ${totalCards()} thẻ)
              <input id="merged-filename" type="text" maxlength="80" placeholder="vd: bo-the-tcg" value="${esc(state.mergedFilename)}" autocomplete="off">
            </label>
          ` : state.sheets.map((sheet, index) => `
            <label>Trang ${index + 1} (${sheet.cards.length} ảnh)${sheet.isNew ? ' <span class="new-tag">· MỚI</span>' : ""}
              <input data-filename="${index}" type="text" maxlength="80" placeholder="Bắt buộc trước khi xuất" value="${esc(sheet.filename)}" autocomplete="off">
            </label>
          `).join("")}
        </div>
      </div>
      <div class="export-side">
        <button type="button" class="btn-primary" id="export-btn">Xuất PDF</button>
        <p class="export-note" id="export-note"></p>
        <div class="downloads" id="downloads"></div>
      </div>
    </div>
  `;

  exportBar.querySelectorAll("[data-exp-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.exportMode = btn.dataset.expMode;
      renderExportBar();
      scheduleSave();
    });
  });
  exportBar.querySelectorAll("[data-exp-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.exportColor = btn.dataset.expColor;
      renderExportBar();
      scheduleSave();
    });
  });
  const autoName = document.getElementById("auto-name-btn");
  if (autoName) {
    autoName.addEventListener("click", () => {
      state.sheets.forEach((sheet, i) => {
        if (!sheet.filename.trim()) {
          sheet.filename = `tcg-trang-${i + 1}`;
          sheet.isNew = false;
        }
      });
      renderExportBar();
      scheduleSave();
    });
  }
  const mergedInput = document.getElementById("merged-filename");
  if (mergedInput) {
    mergedInput.addEventListener("input", () => {
      state.mergedFilename = mergedInput.value;
      refreshExportState();
      scheduleSave();
    });
  }
  exportBar.querySelectorAll("[data-filename]").forEach((input) => {
    input.addEventListener("input", () => {
      const sheet = state.sheets[Number(input.dataset.filename)];
      sheet.filename = input.value;
      if (input.value.trim()) sheet.isNew = false;
      refreshExportState();
      scheduleSave();
    });
  });
  document.getElementById("export-btn").addEventListener("click", exportPdfs);
  refreshExportState();
}

function refreshExportState() {
  const status = namesReady();
  const button = document.getElementById("export-btn");
  const note = document.getElementById("export-note");
  if (!button || !note) return;
  button.disabled = !status.ok || state.exporting;
  note.textContent = state.exporting ? "Đang xuất…" : status.reason;
  const mergedInput = document.getElementById("merged-filename");
  if (mergedInput) mergedInput.classList.toggle("missing", !mergedInput.value.trim());
  exportBar.querySelectorAll("[data-filename]").forEach((input) => {
    input.classList.toggle("missing", !input.value.trim());
  });
}

function renderCardBitmap(card) {
  const crop = cropFrom(card);
  const canvas = document.createElement("canvas");
  canvas.width = PORTRAIT_PX.w;
  canvas.height = PORTRAIT_PX.h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(card.img, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
  if (state.exportColor === "bw") {
    applyBwLutToContext(ctx, canvas.width, canvas.height, state.bw);
  }
  return canvas.toDataURL("image/jpeg", 0.92).split(",")[1];
}

async function exportPdfs() {
  const status = namesReady();
  if (!status.ok || state.exporting) return;
  state.exporting = true;
  refreshExportState();
  const downloads = document.getElementById("downloads");
  downloads.innerHTML = "";
  try {
    let payload;
    if (state.exportMode === "merged") {
      payload = {
        mode: "merged",
        filename: state.mergedFilename.trim(),
        pages: state.sheets.map((sheet) => ({
          cards: sheet.cards.map((card) => ({
            name: formatCardName(card),
            plate: renderPlate(card).png,
            image: renderCardBitmap(card),
          })),
        })),
      };
    } else {
      payload = {
        mode: "separate",
        files: state.sheets.map((sheet) => ({
          filename: sheet.filename.trim(),
          cards: sheet.cards.map((card) => ({
            name: formatCardName(card),
            plate: renderPlate(card).png,
            image: renderCardBitmap(card),
          })),
        })),
      };
    }
    const response = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Không xuất được PDF.");
    data.files.forEach((file) => {
      const bytes = Uint8Array.from(atob(file.data), (ch) => ch.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.textContent = file.name;
      downloads.appendChild(link);
      link.click();
    });
    document.getElementById("export-note").textContent = `Đã tạo ${data.files.length} file. Nếu bị chặn tải, bấm tên file bên dưới.`;
    notify(`Đã xuất ${data.files.length} file PDF (${state.exportColor === "bw" ? "trắng đen" : "màu gốc"}).`, "ok");
  } catch (err) {
    document.getElementById("export-note").textContent = err.message;
    notify(err.message, "error", 5000);
  } finally {
    state.exporting = false;
    const button = document.getElementById("export-btn");
    if (button) button.disabled = !namesReady().ok;
  }
}

/* ---------- tự lưu nháp IndexedDB ---------- */

function openDb() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("Trình duyệt không hỗ trợ IndexedDB"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function setSaveBadge(text, saving = false) {
  saveStatus.hidden = !text;
  saveStatus.textContent = text;
  saveStatus.classList.toggle("saving", saving);
}

function scheduleSave() {
  setSaveBadge("Đang lưu nháp…", true);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveDraft();
  }, 450);
}

async function saveDraft() {
  try {
    const db = await openDb();
    if (!totalCards()) {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).delete(DB_KEY);
      setSaveBadge("", false);
      return;
    }
    const liveIds = activeCardsSet();
    const cardsData = state.cards
      .filter((c) => liveIds.has(c.uid))
      .map((c) => ({
        uid: c.uid,
        fileName: c.fileName,
        blob: c.blob,
        charName: c.charName,
        formName: c.formName,
        subName: c.subName,
        subSide: c.subSide,
        slot: c.slot,
        zoom: c.zoom,
        panX: c.panX,
        panY: c.panY,
      }));
    const payload = {
      version: 2,
      savedAt: Date.now(),
      cards: cardsData,
      sheets: state.sheets.map((s) => ({
        filename: s.filename,
        isNew: !!s.isNew,
        locked: !!s.locked,
        print: s.print !== false,
        group: s.group ?? null,
        uids: s.cards.map((c) => c.uid),
      })),
      active: state.active,
      selected: state.selected,
      exportMode: state.exportMode,
      mergedFilename: state.mergedFilename,
      exportColor: state.exportColor,
      bw: { ...state.bw },
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put(payload, DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const t = new Date();
    const hh = String(t.getHours()).padStart(2, "0");
    const mm = String(t.getMinutes()).padStart(2, "0");
    setSaveBadge(`Đã lưu nháp ${hh}:${mm}`, false);
  } catch (err) {
    setSaveBadge("", false);
  }
}

async function loadDraft() {
  try {
    const db = await openDb();
    const data = await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readonly");
      const req = tx.objectStore(DB_STORE).get(DB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (!data || !data.cards?.length || !data.sheets?.length) return false;
    await applyLoadedProject(data, false);
    notify(`Đã khôi phục bản nháp (${totalCards()} thẻ).`, "ok");
    return true;
  } catch (err) {
    return false;
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

async function applyLoadedProject(data, fromJson = false) {
  disposeAllCards();
  const idMap = new Map();
  for (const item of data.cards) {
    const blob = fromJson ? await dataUrlToBlob(item.dataUrl) : item.blob;
    if (!blob) continue;
    const card = await createCardFromBlob(blob, item.fileName, item);
    if (card) {
      state.cards.push(card);
      idMap.set(item.uid, card);
    }
  }
  state.sheets = data.sheets
    .map((s) => ({
      filename: s.filename || "",
      isNew: !!s.isNew,
      locked: !!s.locked,
      print: s.print !== false,
      group: s.group ?? null,
      cards: (s.uids || []).map((id) => idMap.get(id)).filter(Boolean),
    }));
  if (!state.sheets.length) {
    showHero();
    return;
  }
  state.active = clamp(data.active || 0, 0, state.sheets.length - 1);
  state.selected = clamp(data.selected || 0, 0, Math.max(0, state.sheets[state.active].cards.length - 1));
  state.exportMode = data.exportMode === "merged" ? "merged" : "separate";
  state.mergedFilename = data.mergedFilename || "";
  state.exportColor = data.exportColor === "bw" ? "bw" : "color";
  if (data.bw) {
    const p = BW_PRESETS[data.bw.preset] || BW_PRESETS.plain;
    state.bw = {
      enabled: !!data.bw.enabled,
      preset: BW_PRESETS[data.bw.preset] ? data.bw.preset : "plain",
      gamma: typeof data.bw.gamma === "number" ? data.bw.gamma : p.gamma,
      brightness: typeof data.bw.brightness === "number" ? data.bw.brightness : p.brightness,
      contrast: typeof data.bw.contrast === "number" ? data.bw.contrast : p.contrast,
      shadowLift: typeof data.bw.shadowLift === "number" ? data.bw.shadowLift : p.shadowLift,
    };
  }
  render();
}

async function exportProjectJson() {
  if (!totalCards()) return;
  try {
    setSaveBadge("Đang đóng gói JSON…", true);
    const liveIds = activeCardsSet();
    const cardsOut = [];
    for (const c of state.cards) {
      if (!liveIds.has(c.uid)) continue;
      cardsOut.push({
        uid: c.uid,
        fileName: c.fileName,
        dataUrl: await blobToDataUrl(c.blob),
        charName: c.charName,
        formName: c.formName,
        subName: c.subName,
        subSide: c.subSide,
        slot: c.slot,
        zoom: c.zoom,
        panX: c.panX,
        panY: c.panY,
      });
    }
    const project = {
      app: "TCG Maker",
      version: 2,
      exportedAt: new Date().toISOString(),
      cards: cardsOut,
      sheets: state.sheets.map((s) => ({
        filename: s.filename,
        isNew: !!s.isNew,
        locked: !!s.locked,
        print: s.print !== false,
        group: s.group ?? null,
        uids: s.cards.map((c) => c.uid),
      })),
      active: state.active,
      selected: state.selected,
      exportMode: state.exportMode,
      mergedFilename: state.mergedFilename,
      exportColor: state.exportColor,
      bw: { ...state.bw },
    };
    const blob = new Blob([JSON.stringify(project)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `tcg-project-${stamp}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setSaveBadge("Đã xuất file .json", false);
    notify("Đã lưu file dự án (.json).", "ok");
  } catch (err) {
    setSaveBadge("", false);
    notify("Không lưu được file dự án.", "error");
  }
}

async function importProjectJson(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.cards) || !Array.isArray(data.sheets)) {
      throw new Error("File JSON không đúng định dạng dự án TCG Maker.");
    }
    if (totalCards()) {
      const ok = await confirmDialog({
        title: "Mở dự án khác?",
        message: "Dự án hiện tại trên màn hình sẽ được thay bằng nội dung trong file .json.",
        confirmText: "Mở dự án",
        danger: true,
      });
      if (!ok) return;
    }
    await applyLoadedProject(data, true);
    scheduleSave();
    notify(`Đã mở dự án (${totalCards()} thẻ).`, "ok");
  } catch (err) {
    notify(err.message || "Không đọc được file dự án.", "error", 5000);
  }
}

/* ---------- màn đầu ---------- */

function showHero() {
  exportBar.hidden = true;
  exportJsonBtn.disabled = true;
  stage.innerHTML = `
    <section class="hero" id="hero">
      <h2>Xếp ảnh &amp; xuất thẻ TCG chuẩn A4</h2>
      <p>Chọn ảnh, kéo thả, dán bằng <strong>Ctrl+V</strong> hoặc dán link ảnh. Hệ thống tự chia <strong>9 thẻ / trang A4 dọc (3×3)</strong> đúng kích thước 6×9 cm, đủ lề in an toàn.</p>
      <div class="hero-actions">
        <button type="button" class="btn-primary" id="hero-create">Chọn ảnh</button>
        <button type="button" class="btn-quiet" id="hero-link">Dán link ảnh</button>
        <button type="button" class="btn-quiet" id="hero-open-json">Mở dự án (.json)</button>
      </div>
      <div class="hero-specs">
        <div><strong>Chuẩn 6 × 9 cm</strong>Ảnh 6×8 cm + dải tên 1 cm, lề 1,5 cm trái/phải.</div>
        <div><strong>Tối ưu in trắng đen</strong>3 preset chống bệt đen + thanh chỉnh Gamma/Shadow.</div>
        <div><strong>Tự động lưu nháp</strong>Lưu bằng IndexedDB + xuất/nhập file .json.</div>
      </div>
    </section>
  `;
  const hero = document.getElementById("hero");
  document.getElementById("hero-create").addEventListener("click", () => fileInput.click());
  document.getElementById("hero-link").addEventListener("click", () => openLinkDialog({ mode: "replace" }));
  document.getElementById("hero-open-json").addEventListener("click", () => jsonInput.click());
  hero.addEventListener("dragover", (event) => {
    event.preventDefault();
    hero.classList.add("dragover");
  });
  hero.addEventListener("dragleave", () => hero.classList.remove("dragover"));
  hero.addEventListener("drop", (event) => {
    event.preventDefault();
    hero.classList.remove("dragover");
    const files = [...event.dataTransfer.files].filter((file) => file.type.startsWith("image/"));
    if (files.length) {
      loadFiles(files, "replace");
      return;
    }
    const links = extractLinks(event.dataTransfer.getData("text/uri-list") || event.dataTransfer.getData("text/plain"));
    if (links.length) openLinkDialog({ mode: "replace", text: links.join("\n") });
  });
}

/* ---------- dán & kéo thả toàn trang ---------- */

document.addEventListener("paste", (event) => {
  if (isTextField(event.target)) return;
  const items = [...(event.clipboardData?.items || [])];
  const files = items
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter(Boolean);
  if (files.length) {
    event.preventDefault();
    loadFiles(files, totalCards() ? "append" : "replace");
    return;
  }
  const links = extractLinks(event.clipboardData?.getData("text"));
  if (links.length) {
    event.preventDefault();
    openLinkDialog({ mode: totalCards() ? "append" : "replace", text: links.join("\n") });
  }
});

document.addEventListener("dragover", (event) => {
  if (!totalCards() || isTextField(event.target) || dragCardIndex != null) return;
  const types = [...(event.dataTransfer?.types || [])];
  if (types.includes("Files") || types.includes("text/uri-list")) event.preventDefault();
});

document.addEventListener("drop", (event) => {
  if (!totalCards() || isTextField(event.target) || dragCardIndex != null) return;
  event.preventDefault();
  const files = [...event.dataTransfer.files].filter((file) => file.type.startsWith("image/"));
  if (files.length) {
    loadFiles(files, "append");
    return;
  }
  const links = extractLinks(event.dataTransfer.getData("text/uri-list") || event.dataTransfer.getData("text/plain"));
  if (links.length) openLinkDialog({ mode: "append", text: links.join("\n") });
});

/* ---------- khởi động ---------- */

(async function init() {
  const restored = await loadDraft();
  if (!restored) showHero();
})();
