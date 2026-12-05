import {importFamilyPackage} from './family.js';
import {catalog, examCatalog, loadLesson, sets} from './lessons.js';
import {node, button, link, meter} from './ui.js';
import {route, listen, sessionUrl} from './router.js';
import {progressGroup} from './storage.js';
import {completion, mapStatus, reviewNeeded} from './progress.js';
import {mountSession} from './questions.js';
import {stopSpeech} from './speech.js';
import {settings} from './settings.js';
import {analytics} from './analytics.js';
import {downloadLesson, installServiceWorker, offlineReady} from './pwa.js';

const app = document.querySelector('#app');
const shell = document.querySelector('.shell');
const network = document.querySelector('#network');
let cleanup = () => {};
let revision = 0;
let entries = [];
let haveCatalog = false;
let examEntries;

function connectivity() { network.hidden = navigator.onLine; }
addEventListener('online', connectivity);
addEventListener('offline', connectivity);
connectivity();
addEventListener('bilsem-storage-error', () => {
  const alert = node('p', {class: 'card', role: 'alert'}, 'Tarayıcı kaydetmeye izin vermedi. Veriyi Ayarlar bölümünden dışa aktarabilirsin.');
  app.prepend(alert);
});

function libraryPage(items, generated) {
  const rows = items.map(item => {
    const saved = progressGroup(item).resume[item.id]?.question;
    const current = item.questions.find(question => question.id === saved);
    const url = sessionUrl(item.id, {all: 1, question: current?.orijinal_soru_no ?? 1});
    const total = item.questions.length;
    return node('a', {class: 'card library-entry', href: url},
      node('div', {}, node('h2', {}, item.ad),
        node('p', {class: 'muted'}, total + (generated ? ' özgün karma soru' : ' soru'))),
      node('span', {}, completion(item.questions) + '/' + total), node('span', {'aria-hidden': 'true'}, '→'));
  });
  const status = node('p', {role: 'status', hidden: true});
  const picker = node('input', {type: 'file', accept: '.json', hidden: true});
  picker.onchange = async () => {
    if (!picker.files.length) return;
    try {
      await importFamilyPackage(picker.files[0]);
      haveCatalog = false;
      await render();
    } catch (error) { status.hidden = false; status.textContent = error.message; }
    picker.value = '';
  };
  return node('section', {class: 'stack exam-list'}, node('h1', {}, generated ? 'Oluşturulan Sınavlar' : 'Örnek Sorular'),
    rows, !generated && !items.length ? node('p', {}, 'Bu cihazda çalışmak için aile ders paketini seç.') : null,
    generated ? null : node('div', {}, button('Ders paketini içe aktar', () => picker.click()), picker, status));
}

