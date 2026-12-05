export function node(tag, attributes = {}, ...children) {
  const item = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value == null || value === false) continue;
    if (name.startsWith('on')) item.addEventListener(name.slice(2), value);
    else if (name === 'class') item.className = value;
    else item.setAttribute(name, value === true ? '' : value);
  }
  item.append(...children.flat().filter(value => value != null && value !== false));
  return item;
}

export function button(label, handler, primary = false, attributes = {}) {
  return node('button', {type: 'button', class: primary ? 'button primary' : 'button', onclick: handler, ...attributes}, label);
}

export function link(label, href, primary = false) {
  return node('a', {class: primary ? 'button primary' : 'button', href}, label);
}

export function meter(value, total, title) {
  return node('progress', {value, max: Math.max(1, total), 'aria-label': title});
}

export function downloadJson(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));
  node('a', {href: url, download: name}).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function displayImage(url, label) {
  const dialog = node('dialog', {'aria-label': label});
  const close = button('Büyütmeyi kapat', () => dialog.close());
  const image = node('img', {src: url, alt: label});
  dialog.append(close, image);
  dialog.addEventListener('close', () => dialog.remove(), {once: true});
  document.body.append(dialog);
  dialog.showModal();
}
