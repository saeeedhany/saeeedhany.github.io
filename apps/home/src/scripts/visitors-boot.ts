import { sendVisit } from '@saeed/ui/visit';
import { API_URL } from '../data/api';
import { isVisit, visitLines } from './visitors';

function b(text: string): HTMLElement {
  const el = document.createElement('b');
  el.textContent = text;
  return el;
}

const box = document.getElementById('vis');

sendVisit(API_URL).then((v) => {
  if (!box || !isVisit(v)) return;
  const l = visitLines(v, new Date());
  document.getElementById('vis-n')!.textContent = l.number;
  const prev = document.getElementById('vis-prev')!;
  prev.replaceChildren(...l.prev.map((t, i) => (i === 1 ? Object.assign(document.createElement('span'), { textContent: t }) : document.createTextNode(t))));
  const cap: Node[] = [b(String(l.today)), document.createTextNode(' today')];
  if (l.countries > 0) cap.push(document.createTextNode(' · from '), b(String(l.countries)), document.createTextNode(l.countries === 1 ? ' country' : ' countries'));
  document.getElementById('vis-cap')!.replaceChildren(...cap);
  box.hidden = false;
});
