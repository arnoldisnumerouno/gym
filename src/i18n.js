// Language of the app: 'en' (default) or 'hr', remembered on this phone. Every text that reaches the screen goes through tr() in src/jsx.js,
// so components stay in English and a text without a translation simply stays English. Saved data and the Sheets never change with the language.
import { HR, HR_RULES } from './hr.js';
let lang = 'en';
try { lang = localStorage.getItem('gym_lang') === 'hr' ? 'hr' : 'en'; } catch { /* private mode or node */ }
export const getLang = () => lang;
export function setLang(l) { lang = l; try { localStorage.setItem('gym_lang', l); } catch { /* none */ } try { document.documentElement.lang = l; } catch { /* node */ } }
const memo = new Map();
// A long text is split at the strongest separator first, so names with commas or slashes inside stay whole.
const SEPS = ['\n', ' · ', ' + ', ': ', '. ', ', ', ' / '];
export function toHr(s) {
  if (memo.has(s)) return memo.get(s);
  const core = s.trim(), a = s.slice(0, s.indexOf(core)), z = s.slice(a.length + core.length); let out = core;
  if (/[A-Za-z]/.test(core)) {
    if (core in HR) out = HR[core];
    else {
      const rule = HR_RULES.find(([re]) => re.test(core));
      if (rule) out = rule[1](...rule[0].exec(core).slice(1), toHr);
      else { const q = SEPS.find(x => core.includes(x)); if (q) out = core.split(q).map(toHr).join(q); }
      if (out === core && !SEPS.some(x => core.includes(x)) && typeof window !== 'undefined' && window.__miss) window.__miss.add(core);
    }
  }
  out = a + out + z; if (memo.size > 4000) memo.clear(); memo.set(s, out); return out;
}
export const tr = s => (lang === 'hr' && typeof s === 'string' && s ? toHr(s) : s);
