"""Build a versioned draft from an authored, independent original question bank."""
import argparse
from collections import Counter
from datetime import date
import json
from math import isqrt
from pathlib import Path
from random import Random
import re

from generators.draw import illustration, option_art
from generators.models import CATEGORIES, GLYPHS, LETTERS, build
from validate_exam import ROOT, fingerprint, validate_question

SOURCE = Path(__file__).resolve().parent / "generators"


def write(path, data):
    temporary = path.with_suffix(path.suffix+".tmp")
    temporary.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    temporary.replace(path)


def published_entry(meta, version, state):
    identifier = meta["id"]
    return {**meta,"yayin_durumu":state,
            "sinav_dosyasi":f"olusturulan-sinavlar/{identifier}/v{version}/sinav.json"}


def option_slots(rows, seed):
    random = Random(seed)
    pools = {}
    for size, count in Counter(row["model"].get("count",4) for row in rows).items():
        pool = [i % size for i in range(count)]
        random.shuffle(pool)
        pools[size] = pool
    return [pools[row["model"].get("count",4)].pop() for row in rows]


def describe(kind,value):
    if kind == "glyphs":
        return ", ".join(GLYPHS[mark] for mark in value)
    if kind == "number":
        return str(value)
    if kind in ("bits","tile","punch"):
        columns = 3 if kind == "bits" else isqrt(len(value))
        cells = []
        for i,mark in enumerate(value):
            if mark != "0":
                row,column = divmod(i,columns)
                name = ("Delik" if kind == "punch" else "İşaret") if mark == "1" else GLYPHS[mark].capitalize()
                cells.append(f"{name}, sıra {row+1} sütun {column+1}")
        return ". ".join(cells) or "Bütün hücreler boş"
    return None


def read_diagram(rows):
    narration = []
    for i,row in enumerate(rows,1):
        parts = []
        for item in row:
            kind, data = item["kind"], item["data"]
            if kind in ("arrow","unknown","mirror","fold","holes","cubes"):
                continue
            if kind == "heightmap":
                description = ". ".join(f"Sıra {r+1}, "+", ".join(map(str,data[r*3:r*3+3])) for r in range(3))
            elif kind == "route":
                start_row,start_col = data["start"]
                location = f"Başlangıç sıra {start_row+1}, sütun {start_col+1}"
                description = location+". "+describe("tile",data["map"].replace("-","0"))
            elif kind == "transform":
                description = describe("tile",data["tile"])
            elif kind == "step_number":
                description = ", ".join("boş" if x=="?" else str(x) for x in data)
            elif kind == "step_glyphs":
                description = ", ".join("boş" if x=="?" else GLYPHS[x] for x in data)
            else:
                description = describe(kind,data)
            if description:
                prefix = item["label"] + ". " if item["label"] else ""
                parts.append(prefix+description)
        if parts:
            prefix = f"Görsel satır {i}. " if len(rows) > 1 else ""
            narration.append(prefix+". ".join(parts))
    return ". ".join(narration)


