"""PDF sayfasını tek gömülü görüntüden kayıpsız al veya render et."""
import argparse
from io import BytesIO
from pathlib import Path

import pymupdf
from PIL import Image


def page_image(document, page):
    images = page.get_image_info(xrefs=True)
    if len(images) == 1:
        info = images[0]
        if info["xref"] and pymupdf.Rect(info["bbox"]) == page.rect and page.rotation == 0:
            data = document.extract_image(info["xref"])
            if not data.get("smask") and tuple(info["transform"]) == (
                page.rect.width, 0, 0, page.rect.height, page.rect.x0, page.rect.y0
            ):
                with Image.open(BytesIO(data["image"])) as original:
                    return original.convert("RGB")
    pixmap = page.get_pixmap(matrix=pymupdf.Matrix(2, 2), alpha=False)
    return Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--thumbnail", type=int)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with pymupdf.open(args.pdf) as document:
        for index, page in enumerate(document, 1):
            image = page_image(document, page)
            if args.thumbnail:
                image.thumbnail((args.thumbnail, args.thumbnail * 2))
            image.save(args.output / f"sayfa-{index:02}.png")


if __name__ == "__main__":
    main()
