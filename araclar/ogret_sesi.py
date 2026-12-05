"""Create Turkish teacher MP3s locally for published lessons and exams."""
import ctypes as c
import json
from pathlib import Path

import espeakng_loader
import lameenc

ROOT = Path(__file__).resolve().parents[1]


def main():
    engine = espeakng_loader.load_library()
    data_dir = Path(espeakng_loader.get_data_path()).parent
    rate = engine.espeak_Initialize(2, 0, str(data_dir).encode(), 0)
    if rate <= 0 or engine.espeak_SetVoiceByName(b"tr") != 0:
        raise RuntimeError("Turkish voice unavailable")
    engine.espeak_SetParameter(1, 155, 0)
    chunks = []

    @c.CFUNCTYPE(c.c_int, c.POINTER(c.c_short), c.c_int, c.c_void_p)
    def collect(samples, size, events):
        if samples and size:
            chunks.append(c.string_at(samples, size * 2))
        return 0

    engine.espeak_SetSynthCallback(collect)
    for manifest in ["dersler/dersler.json", "olusturulan-sinavlar/sinavlar.json"]:
        for entry in json.loads((ROOT / manifest).read_text(encoding="utf8")):
            folder = (ROOT / (entry.get("ders_dosyasi") or entry["sinav_dosyasi"])).parent
            output = folder / "ses"
            output.mkdir(exist_ok=True)
            for question in json.loads((folder / entry["soru_dosyasi"]).read_text(encoding="utf8")):
                target = output / (question["id"] + ".mp3")
                if target.exists():
                    continue
                chunks.clear()
                text = (question["sesli_yonerge"] + " " + question["aciklama"]).encode("utf8")
                if engine.espeak_Synth(text, len(text)+1, 0, 1, 0, 1, None, None) or not chunks:
                    raise RuntimeError(question["id"])
                encoder = lameenc.Encoder()
                encoder.set_in_sample_rate(rate)
                encoder.set_channels(1)
                encoder.set_bit_rate(48)
                encoder.set_quality(2)
                pcm = b"".join(chunks)
                if not any(pcm):
                    raise RuntimeError("Silent recording " + question["id"])
                target.write_bytes(encoder.encode(pcm) + encoder.flush())


if __name__ == "__main__":
    main()
