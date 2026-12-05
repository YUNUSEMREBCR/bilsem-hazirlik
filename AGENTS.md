# BİLSEM Studio çalışma kuralları

- Kullanıcının kaynaklarını proje kökündeki `kaynak-pdf/` klasöründe ara. Dosyaları içerik, Unicode-normalize ad ve SHA-256 ile tanı. Bu klasörü, kaynak PDF’leri, özel raporları ve ilerleme verilerini Git dışında tut.
- Soru üretme. Kaynak metni, şekilleri, işaretleri, seçenek sırasını ve telif bilgilerini koru. Soruları doğrudan kaynak PDF’den kayıpsız kırp. Her sayfayı, kırpımı ve contact sheet’i görsel olarak incele.
- Merkezi manifesto ve ders sürümünün JSON dosyaları kaynak numaralarını ve kalıcı kimlikleri korur. Her soru kaynak sayfa ve kırpım koordinatlarını taşır. Yeni ders eklemeden önce önceki kaynak özetlerini karşılaştır. Mevcut derslerin dosyalarını değiştirme.
- Kaynak cevabı ve çözüm kuralını görselle karşılaştır. Belirsizlik, okunamama veya çelişki durumunda `inceleme_bekliyor`, `dogru: null` ve `cozum: null` kullan. Alternatifi yerel veli raporuna yaz. Açık veli onayını sürüm ve onay kaynağı ile kaydet.
- Her soruya kısa sesli yönerge, cevabı vermeyen özgün düşünme yöntemi ve özgün ikinci ipucu yaz. Güvenilir çözümü sadece puanlanan sorulara ekle. Kaynakta yönerge yoksa sesli yönergeyi ayrı sakla.
- Vanilla JavaScript ES modülleri, HTML, CSS ve yerel Türkçe Web Speech ile statik çalış. API anahtarı, backend, CDN, reklam veya takip ekleme. Ortak renk ve bileşen token’larını, tablet odaklı düzeni ve klavye erişimini koru.
- Yeni PDF için sıradaki kullanılmamış ders kimliğini seç, orijinal kutuları çıkar, cevapları ve içerikleri denetle, yeni sürümü doğrula. Her 10 soru ve aşama için `reports/progress.json` kontrol noktasını güncelle. İlk dersi kalite kapısından geçirmeden sonraki dersleri topluca işleme.
- Veri, dokunma, ses, zamanlayıcı, dışa/içe aktarım, çevrimdışı sürüm ve GitHub Pages alt yol testlerini çalıştır. Ekran görüntülerini incele. Tamamlanmayan testleri raporla.
- Yayın izni belirsiz içerik `dersler/<id>/yerel/` altında çalışır. Sadece açık yayın izni olan sürümlerin görsellerini ve JSON’unu yayımla. Staging alanını ve uzak depoyu doğrula. Yetkili bağlantıyla normal push kullan. Kaynak PDF, kişisel veri, özel rapor ve erişim anahtarlarını stage etme.
