/* TCG Maker v2: nạp SAU nameplate.js */
document.head.insertAdjacentHTML("beforeend", `<style>
  .summary, .tabs [data-tab], #stage .sheet-wrap, .sheet-caption { display:none; }
  .workspace { grid-template-columns:200px minmax(260px,420px) minmax(240px,340px) !important; justify-content:center; }
  .pager { display:flex; gap:8px; align-items:center; }
  .map { display:grid; grid-template-columns:repeat(3,1fr); gap:4px; }
  .map button { aspect-ratio:2/3; padding:0; border:1px dashed var(--border-strong); background:var(--panel); cursor:pointer; overflow:hidden; }
  .map img { width:100%; height:100%; object-fit:contain; display:block; }
  .map .on { outline:3px solid var(--accent); }
  .blank { display:flex; flex-direction:column; gap:10px; align-items:center; justify-content:center; min-height:420px; padding:16px; border:2px dashed var(--border-strong); border-radius:12px; text-align:center; }
  .blank.over { border-color:var(--accent); background:rgba(154,52,24,.1); }
  .blank input { width:100%; box-sizing:border-box; }
  .two-tabs { position:fixed; top:0; left:0; right:0; z-index:1200; padding:8px; background:#9a3418; color:#fff; text-align:center; }
  @media (max-width:820px) { .workspace { grid-template-columns:1fr !important; } .sheet-column { order:-2; } .map { width:130px; margin:auto; } }
</style>`);

/* ----- an toàn dữ liệu ----- */
navigator.storage?.persist?.();
if ("BroadcastChannel" in window) {
  const tabs = new BroadcastChannel("tcg-maker");
  tabs.onmessage = (e) => {
    if (e.data === "hello") tabs.postMessage("here");
    if (!document.querySelector(".two-tabs")) document.body.insertAdjacentHTML("afterbegin",
      '<div class="two-tabs" role="alert">TCG Maker đang mở ở 2 tab. Hãy đóng một tab để không ghi đè bản nháp.</div>');
  };
  tabs.postMessage("hello");
}

/* ----- thu ảnh lớn về tối đa 2000 px ----- */
const createBeforeShrink = createCardFromBlob;
createCardFromBlob = async (blob, name, extra) => {
  const bmp = await createImageBitmap(blob).catch(() => null);
  if (bmp && Math.max(bmp.width, bmp.height) > 2000) {
    const k = 2000 / Math.max(bmp.width, bmp.height);
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const type = blob.type === "image/png" ? "image/png" : "image/jpeg";
    blob = await new Promise((done) => c.toBlob(done, type, 0.92));
  }
  bmp?.close();
  return createBeforeShrink(blob, name, extra);
};

