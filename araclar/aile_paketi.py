"""Yerel dersleri, telefon tarayıcısında açılabilen özel bir aile paketine koyar."""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "reports/local/bilsem-aile.json"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    lessons = []
    for entry in read(ROOT / "dersler/yerel.json"):
        path = ROOT / entry["ders_dosyasi"]
        metadata = read(path)
        records = read(path.parent / metadata["soru_dosyasi"])
        images = {}
        for image in (path.parent / "img").glob("*.png"):
            encoded = base64.b64encode(image.read_bytes()).decode("ascii")
            images["img/" + image.name] = "data:image/png;base64," + encoded
        lessons.append(dict(metadata=metadata, records=records, images=images))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(dict(format="bilsem-aile-v1", lessons=lessons),
                                 ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