function detail(lesson) {
  const generated = lesson.icerik_turu === 'olusturulan_sinav';
  const total = lesson.questions.length;
  const done = completion(lesson.questions);
  const groups = sets(lesson.questions);
  const resume = lesson.questions.find(question => question.id === progressGroup(lesson).resume[lesson.id]?.question);
  const firstSet = Math.max(0, groups.findIndex(group => completion(group) < group.length)) + 1;
  const range = group => 'Sorular ' + group[0].orijinal_soru_no + '–' + group.at(-1).orijinal_soru_no;
  const repeat = lesson.questions.filter(reviewNeeded).length;
  const timer = node('select', {}, [0,30,45,60,90,120].map(seconds =>
    node('option', {value: seconds}, seconds ? seconds + ' saniye' : 'Süresiz')));
  const examScope = node('select', {}, [
    node('option', {value: firstSet}, range(groups[firstSet - 1])),
    node('option', {value: 'all'}, generated ? 'Tüm deneme' : 'Tüm ders')
  ]);
  const status = node('p', {role: 'status', hidden: true});
  const cache = button('Çevrimdışı indir', async () => {
    cache.disabled = true;
    status.hidden = false;
    status.textContent = 'Ders dosyaları indiriliyor…';
    try { await downloadLesson(lesson); status.textContent = 'Ders bu sürümle çevrimdışı kullanıma hazır.'; }
    catch (error) { status.textContent = error.message; }
    finally { cache.disabled = false; }
  });
  offlineReady(lesson).then(ready => {
    if (ready) {
      status.hidden = false;
      status.textContent = 'Ders bu sürümle çevrimdışı kullanıma hazır.';
      cache.textContent = 'Çevrimdışı kopyayı yenile';
    }
  }).catch(() => {});
  const moreActions = [
    repeat ? link('Soruları tekrar et', sessionUrl(lesson.id, {repeat: 1})) : null,
    link(generated ? 'Tüm denemeyi çöz' : 'Tüm dersi çöz', sessionUrl(lesson.id, {all: 1}))
  ];
  const map = node('div', {class: 'map'},
    lesson.questions.map(question => {
      const [statusKey, statusName] = mapStatus(question);
      return node('a', {class: 'button', href: sessionUrl(lesson.id, {question: question.orijinal_soru_no}), 'data-status': statusKey,
        'aria-label': 'Soru ' + question.orijinal_soru_no + ', ' + statusName}, String(question.orijinal_soru_no));
    }));
  const examSettings = node('div', {class: 'filters'}, node('label', {}, 'Soru başına süre', timer), node('label', {}, 'Kapsam', examScope),
    button('Sınav alıştırmasını başlat', () => {
      const scope = examScope.value === 'all' ? {all: 1} : {set: examScope.value};
      location.hash = sessionUrl(lesson.id, {...scope, mode: 'exam', sec: timer.value});
    }));
  return node('article', {class: generated ? 'stack exam-detail' : 'stack'},
    node('div', {class: 'actions'}, link(generated ? 'Oluşturulan Sınavlar' : 'Tüm dersler', generated ? '#/sinavlar' : '#/')),
    node('section', {class: 'card lesson-intro'}, generated ? null : node('p', {class: 'eyebrow'}, 'Ders ' + Number(lesson.id.slice(4))),
      node('h1', {}, lesson.ad),
      node('p', {}, done + ' / ' + total + ' soru tamamlandı'), meter(done, total, 'Ders ilerlemesi'),
      node('div', {class: 'actions'}, resume ? link('Kaldığım yerden devam et', sessionUrl(lesson.id, {question: resume.orijinal_soru_no}), true) :
        link('Alıştırmaya başla', sessionUrl(lesson.id, {set: firstSet}), true),
        generated ? null : moreActions)),
    node('section', {class: 'card stack'}, node('h2', {}, 'Soru seç'), node('div', {class: 'sets'},
      groups.map((group, index) => node('a', {class: 'button', href: sessionUrl(lesson.id, {set: index + 1})},
        range(group),
        node('small', {}, completion(group) + '/' + group.length + ' tamamlandı'))))),
    generated ? node('details', {class: 'card exam-options'}, node('summary', {}, 'Diğer seçenekler'),
      node('div', {class: 'stack'},
        node('div', {class: 'actions'}, moreActions, cache), status,
        node('details', {}, node('summary', {}, 'Soru haritası'), map),
        node('details', {}, node('summary', {}, 'Sınav gibi çöz'), examSettings))) :
      [node('section', {class: 'card stack'}, node('h2', {}, 'Soru haritası'), map),
        node('section', {class: 'card stack'}, node('h2', {}, 'Sınav gibi çöz'),
          node('p', {class: 'muted'}, 'Öğretmen yardımı kapalıdır. Sonuç, çalışma bitince görünür. Süreler alıştırma içindir.'), examSettings),
        node('section', {class: 'card stack'}, node('h2', {}, 'Çevrimdışı çalışma'), cache, status)]);
}

