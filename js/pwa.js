const supported = 'serviceWorker' in navigator;
let registration;

export async function installServiceWorker() {
  if (!supported) return;
  registration ??= navigator.serviceWorker.register(new URL('../sw.js', import.meta.url));
  try {
    const worker = await registration;
    worker.update().catch(() => {});
    return worker;
  } catch { return null; }
}

async function send(message) {
  if (!await installServiceWorker()) throw new Error('Bu tarayıcıda çevrimdışı kullanım açılamadı.');
  const worker = (await navigator.serviceWorker.ready).active;
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => {
      channel.port1.close();
      reject(new Error('İndirme yanıtı gelmedi. Önceki kayıtlı ders sürümü kullanılabilir.'));
    }, 120000);
    channel.port1.onmessage = ({data}) => {
      clearTimeout(timeout);
      channel.port1.close();
      if (data.ok) resolve(data.value);
      else reject(new Error(data.error));
    };
    worker.postMessage(message, [channel.port2]);
  });
}

export function offlineReady(lesson) {
  if (lesson.family) return Promise.resolve(true);
  return send({type: 'ready', id: lesson.id, version: lesson.icerik_surumu});
}

export function downloadLesson(lesson) {
  if (lesson.family) return Promise.resolve(true);
  const {questions, resources, ...entry} = lesson;
  return send({type: 'download', entry, resources});
}
