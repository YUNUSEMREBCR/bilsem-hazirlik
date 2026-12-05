const KEY = 'bilsem-studio';
const emptyGroup = () => ({questions: {}, resume: {}, exams: []});
const empty = () => ({schema: 2, settings: {name: '', rate: 0.9}, ...emptyGroup(), generated: emptyGroup()});
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const nonnegative = value => Number.isFinite(value) && value >= 0;

function validateAttempt(value) {
  return object(value) && (value.choice === null || /^[A-Z]$/.test(value.choice)) &&
    [true, false, null].includes(value.correct) && nonnegative(value.activeMs) &&
    nonnegative(value.at) && typeof value.hint === 'boolean' && typeof value.solution === 'boolean' &&
    ['practice', 'exam'].includes(value.mode) && Number.isInteger(value.version) && value.version > 0;
}

function validateGroup(value, scope) {
  if (!object(value) || !object(value.questions) || !object(value.resume) || !Array.isArray(value.exams)) {
    throw new Error('İlerleme dosyası geçersiz veya bu sürümle uyumlu değil.');
  }
  const lessonId = new RegExp('^' + scope + '\\d{3,}$');
  const questionId = new RegExp('^' + scope + '\\d{3,}-s\\d{3,}$');
  for (const [id, record] of Object.entries(value.questions)) {
    if (!questionId.test(id) || !object(record) || !Array.isArray(record.attempts) ||
        !record.attempts.every(validateAttempt) ||
        !['flagged','hint','solution'].every(key => typeof record[key] === 'boolean') ||
        !nonnegative(record.updated)) throw new Error('Soru kaydı geçersiz.');
  }
  for (const [id, resume] of Object.entries(value.resume)) {
    if (!lessonId.test(id) || !object(resume) || !questionId.test(resume.question) ||
        !resume.question.startsWith(id + '-') || !nonnegative(resume.at)) throw new Error('Devam kaydı geçersiz.');
  }
  for (const exam of value.exams) {
    if (!object(exam) || typeof exam.id !== 'string' || !lessonId.test(exam.lesson) ||
        !nonnegative(exam.at) || ![exam.correct, exam.scored, exam.total].every(Number.isInteger) ||
        !(0 <= exam.correct && exam.correct <= exam.scored && exam.scored <= exam.total)) throw new Error('Sınav kaydı geçersiz.');
  }
}

function normalize(value) {
  if (!object(value) || ![1, 2].includes(value.schema) || !object(value.settings)) {
    throw new Error('İlerleme dosyası geçersiz veya bu sürümle uyumlu değil.');
  }
  if (typeof value.settings.name !== 'string' || value.settings.name.length > 40 ||
      !nonnegative(value.settings.rate) || value.settings.rate < 0.65 || value.settings.rate > 1.2) throw new Error('Ayarlar geçersiz.');
  validateGroup(value, 'ders');
  if (value.schema === 1) return {...value, schema: 2, generated: emptyGroup()};
  validateGroup(value.generated, 'sinav');
  return value;
}

let data;
try {
  const raw = localStorage.getItem(KEY);
  data = raw ? normalize(JSON.parse(raw)) : empty();
} catch {
  data = empty();
}

export function getData() { return data; }
export function progressGroup(content, data = getData()) {
  return content.icerik_turu === 'olusturulan_sinav' ? data.generated : data;
}

export function change(update) {
  const draft = structuredClone(data);
  update(draft);
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    window.dispatchEvent(new Event('bilsem-storage-error'));
    data = draft;
    return false;
  }
  data = draft;
  return true;
}

function mergeGroup(target, source) {
    for (const [id, item] of Object.entries(source.questions)) {
      const previous = target.questions[id];
      if (!previous) { target.questions[id] = item; continue; }
      const unique = new Map([...previous.attempts, ...item.attempts].map(attempt => [JSON.stringify(attempt), attempt]));
      target.questions[id] = {
        ...(previous.updated >= item.updated ? previous : item),
        hint: previous.hint || item.hint, solution: previous.solution || item.solution,
        attempts: [...unique.values()].sort((a,b) => a.at - b.at)
      };
    }
    for (const [id, item] of Object.entries(source.resume)) {
      if (!target.resume[id] || target.resume[id].at < item.at) target.resume[id] = item;
    }
    const known = new Set(target.exams.map(exam => exam.id));
    target.exams.push(...source.exams.filter(exam => !known.has(exam.id)));
}

export function mergeProgress(incoming) {
  const source = normalize(incoming);
  return change(target => {
    mergeGroup(target, source);
    mergeGroup(target.generated, source.generated);
  });
}

export function reset() { return change(target => Object.assign(target, empty())); }
