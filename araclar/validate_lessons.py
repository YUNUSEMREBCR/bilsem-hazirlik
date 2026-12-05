"""Ders dosyalarını, görsel yollarını, cevap durumunu ve içerik sırasını doğrula."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def relative_file(root, value):
    require(isinstance(value, str) and value and not Path(value).is_absolute(), f"Geçersiz yol: {value}")
    path = (root / value).resolve()
    require(path.is_relative_to(root.resolve()) and path.is_file(), f"Dosya bulunamadı: {value}")
    return path


def validate_lesson(root, entry, seen):
    lesson_id = entry["id"]
    version = entry["icerik_surumu"]
    meta_path = relative_file(root, entry["ders_dosyasi"])
    metadata = read(meta_path)
    for key in ("id", "icerik_surumu", "soru_sayisi", "kaynak_sha256"):
        require(entry[key] == metadata[key], f"{lesson_id}: manifesto {key} uyuşmuyor.")
    require(re.fullmatch(r"[a-f0-9]{64}", metadata["kaynak_sha256"]), f"{lesson_id}: geçersiz SHA-256.")
    rows = read(relative_file(meta_path.parent, metadata["soru_dosyasi"]))
    require(len(rows) == metadata["soru_sayisi"], f"{lesson_id}: soru sayısı uyuşmuyor.")
    copy_check = set()
    images_seen = set()
    result = Counter()
    previous = 0
    previous_page = 0
    for row in rows:
        number = row["orijinal_soru_no"]
        identity = row["id"]
        require(number > previous and identity == f"{lesson_id}-s{number:03}" and identity not in seen,
                f"{identity}: sıra veya kimlik geçersiz.")
        require(row["icerik_surumu"] == version and row["ders_id"] == lesson_id, f"{identity}: sürüm uyuşmuyor.")
        page = row["kaynak_sayfa"]
        require(isinstance(page, int) and page >= max(1, previous_page), f"{identity}: kaynak sayfa sırası geçersiz.")
        previous_page = page
        if row.get("kaynak_kirpim") is not None:
            x0, y0, x1, y1 = row["kaynak_kirpim"]
            require(0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1, f"{identity}: kaynak kırpımı geçersiz.")
        previous = number
        seen.add(identity)
        letters = [option["harf"] for option in row["siklar"]]
        require(len(letters) >= 2 and len(set(letters)) == len(letters), f"{identity}: seçenekler geçersiz.")
        require(len({option["id"] for option in row["siklar"]}) == len(letters), f"{identity}: seçenek kimliği tekrarı.")
        for image in [row["gorsel"], row["soru_govdesi"], *(option["gorsel"] for option in row["siklar"])]:
            if image is not None:
                relative_file(meta_path.parent, image)
        source_image = relative_file(meta_path.parent, row["gorsel"])
        digest = hashlib.sha256(source_image.read_bytes()).hexdigest()
        require(digest not in images_seen, f"{identity}: soru görseli tekrarlanıyor.")
        images_seen.add(digest)
        for option in row["siklar"]:
            if option.get("koordinatlar") is not None:
                x0, y0, x1, y1 = option["koordinatlar"]
                require(0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1, f"{identity}: seçenek koordinatları geçersiz.")
        for field in ("sesli_yonerge", "aciklama", "ikinci_ipucu", "genel_taktik"):
            require(isinstance(row[field], str) and row[field].strip(), f"{identity}: {field} eksik.")
        for field in ("aciklama", "ikinci_ipucu"):
            text = " ".join(row[field].casefold().split())
            require(text not in copy_check, f"{identity}: tekrar eden {field}.")
            copy_check.add(text)
        status = row["dogrulama_durumu"]
        require(status in ("kaynak_anahtar", "veli_onayli", "inceleme_bekliyor"), f"{identity}: geçersiz cevap durumu.")
        if status == "inceleme_bekliyor":
            require(row["dogru"] is None and row["cozum"] is None and row["inceleme_notu"], f"{identity}: inceleme kaydı eksik.")
        else:
            require(row["dogru"] in letters and row["cozum"], f"{identity}: puanlanabilir veri eksik.")
            if status == "kaynak_anahtar":
                require(row["dogru"] == row["kaynak_cevap"], f"{identity}: kaynak cevabı uyuşmuyor.")
            else:
                require(row.get("veli_onay_kaynagi"), f"{identity}: onay kaynağı eksik.")
        result[status] += 1
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent
    manifest = root / "dersler" / ("yerel.json" if args.local else "dersler.json")
    seen = set()
    entries = read(manifest)
    for entry in entries:
        print(entry["id"], dict(validate_lesson(root, entry, seen)))
    print(f"{len(entries)} ders, {len(seen)} soru doğrulandı.")


if __name__ == "__main__":
    main()
