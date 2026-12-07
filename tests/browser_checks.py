"""Chromium ile gerçek yerel derslerin alt dizin ve arayüz kontrolleri."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit, urlunsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PREFIX = "/bilsem-hazirlik/"
SHOTS = ROOT / "reports/local/ekranlar"
VIEWPORTS = [(390, 844), (430, 932), (768, 1024), (1024, 768), (1366, 768), (1440, 900)]


class PagesHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        parts = urlsplit(self.path)
        if not parts.path.startswith(PREFIX):
            self.send_error(404)
            return
        remainder = parts.path.removeprefix(PREFIX)
        if remainder.startswith(("kaynak-pdf/", "reports/")):
            self.send_error(404)
            return
        if getattr(self.server, "fail_asset", None) == remainder:
            self.send_error(503)
            return
        version = getattr(self.server, "lesson_version", 1)
        if version == 2 and remainder == "dersler/yerel.json":
            registry = json.loads((ROOT / remainder).read_text(encoding="utf-8"))
            registry[0]["icerik_surumu"] = 2
            registry[0]["ders_dosyasi"] = registry[0]["ders_dosyasi"].replace("/v1/", "/v2/")
            self.send_json(registry)
            return
        if version == 2 and remainder.startswith("dersler/ders001/yerel/v2/"):
            remainder = remainder.replace("/v2/", "/v1/")
            if remainder.endswith(".json"):
                data = json.loads((ROOT / remainder).read_text(encoding="utf-8"))
                for item in data if isinstance(data, list) else [data]:
                    item["icerik_surumu"] = 2
                self.send_json(data)
                return
        self.path = urlunsplit(("", "", "/" + remainder, parts.query, ""))
        super().do_GET()

    def log_message(self, format, *args):
        pass

    def send_json(self, data):
        body = json.dumps(data).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def render_cases(browser, base):
    for width, height in VIEWPORTS:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        for name, path, heading in [("ana", "", "Örnek Sorular"),
                                    ("ders", "#/ders/ders001", "Ders 1 — Genel Yetenek 4"),
                                    ("soru", "#/calis/ders001?set=1", "Soru 1 / 50")]:
            page.goto(base + path)
            expect(page.get_by_role("heading", name=heading, exact=True)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, name)
            if name == "soru":
                expect(page.locator(".choice")).to_have_count(6)
                assert page.locator(".choice").first.bounding_box()["height"] >= 64
                page.locator(".question-sheet img").evaluate("image => image.decode()")
            page.screenshot(path=SHOTS / f"{width}x{height}-{name}.png", full_page=True)
        page.close()


def first_lesson(browser, base):
    context = browser.new_context(accept_downloads=True)
    page = context.new_page()
    problems = []
    page.on("pageerror", lambda error: problems.append(str(error)))
    page.add_init_script("""(() => {
      window.speechEvents = [];
      window.Audio = class extends Audio { constructor(url) { super(url); window.teacherAudio = this; } };
      speechSynthesis.getVoices = () => [{lang: 'tr-TR', localService: true}];
      speechSynthesis.speak = () => speechEvents.push('play');
      speechSynthesis.cancel = () => speechEvents.push('stop');
      Object.defineProperty(SpeechSynthesisUtterance.prototype, 'voice', {set() {}});
    })();""")
    page.goto(base)
    page.get_by_role("link", name="Ders 1 — Genel Yetenek 4").click()
    expect(page.get_by_role("heading", name="Soru 1 / 50")).to_be_visible()
    page.get_by_role("button", name="Soru görselini büyüt").click()
    expect(page.get_by_role("dialog")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(page.get_by_role("button", name="Çözümü öğren")).to_have_count(0)
    expect(page.get_by_role("button", name="Öğret")).to_have_count(0)
    expect(page.get_by_role("button", name="Sonraki soru")).to_be_disabled()
    page.get_by_role("button", name="A seçeneği").click()
    page.get_by_role("button", name="Cevabı onayla").click()
    expect(page.get_by_text("Bir daha bakıp başka bir seçenek deneyebilirsin.")).to_be_visible()
    page.get_by_role("button", name="D seçeneği").click()
    page.get_by_role("button", name="Cevabı onayla").click()
    expect(page.get_by_text("Doğru! Güzel düşündün.")).to_be_visible()
    page.get_by_role("button", name="Sonraki soru").click()
    expect(page.get_by_role("heading", name="Soru 2 / 50")).to_be_visible()
    row = page.evaluate("JSON.parse(localStorage.getItem('bilsem-studio')).questions['ders001-s001']")
    assert not row["hint"] and [x["correct"] for x in row["attempts"]] == [False, True]
    page.goto(base + "#/calis/ders001?question=2&set=1")
    for number in range(2, 11):
        expect(page.get_by_role("heading", name=f"Soru {number} / 50")).to_be_visible()
        page.locator(".choice").first.click()
        page.get_by_role("button", name="Cevabı onayla").click()
        page.get_by_role("button", name="Sonraki soru" if number < 10 else "Çalışmayı bitir").click()
    expect(page.get_by_role("heading", name="Çalışma tamamlandı")).to_be_visible()
    page.get_by_role("link", name="Sonraki sorular").click()
    expect(page.get_by_role("heading", name="Soru 11 / 50")).to_be_visible()
    page.goto(base + "#/calis/ders001?mode=exam&set=1&sec=30")
    expect(page.get_by_role("heading", name="Soru 1 / 50")).to_be_visible()
    expect(page.get_by_role("button", name="Öğret")).to_have_count(0)
    expect(page.get_by_role("button", name="Önceki soru")).to_have_count(0)
    page.get_by_role("button", name="D seçeneği").click()
    page.get_by_role("button", name="Cevabı onayla").click()
    expect(page.get_by_role("heading", name="Soru 2 / 50")).to_be_visible()
    expect(page.get_by_text("Doğru! Güzel düşündün.")).to_have_count(0)
    page.clock.install()
    page.goto(base + "#/calis/ders001?mode=exam&set=2&sec=30")
    expect(page.get_by_role("heading", name="Soru 11 / 50")).to_be_visible()
    page.clock.fast_forward(21_000)
    expect(page.locator(".timer")).to_have_attribute("data-urgent", "true")
    page.clock.fast_forward(9_500)
    expect(page.get_by_role("heading", name="Soru 11 / 50")).to_be_visible()
    page.clock.fast_forward(300)
    expect(page.get_by_role("heading", name="Soru 11 / 50")).to_be_visible()
    page.goto(base + "#/ayarlar")
    with page.expect_download() as item:
        page.get_by_role("button", name="İlerlemeyi dışa aktar").click()
    assert item.value.suggested_filename == "bilsem-ilerleme.json"
    page.locator("input[type=file]").set_input_files(item.value.path())
    expect(page.get_by_text("İlerleme kayıtları birleştirildi.")).to_be_visible()
    page.goto(base + "review.html")
    expect(page.get_by_text("150 soru gösteriliyor.", exact=False)).to_be_visible()
    page.get_by_label("Ders", exact=True).select_option("ders001")
    page.get_by_label("Soru numarası").fill("1")
    expect(page.locator(".review-row")).to_have_count(1)
    page.get_by_role("button", name="Düzeltilmeli").click()
    with page.expect_download() as item:
        page.get_by_role("button", name="İşaretleri JSON olarak dışa aktar").click()
    assert item.value.suggested_filename == "bilsem-inceleme.json"
    page.goto(base + "#/calis/ders002?question=39")
    expect(page.get_by_role("heading", name="Soru 39 / 50")).to_be_visible()
    assert page.locator(".choice").all_text_contents() == ["A", "B", "C", "D"]
    expect(page.get_by_role("button", name="Çözümü öğren")).to_have_count(0)
    page.get_by_role("button", name="A seçeneği").click()
    page.get_by_role("button", name="Cevabı onayla").click()
    expect(page.get_by_text("Seçimini kaydettik. Bu soru inceleme bekliyor.")).to_be_visible()
    row = page.evaluate("JSON.parse(localStorage.getItem('bilsem-studio')).questions['ders002-s039']")
    assert row["attempts"][0]["correct"] is None
    page.goto(base + "#/calis/ders003?question=38")
    expect(page.get_by_role("heading", name="Soru 38 / 50")).to_be_visible()
    assert page.locator(".choice").all_text_contents() == ["A", "B", "C", "D", "E", "F"]
    assert not problems, problems
    context.close()


def offline(browser, base, server):
    context = browser.new_context()
    page = context.new_page()
    page.goto(base + "#/ders/ders001")
    expect(page.get_by_role("heading", name="Ders 1 — Genel Yetenek 4")).to_be_visible()
    page.get_by_role("button", name="Çevrimdışı indir").click()
    expect(page.get_by_text("Ders bu sürümle çevrimdışı kullanıma hazır.")).to_be_visible(timeout=30000)
    server.lesson_version = 2
    server.fail_asset = "dersler/ders001/yerel/v2/img/s005.png"
    page.reload()
    page.get_by_role("button", name="Çevrimdışı indir").click()
    expect(page.get_by_text("Bir ders dosyası alınamadı. Önceki tam sürüm korunuyor.")).to_be_visible(timeout=30000)
    context.set_offline(True)
    page.reload()
    expect(page.get_by_role("heading", name="Ders 1 — Genel Yetenek 4")).to_be_visible()
    page.get_by_role("link", name="Alıştırmaya başla").click()
    expect(page.get_by_role("heading", name="Soru 1 / 50")).to_be_visible()
    page.locator(".question-sheet img").evaluate("image => image.decode()")
    assert "/v1/" in page.locator(".question-sheet img").get_attribute("src")
    context.set_offline(False)
    server.fail_asset = None
    page.goto(base + "#/ders/ders001")
    page.reload()
    page.get_by_role("button", name="Çevrimdışı indir").click()
    expect(page.get_by_text("Ders bu sürümle çevrimdışı kullanıma hazır.")).to_be_visible(timeout=30000)
    context.set_offline(True)
    page.reload()
    page.get_by_role("link", name="Kaldığım yerden devam et").click()
    expect(page.get_by_role("heading", name="Soru 1 / 50")).to_be_visible()
    assert "/v2/" in page.locator(".question-sheet img").get_attribute("src")
    page.locator(".question-sheet img").evaluate("image => image.decode()")
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chrome", type=Path, help="Varsayılan Playwright Chromium yerine yerel Chrome.")
    parser.add_argument("--without-offline", action="store_true")
    args = parser.parse_args()
    SHOTS.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(PagesHandler, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}{PREFIX}"
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=args.chrome)
                render_cases(browser, base)
                first_lesson(browser, base)
                if not args.without_offline:
                    offline(browser, base, server)
                browser.close()
        finally:
            server.shutdown()
    print("Tarayıcı kontrolleri geçti.")


if __name__ == "__main__":
    main()