function chooseSequence(lesson, query) {
  const groups = sets(lesson.questions);
  const number = Number(query.get('question'));
  const containing = groups.findIndex(group => group.some(question => question.orijinal_soru_no === number));
  const set = Number(query.get('set')) || (containing >= 0 ? containing + 1 : 1);
  const sequence = query.has('all') ? lesson.questions : query.has('repeat') ?
    lesson.questions.filter(reviewNeeded) : groups[set - 1] ?? [];
  const index = Math.max(0, sequence.findIndex(question => question.orijinal_soru_no === number));
  return {sequence, index, set: query.has('all') || query.has('repeat') ? 0 : set};
}

async function render() {
  const current = ++revision;
  cleanup();
  stopSpeech();
  cleanup = () => {};
  const {parts, query} = route();
  const [page, id] = parts;
  const generated = page === 'sinavlar' || page === 'sinav' || (page === 'calis' && /^sinav/.test(id));
  shell.classList.toggle('is-session', page === 'calis');
  for (const nav of document.querySelectorAll('.navigation a')) {
    if (nav.hash === (page === 'veli' || page === 'ayarlar' ? '#/' + page : generated ? '#/sinavlar' : '#/')) nav.setAttribute('aria-current', 'page');
    else nav.removeAttribute('aria-current');
  }
  app.setAttribute('aria-busy', 'true');
  app.replaceChildren(node('p', {role: 'status'}, 'Çalışma alanı yükleniyor…'));
  try {
    if (page === 'ayarlar') { app.replaceChildren(settings(render)); return; }
    if (generated || page === 'veli') {
      if (!examEntries || page === 'sinavlar' || page === 'sinav') {
        examEntries = await examCatalog().catch(error => {
          if (examEntries) return examEntries;
          if (generated) throw error;
          return [];
        });
      }
    }
    if (!generated && !haveCatalog) {
      entries = await catalog();
      haveCatalog = true;
    }
    if (current !== revision) return;
    if (page === 'ders' || page === 'sinav' || page === 'calis') {
      const entry = (generated ? examEntries : entries).find(item => item.id === id);
      if (!entry) throw new Error('Bu ders listede bulunamadı.');
      const lesson = await loadLesson(entry);
      if (current !== revision) return;
      if (page !== 'calis') app.replaceChildren(detail(lesson));
      else {
        const {sequence, index, set} = chooseSequence(lesson, query);
        if (!sequence.length) throw new Error('Bu grupta çalışılacak soru yok.');
        cleanup = mountSession(app, lesson, sequence, {index, set, mode: query.get('mode'), seconds: Number(query.get('sec'))});
      }
    } else if (!page || page === 'veli' || page === 'sinavlar') {
      const results = await Promise.allSettled((generated ? examEntries : entries).map(loadLesson));
      if (current !== revision) return;
      const lessons = results.filter(item => item.status === 'fulfilled').map(item => item.value);
      if (page === 'veli') {
        const generatedResults = await Promise.allSettled(examEntries.map(loadLesson));
        if (current !== revision) return;
        app.replaceChildren(analytics(lessons, generatedResults.filter(item => item.status === 'fulfilled').map(item => item.value)));
      } else app.replaceChildren(libraryPage(lessons, generated));
      if (results.some(item => item.status === 'rejected')) app.append(node('p', {role: 'status'}, 'Bazı dersler şu anda açılamıyor.'));
    } else throw new Error('Bu sayfa bulunamadı.');
  } catch (error) {
    if (current !== revision) return;
    app.replaceChildren(node('section', {class: 'card stack'}, node('h1', {}, 'Çalışma açılamadı'),
      node('p', {role: 'alert'}, error.message), link('Ders listesine dön', '#/'),
      button('Tekrar dene', () => { haveCatalog = false; examEntries = undefined; render(); })));
  } finally {
    if (current === revision) {
      app.setAttribute('aria-busy', 'false');
      window.scrollTo(0, 0);
      const title = app.querySelector('h1');
      if (title) { title.tabIndex = -1; title.focus({preventScroll: true}); }
    }
  }
}

listen(render);
installServiceWorker();
