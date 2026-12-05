"""Denetlenmiş kaynak kırpımı ve anlatımlardan sürümlü yerel ders oluştur."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from datetime import date
from shutil import copy2

from validate_lessons import validate_lesson

ROOT = Path(__file__).resolve().parent.parent


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, content):
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(content, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("report", type=Path)
    parser.add_argument("name")
    parser.add_argument("--id", required=True)
    parser.add_argument("--version", type=int, default=1)
    parser.add_argument("--options", type=int, choices=(4, 6), required=True)
    parser.add_argument("--count", type=int, required=True)
    parser.add_argument("--date", default=date.today().isoformat())
    args = parser.parse_args()
    if not re.fullmatch(r"ders\d{3,}", args.id) or args.version < 1:
        parser.error("Ders kimliği veya sürümü geçersiz.")
    if not args.pdf.resolve().is_relative_to(ROOT / "kaynak-pdf"):
        parser.error("Kaynağı kaynak-pdf/ klasörüne yerleştir.")
    date.fromisoformat(args.date)
    source_hash = hashlib.sha256(args.pdf.read_bytes()).hexdigest()
    registry = ROOT / "dersler" / "yerel.json"
    entries = read(registry) if registry.exists() else []
    published = read(ROOT / "dersler" / "dersler.json")
    if any(e.get("kaynak_sha256") == source_hash and e["id"] != args.id for e in entries + published):
        parser.error("Bu PDF farklı bir ders kimliğiyle zaten kayıtlı.")
    if any(e["id"] == args.id and e["icerik_surumu"] >= args.version for e in entries + published):
        parser.error("Ders zaten bu sürümde veya daha güncel.")
    crops = read(args.report / "kirpimlar.json")
    content = read(args.report / "anlatimlar.json")
    if len(crops) != args.count or len(content) != args.count:
        parser.error("Kırpım ve gözden geçirilmiş anlatım sayıları beklenen sayıyla eşleşmeli.")
    path = ROOT / "dersler" / args.id / "yerel" / f"v{args.version}"
    images = path / "img"
    images.mkdir(parents=True, exist_ok=True)
    records = []
    for crop, note in zip(crops, content, strict=True):
        number = crop["orijinal_soru_no"]
        if note["no"] != number:
            parser.error(f"Anlatım sırası eşleşmedi: {number}")
        identity = f"{args.id}-s{number:03}"
        choices = []
        for index, letter in enumerate("ABCDEF"[:args.options]):
            spoken = note.get("secenek_metinleri") or [None] * args.options
            choices.append({"id": f"{identity}-{letter.lower()}", "harf": letter,
                            "gorsel": None, "sesli_metin": spoken[index], "koordinatlar": None})
        answer = note["anahtar"]
        pending = note.get("not") is not None
        records.append({
            **crop, "id": identity, "ders_id": args.id, "soru_govdesi": None,
            "orijinal_yonerge": note["yonerge"] or None, "sesli_yonerge": note.get("ses", note["yonerge"]),
            "siklar": choices, "kaynak_cevap": answer, "dogru": None if pending else answer,
            "tur": note["tur"], "aciklama": note["anlatim"], "ikinci_ipucu": note["ipucu"],
            "cozum": None if pending else note["cozum"], "genel_taktik": note["taktik"],
            "dogrulama_durumu": "inceleme_bekliyor" if pending else "kaynak_anahtar",
            "inceleme_notu": note.get("not"), "icerik_surumu": args.version,
        })
        copy2(args.report / crop["gorsel"], path / crop["gorsel"])
    metadata = {"id": args.id, "ad": args.name, "kaynak_pdf": args.pdf.name,
                "kaynak_sha256": source_hash, "soru_sayisi": len(records), "eklenme_tarihi": args.date,
                "icerik_surumu": args.version, "soru_dosyasi": "sorular.json",
                "beceriler": sorted(set(q["tur"] for q in records)), "yayin_durumu": "yerel"}
    write(path / "ders.json", metadata)
    write(path / "sorular.json", records)
    entry = {**metadata, "ders_dosyasi": (path / "ders.json").relative_to(ROOT).as_posix()}
    validate_lesson(ROOT, entry, seen=set())
    write(registry, sorted([e for e in entries if e["id"] != args.id] + [entry], key=lambda e: e["id"]))
    print(f"{args.id}: {len(records)} soru yerel ders listesine eklendi.")


if __name__ == "__main__":
    main()
