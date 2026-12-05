import {node, link, meter} from './ui.js';
import {recordFor, completion} from './progress.js';
import {getData} from './storage.js';
import {scorable} from './lessons.js';

export function summarize(questions) {
  const report = {first: 0, correctFirst: 0, unassisted: 0, helped: 0, retries: 0, activeMs: 0,
    timeCount: 0, pending: 0, source: 0, approved: 0, categories: {}};
  for (const question of questions) {
    if (!scorable(question)) report.pending++;
    else if (question.dogrulama_durumu === 'veli_onayli') report.approved++;
    else if (question.dogrulama_durumu === 'kaynak_anahtar') report.source++;
    else report.generated = (report.generated ?? 0) + 1;
    const applicable = recordFor(question).attempts.filter(item => item.version === (question.degerlendirme_surumu ?? question.icerik_surumu) && item.choice !== null);
    report.retries += Math.max(0, applicable.length - 1);
    for (const item of applicable) { report.activeMs += item.activeMs; report.timeCount++; }
    if (!scorable(question) || !applicable.length) continue;
    const first = applicable[0];
    report.first++;
    if (first.correct === true) report.correctFirst++;
    if (applicable.some(item => item.correct === true && !item.hint && !item.solution)) report.unassisted++;
    if (applicable.some(item => item.correct === true && item.hint && !item.solution)) report.helped++;
    const category = report.categories[question.tur] ??= {total: 0, correct: 0};
    category.total++;
    if (first.correct === true) category.correct++;
  }
  return report;
}

function contentReport(lessons, generated) {
  const questions = lessons.flatMap(lesson => lesson.questions);
  const report = summarize(questions);
  const ratio = value => report.first ? value + ' / ' + report.first : '—';
  const metrics = [
    ['İlk denemede doğru', ratio(report.correctFirst)],
    ['Yardımsız doğru', ratio(report.unassisted)],
    ['İpucu sonrası doğru', ratio(report.helped)],
    ['Tekrar denemeleri', report.retries],
    ['Ortalama aktif süre', report.timeCount ? Math.round(report.activeMs / report.timeCount / 1000) + ' sn' : '—'],
    ['İnceleme bekleyen', report.pending],
    ...(generated ? [['Doğrulanmış özgün soru', report.generated ?? 0]] : [['Kaynak anahtarlı', report.source], ['Veli onaylı', report.approved]])
  ];
  const exams = (generated ? getData().generated.exams : getData().exams).slice().reverse();
  return node('div', {class: 'stack'},
    node('div', {class: 'metrics'}, metrics.map(([label, value]) => node('div', {class: 'card'}, node('strong', {}, String(value)), label))),
    node('section', {class: 'card stack'}, node('h2', {}, generated ? 'Deneme ilerlemesi' : 'Ders ilerlemesi'),
      lessons.length ? lessons.map(lesson => {
        const completed = completion(lesson.questions);
        return node('div', {}, lesson.ad + ' · ' + completed + '/' + lesson.questions.length,
          meter(completed, lesson.questions.length, lesson.ad));
      }) : node('p', {}, 'Ders hazır olduğunda ilerleme burada görünecek.')),
    node('section', {class: 'card stack'}, node('h2', {}, 'Beceriye göre ilk deneme'),
      Object.keys(report.categories).length ? Object.entries(report.categories).map(([key, item]) =>
        node('div', {}, key + ' · ' + item.correct + '/' + item.total, meter(item.correct, item.total, key))) : node('p', {}, 'Henüz puanlanabilir deneme yok.')),
    node('section', {class: 'card stack'}, node('h2', {}, 'Sınav alıştırmaları'),
      exams.length ? node('ul', {}, exams.map(item => node('li', {},
        (lessons.find(lesson => lesson.id === item.lesson)?.ad ?? item.lesson) + ' · ' +
        new Intl.DateTimeFormat('tr-TR').format(item.at) + ' · ' + (item.scored ? item.correct + '/' + item.scored : 'Puanlanabilir soru yok')))) :
        node('p', {}, 'Henüz tamamlanan sınav alıştırması yok.')));
}

export function analytics(lessons, generated) {
  const body = node('div', {}, contentReport(lessons, false));
  const scope = node('select', {onchange: event => {
    const exams = event.target.value === 'exams';
    body.replaceChildren(contentReport(exams ? generated : lessons, exams));
  }}, node('option', {value: 'lessons'}, 'Örnek Sorular'), node('option', {value: 'exams'}, 'Oluşturulan Sınavlar'));
  return node('section', {class: 'stack'}, node('h1', {}, 'Veli paneli'),
    link('Soru içeriklerini incele', './review.html'), node('label', {}, 'İçerik türü', scope), body);
}
