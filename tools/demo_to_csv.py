"""Xuất câu hỏi mẫu trong data/demo.json ra CSV đúng cột của tab CauHoi:
python tools/demo_to_csv.py  ->  apps-script/cau-hoi-mau.csv
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HEADERS = ["ma_cau", "nhom", "chuyen_de", "muc", "cau_hoi", "A", "B", "C", "D", "dap_an", "giai_thich", "can_cu"]


def main() -> None:
    data = json.loads((ROOT / "data" / "demo.json").read_text(encoding="utf-8"))
    out = ROOT / "apps-script" / "cau-hoi-mau.csv"
    with out.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(HEADERS)
        for q in data["questions"]:
            opts = (q["options"] + ["", "", "", ""])[:4]
            w.writerow([q["id"], q["group"], q.get("topic", ""), q["level"], q["q"], *opts, "ABCD"[q["answer"]], q.get("explain", ""), q.get("ref", "")])
    print(f"Đã ghi {len(data['questions'])} câu vào {out}")


if __name__ == "__main__":
    main()
