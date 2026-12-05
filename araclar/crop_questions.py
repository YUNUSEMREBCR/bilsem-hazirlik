"""Onaylanacak kırpım koordinatlarından yerel PNG ve contact sheet üret."""
import argparse
import json
from math import ceil
from pathlib import Path

import pymupdf
from PIL import Image, ImageDraw

from pdf_render import page_image


def crop(pdf, layout, output, report):
    output.mkdir(parents=True, exist_ok=True)
    report.mkdir(parents=True, exist_ok=True)
    records = []
    sheets = []
    with pymupdf.open(pdf) as document:
        for spec in layout:
            source_page = spec["sayfa"]
            image = page_image(document, document[source_page - 1])
            for box in spec["kutular"]:
                x0, y0, x1, y1 = box
                if not (0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1):
                    raise ValueError(f"Geçersiz kırpım {source_page}: {box}")
                bounds = (int(x0 * image.width), int(y0 * image.height),
                          ceil(x1 * image.width), ceil(y1 * image.height))
                question = image.crop(bounds)
                number = len(records) + 1
                filename = f"s{number:03}.png"
                question.save(output / filename)
                records.append({"orijinal_soru_no": number, "kaynak_sayfa": source_page,
                                "kaynak_kirpim": box, "gorsel": f"img/{filename}"})
                question.thumbnail((280, 265), Image.Resampling.LANCZOS)
                sheets.append((number, question))
    for start in range(0, len(sheets), 10):
        batch = sheets[start:start + 10]
        sheet = Image.new("RGB", (4 * 300, ceil(len(batch) / 4) * 300), "#e2e8f0")
        draw = ImageDraw.Draw(sheet)
        for index, (number, image) in enumerate(batch):
            x, y = (index % 4) * 300 + 10, (index // 4) * 300 + 10
            draw.text((x, y), f"Soru {number:02}", fill="black")
            sheet.paste(image, (x, y + 18))
        sheet.save(report / f"contact-{start + 1:03}-{start + len(batch):03}.png")
    (report / "kirpimlar.json").write_text(json.dumps(records, indent=2), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("layout", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("report", type=Path)
    args = parser.parse_args()
    crop(args.pdf, json.loads(args.layout.read_text(encoding="utf-8-sig")), args.output, args.report)


if __name__ == "__main__":
    main()
