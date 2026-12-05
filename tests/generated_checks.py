"""Render 50 original questions in Chromium and check the independent workflow."""
import argparse
from functools import partial
from http.server import ThreadingHTTPServer
import json
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from browser_checks import PagesHandler, PREFIX, ROOT, SHOTS, first_lesson, offline, render_cases


class PreviewHandler(PagesHandler):
    reveal_draft = False

    def do_GET(self):
        if self.reveal_draft and self.path == PREFIX + "olusturulan-sinavlar/sinavlar.json":
            rows = json.loads((ROOT/"olusturulan-sinavlar/sinavlar.json").read_text(encoding="utf-8"))
            self.send_json([{**row,"yayin_durumu":"hazir"} for row in rows])
        else:
            super().do_GET()


def contact_sheets(browser, base, records):
    page = browser.new_page(viewport={"width": 1350, "height": 1280})
    assets = base + "olusturulan-sinavlar/sinav001/v1/"
    for start in range(0,50,10):
        cards = []
        for q in records[start:start+10]:
            choices = "".join(f'<figure><figcaption>{a["harf"]}</figcaption><img src="{assets+a["gorsel"]}"></figure>' for a in q["siklar"])
            cards.append(f'<article><b>{q["orijinal_soru_no"]} · {q["tur"]}</b><img src="{assets+q["gorsel"]}"><section>{choices}</section></article>')
        page.set_content('<style>*{box-sizing:border-box}body{font:16px system-ui;background:#edf0f8;display:grid;gap:12px;grid-template-columns:repeat(2,1fr)}article{background:white;padding:8px 12px;border-radius:12px}article>img{display:block;width:100%;height:145px;object-fit:contain}section{display:flex;gap:8px}figure{margin:0;flex:1;text-align:center;border:1px solid #e2e8f0;border-radius:8px}figure img{width:100%;height:58px;object-fit:contain}</style>'+"".join(cards))
        assert page.locator("img").evaluate_all("images => Promise.all(images.map(async image => { await image.decode(); return image.naturalWidth > 0; })).then(flags=>flags.every(Boolean))")
        page.screenshot(path=SHOTS/f"sinav001-contact-{start+1:02}-{start+10:02}.png",full_page=True)
    page.close()


