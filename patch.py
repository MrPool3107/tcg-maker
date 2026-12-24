"""Đặt cạnh tcg_maker.py rồi chạy một lần: python patch.py (có tạo bản .bak)."""
import re
from pathlib import Path

base = Path(__file__).resolve().parent


def sub(text, pattern, repl, count, label):
    new, n = re.subn(pattern, repl, text, flags=re.M | re.S)
    if n != count:
        raise SystemExit(f"Không sửa được '{label}' (thấy {n}, cần {count}). Chưa ghi file nào.")
    return new


paths = [base / "tcg_maker.py", base / "web" / "app.js", base / "web" / "index.html"]
py, js, html = [p.read_text(encoding="utf-8") for p in paths]
if "renderPlate" in js:
    raise SystemExit("Đã vá rồi.")

py = sub(py, r"IMG_H_CM = CARD_H_CM - NAME_H_CM", "IMG_H_CM = CARD_H_CM - 0.7", 1, "py: chiều cao ảnh")
py = sub(py, r"y \+ name_h, width=w", "y + h - img_h, width=w", 1, "py: vị trí ảnh")
py = sub(py, r"        pdf\.setStrokeColorRGB\(0\.08.*?(?=    filled = len\(cards\))",
         '''        pdf.setStrokeColorRGB(0.08, 0.08, 0.08)
        pdf.setLineWidth(0.02 * cm)
        pdf.rect(x, y, w, h, stroke=1, fill=0)
        pdf.drawImage(ImageReader(card["plate"]), x, y, width=w, height=1.1 * cm, mask="auto")

''', 1, "py: khung tên")
py = sub(py, r'cards\.append\(\{"name": name, "image": decode_image\(card\.get\("image", ""\)\)\}\)',
         '''plate = Image.open(io.BytesIO(base64.b64decode(card.get("plate", ""))))
        cards.append({"name": name, "image": decode_image(card.get("image", "")), "plate": plate.convert("RGBA")})''',
         1, "py: đọc khung tên")

js = sub(js, r"const IMG_H_CM = CARD_H_CM - NAME_H_CM;", "const IMG_H_CM = CARD_H_CM - 0.7;", 1, "js: chiều cao ảnh")
js = sub(js, r"h: 945 \}", "h: 980 }", 1, "js: pixel ảnh")
js = sub(js, r"^([ \t]*)formName: (c|old)\.formName,",
         r"\1formName: \2.formName,\n\1subName: \2.subName,\n\1subSide: \2.subSide,", 4, "js: lưu trường mới")
js = sub(js, r'formName: extra\.formName \|\| "",',
         'formName: extra.formName || "",\n      subName: extra.subName || "",\n      subSide: extra.subSide || "before",',
         1, "js: tạo thẻ")
js = sub(js, r"fresh\.formName = old\.formName;",
         "fresh.formName = old.formName;\n  fresh.subName = old.subName;\n  fresh.subSide = old.subSide;",
         1, "js: đổi ảnh")
js = sub(js, r"name: formatCardName\(card\),", "name: formatCardName(card),\n            plate: renderPlate(card).png,",
         2, "js: xuất PDF")

html = sub(html, r'<script src="app\.js"></script>',
           '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@800&display=swap">\n'
           '  <script src="app.js"></script>\n  <script src="nameplate.js"></script>', 1, "html")

for path, text in zip(paths, [py, js, html]):
    path.with_name(path.name + ".bak").write_bytes(path.read_bytes())
    path.write_text(text, encoding="utf-8")
print("Xong. Chạy lại: python tcg_maker.py")