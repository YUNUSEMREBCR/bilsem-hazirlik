import {change, progressGroup} from './storage.js';
import {scorable} from './lessons.js';

export function recordFor(question) {
  return progressGroup(question).questions[question.id] ?? {attempts: [], flagged: false, hint: false, solution: false};
}

function update(question, edit) {
  change(data => {
    const questions = progressGroup(question, data).questions;
    const row = questions[question.id] ??= {attempts: [], flagged: false, hint: false, solution: false};
    edit(row);
    row.updated = Date.now();
  });
}

export function useHelp(question, kind) { update(question, row => { row[kind] = true; }); }
export function flag(question) { update(question, row => { row.flagged = !row.flagged; }); }

export function remember(lesson, question) {
  change(data => { progressGroup(lesson, data).resume[lesson.id] = {question: question.id, at: Date.now()}; });
}

export function attempt(question, choice, mode, activeMs) {
  const row = recordFor(question);
  const value = {
    choice, mode, activeMs: Math.round(activeMs), at: Date.now(), version: question.degerlendirme_surumu ?? question.icerik_surumu,
    correct: scorable(question) && choice !== null ? question.dogru === choice : null,
    hint: mode === 'practice' && row.hint, solution: mode === 'practice' && row.solution
  };
  update(question, record => { record.attempts.push(value); });
  return value;
}

export function completion(questions) {
  return questions.filter(question => recordFor(question).attempts.some(item => item.choice !== null)).length;
}

export function reviewNeeded(question) {
  const row = recordFor(question);
  return row.flagged || row.hint || row.solution || !row.attempts.length || row.attempts.some(item => item.correct === false || item.choice === null);
}

export function mapStatus(question) {
  const row = recordFor(question);
  const last = row.attempts.at(-1);
  if (row.flagged) return ['flag', 'İşaretlendi'];
  if (!scorable(question)) return ['pending', 'İnceleme bekliyor'];
  if (!last) return ['new', 'Henüz çözülmedi'];
  if (last.version !== (question.degerlendirme_surumu ?? question.icerik_surumu)) return ['answered', 'Önceki sürümde cevaplandı'];
  if (last.correct === true) return ['good', 'Doğru'];
  if (last.correct === false || last.choice === null) return ['retry', 'Tekrar gerekli'];
  return ['answered', 'Cevaplandı'];
}
