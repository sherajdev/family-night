// Minimal DOM patcher: updates `el` in place to match `frag`, so CSS animations and transitions keep running
// instead of restarting on every update.
const keyOf = (n) => (n.nodeType === 1 ? n.id || n.getAttribute('data-id') || n.getAttribute('data-m') || n.getAttribute('data-k') || '' : '');

function attrs(a, b) {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
}

export function morph(el, frag) {
  const bn = [...frag.childNodes];
  const an = [...el.childNodes];
  for (let i = 0; i < bn.length; i++) {
    const x = an[i];
    const y = bn[i];
    if (!x) { el.appendChild(y.cloneNode(true)); continue; }
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || keyOf(x) !== keyOf(y)) { el.replaceChild(y.cloneNode(true), x); continue; }
    if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
    if (x.nodeType !== 1) continue;
    attrs(x, y);
    morph(x, y);
  }
  while (el.childNodes.length > bn.length) el.removeChild(el.lastChild);
}
