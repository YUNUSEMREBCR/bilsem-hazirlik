const format = 'bilsem-aile-v1';
let database;

function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('bilsem-aile', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('lessons', {keyPath: 'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

export async function familyEntries() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('lessons').objectStore('lessons').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function importFamilyPackage(file) {
  const invalid = () => new Error('Geçerli bir BİLSEM aile ders paketi seç.');
  if (file.size > 200 * 1024 * 1024) throw invalid();
  let bundle;
  try { bundle = JSON.parse(await file.text()); } catch { throw invalid(); }
  if (bundle?.format !== format || !Array.isArray(bundle.lessons) || !bundle.lessons.length) throw invalid();
  const ids = new Set();
  const entries = [];
  for (const family of bundle.lessons) {
    const {metadata, records, images} = family;
    const id = metadata?.id;
    const version = metadata?.icerik_surumu;
    if (!/^ders\d{3,}$/.test(id) || ids.has(id) || !Number.isInteger(version) || version < 1 ||
        !Array.isArray(records) || !records.length || records.length !== metadata.soru_sayisi ||
        metadata.soru_dosyasi !== 'sorular.json' || typeof metadata.ad !== 'string') throw invalid();
    ids.add(id);
    for (const [i, q] of records.entries()) {
      if (q.ders_id !== id || q.icerik_turu === 'olusturulan_sinav' || q.icerik_surumu !== version ||
          q.orijinal_soru_no !== i + 1 || q.id !== id + '-s' + String(i + 1).padStart(3, '0') ||
          !Array.isArray(q.siklar) || q.siklar.length < 2 ||
          ![q.sesli_yonerge, q.aciklama, q.ikinci_ipucu].every(text => typeof text === 'string')) throw invalid();
      for (const path of [q.gorsel, q.soru_govdesi, ...q.siklar.map(option => option.gorsel)].filter(Boolean)) {
        if (!/^img\/[\w-]+\.png$/.test(path) || !images?.[path]?.startsWith('data:image/png;base64,iVBORw0KGgo')) throw invalid();
        const img = new Image();
        img.src = images[path];
        try { await img.decode(); } catch { throw invalid(); }
      }
      if (!q.gorsel) throw invalid();
    }
    entries.push({...metadata, yayin_durumu: 'yerel', ders_dosyasi: 'aile/' + id + '/v' + version + '/ders.json', family});
  }
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('lessons', 'readwrite');
    tx.oncomplete = resolve;
    tx.onabort = () => reject(new Error('Dersler kaydedilemedi. Cihazdaki boş alanı kontrol et.'));
    for (const entry of entries) tx.objectStore('lessons').put(entry);
  });
}