def draft_rows(bank, identifier, version, seed):
    random = Random(seed)
    rows = []
    arts = {}
    for number,(item,slot) in enumerate(zip(bank,option_slots(bank,seed),strict=True),1):
        identity = f"{identifier}-s{number:03}"
        p = item["model"]
        family = item["aile"]
        panels,kind,answer,wrong = build(family,p)
        if family == "katlama":
            kind = "punch"
        negatives = list(dict.fromkeys(str(v) for v in wrong if str(v) != answer))
        wanted = p.get("count",4) - 1
        if len(negatives) < wanted:
            raise ValueError(f"{identity}: geçerli çeldirici sayısı yetersiz {negatives}")
        options = random.sample(negatives, wanted)
        options.insert(slot,answer)
        if family in ("analoji","matris"):
            shown = [[part["data"] for part in line if part["kind"] != "arrow"] for line in panels[:-1]]
        elif family == "oruntu":
            shown = panels[0][0]["data"]
        else:
            shown = None
        arts[f"img/s{number:03}.svg"] = illustration(panels)
        diagram = "" if item.get("ses") or family == "sayi" else read_diagram(panels)
        speech = item.get("ses",item["yonerge"]) + (" " + diagram + "." if diagram else "")
        choices = []
        for letter,value in zip(LETTERS,options):
            image = f"img/s{number:03}-{letter.lower()}.svg"
            arts[image] = option_art(kind,value)
            choices.append({"id":identity+"-"+letter.lower(),"harf":letter,"gorsel":image,
                            "sesli_metin":describe(kind,value),"koordinatlar":None,"model":value})
        row = {
            "id":identity,"icerik_turu":"olusturulan_sinav","sinav_id":identifier,
            "icerik_surumu":version,"degerlendirme_surumu":item.get("degerlendirme_surumu",1),
            "orijinal_soru_no":number,"tur":CATEGORIES[family],"zorluk":item["zorluk"],
            "gorsel":f"img/s{number:03}.svg","soru_govdesi":None,"siklar":choices,"dogru":LETTERS[slot],
            "orijinal_yonerge":item["yonerge"],"sesli_yonerge":speech,
            "aciklama":item["dusun"],"ikinci_ipucu":item["ipucu"],"cozum":item["cozum"],
            "genel_taktik":item["taktik"],"mantik_kurali":{"aile":family,"aciklama":item["kural"]},
            "uretim_parametreleri":p,"gosterilen_model":shown,"seed":seed,
            "fingerprint":fingerprint(family,p,shown),
            "dogrulama_yontemi":"Bağımsız seçenek taraması","dogrulama_durumu":"programatik_onayli",
            "dogrulama_notu":"Bütün seçenekler tarandı. Tek doğru sonuç bulundu.",
        }
        validate_question(row, ROOT, art=False)
        rows.append(row)
    return rows,arts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--id", default="sinav001")
    parser.add_argument("--bank", default="karma001")
    parser.add_argument("--version", type=int, default=1)
    parser.add_argument("--seed", type=int, default=602026)
    parser.add_argument("--date", required=True)
    args = parser.parse_args()
    if not re.fullmatch(r"sinav\d{3,}",args.id) or not re.fullmatch(r"[a-z0-9_-]+",args.bank) or args.version < 1:
        parser.error("Geçersiz kimlik, banka veya sürüm.")
    date.fromisoformat(args.date)
    registry = ROOT / "sinavlar.json"
    index = json.loads(registry.read_text(encoding="utf-8"))
    if any(entry["id"] == args.id and entry["yayin_durumu"] == "hazir" and entry["icerik_surumu"] >= args.version for entry in index):
        parser.error("Hazır sınavı yeniden yazmak yerine yeni içerik sürümü kullan.")
    rows = [item for path in sorted((SOURCE/args.bank).glob("parti-*.json"))
            for item in json.loads(path.read_text(encoding="utf-8"))]
    if not rows:
        parser.error("Banka bulunamadı.")
    questions, arts = draft_rows(rows,args.id,args.version,args.seed)
    folder = ROOT / args.id / f"v{args.version}"
    (folder/"img").mkdir(parents=True,exist_ok=True)
    for name,svg in arts.items():
        (folder/name).write_text(svg,encoding="utf-8")
    metadata = {"id":args.id,"ad":f"Karma Deneme {int(args.id[5:])}","soru_sayisi":len(rows),
                "eklenme_tarihi":args.date,"icerik_surumu":args.version,"soru_dosyasi":"sorular.json",
                "arastirma_surumu":1,"arastirma_tarihi":"2026-12-06","icerik_turu":"olusturulan_sinav",
                "zorluk":Counter(q["zorluk"] for q in questions),"beceriler":sorted({q["tur"] for q in questions}),
                "seed":args.seed,"yayin_durumu":"taslak"}
    write(folder/"sinav.json",metadata)
    write(folder/"sorular.json",questions)
    if not any(entry["id"] == args.id and entry["yayin_durumu"] == "hazir" for entry in index):
        write(registry,[entry for entry in index if entry["id"] != args.id]+[published_entry(metadata,args.version,"taslak")])
    print(f"{args.id} · {len(questions)} soru, {len(arts)} SVG · taslak")


if __name__ == "__main__":
    main()
