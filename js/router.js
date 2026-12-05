export function route() {
  const [path, query] = location.hash.slice(1).split('?');
  return {parts: path.split('/').filter(Boolean), query: new URLSearchParams(query)};
}

export function listen(handler) {
  addEventListener('hashchange', handler);
  handler();
}

export function sessionUrl(id, options = {}) {
  const query = new URLSearchParams(Object.entries(options));
  return '#/calis/' + id + (query.size ? '?' + query : '');
}