/* ----- ô trống để thêm hoặc đổi ảnh ----- */
let blank = null;
function openBlank(sheet, slot, replace = false, undoable = false) {
  if (sheet.locked) return;
  let col = document.querySelector(".preview-col");
  if (!col) {
    col = document.createElement("section");
    col.className = "preview-col";
    document.getElementById("editor").before(col);
  }
  col.innerHTML = `<div class="blank"><strong>${replace ? "Đổi ảnh" : "Thêm thẻ"} · ô ${slot + 1}</strong>
    <span>Thả ảnh hoặc link vào đây, hoặc Ctrl+V</span>
    <button type="button" class="btn" data-b="file">Chọn file</button>
    <input type="text" placeholder="Dán link rồi nhấn Enter">
    ${undoable ? '<button type="button" class="btn-quiet" data-b="undo">↶ Lấy lại thẻ</button>' : ""}
    <button type="button" class="btn-quiet" data-b="cancel">Hủy</button></div>`;
  const box = col.firstChild;
  const files = (list) => {
    const images = [...list].filter((f) => f.type.startsWith("image/"));
    if (!images.length) return false;
    blank = null;
    if (replace) replaceSelectedImage(images[0]);
    else loadInto(images, sheet, slot);
    return true;
  };
  const link = async (text) => {
    const [url] = extractLinks(text);
    if (!url) return notify("Không thấy link ảnh.", "error");
    try { files([await fetchImageFile(url)]); }
    catch (err) { notify("Trang nguồn chặn tải. Hãy lưu ảnh về máy rồi kéo vào.", "error", 5500); }
  };
  blank = { files, link };
  box.querySelector('[data-b="file"]').onclick = () => pickFiles(!replace, files);
  box.querySelector('[data-b="cancel"]').onclick = () => { blank = null; render(); };
  if (undoable) box.querySelector('[data-b="undo"]').onclick = () => { blank = null; undo(); };
  box.querySelector("input").onkeydown = (e) => { if (e.key === "Enter") link(e.target.value); };
  box.ondragover = (e) => { e.preventDefault(); box.classList.add("over"); };
  box.ondragleave = () => box.classList.remove("over");
  box.ondrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    box.classList.remove("over");
    if (!files(e.dataTransfer.files)) link(e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain"));
  };
}
window.addEventListener("paste", (e) => {
  if (!blank || !document.querySelector(".blank") || isTextField(e.target)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const list = [...e.clipboardData.items].filter((i) => i.kind === "file").map((i) => i.getAsFile());
  if (!blank.files(list)) blank.link(e.clipboardData.getData("text"));
}, true);

/* ＋ ở Bộ thẻ cũng dùng ô trống này */
openAdd = (sheet, slot) => {
  state.active = state.sheets.indexOf(sheet);
  state.selected = 0;
  showView("page");
  openBlank(sheet, slot);
};

/* ----- xóa ngay, lấy lại tại chỗ ----- */
deleteSelected = async () => {
  const card = selectedCard(), sheet = state.sheets[state.active];
  if (!card || sheet.locked) return;
  snapshot();
  const slot = card.slot;
  sheet.cards.splice(sheet.cards.indexOf(card), 1);
  state.selected = 0;
  scheduleSave();
  if (!totalCards()) return showHero();
  render();
  openBlank(sheet, slot, false, true);
};

/* ----- màn Sửa thẻ: chuyển trang, bản đồ 3x3 ----- */
function goPage(delta) {
  const next = state.active + delta;
  if (next < 0 || next >= state.sheets.length) return;
  state.active = next;
  state.selected = 0;
  render();
}

function drawMap() {
  const column = stage.querySelector(".sheet-column");
  const sheet = state.sheets[state.active];
  column.querySelector(".map")?.remove();
  const map = document.createElement("div");
  map.className = "map";
  for (let slot = 0; slot < PER_FILE; slot += 1) {
    const card = cardAt(sheet, slot);
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", `Ô ${slot + 1}`);
    if (card) {
      b.innerHTML = `<img alt="" src="${thumb(card)}">`;
      if (card === selectedCard()) b.className = "on";
      b.onclick = () => { state.selected = sheet.cards.indexOf(card); render(); };
    } else {
      b.textContent = sheet.locked ? "" : "＋";
      b.onclick = () => openBlank(sheet, slot);
    }
    map.appendChild(b);
  }
  column.appendChild(map);
}

const renderBeforeV2 = render;
render = () => {
  blank = null;
  renderBeforeV2();
  const tabs = stage.querySelector(".tabs");
  tabs.insertAdjacentHTML("beforeend", `<div class="pager"><button type="button" class="btn-quiet btn-sm">‹</button>
    <span>Trang ${state.active + 1}/${state.sheets.length}</span><button type="button" class="btn-quiet btn-sm">›</button></div>`);
  tabs.querySelectorAll(".pager button").forEach((b, i) => { b.onclick = () => goPage(i ? 1 : -1); });
  drawMap();
  ["add-append", "add-insert", "add-link", "dup-card", "move-prev", "move-next", "move-sheet"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });
  const swap = document.getElementById("swap-image");
  if (swap) {
    const fresh = swap.cloneNode(true);
    swap.replaceWith(fresh);
    fresh.onclick = () => openBlank(state.sheets[state.active], selectedCard().slot, true);
  }
};

const labelBeforeV2 = updateCardNameLabel;
updateCardNameLabel = (card) => {
  labelBeforeV2(card);
  if (card === selectedCard()) {
    const img = stage.querySelector(".map .on img");
    if (img) img.src = thumb(card);
  }
};

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (document.querySelector(".modal-overlay")) document.querySelector(".ex-overlay")?.remove();
    else if (document.querySelector(".ov")) showView("page");
    else if (blank) render();
  } else if (e.key === "Delete" && !document.querySelector(".ov, .modal-overlay") && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
    deleteSelected();
  }
});
