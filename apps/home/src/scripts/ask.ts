import { validateQuestion } from './question';

export function initAsk(apiBase: string | undefined): void {
  const q = document.getElementById('q') as HTMLTextAreaElement;
  const send = document.getElementById('send') as HTMLButtonElement;
  const left = document.getElementById('left')!;
  const sent = document.getElementById('sent')!;
  const who = document.getElementById('who') as HTMLInputElement;

  if (!apiBase) {
    q.disabled = true;
    who.disabled = true;
    send.disabled = true;
    sent.textContent = 'questions are closed for a moment';
    sent.classList.add('on', 'closed');
    return;
  }

  q.addEventListener('input', () => {
    q.style.height = 'auto';
    q.style.height = `${q.scrollHeight}px`;
    left.textContent = String(600 - q.value.length);
    send.disabled = !validateQuestion(q.value).ok;
  });
}

initAsk(import.meta.env.PUBLIC_API_URL);
