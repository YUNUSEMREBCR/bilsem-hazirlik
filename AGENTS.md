# BİLSEM Studio çalışma kuralları

- Kullanıcının kaynaklarını proje kökündeki `kaynak-pdf/` klasöründe ara. Dosyaları içerik, Unicode-normalize ad ve SHA-256 ile tanı. Bu klasörü, kaynak PDF’leri, özel raporları ve ilerleme verilerini Git dışında tut.
- PDF dersleri için soru üretme. Kaynak metni, şekilleri, işaretleri, seçenek sırasını ve telif bilgilerini koru. Soruları doğrudan kaynak PDF’den kayıpsız kırp. Her sayfayı, kırpımı ve contact sheet’i görsel olarak incele.
- Merkezi manifesto ve ders sürümünün JSON dosyaları kaynak numaralarını ve kalıcı kimlikleri korur. Her soru kaynak sayfa ve kırpım koordinatlarını taşır. Yeni ders eklemeden önce önceki kaynak özetlerini karşılaştır. Mevcut derslerin dosyalarını değiştirme.
- Kaynak cevabı ve çözüm kuralını görselle karşılaştır. Belirsizlik, okunamama veya çelişki durumunda `inceleme_bekliyor`, `dogru: null` ve `cozum: null` kullan. Alternatifi yerel veli raporuna yaz. Açık veli onayını sürüm ve onay kaynağı ile kaydet.
- Her soruya kısa sesli yönerge, cevabı vermeyen özgün düşünme yöntemi ve özgün ikinci ipucu yaz. Güvenilir çözümü sadece puanlanan sorulara ekle. Kaynakta yönerge yoksa sesli yönergeyi ayrı sakla.
- Vanilla JavaScript ES modülleri, HTML, CSS ve yerel Türkçe Web Speech ile statik çalış. API anahtarı, backend, CDN, reklam veya takip ekleme. Ortak renk ve bileşen token’larını, tablet odaklı düzeni ve klavye erişimini koru.
- Yeni PDF için sıradaki kullanılmamış ders kimliğini seç, orijinal kutuları çıkar, cevapları ve içerikleri denetle, yeni sürümü doğrula. Her 10 soru ve aşama için `reports/progress.json` kontrol noktasını güncelle. İlk dersi kalite kapısından geçirmeden sonraki dersleri topluca işleme.
- Veri, dokunma, ses, zamanlayıcı, dışa/içe aktarım, çevrimdışı sürüm ve GitHub Pages alt yol testlerini çalıştır. Ekran görüntülerini incele. Tamamlanmayan testleri raporla.
- Yayın izni belirsiz içerik `dersler/<id>/yerel/` altında çalışır. Sadece açık yayın izni olan sürümlerin görsellerini ve JSON’unu yayımla. Staging alanını ve uzak depoyu doğrula. Yetkili bağlantıyla normal push kullan. Kaynak PDF, kişisel veri, özel rapor ve erişim anahtarlarını stage etme.

## Özgün sınavlar

- Yalnız açık kullanıcı talebiyle üret. Başlamadan önce `BILSEM_Studio_MASTER_PROMPT_V5.md` ve `BILSEM_Studio_SINAV_URETIM_MODULU.md` dosyalarını, özellikle modülün 20. bölümünü oku. `kaynak-pdf/` veya `dersler/` içeriğinden fikir, kural, soru, seçenek, görsel veya benzerlik verisi alma.
- Bağımsız `olusturulan-sinavlar/research.md` kaydını kullan. Araştırmayı yalnız açık talepte yenile. Resmî olguları tasarım tercihlerinden ayır. Sınavı kişisel alıştırma olarak sun.
- Ayrı manifesto, `sinavNNN` kimliği, sürümlü dosya yolları ve ayrı ilerleme alanı kullan. Varsayılan 50 soru, 5 mini set ve 15/25/10 zorluk dağılımını gözet. Değerlendirme sürümü yalnız mantık veya doğru cevap değiştiğinde artar.
- Seed, parametre ve normalize fingerprint sakla. Renk veya sıra değişikliğiyle aynı soruyu yineleme. Yeni görselleri pasif, yerel SVG olarak çiz. Küp desteklerini ve katlama yansımalarını fiziksel modelle doğrula.
- Bütün şıkları üreticiden bağımsız olarak değerlendir. Tek doğru cevap, en az yüzde 90 gerçek programatik doğrulama ve kalanlar için ayrı inceleme şarttır. Belirsiz soruyu düzelt veya değiştir. Düşünme metni ve ikinci ipucu cevabı doğrudan söylemesin.
- Her 10 soruda yaşa uygunluk, metin, tekrar, programatik çözüm ve tarayıcı contact sheet kontrolü yap. Mobil ve tablet ekranlarını, ses, kayıt, zamanlayıcı ve PWA regresyonlarını dene. Yarım işi taslak kaydet. Kalite raporu ve testler tamamlanınca `hazir` yap.
- Kullanıcı açıkça istemedikçe commit, push, PR veya uzaktaki depoda değişiklik yapma.

## Menü ve aile dersleri

- Örnek Sorular bölümünde her kaynak ayrı bir derstir. İlk üç ders Genel Yetenek 4, Genel Yetenek 5 ve Benzeşim’dir. Her biri 50 orijinal soru içerir. Aile ders paketleri yalnız cihazda içe aktarılır, Git dışında tutulur.
- Oluşturulan Sınavlar bölümünde yalnız hazır özgün sınavları manifestodan kimlik sırasıyla göster. İlk sınavın görünen adı Sınav 1’dir. “Sınav 2 oluştur” talebinde 50 yeni bağımsız karma soru hazırlayıp yeni kimlikle ekle. Önceki sınavları, soru dosyalarını, görselleri ve kayıt anahtarlarını koru.
- Menü seçimi kayıtlı soruyu, ilk girişte birinci soruyu doğrudan açar. Çocuk soru ekranında yalnız Öğret ve İpucu öğretmen desteği sunar. Metinler görselin dışında kalır. Çözüm açıklaması veli incelemesinde yer alır.

Kullanıcı ders001, ders002 ve ders003 için yayın hakkını açıkça doğruladı. Bu üç dersin kırpılmış görselleri ve JSON dosyaları yayımlanabilir. Gelecek kaynakları ayrı değerlendir.

- Öğret düğmesi yalnız ses çalar, yeniden dokununca durur. Hazır ders ve sınavların öğretmen anlatımlarını Türkçe MP3 olarak ses dizinine ekle ve çevrimdışı pakete dahil et.
