function blank(img: HTMLImageElement): void {
  img.closest('.cover')?.classList.add('blank');
  (img.closest('picture') ?? img).remove();
}

for (const img of document.querySelectorAll<HTMLImageElement>('.cover img')) {
  if (img.complete && img.naturalWidth === 0) blank(img);
  else img.addEventListener('error', () => blank(img), { once: true });
}
