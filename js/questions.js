import {node, button, link, meter, displayImage} from './ui.js';
import {activeClock, countdown} from './exam.js';
import {attempt, flag, recordFor, remember, useHelp} from './progress.js';
import {getData, change, progressGroup} from './storage.js';
import {scorable} from './lessons.js';
import {speak, stopSpeech, playTeacher} from './speech.js';
import {sessionUrl} from './router.js';

const rates = [0, 30, 45, 60, 90, 120];
function speakerIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(ns, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.classList.add('speaker');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12');
  icon.append(path);
  return icon;
}

export function mountSession(root, lesson, sequence, options) {
  const exam = options.mode === 'exam';
  const generated = lesson.icerik_turu === 'olusturulan_sinav';
  const lessonUrl = (generated ? '#/sinav/' : '#/ders/') + lesson.id;
  const seconds = exam && rates.includes(options.seconds) ? options.seconds : 0;
  const session = {index: options.index ?? 0, choice: null, locked: false, correct: null, submitted: false};
  const results = new Map();
  let clearTimer = () => {};
  let clock;
  let exit;
  let disposed = false;
  let question;
  let feedback;
  let choices;
  let confirm;
  let next;
  let mark;
  let teacher;

  function halt() {
    clearTimer();
    clock?.stop();
    stopSpeech();
  }

  function select(letter) {
    if (session.locked) return;
    session.choice = letter;
    for (const item of choices) item.setAttribute('aria-pressed', String(item.value === letter));
    confirm.disabled = false;
    feedback.textContent = '';
    feedback.className = 'feedback';
  }

  function submit(expired = false) {
    if (disposed || session.locked || (!expired && session.choice === null)) return;
    clearTimer();
    const result = attempt(question, session.choice, exam ? 'exam' : 'practice', clock.lap());
    results.set(question.id, result);
    session.submitted = true;
    session.correct = result.correct;
    if (exam) {
      session.locked = true;
      advance();
      return;
    }
    session.locked = result.correct !== false;
    if (session.locked) choices.forEach(item => { item.disabled = true; });
    confirm.disabled = true;
    next.disabled = false;
    feedback.className = 'feedback ' + (result.correct === true ? 'good' : result.correct === false ? 'retry' : '');
    feedback.textContent = result.correct === true ? 'Doğru! Güzel düşündün.' :
      result.correct === false ? 'Bir daha bakıp başka bir seçenek deneyebilirsin.' : 'Seçimini kaydettik. Bu soru inceleme bekliyor.';
  }

  function summary() {
    halt();
    const answered = [...results.values()].filter(result => result.choice !== null);
    const correct = answered.filter(result => result.correct === true).length;
    const scored = sequence.filter(scorable).length;
    if (exam) {
      change(data => progressGroup(lesson, data).exams.push({id: crypto.randomUUID(), lesson: lesson.id, at: Date.now(), correct, scored, total: sequence.length}));
    }
    const stars = Math.max(1, Math.ceil(3 * answered.length / sequence.length));
    const nextSet = options.set ? options.set + 1 : 0;
    const review = exam ? node('details', {}, node('summary', {}, 'Cevapları incele'),
      node('ul', {}, sequence.map(item => {
        const selected = results.get(item.id);
        const outcome = scorable(item) ? 'Doğru seçenek ' + item.dogru : 'İnceleme bekliyor';
        return node('li', {}, 'Soru ' + item.orijinal_soru_no + ' · Seçimin ' + (selected?.choice ?? 'boş') + ' · ' + outcome);
      }))) : null;
    root.replaceChildren(node('section', {class: 'feature card'}, node('span', {class: 'stars', 'aria-label': stars + ' yıldız'}, '★'.repeat(stars)),
      node('h1', {}, exam ? 'Sınav alıştırması bitti' : 'Çalışma tamamlandı'),
      node('p', {}, sequence.length + ' sorudan ' + answered.length + ' tanesine cevap verdin.' +
        (exam && scored ? ' Puanlanabilir ' + scored + ' sorudan ' + correct + ' doğru.' : '')),
      review, node('div', {class: 'actions'}, link('Ara ver', lessonUrl),
        nextSet && nextSet <= Math.ceil(lesson.questions.length / 10) ? link('Sonraki sorular', sessionUrl(lesson.id, {set: nextSet}), true) : null)));
    root.querySelector('h1').setAttribute('tabindex', '-1');
    root.querySelector('h1').focus();
  }

  function advance() {
    if (session.index + 1 >= sequence.length) { summary(); return; }
    session.index += 1;
    render(true);
  }

  function render(focusHeading) {
    halt();
    question = sequence[session.index];
    clock = activeClock();
    session.choice = null;
    session.locked = false;
    session.correct = null;
    session.submitted = false;
    if (!exam) remember(lesson, question);
    const timer = node('strong', {class: 'timer', hidden: !seconds, 'aria-label': 'Kalan süre'});
    const position = node('h1', {tabindex: '-1'}, 'Soru ' + question.orijinal_soru_no + ' / ' + lesson.questions.length);
    const qLabel = (generated ? 'Soru ' : 'Kaynak soru ') + question.orijinal_soru_no;
    const currentImage = () => displayImage(question.image, qLabel);
    const image = node('img', {alt: qLabel, src: question.image});
    image.addEventListener('error', () => { image.alt = 'Soru görseli yüklenemedi'; });
    const imageButton = node('button', {class: 'image-button', type: 'button', 'aria-label': 'Soru görselini büyüt', onclick: currentImage}, image);
    const targets = question.siklar.flatMap(option => {
      const rect = option.koordinatlar;
      if (!Array.isArray(rect) || rect.length !== 4 || !rect.every(Number.isFinite)) return [];
      const [x0, y0, x1, y1] = rect;
      if (!(0 <= x0 && x0 < x1 && x1 <= 1 && 0 <= y0 && y0 < y1 && y1 <= 1)) return [];
      const padding = 'left:' + x0 * 100 + '%;top:' + y0 * 100 + '%;width:' + (x1 - x0) * 100 + '%;height:' + (y1 - y0) * 100 + '%';
      return [node('button', {type: 'button', class: 'image-target', tabindex: -1,
        style: padding, 'aria-label': option.harf + ' görsel seçeneği', onclick: () => select(option.harf)})];
    });
    teacher = node('aside', {id: 'teacher', class: 'teacher', hidden: true, 'aria-live': 'polite'});
    choices = question.siklar.map(option => node('button', {type: 'button', value: option.harf,
      class: option.image ? 'choice choice-with-image' : 'choice',
      'aria-label': option.harf + ' seçeneği' + (option.sesli_metin ? ', ' + option.sesli_metin : ''),
      'aria-pressed': 'false', onclick: () => select(option.harf)}, node('span', {}, option.harf),
      option.image ? node('img', {src: option.image, alt: ''}) : null));
    const columns = question.siklar.length === 6 ? 6 : 4;
    const choiceGroup = node('div', {class: 'choice-grid', style: '--columns:' + columns, role: 'group', 'aria-label': 'Cevap seçenekleri'}, choices);
    mark = button(recordFor(question).flagged ? 'İşareti kaldır' : 'İşaretle', () => {
      flag(question);
      const flagged = recordFor(question).flagged;
      mark.textContent = flagged ? 'İşareti kaldır' : 'İşaretle';
      mark.setAttribute('aria-pressed', String(flagged));
    }, false, {'aria-pressed': String(recordFor(question).flagged)});
    function closeTeacher() {
      stopSpeech();
      teacher.hidden = true;
      hint.setAttribute('aria-expanded', 'false');
    }
    function showTeacher(control, kind, title, text) {
      const open = control.getAttribute('aria-expanded') === 'true';
      closeTeacher();
      if (open) return;
      useHelp(question, kind);
      teacher.replaceChildren(node('h2', {}, title), node('p', {}, text));
      teacher.hidden = false;
      control.setAttribute('aria-expanded', 'true');
      speak(question.id + kind, text, getData().settings.rate);
    }
    const teach = button([speakerIcon(), 'Öğret'], () => {
      teacher.hidden = true;
      hint.setAttribute('aria-expanded', 'false');
      useHelp(question, 'hint');
      const text = [question.sesli_yonerge, question.aciklama].filter(Boolean).join(' ');
      playTeacher(question.id + '-teach', question.teacherAudio, text, getData().settings.rate, state => {
        teach.setAttribute('aria-pressed', String(state === 'playing'));
        if (state === 'unavailable') feedback.textContent = 'Ses çalınamadı. Tekrar dokunabilirsin.';
      });
    }, true, {'aria-pressed': 'false'});
    const hint = button('İpucu', () => showTeacher(hint, 'hint', 'İpucu', question.ikinci_ipucu), false,
      {'aria-controls': 'teacher', 'aria-expanded': 'false'});
    const tools = exam ? null : node('div', {class: 'question-tools', 'aria-label': 'Öğretmen araçları'}, teach, hint, mark);
    feedback = node('p', {class: 'feedback', role: 'status', 'aria-live': 'polite'});
    confirm = button('Cevabı onayla', () => submit(), true, {disabled: true});
    const nextLabel = session.index + 1 === sequence.length ? 'Çalışmayı bitir' : 'Sonraki soru';
    next = button('→', () => {
      if (!session.submitted) {
        results.set(question.id, attempt(question, null, 'practice', clock.lap()));
      }
      advance();
    }, false, {'aria-label': nextLabel, title: nextLabel});
    exit = button('×', () => {
      if (!exam || window.confirm('Sınav alıştırmasından çıkmak istiyor musun?')) location.hash = lessonUrl;
    }, false, {'aria-label': 'Çalışmadan çık', title: 'Çalışmadan çık'});
    root.replaceChildren(node('article', {class: 'question-player', onkeydown: event => {
      if (event.key === 'Escape' && !teacher.hidden) closeTeacher();
    }},
      node('header', {class: 'question-head'}, node('div', {class: 'question-line'}, exit,
        node('div', {class: 'question-title'}, position, node('span', {class: 'muted'}, lesson.ad)), timer),
        meter(session.index + 1, sequence.length, 'Çalışma ilerlemesi')),
      generated ? node('p', {class: 'question-instruction'}, question.orijinal_yonerge) : null,
      node('figure', {class: 'question-sheet'}, node('div', {class: 'image-figure'}, imageButton, targets)),
      tools, teacher, choiceGroup, feedback, node('div', {class: 'question-actions'},
        exam ? null : button('←', () => { session.index--; render(true); }, false,
          {disabled: session.index === 0, 'aria-label': 'Önceki soru', title: 'Önceki soru'}),
        confirm, exam ? button('Boş bırak', () => { session.choice = null; submit(true); }) : next)));
    if (focusHeading) {
      window.scrollTo(0, 0);
      position.focus({preventScroll: true});
    }
    if (seconds) clearTimer = countdown(seconds, remaining => {
      timer.textContent = remaining + ' sn';
      timer.dataset.urgent = String(remaining <= 10);
    }, () => submit(true));
  }

  render(false);
  return () => { disposed = true; halt(); };
}
