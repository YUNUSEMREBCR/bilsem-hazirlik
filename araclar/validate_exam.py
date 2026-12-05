"""Independent validation for original exams. Reads only the original-exam tree."""
import argparse
from collections import Counter
import hashlib
import json
from math import ceil
from pathlib import Path
import re
from xml.etree import ElementTree as ET

from generators.verify_logic import select

ROOT = Path(__file__).resolve().parents[1] / "olusturulan-sinavlar"
QUOTAS = {"analoji":8,"matris":7,"oruntu":6,"donusum":5,"dikkat":5,"sayi":5,"butun":4,"mantik":4,"katlama":3,"yon":3}
DIFFICULTY = {"baslangic":15,"orta":25,"ileri":10}


def digest(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode()).hexdigest()


def fingerprint(family, parameters, shown):
    content = {key:value for key,value in parameters.items() if key not in {"wrong","options","count","labels"}}
    if family in {"analoji","dikkat","oruntu","mantik","yon"} and parameters.get("op") not in {"steady","ramp","code"}:
        rename = {}
        def normalized(value):
            if isinstance(value,str) and re.fullmatch(r"[A-Z-]+",value):
                return "".join("-" if char == "-" else rename.setdefault(char,str(len(rename))) for char in value)
            if isinstance(value,list):
                return [normalized(item) for item in value]
            if isinstance(value,dict):
                return {normalized(k):normalized(v) for k,v in value.items()}
            return value
        content = normalized(content)
    return digest([family, content])


def verify_art(path):
    ns = "{http://www.w3.org/2000/svg}"
    root = ET.parse(path).getroot()
    allowed = {"svg","rect","line","polygon","circle","text","g","path","polyline"}
    assert root.tag == ns + "svg" and root.get("viewBox"), path
    for tag in root.iter():
        assert tag.tag.startswith(ns) and tag.tag.removeprefix(ns) in allowed, path
        for key,value in tag.attrib.items():
            assert key not in {"href","style"} and not key.startswith(("on","{")) and "url(" not in value.lower(), path
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate_question(row, folder, art=True):
    identity = row["id"]
    family = row["mantik_kurali"]["aile"]
    model = row["uretim_parametreleri"]
    shown = row["gosterilen_model"]
    options = row["siklar"]
    values = [choice["model"] for choice in options]
    letters = [choice["harf"] for choice in options]
    assert len(values) in (4,6) and len(set(values)) == len(values) and "".join(letters) == "ABCDEF"[:len(values)], identity
    assert all(choice["id"] == identity+"-"+choice["harf"].lower() for choice in options), identity
    assert row["fingerprint"] == fingerprint(family,model,shown), identity
    fits = select(family,model,values,shown)
    if sum(fits) != 1 or letters[fits.index(True)] != row["dogru"]:
        raise ValueError(f"{identity}: seçenekler bağımsız çözümü karşılamıyor {list(zip(letters,values,fits))}")
    description = re.findall(r"\b[\w]+\b",row["aciklama"])
    if not 18 <= len(description) <= 39:
        raise ValueError(f"{identity}: düşünme metni {len(description)} kelime")
    assert all(row[field].strip() for field in ("orijinal_yonerge","sesli_yonerge","ikinci_ipucu","cozum","genel_taktik")), identity
    assert not re.search(r"\b[A-F]\s*(?:şıkk|seçene|harf)",row["aciklama"]+" "+row["ikinci_ipucu"]), identity
    if art:
        hashes = []
        for name in [row["gorsel"], *(choice["gorsel"] for choice in options)]:
            path = (folder / name).resolve()
            assert path.is_relative_to(folder.resolve()), identity
            hashes.append(verify_art(path))
        if len(set(hashes[1:])) != len(options):
            raise ValueError(f"{identity}: birbirinin aynısı seçenek çizimi")
    return {letter: valid for letter,valid in zip(letters,fits)}


def validate_exam(identifier, version=1):
    folder = ROOT / identifier / f"v{version}"
    metadata = json.loads((folder/"sinav.json").read_text(encoding="utf-8"))
    questions = json.loads((folder/metadata["soru_dosyasi"]).read_text(encoding="utf-8"))
    assert len(questions) == metadata["soru_sayisi"] == 50
    assert metadata["arastirma_surumu"] >= 1 and (ROOT/"research.md").is_file()
    assert Counter(q["mantik_kurali"]["aile"] for q in questions) == QUOTAS
    assert Counter(q["zorluk"] for q in questions) == DIFFICULTY
    assert len({q["fingerprint"] for q in questions}) == len(questions)
    assert len({q["aciklama"] for q in questions}) == len(questions)
    assert len({q["ikinci_ipucu"] for q in questions}) == len(questions)
    external = set()
    for other in ROOT.glob("sinav*/v*/sorular.json"):
        if other.parent.parent.name != identifier:
            external.update(q["fingerprint"] for q in json.loads(other.read_text(encoding="utf-8")))
    assert not (external & {q["fingerprint"] for q in questions})
    methods = Counter()
    by_size = {}
    verdicts = []
    for index, question in enumerate(questions,1):
        assert question["id"] == f"{identifier}-s{index:03}" and question["orijinal_soru_no"] == index
        assert question["sinav_id"] == identifier and question["icerik_surumu"] == version
        report = validate_question(question, folder)
        assert question["dogrulama_durumu"] == "programatik_onayli"
        methods[question["dogrulama_durumu"]] += 1
        by_size.setdefault(len(report), Counter())[question["dogru"]] += 1
        verdicts.append({"soru_id":question["id"],"seçenekler":report,"sonuç":"tek doğru"})
    assert methods["programatik_onayli"] >= ceil(.9 * len(questions))
    for size, counts in by_size.items():
        frequencies = [counts[letter] for letter in "ABCDEF"[:size]]
        assert max(frequencies)-min(frequencies) <= 1, counts
    return {"programatik": methods["programatik_onayli"], "ayri": 0, "zorluk": DIFFICULTY,
            "beceriler": QUOTAS, "harf_dagilimi": by_size, "kararlar": verdicts}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("id", nargs="?", default="sinav001")
    parser.add_argument("--version", type=int, default=1)
    args = parser.parse_args()
    if not re.fullmatch(r"sinav\d{3,}",args.id) or args.version < 1:
        parser.error("Geçersiz sınav kimliği veya sürüm.")
    result = validate_exam(args.id,args.version)
    print(f"{args.id}: {result['programatik']} soru bağımsız programatik doğrulamadan geçti.")
