"""Tạo biểu tượng PWA (cần Pillow): python tools/gen_icons.py"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
BLUE = (29, 78, 216)
BLUE_DARK = (23, 54, 160)
WHITE = (255, 255, 255)
YELLOW = (250, 204, 21)
SS = 4  # siêu lấy mẫu để viền mượt


def draw_icon(size: int, maskable: bool) -> Image.Image:
    s = size * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, s, s], fill=BLUE)
        scale, off = 0.72, 0.14  # nội dung nằm trong vùng an toàn 80%
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=BLUE)
        scale, off = 0.9, 0.05

    def p(x, y):
        return (int((off + x * scale) * s), int((off + y * scale) * s))

    # Bóng gáy sách
    d.polygon([p(0.17, 0.36), p(0.5, 0.42), p(0.83, 0.36), p(0.83, 0.82), p(0.5, 0.88), p(0.17, 0.82)], fill=BLUE_DARK)
    # Hai trang sách
    d.polygon([p(0.18, 0.32), p(0.48, 0.38), p(0.48, 0.82), p(0.18, 0.76)], fill=WHITE)
    d.polygon([p(0.52, 0.38), p(0.82, 0.32), p(0.82, 0.76), p(0.52, 0.82)], fill=WHITE)
    # Dòng chữ trên trang
    lw = max(SS, int(s * 0.022))
    for i in range(3):
        y = 0.47 + i * 0.09
        d.line([p(0.24, y), p(0.42, y + 0.035)], fill=(180, 196, 240), width=lw)
        d.line([p(0.58, y + 0.035), p(0.76, y)], fill=(180, 196, 240), width=lw)
    # Điểm "số" phía trên
    for i, x in enumerate((0.38, 0.5, 0.62)):
        r = 0.045 * scale * s
        cx, cy = p(x, 0.17 if i == 1 else 0.21)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=YELLOW)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    draw_icon(192, False).save(OUT / "icon-192.png")
    draw_icon(512, False).save(OUT / "icon-512.png")
    draw_icon(512, True).save(OUT / "icon-maskable-512.png")
    # Apple không hỗ trợ nền trong suốt: dùng bản tràn viền
    draw_icon(180, True).convert("RGB").save(OUT / "apple-touch-icon.png")
    print("Đã tạo biểu tượng trong", OUT)


if __name__ == "__main__":
    main()
