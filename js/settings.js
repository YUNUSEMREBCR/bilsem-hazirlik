import {node, button, downloadJson} from './ui.js';
import {getData, change, mergeProgress, reset} from './storage.js';

export function settings(render) {
  const value = getData().settings;
  const name = node('input', {name: 'name', maxlength: 40, value: value.name, autocomplete: 'off'});
  const speed = node('select', {name: 'rate'}, [0.65,0.8,0.9,1,1.1,1.2].map(rate =>
    node('option', {value: rate, selected: rate === value.rate}, String(rate).replace('.', ',') + '×')));
  const status = node('p', {role: 'status'});
  const file = node('input', {type: 'file', accept: '.json,application/json', onchange: async () => {
    const selected = file.files?.[0];
    if (!selected) return;
    try {
      const saved = mergeProgress(JSON.parse(await selected.text()));
      status.textContent = saved ? 'İlerleme kayıtları birleştirildi.' : 'Kayıtlar açıldı. Tarayıcıya kaydedilemedi.';
    } catch (error) { status.textContent = error.message; }
    file.value = '';
  }});
  return node('section', {class: 'stack'},
    node('h1', {}, 'Ayarlar'),
    node('section', {class: 'card stack'}, node('h2', {}, 'Çalışma tercihleri'),
      node('label', {}, 'Hitap adı', name), node('label', {}, 'Türkçe ses hızı', speed),
      button('Tercihleri kaydet', () => {
        const saved = change(data => { data.settings = {name: name.value.trim(), rate: Number(speed.value)}; });
        status.textContent = saved ? 'Tercihler kaydedildi.' : 'Tercihler bu oturum için güncellendi.';
      }, true)),
    node('section', {class: 'card stack'}, node('h2', {}, 'Cihazdaki ilerleme'),
      node('p', {}, 'Başka bir cihazda devam etmek için JSON dosyanı dışa aktar ve orada içe aktar.'),
      button('İlerlemeyi dışa aktar', () => downloadJson('bilsem-ilerleme.json', getData())),
      node('label', {}, 'İlerleme dosyası', file), status,
      button('Cihazdaki veriyi sıfırla', () => { if (window.confirm('Bu cihazdaki ilerleme ve tercihler silinsin mi?')) { reset(); render(); } })));
}
