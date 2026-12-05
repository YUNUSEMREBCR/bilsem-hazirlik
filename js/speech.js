const synth = globalThis.speechSynthesis;
let voice;
let active;

function refresh() {
  voice = synth?.getVoices().find(item => /^tr(?:[-_]|$)/i.test(item.lang) && item.localService === true);
}
refresh();
synth?.addEventListener('voiceschanged', refresh);

export function stopSpeech() {
  const previous = active;
  active = undefined;
  if (previous) {
    if (previous.audio) previous.audio.pause();
    else synth?.cancel();
    previous.onState('stopped');
  }
}

export function playTeacher(key, url, text, rate, onState) {
  if (!url) { speak(key, text, rate, onState); return; }
  const toggleOff = active?.key === key;
  stopSpeech();
  if (toggleOff) return;
  const audio = new Audio(url);
  audio.playbackRate = rate;
  const current = {key, audio, onState};
  active = current;
  audio.onended = () => { if (active === current) stopSpeech(); };
  const fallback = () => {
    if (active !== current) return;
    stopSpeech();
    speak(key, text, rate, onState);
  };
  audio.onerror = fallback;
  onState('playing');
  audio.play().catch(fallback);
}

export function speak(key, text, rate, onState = () => {}) {
  const toggleOff = key === active?.key;
  stopSpeech();
  if (toggleOff) return;
  refresh();
  if (!voice || !globalThis.SpeechSynthesisUtterance) { onState('unavailable'); return; }
  const speech = new SpeechSynthesisUtterance(text);
  speech.voice = voice;
  speech.lang = 'tr-TR';
  speech.rate = rate;
  const current = {key, onState, speech};
  active = current;
  const finish = status => {
    if (active === current) { active = undefined; onState(status); }
  };
  speech.onend = () => finish('stopped');
  speech.onerror = () => finish('unavailable');
  onState('playing');
  synth.speak(speech);
}

addEventListener('pagehide', stopSpeech);
