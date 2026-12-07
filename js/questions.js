import {node, button, link, meter, displayImage} from './ui.js';
import {activeClock, countdown} from './exam.js';
import {attempt, remember} from './progress.js';
import {change, progressGroup} from './storage.js';
import {scorable} from './lessons.js';
import {sessionUrl} from './router.js';

const rates = [0, 30, 45, 60, 90, 120];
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

  function halt() {
    clearTimer();
    clock?.stop();
  }

  function select(letter) {
    if (session.locked) return;
    session.choice = letter;
    for (const item of choices) item.setAttribute('aria-pressed', String(item.value === letter));
    confirm.disabled = false;
    feedback.textContent = '';
    feedback.className = 'feedback';
  }

  function submit() {
    if (disposed || session.locked || session.choice === null) return;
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
    choices = question.siklar.map(option => node('button', {type: 'button', value: option.harf,
      class: option.image ? 'choice choice-with-image' : 'choice',
      'aria-label': option.harf + ' seçeneği' + (option.sesli_metin ? ', ' + option.sesli_metin : ''),
      'aria-pressed': 'false', onclick: () => select(option.harf)}, node('span', {}, option.harf),
      option.image ? node('img', {src: option.image, alt: ''}) : null));
    const columns = question.siklar.length === 6 ? 6 : 4;
    const choiceGroup = node('div', {class: 'choice-grid', style: '--columns:' + columns, role: 'group', 'aria-label': 'Cevap seçenekleri'}, choices);
    feedback = node('p', {class: 'feedback', role: 'status', 'aria-live': 'polite'});
    confirm = button('Cevabı onayla', () => submit(), true, {disabled: true});
    const lastQuestion = session.index + 1 === sequence.length;
    const nextLabel = lastQuestion ? 'Çalışmayı bitir' : 'İleri · Sonraki soru';
    next = button(lastQuestion ? 'Bitir ✓' : 'İleri →', () => {
      if (!session.submitted) return;
      advance();
    }, false, {disabled: true, class: 'button step-button', 'aria-label': nextLabel, title: nextLabel});
    exit = button('×', () => {
      if (!exam || window.confirm('Sınav alıştırmasından çıkmak istiyor musun?')) location.hash = lessonUrl;
    }, false, {'aria-label': 'Çalışmadan çık', title: 'Çalışmadan çık'});
    root.replaceChildren(node('article', {class: 'question-player'},
      node('header', {class: 'question-head'}, node('div', {class: 'question-line'}, exit,
        node('div', {class: 'question-title'}, position, node('span', {class: 'muted'}, lesson.ad)), timer),
        meter(session.index + 1, sequence.length, 'Çalışma ilerlemesi')),
      node('section', {class: 'prompt-box'}, node('h2', {}, 'Soru'),
        node('p', {class: 'question-instruction'}, question.orijinal_yonerge || 'Görseli incele ve doğru seçeneği bul.'),
        node('figure', {class: 'question-sheet'}, node('div', {class: 'image-figure'}, imageButton, targets))),
      node('section', {class: 'answers-box'}, node('h2', {}, 'Seçenekler'), choiceGroup),
      node('div', {class: 'controls-box'}, feedback, node('div', {class: 'question-actions'},
        exam ? null : button('← Geri', () => { session.index--; render(true); }, false,
          {class: 'button step-button', disabled: session.index === 0, 'aria-label': 'Geri · Önceki soru', title: 'Önceki soru'}),
        confirm, exam ? null : next))));
    if (focusHeading) {
      window.scrollTo(0, 0);
      position.focus({preventScroll: true});
    }
    if (seconds) clearTimer = countdown(seconds, remaining => {
      timer.textContent = remaining + ' sn';
      timer.dataset.urgent = String(remaining <= 10);
    }, () => { feedback.textContent = 'Süre doldu. Devam etmek için cevabını seçip onayla.'; });
  }

  render(false);
  return () => { disposed = true; halt(); };
}
