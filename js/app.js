import {catalog, examCatalog, loadLesson, sets} from './lessons.js';
import {node, button, link, meter} from './ui.js';
import {route, listen, sessionUrl} from './router.js';
import {getData, progressGroup} from './storage.js';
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

function dashboard(lessons) {
  if (!lessons.length) {
    return node('section', {class: 'stack exam-list'}, node('h1', {}, 'PDF Dersleri'),
      node('div', {class: 'card stack'}, node('p', {}, 'Bu cihazda açılabilir PDF dersi yok.'),
        node('div', {}, link('Oluşturulan Sınavlara git', '#/sinavlar', true))));
  }
  const {settings: preferences, resume} = getData();
  const activity = Object.entries(resume).sort((a, b) => b[1].at - a[1].at).find(([id]) => lessons.some(l => l.id === id));
  const current = activity ? lessons.find(lesson => lesson.id === activity[0]) : lessons[0];
  const saved = activity && current.questions.find(question => question.id === activity[1].question);
  const grouped = current ? sets(current.questions) : [];
  const nextSet = current ? Math.max(0, grouped.findIndex(group => completion(group) < group.length)) + 1 : 1;
  const headline = preferences.name ? 'Merhaba, ' + preferences.name + '!' : 'Merhaba!';
  const hero = current ? node('section', {class: 'feature card'},
    node('p', {class: 'eyebrow'}, saved ? 'Kaldığın yer' : 'Sıradaki çalışma'),
    node('h2', {}, current.ad),
    node('p', {class: 'muted'}, saved ?
      'Soru ' + saved.orijinal_soru_no + ' · ' + new Intl.DateTimeFormat('tr-TR', {dateStyle:'short'}).format(activity[1].at) :
      'Her seti kendi hızında çözebilirsin.'),
    link(saved ? 'Devam et' : 'Çalışmaya başla',
      sessionUrl(current.id, saved ? {question: saved.orijinal_soru_no} : {set: nextSet}), true)) :
    node('section', {class: 'feature card'}, node('h2', {}, 'Henüz açılabilir ders yok'),
      node('p', {class: 'muted'}, 'Ders eklendiğinde burada çalışmaya başlayabilirsin.'));
  const library = lessons.map(lesson => {
    const solved = completion(lesson.questions);
    return node('a', {class: 'lesson-row card', href: '#/ders/' + lesson.id},
      node('span', {class: 'lesson-number'}, String(Number(lesson.id.slice(4))).padStart(2, '0')),
      node('div', {}, node('h3', {}, lesson.ad), node('p', {class: 'muted'}, lesson.questions.length + ' soru · ' + lesson.beceriler.slice(0, 2).join(' ve '))),
      node('div', {}, node('small', {}, solved + '/' + lesson.questions.length + ' tamamlandı'),
        meter(solved, lesson.questions.length, lesson.ad + ' ilerlemesi')));
  });
  const allQuestions = lessons.flatMap(lesson => lesson.questions);
  const totalSolved = completion(allQuestions);
  const repeatCount = allQuestions.filter(question => getData().questions[question.id] && reviewNeeded(question)).length;
  return node('div', {},
    node('section', {class: 'welcome'}, node('p', {class: 'eyebrow'}, 'PDF Dersleri'), node('h1', {}, headline)),
    hero,
    node('section', {class: 'library'}, node('h2', {}, 'Ders kütüphanesi'),
      allQuestions.length ? node('p', {class: 'muted'}, totalSolved + '/' + allQuestions.length +
        ' soru tamamlandı' + (repeatCount ? ' · ' + repeatCount + ' soru tekrar listesinde' : '')) : null,
      library.length ? node('div', {class: 'lesson-list'}, library) : node('p', {class: 'muted'}, 'Hazır dersler burada listelenir.')));
}

function detail(lesson) {
  const generated = lesson.icerik_turu === 'olusturulan_sinav';
  const total = lesson.questions.length;
  const done = completion(lesson.questions);
  const groups = sets(lesson.questions);
  const resume = lesson.questions.find(question => question.id === progressGroup(lesson).resume[lesson.id]?.question);
  const firstSet = Math.max(0, groups.findIndex(group => completion(group) < group.length)) + 1;
  const repeat = lesson.questions.filter(reviewNeeded).length;
  const timer = node('select', {}, [0,30,45,60,90,120].map(seconds =>
    node('option', {value: seconds}, seconds ? seconds + ' saniye' : 'Süresiz')));
  const examScope = node('select', {}, [
    node('option', {value: firstSet}, 'Set ' + firstSet),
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
      node('h1', {}, lesson.ad), generated ? null : node('p', {class: 'muted'}, lesson.kaynak_pdf),
      node('p', {}, done + ' / ' + total + ' soru tamamlandı'), meter(done, total, 'Ders ilerlemesi'),
      node('div', {class: 'actions'}, resume ? link('Kaldığım yerden devam et', sessionUrl(lesson.id, {question: resume.orijinal_soru_no}), true) :
        link('Alıştırmaya başla', sessionUrl(lesson.id, {set: firstSet}), true),
        generated ? null : moreActions)),
    node('section', {class: 'card stack'}, node('h2', {}, 'Çalışma setleri'), node('div', {class: 'sets'},
      groups.map((group, index) => node('a', {class: 'button', href: sessionUrl(lesson.id, {set: index + 1})},
        'Set ' + (index + 1) + ' · ' + group[0].orijinal_soru_no + '–' + group.at(-1).orijinal_soru_no,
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

function examsPage(exams) {
  return node('section', {class: 'stack exam-list'}, node('h1', {}, 'Oluşturulan Sınavlar'),
    exams.length ? exams.map(exam => {
      const solved = completion(exam.questions);
      return node('article', {class: 'card stack exam-card'}, node('h2', {}, exam.ad),
        node('p', {class: 'muted'}, solved ? solved + '/' + exam.soru_sayisi + ' tamamlandı' : exam.soru_sayisi + ' soru'),
        node('div', {}, link('Denemeyi aç', '#/sinav/' + exam.id, true)));
    }) : node('p', {}, 'Hazır denemeler burada görünecek.'));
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
      } else app.replaceChildren(generated ? examsPage(lessons) : dashboard(lessons));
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
