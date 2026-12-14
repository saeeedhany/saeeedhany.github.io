import { afterLoad, sendVisit } from '@saeed/ui/visit';
import { API_URL } from '../data/api';
import { isVisit, visitLines } from './visitors';

function b(text: string): HTMLElement {
  const el = document.createElement('b');
  el.textContent = text;
  return el;
}

const box = document.getElementById('vis');

afterLoad(() => sendVisit(API_URL).then((v) => {
  if (!box) return;
  if (!isVisit(v)) {
    box.hidden = true;
    box.removeAttribute('data-state');
    return;
  }
  const l = visitLines(v, new Date());
  const num = document.createElement('span');
  num.className = 'num';
  const ar = Object.assign(document.createElement('span'), { className: 'ar', lang: 'ar', textContent: l.numberAr });
  ar.setAttribute('aria-hidden', 'true');
  num.append(Object.assign(document.createElement('span'), { className: 'en', textContent: l.number }), ar);
  document.getElementById('vis-n')!.replaceChildren(num);
  const prev = document.getElementById('vis-prev')!;
  prev.replaceChildren(...l.prev.map((t, i) => (i === 1 ? Object.assign(document.createElement('span'), { textContent: t }) : document.createTextNode(t))));
  const cap: Node[] = [b(String(l.today)), document.createTextNode(' today')];
  if (l.countries > 0) cap.push(document.createTextNode(' · from '), b(String(l.countries)), document.createTextNode(l.countries === 1 ? ' country' : ' countries'));
  document.getElementById('vis-cap')!.replaceChildren(...cap);
  box.removeAttribute('data-state');
}));
