# BİLSEM Studio

İlkokul 2. sınıf için Türkçe, tablet odaklı kişisel çalışma alanı. BİLSEM Studio resmî MEB uygulaması değildir.

## Yerel çalışma

Proje kökünde aşağıdaki komutu çalıştır ve tarayıcıda [yerel çalışma alanını](http://127.0.0.1:8765/) aç. ES modülleri ve service worker için sayfayı HTTP üzerinden aç. Yerel sunucuyu yalnızca bu bilgisayarın erişebileceği adrese bağla.

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Çalışma alanı alıştırma, 10 soruluk set, tekrar ve isteğe bağlı zamanlayıcılı sınav alıştırması sunar. Soru görseline dokunarak büyütebilirsin. Soru, seçenekler ve cevap düğmeleri üç ayrı kutudadır. İleri gitmek için bir seçeneği işaretleyip cevabını onayla. Sınav alıştırmasında arka planda geçen süre de geri sayıma dahildir. Süre dolduğunda soru açık kalır. Statik JSON cevapları tarayıcıdan erişilebilir olduğundan sınav modu kişisel alıştırma içindir.

Veli paneli ders ilerlemesini ve deneme sonuçlarını gösterir. `review.html` adresindeki filtreli veli incelemesinde görsel, kaynak cevap ve öğretmen metni bulunur. Bu statik sayfanın erişim denetimi yoktur. Notları JSON olarak dışa aktarabilir, yeni bir oturumda soru kimliği ve sürümüyle birlikte iletebilirsin. Eski bir içerik sürümünün yerel onayı yeni sürüme otomatik taşınmaz.

## Kaynak dersler

Yerelde işlenen her ders 50 sorudur. Kaynak dosyalar `kaynak-pdf/` içindedir. Yayın izni belirtilmeyen soru görselleri, ders metinleri ve inceleme raporları yerel kalır. GitHub Pages, genel `dersler/dersler.json` listesindeki yayımlanabilir dersleri açar. Yerel ortam aynı sayfada `dersler/yerel.json` listesini de kullanır.

| Ders | Soru | Seçenek |
| --- | ---: | ---: |
| 01 · Genel Yetenek 4 | 50 | 6 |
| 02 · Genel Yetenek 5 | 50 | 4 |
| 03 · Benzeşim ve Analoji | 50 | 6 |

Kaynak anahtarlı cevap, verilen PDF ile eşleştirilmiş cevaptır. İnceleme bekleyen soruların seçimi kaydedilir ve puan verilmez. Veli onayı, açıkça iletilen onay kaynağıyla yeni içerik sürümünde saklanır.

## İlerleme aktarımı ve çevrimdışı kullanım

Ayarlar → İlerlemeyi dışa aktar ile cihazdaki kayıtları indir. Diğer cihazda Ayarlar → İlerleme dosyası ile aç. Mevcut kayıtlar birleştirilir ve ilk deneme geçmişi korunur. Cihazlar arası aktarım elle yapılır. Yerel kayıtların silinmesi onay ister.

Desteklenen tarayıcılarda menüden uygulamayı yükle veya ana ekrana ekle. Sonra ders ekranındaki **Çevrimdışı indir** düğmesini kullan. Bir ders ancak sürümün tüm JSON ve görselleri indirildiğinde hazır görünür. Uygulama kabuğu ve ders listesi çevrimdışı açılır, liste indirilen tam ders sürümlerini gösterir. Türkçe ses, cihazın desteğine bağlıdır.

## GitHub Pages

Build adımı yoktur. GitHub → Settings → Pages bölümünde kaynak olarak **Deploy from a branch**, yayın dalı olarak `main` ve klasör olarak `/ (root)` seçilebilir. Yayın paneli dağıtım durumunu ve adresi gösterir. Dosya yolları depo alt yolunda da çalışır. `.nojekyll` statik dosyaların olduğu gibi sunulmasını sağlar.

Yayın hakkı açıkça sağlandığında denetlenen ders sürümünün dosyalarını `dersler/dersNNN/vN/` altında ve manifestoda sürüme özgü yollarla kaydet. Kaynak PDF, yerel manifesto, özel rapor, kişisel veriler ve izin belirsiz içerikler `.gitignore` kapsamındadır. Eski sürümün URL’lerini yerinde tut; düzeltilmiş görseli aynı URL ile değiştirme.

## Yeni PDF ekleme

1. PDF’yi `kaynak-pdf/` klasörüne koy. `AGENTS.md` dosyasını oku.
2. `python -m pip install -r araclar/requirements.txt` ile geliştirme araçlarını yükle. PDF’yi `python araclar/pdf_render.py "kaynak-pdf/ORIJINAL.pdf" reports/local/ders004/pages --thumbnail 950` komutuyla incele.
3. Her soru sayfası için kaynak sayfa numarası ve sol üst/sağ alt normalleştirilmiş koordinatları içeren yerleşim JSON’u hazırla. `python araclar/crop_questions.py "kaynak-pdf/ORIJINAL.pdf" reports/local/ders004/yerlesim.json reports/local/ders004/img reports/local/ders004` ile PNG ve kontrol sayfalarını oluştur.
4. Her kırpımı ve son sayfadaki cevap/çözüm anahtarını incele. `reports/local/ders004/anlatimlar.json` dosyasında numara (`no`), kaynak cevap (`anahtar`), kategori (`tur`), varsa orijinal yönerge (`yonerge`), sesli yönerge (`ses`), `anlatim`, `ipucu`, `cozum` ve `taktik` alanlarını tut. Belirsizlikte `not` alanında gerekçeyi kaydet ve kesin çözümü boş bırak.
5. Kaynak SHA-256 ve içerik sırası kontrolüyle derleme yap. Örnek komut `python araclar/ders_ekle.py "kaynak-pdf/ORIJINAL.pdf" reports/local/ders004 "Yeni ders" --id ders004 --options 6 --count 50`.
6. `python araclar/validate_lessons.py --local` çalıştır. Uygulamada yeni kartı ve önceki derslerin ilerlemesini kontrol et. 10 soruluk partileri `reports/progress.json` içinde kaydet.

## Elle verilen görseller

PNG, JPG veya WebP olarak verilen orijinal görseli, kullanıcı mevcut ders mi yeni ders mi istediğini belirttikten sonra sürümün `img/` klasörüne olduğu gibi kopyala. Seçenekleri orijinal sırada kaydet ve kullanıcı cevabını onayın kaynağıyla işle. Aynı soru kimliğinin yeni sürümü gerekiyorsa, görsel yolunu da sürümle değiştir. Tarayıcıda ayrı yükleme veya yeni soru üretme özelliği yoktur. El ile ekleme sonrası aynı doğrulama ve yayın kuralları geçerlidir.

## Doğrulama

```powershell
python araclar/validate_lessons.py
python araclar/validate_lessons.py --local
python -m pip install playwright
python -m playwright install chromium
python tests/browser_checks.py
```

Tarayıcı testi mevcut bir Chromium ile `--chrome` seçeneğini de kabul eder. Yerel üç dersin mevcut olması gerekir. Ekran görüntüleri ve kaynak kırpım sayfaları Git dışında `reports/local/` altında tutulur.

## Oluşturulan Sınavlar

Ana menüdeki **Oluşturulan Sınavlar** bölümünden Sınav 1’i aç. Beş setin her biri 10 sorudur. Veli panelindeki ve inceleme ekranındaki içerik türü filtresi, denemelerle PDF derslerinin kayıtlarını ayrı gösterir. Önceki ilerleme dosyaları içe aktarılırken yeni şemaya dönüştürülür.

Araştırma kaydı `olusturulan-sinavlar/research.md`, sınav listesi `olusturulan-sinavlar/sinavlar.json` içindedir. Sorular, pasif SVG çizimleri ve doğrulama raporu `sinav001/v1/` altında saklanır. Üretim kaynakları `araclar/generators/` içindedir. Yeni bir deneme için önce yeni bağımsız soru bankasını hazırla ve sıradaki kimliği kullan. Araştırmayı yalnız açık bir güncelleme talebinde yenile.

```powershell
python araclar/generate_exam.py --id sinav002 --bank karma002 --version 1 --date YYYY-AA-GG
python araclar/validate_exam.py sinav002
python tests/generated_checks.py --chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

Üretici taslak oluşturur. Her şıkkın bağımsız doğrulaması, görsel ve öğretmen incelemesi, tarayıcı testleri ve kalite raporu tamamlandığında sürümün JSON kaydını ve manifestoyu `hazir` yap. HTML veya JavaScript değiştirmeden yeni hazır sınav listelenir. Yayınlamadan önce Git staging alanındaki dosyaları kontrol et ve yalnız yetkilendirilen sürümü push et.

Yayımlanan içerik için Türkçe sesler geliştirme sırasında `python araclar/ogret_sesi.py` ile hazırlanır (`espeakng-loader` ve `lameenc`).

## Telefonda aile dersleri

Bilgisayarda `python araclar/aile_paketi.py` komutu üç yerel dersi ve orijinal görsellerini `reports/local/bilsem-aile.json` içine paketler. Dosyayı kendi telefonuna aktar. GitHub Pages’te **Örnek Sorular → Ders paketini içe aktar** ile seç. Dersler tarayıcının cihazdaki depolama alanına kaydedilir. İlerleme her cihazda ayrı tutulur.

**Oluşturulan Sınavlar → Sınav 1** mevcut 50 özgün karma soruyu doğrudan açar. Yeni sınavlar hazır olduklarında sırayla listelenir.

Genel Yetenek 4, Genel Yetenek 5 ve Benzeşim dersleri telefonda Örnek Sorular bölümünden doğrudan açılır. Bu üç ders için paket aktarmak gerekmez.

Sınav 2, on beceri alanında 50 özgün karma soru içerir.