def generated(browser, base, records):
    context = browser.new_context(viewport={"width":390,"height":844}, accept_downloads=True, has_touch=True)
    page = context.new_page()
    page.add_init_script("""(() => {
      if (!localStorage.getItem('bilsem-studio')) localStorage.setItem('bilsem-studio', JSON.stringify({
        schema:1, settings:{name:'',rate:0.9}, questions:{}, resume:{ders001:{question:'ders001-s002',at:1}}, exams:[]
      }));
      window.voiceActions = [];
      window.Audio = class extends Audio { constructor(url) { super(url); window.teacherAudio = this; } };
      speechSynthesis.getVoices = () => [{lang:'tr-TR',localService:true}];
      speechSynthesis.speak = () => voiceActions.push('play');
      speechSynthesis.cancel = () => voiceActions.push('stop');
      Object.defineProperty(SpeechSynthesisUtterance.prototype,'voice',{set(){}});
    })();""")
    page.goto(base)
    page.get_by_role("link", name="Oluşturulan Sınavlar", exact=True).click()
    expect(page.get_by_role("heading", name="Sınav 1")).to_be_visible()
    page.get_by_role("link", name="Sınav 1").click()
    expect(page.get_by_role("heading", name="Soru 1 / 50")).to_be_visible()
    expect(page.get_by_role("button", name="Çözümü öğren")).to_have_count(0)
    page.get_by_role("button", name="İpucu").tap()
    expect(page.locator("#teacher h2")).to_have_text("İpucu")
    assert page.locator("#teacher").bounding_box()["y"] >= page.locator(".question-sheet").evaluate("el => el.getBoundingClientRect().bottom")
    page.get_by_role("button", name="Öğret").tap()
    expect(page.locator("#teacher")).to_be_hidden()
    page.wait_for_function("window.teacherAudio?.currentTime > 0 && !teacherAudio.paused")
    page.locator('.choice[value="'+records[0]["dogru"]+'"]').tap()
    page.get_by_role("button",name="Cevabı onayla").tap()
    expect(page.get_by_text("Doğru! Güzel düşündün.")).to_be_visible()
    page.get_by_role("button",name="Sonraki soru").tap()
    assert page.evaluate("teacherAudio.paused")
    saved = page.evaluate("JSON.parse(localStorage.getItem('bilsem-studio'))")
    assert saved["schema"] == 2 and saved["resume"]["ders001"]["question"] == "ders001-s002"
    assert "sinav001-s001" in saved["generated"]["questions"] and not saved["questions"]
    page.goto(base+"#/calis/sinav001?mode=exam&set=1")
    expect(page.get_by_role("heading", name="Soru 1 / 50")).to_be_visible()
    expect(page.get_by_role("button", name="Öğret")).to_have_count(0)
    page.goto(base+"review.html")
    page.get_by_label("İçerik türü",exact=True).select_option("exams")
    expect(page.get_by_text("50 soru gösteriliyor.",exact=False)).to_be_visible()
    page.get_by_label("Soru numarası").fill("1")
    expect(page.locator(".review-row")).to_have_count(1)
    expect(page.get_by_text("Bağımsız seçenek taraması",exact=False)).to_be_visible()
    page.goto(base+"#/sinav/sinav001")
    page.get_by_text("Diğer seçenekler", exact=True).click()
    page.get_by_role("button",name="Çevrimdışı indir").click()
    expect(page.get_by_text("Ders bu sürümle çevrimdışı kullanıma hazır.")).to_be_visible(timeout=45000)
    context.set_offline(True)
    page.reload()
    expect(page.get_by_role("heading",name="Sınav 1")).to_be_visible()
    page.get_by_role("link",name="Kaldığım yerden devam et").click()
    expect(page.get_by_role("heading",name="Soru 2 / 50")).to_be_visible()
    page.locator(".choice img").first.evaluate("image=>image.decode()")
    context.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chrome",required=True)
    parser.add_argument("--preview-draft",action="store_true")
    parser.add_argument("--skip-pdf",action="store_true")
    args=parser.parse_args()
    SHOTS.mkdir(parents=True,exist_ok=True)
    records=json.loads((ROOT/"olusturulan-sinavlar/sinav001/v1/sorular.json").read_text(encoding="utf-8"))
    PreviewHandler.reveal_draft=args.preview_draft
    with ThreadingHTTPServer(("127.0.0.1",0),partial(PreviewHandler,directory=ROOT)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        base=f"http://127.0.0.1:{server.server_port}{PREFIX}"
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=args.chrome)
                contact_sheets(browser,base,records)
                for w,h in [(390,844),(768,1024),(1024,768),(1440,900)]:
                    page=browser.new_page(viewport={"width":w,"height":h},reduced_motion="reduce")
                    for number in (1,7,16,29,50):
                        page.goto(base+f"#/calis/sinav001?question={number}")
                        expect(page.get_by_role("heading",name=f"Soru {number} / 50")).to_be_visible()
                        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                        assert page.locator(".choice").first.bounding_box()["height"] >= 64
                        page.locator(".question-sheet img").evaluate("image=>image.decode()")
                        page.screenshot(path=SHOTS/f"sinav001-{w}x{h}-s{number:02}.png",full_page=True)
                    page.close()
                generated(browser,base,records)
                if not args.skip_pdf:
                    render_cases(browser,base)
                    first_lesson(browser,base)
                    offline(browser,base,server)
                browser.close()
        finally:
            server.shutdown()
    print("Özgün sınav ve seçilen PDF regresyon kontrolleri geçti.")


if __name__=="__main__":
    main()
