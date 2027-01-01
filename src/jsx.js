// JSX runtime with translation: texts, labels and placeholders of page elements pass through tr(). Set in vite.config.js (jsxImportSource).
import { jsx as J, jsxs as JS, Fragment } from 'react/jsx-runtime';
import { tr, getLang } from './i18n.js';
const ATTR = ['aria-label', 'placeholder', 'title'];
function conv(type, props) {
  if (getLang() !== 'hr' || (typeof type !== 'string' && type !== Fragment) || !props || props.translate === 'no') return props; // translate="no": notes and descriptions written by people
  const out = { ...props }, c = props.children;
  if (type !== 'textarea' && type !== 'style') out.children = Array.isArray(c) ? c.map(tr) : tr(c);
  ATTR.forEach(k => { if (out[k]) out[k] = tr(out[k]); });
  return out;
}
export const jsx = (type, props, key) => J(type, conv(type, props), key);
export const jsxs = (type, props, key) => JS(type, conv(type, props), key);
export const jsxDEV = (type, props, key, many) => (many ? JS : J)(type, conv(type, props), key);
export { Fragment };
