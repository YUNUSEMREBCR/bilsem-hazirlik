export function countdown(seconds, onTick, finish, now = Date.now) {
  const deadline = now() + seconds * 1000;
  let interval;
  let stopped = false;
  const stop = () => { stopped = true; clearInterval(interval); document.removeEventListener('visibilitychange', tick); };
  function tick() {
    if (stopped) return;
    const remaining = Math.max(0, Math.ceil((deadline - now()) / 1000));
    onTick(remaining);
    if (remaining === 0) { stop(); finish(); }
  }
  interval = setInterval(tick, 200);
  document.addEventListener('visibilitychange', tick);
  tick();
  return stop;
}

export function activeClock() {
  let since = performance.now();
  let total = 0;
  let visible = !document.hidden;
  function update() {
    const now = performance.now();
    if (visible) total += now - since;
    since = now;
    visible = !document.hidden;
  }
  document.addEventListener('visibilitychange', update);
  return {
    lap() { update(); const previous = total; total = 0; return previous; },
    stop() { document.removeEventListener('visibilitychange', update); }
  };
}
