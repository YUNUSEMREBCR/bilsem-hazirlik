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
    synth.cancel();
    previous.onState('stopped');
  }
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
