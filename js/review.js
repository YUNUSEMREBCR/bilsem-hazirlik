import {catalog, examCatalog, loadLesson} from './lessons.js';
import {node, button, downloadJson, displayImage} from './ui.js';
import {getData} from './storage.js';
import {speak, stopSpeech} from './speech.js';

const root = document.querySelector('#review');
const key = 'bilsem-studio-review';
let marks = {};
try { marks = JSON.parse(localStorage.getItem(key) || '{}') ?? {}; } catch { marks = {}; }

function markId(question) { return question.id + '@' + question.icerik_surumu; }

async function main() {
  const manifests = await Promise.allSettled([catalog(), examCatalog()]);
  const results = await Promise.allSettled(manifests.flatMap(item => item.status === 'fulfilled' ? item.value : []).map(loadLesson));
  const contents = results.filter(item => item.status === 'fulfilled').map(item => item.value);
  const list = node('div', {class: 'stack'});
  const status = node('p', {role: 'status'});
  const select = (values, attributes = {}) => node('select', attributes,
    values.map(([value, label]) => node('option', {value}, label)));
  const type = select([['lessons','Örnek Sorular'], ['exams','Oluşturulan Sınavlar']], {'aria-label': 'İçerik türü', onchange: populate});
  const lesson = select([], {'aria-label': 'Ders', onchange: render});
  const number = node('input', {type: 'number', min: 1, oninput: render});
  const state = select([['','Tüm durumlar'], ['onayla','Onaylandı'], ['duzeltilmeli','Düzeltilmeli'], ['bos','İşaretsiz']], {onchange: render});
  const conflict = select([['','Tüm sorular'], ['suspicious','Yalnız inceleme bekleyenler'], ['first','İnceleme bekleyenler önce']], {onchange: render});
  const generatedOnly = item => (item.icerik_turu === 'olusturulan_sinav') === (type.value === 'exams');

  function populate() {
    lesson.replaceChildren(node('option', {value: ''}, type.value === 'exams' ? 'Tüm denemeler' : 'Tüm dersler'),
      ...contents.filter(generatedOnly).map(item => node('option', {value: item.id}, item.ad)));
    render();
  }

  function row(question) {
    const stored = marks[markId(question)] ?? {};
    const note = node('textarea', {rows: 2, maxlength: 1000}, stored.not ?? '');
    const answer = select([['','Seçim yok'], ...question.siklar.map(item => [item.harf, item.harf])]);
    answer.value = stored.onerilen_cevap ?? '';
    const label = 'Soru ' + question.orijinal_soru_no;
    const generated = question.icerik_turu === 'olusturulan_sinav';
    function save(kind) {
      marks[markId(question)] = {soru_id: question.id, icerik_surumu: question.icerik_surumu,
        icerik_turu: generated ? 'olusturulan_sinav' : 'pdf_ders', paket_id: question.sinav_id ?? question.ders_id,
        onay_turu: kind, not: note.value.trim(), onerilen_cevap: answer.value || null};
      try {
        localStorage.setItem(key, JSON.stringify(marks));
        render();
        status.textContent = label + ' için işaret kaydedildi.';
      } catch { status.textContent = 'Tarayıcı inceleme kaydını saklayamadı. JSON dosyasını dışa aktarabilirsin.'; }
    }
    const entries = [['Soru yönergesi', question.sesli_yonerge], ['Nasıl düşünmeliyim?', question.aciklama],
      ['Bir ipucu daha', question.ikinci_ipucu], ['Çözüm', question.cozum]];
    return node('article', {class: 'review-row card'},
      node('div', {class: 'stack'}, node('h2', {}, label), node('img', {src: question.image, alt: 'Kaynak ' + label, loading: 'lazy'}),
        button('Büyüt', () => displayImage(question.image, label)),
        generated ? node('div', {class: 'review-options'}, question.siklar.map(item => node('figure', {},
          node('figcaption', {}, item.harf), node('img', {src: item.image, alt: item.sesli_metin ?? item.harf, loading: 'lazy'})))) : null),
      node('div', {}, node('p', {}, generated ? 'Doğru seçenek · ' + question.dogru : 'Kaynak cevap · ' + (question.kaynak_cevap ?? 'Yok')),
        generated ? node('p', {class: 'muted'}, 'Zorluk · ' + ({baslangic:'Başlangıç', orta:'Orta', ileri:'İleri'})[question.zorluk] +
          ' · ' + question.dogrulama_yontemi + '. ' + (question.dogrulama_notu ?? '')) : null,
        generated ? node('p', {}, 'Kural · ' + question.mantik_kurali.aciklama) : null,
        question.inceleme_notu ? node('p', {class: 'pill'}, question.inceleme_notu) : null,
        entries.map(([title, text]) => node('details', {}, node('summary', {}, title),
          node('p', {}, text ?? 'İnceleme bekliyor.'),
          text ? button('Sesi dene', event => {
            const play = event.currentTarget;
            speak(question.id + title, text, getData().settings.rate, state => {
              play.textContent = state === 'playing' ? 'Sesi durdur' : 'Sesi dene';
              if (state === 'unavailable') status.textContent = 'Türkçe cihaz sesi kullanılamıyor.';
            });
          }) : null))),
      node('div', {class: 'stack'}, node('label', {}, 'Önerilen cevap', answer), node('label', {}, 'Kısa not', note),
        node('div', {class: 'actions'}, button('Onayla', () => save('onayla'), false, {'aria-pressed': String(stored.onay_turu === 'onayla')}),
          button('Düzeltilmeli', () => save('duzeltilmeli'), false, {'aria-pressed': String(stored.onay_turu === 'duzeltilmeli')}))));
  }

  function render() {
    stopSpeech();
    const questions = contents.filter(generatedOnly).flatMap(content => content.questions);
    const filtered = questions.filter(question => {
      const mark = marks[markId(question)]?.onay_turu ?? 'bos';
      return (!lesson.value || lesson.value === (question.sinav_id ?? question.ders_id)) &&
        (!number.value || Number(number.value) === question.orijinal_soru_no) &&
        (!state.value || state.value === mark) &&
        (conflict.value !== 'suspicious' || question.dogrulama_durumu === 'inceleme_bekliyor');
    });
    if (conflict.value === 'first') filtered.sort((a,b) =>
      Number(b.dogrulama_durumu === 'inceleme_bekliyor') - Number(a.dogrulama_durumu === 'inceleme_bekliyor'));
    list.replaceChildren(...(filtered.length ? filtered.map(row) : [node('p', {}, 'Bu filtrelerle gösterilecek soru yok.')]));
    status.textContent = filtered.length + ' soru gösteriliyor.' + (results.some(item => item.status === 'rejected') ? ' Bazı dersler yüklenemedi.' : '');
  }

  root.replaceChildren(node('div', {class: 'stack'},
    node('div', {class: 'filters'}, node('label', {}, 'İçerik türü', type), node('label', {}, 'Ders veya deneme', lesson), node('label', {}, 'Soru numarası', number),
      node('label', {}, 'Onay durumu', state), node('label', {}, 'İnceleme durumu', conflict),
      button('İşaretleri JSON olarak dışa aktar', () => downloadJson('bilsem-inceleme.json', {schema: 1, kayitlar: Object.values(marks)}), true)),
    status, list));
  populate();
}

main().catch(error => root.replaceChildren(node('p', {role: 'alert'}, error.message)));
