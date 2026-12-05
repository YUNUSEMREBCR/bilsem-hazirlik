import {familyEntries} from './family.js';
const base = new URL('../', import.meta.url);
const manifest = new URL('dersler/dersler.json', base);
const local = new URL('dersler/yerel.json', base);
const generatedManifest = new URL('olusturulan-sinavlar/sinavlar.json', base);
const loaded = new Map();

async function json(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error('Ders verisi şu anda açılamıyor.');
  return response.json();
}

function contentUrl(path, directory = base) {
  if (typeof path !== 'string' || !path || /^(?:[a-z]+:|\/)|[?#\\]/i.test(path)) throw new Error('Ders dosyası yolu geçersiz.');
  const url = new URL(path, directory);
  if (!url.href.startsWith(directory.href)) throw new Error('Ders dosyası yolu geçersiz.');
  return url;
}

export async function catalog() {
  const family = await familyEntries().catch(() => []);
  const published = await json(manifest, {cache: 'no-cache'}).catch(error => { if (family.length) return []; throw error; });
  const localEntries = await json(local, {cache: 'no-store'}).catch(() => []);
  const byId = new Map();
  for (const entry of [...family, ...published, ...localEntries]) {
    if (!/^ders\d{3,}$/.test(entry.id) || !Number.isInteger(entry.icerik_surumu)) throw new Error('Ders listesi geçersiz.');
    if (entry.yayin_durumu === 'hazirlaniyor') continue;
    const previous = byId.get(entry.id);
    const audio = previous?.icerik_surumu === entry.icerik_surumu ? previous.ses_dizini : null;
    byId.set(entry.id, {...entry, ses_dizini: entry.ses_dizini ?? audio});
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id, 'tr', {numeric: true}));
}

export async function examCatalog() {
  const rows = await json(generatedManifest, {cache: 'no-cache'});
  return rows.filter(entry => entry.yayin_durumu === 'hazir').map(entry => {
    if (!/^sinav\d{3,}$/.test(entry.id) || !Number.isInteger(entry.icerik_surumu) ||
        !entry.sinav_dosyasi?.startsWith('olusturulan-sinavlar/' + entry.id + '/')) {
      throw new Error('Oluşturulan sınav listesi geçersiz.');
    }
    return {...entry, ders_dosyasi: entry.sinav_dosyasi, icerik_turu: 'olusturulan_sinav'};
  }).sort((a,b) => a.id.localeCompare(b.id, 'tr', {numeric: true}));
}

export async function loadLesson(entry) {
  const key = entry.ders_dosyasi;
  if (entry.family && loaded.has(key)) loaded.delete(key);
  if (!loaded.has(key)) {
    const request = (async () => {
      const metadataUrl = contentUrl(key);
      const folder = new URL('./', metadataUrl);
      const metadata = entry.family?.metadata ?? await json(metadataUrl);
      const questionUrl = contentUrl(metadata.soru_dosyasi, folder);
      const records = entry.family?.records ?? await json(questionUrl);
      const generated = entry.icerik_turu === 'olusturulan_sinav';
      if (metadata.id !== entry.id || metadata.icerik_surumu !== entry.icerik_surumu ||
          !Array.isArray(records) || records.length !== entry.soru_sayisi || records.length !== metadata.soru_sayisi) {
        throw new Error('Bu dersin dosyaları aynı sürüme ait değil.');
      }
      const questions = records.map((question, index) => {
        if (question.id !== entry.id + '-s' + String(question.orijinal_soru_no).padStart(3, '0') ||
            question.orijinal_soru_no <= (records[index - 1]?.orijinal_soru_no ?? 0) ||
            question.icerik_surumu !== entry.icerik_surumu ||
            (generated ? question.sinav_id : question.ders_id) !== entry.id ||
            !Array.isArray(question.siklar) || question.siklar.length < 2 ||
            (generated && (question.icerik_turu !== entry.icerik_turu || !scorable(question)))) throw new Error('Soru içeriği geçersiz.');
        return {
          ...question,
          teacherAudio: entry.ses_dizini ? contentUrl(entry.ses_dizini + question.id + '.mp3').href : null,
          image: entry.family?.images[question.gorsel] ?? contentUrl(question.gorsel, folder).href,
          body: question.soru_govdesi ? entry.family?.images[question.soru_govdesi] ?? contentUrl(question.soru_govdesi, folder).href : null,
          siklar: question.siklar.map(option => ({...option, image: option.gorsel ? entry.family?.images[option.gorsel] ?? contentUrl(option.gorsel, folder).href : null}))
        };
      });
      const number = Number(entry.id.replace(/^\D+/, ''));
      const ad = generated ? 'Sınav ' + number : 'Ders ' + number + ' — ' + (entry.id === 'ders003' ? 'Benzeşim' : metadata.ad);
      return {...entry, ...metadata, ad, yayin_durumu: entry.yayin_durumu, questions,
        resources: [metadataUrl.href, questionUrl.href, ...questions.flatMap(q => [q.image, q.body, q.teacherAudio, ...q.siklar.map(s => s.image)]).filter(Boolean)]};
    })();
    loaded.set(key, request);
    request.catch(() => loaded.delete(key));
  }
  return loaded.get(key);
}

export function sets(questions, size = 10) {
  return Array.from({length: Math.ceil(questions.length / size)}, (_, index) =>
    questions.slice(index * size, (index + 1) * size));
}

export function scorable(question) {
  const states = question.icerik_turu === 'olusturulan_sinav' ? ['programatik_onayli', 'ayri_inceleme'] : ['kaynak_anahtar', 'veli_onayli'];
  return states.includes(question.dogrulama_durumu) &&
    Boolean(question.cozum?.trim()) && question.siklar.some(option => option.harf === question.dogru);
}
