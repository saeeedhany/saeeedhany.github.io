export const GITHUB_USER = 'saeeedhany';
export const BLOG_ORIGIN = 'https://blog.saeed.cool';
export const BOOKS_ORIGIN = 'https://books.saeed.cool';
export const INTRO = 'I build to understand.';
export const TIME_ZONE = 'Africa/Cairo';
export const NOW = 'pock, a translator for Linux desktops, and annotatOS, an operating system written to be read';

export type Gate = { title: string; ar: string; en: string; password: string; discord?: string };

export const SUBDOMAINS: readonly { name: string; href: string; line: string; gate?: Gate }[] = [
  { name: 'mnemo', href: 'https://mnemo.saeed.cool', line: 'a 3D atlas of the human nervous system' },
  { name: 'pock', href: 'https://pock.saeed.cool', line: 'translate anything on your screen' },
  { name: 'dye', href: 'https://dye.saeed.cool', line: 'dark mode for the light parts of the web' },
  { name: 'ase', href: 'https://ase.saeed.cool', line: 'a minimal, fast text editor' },
  { name: 'dots', href: 'https://dots.saeed.cool', line: 'my Arch Linux desktop, one command to install' },
  { name: 'seorg', href: 'https://seorg.saeed.cool', line: 'learn SEO step by step, 24 lessons' },
  { name: 'seopub', href: 'https://seopub.saeed.cool', line: 'publish SEO articles to Salla and Zid' },
  {
    name: 'atlal',
    href: 'https://atlal.saeed.cool',
    line: 'a memory of the old Arabic web',
    gate: {
      title: 'أطلال',
      ar: 'أولاً حلَلت أهلا ونزَلت سهلاً، ثانيا، أطلال مشروع شخصي شوية، ولكن لازال أي حد يقدر يدخل عليه ويتصفحة، والسبب ورى كونه Private إنه لسة قيد الإنشاء.. عموماً كل اللي عليك تنسخ الرقم السري ده، واستمتع.',
      en: "First, welcome, make yourself at home. Second, atlal is a somewhat personal project, but anyone can still come in and look around. It is private only because it is still being built. Anyway, all you need is to copy this password, and enjoy.",
      password: 'atlal-6b8d16-ruins',
      discord: 'https://discord.gg/uEmWUKrMrQ',
    },
  },
];
export type Made = { k: string; name: string; tag: string; line: string; href: string; art?: { src: string; look: 'photo' | 'small' | 'glow'; credit: string } };

export const MADE: readonly { title: string; items: readonly Made[] }[] = [
  {
    title: 'made for friends',
    items: [
      { k: 'youssuf', name: 'Youssuf', tag: 'for youssuf', line: 'his diaries, pictures and songs, kept by the sea', href: 'https://usifreyad.github.io', art: { src: '/art/made/youssuf.webp', look: 'small', credit: 'Youssuf Reyad, usifreyad.github.io' } },
      { k: 'faisal', name: 'Faisal', tag: 'for faisal', line: 'his people, and the way he sees the night', href: 'https://faisalwashere.github.io', art: { src: '/art/made/faisal.webp', look: 'photo', credit: 'Faisal, faisalwashere.github.io' } },
      { k: 'mori', name: 'mori', tag: 'for mori', line: 'one climb, hunting the bugs scanners miss', href: 'https://m0r1h4x.github.io', art: { src: '/art/made/mori.webp', look: 'glow', credit: 'mori, m0r1h4x.github.io' } },
      { k: 'khizanah', name: 'Al Khizanah', tag: 'for a group', line: 'people gathered to make software', href: 'https://alkhizanah.github.io' },
    ],
  },
  {
    title: 'made for shops',
    items: [
      { k: 'xnote', name: 'X Note', tag: 'perfume', line: 'every note listed, delivered across Egypt', href: 'https://xnote-perfume.tech', art: { src: '/art/made/xnote.webp', look: 'glow', credit: 'X Note, xnote-perfume.tech' } },
    ],
  },
];

export const EMAIL ='alsaeedalbasi0ny@gmail.com';
export const X_URL = 'https://x.com/saeeedhany';

export type Stage = { when: string; now?: boolean; title: string; at: string; atLang?: 'ar'; more?: readonly { name: string; href?: string }[] };
export const STAGES: readonly Stage[] = [
  { when: 'since 2025', now: true, title: 'SEO specialist', at: 'مؤسسة الخط المحترف، السعودية', atLang: 'ar', more: [{ name: 'decora-homestore.com', href: 'https://decora-homestore.com' }, { name: 'beytna.store', href: 'https://beytna.store' }] },
  { when: '2025', title: 'B.Sc. in computer science', at: 'Faculty of Specific Education, Mansoura University' },
  { when: '2020 to 2024', title: 'freelance web developer', at: 'sites for people and shops, and still, on the side' },
];

export type Skill = { name: string; icon?: string };
export const SKILLS: readonly { area: string; items: readonly Skill[] }[] = [
  { area: 'systems', items: [{ name: 'C', icon: 'c' }, { name: 'C++', icon: 'cpp' }, { name: 'Linux', icon: 'linux' }, { name: 'x86', icon: 'x86' }, { name: 'Shell', icon: 'shell' }, { name: 'Lua', icon: 'lua' }, { name: 'Python', icon: 'python' }] },
  { area: 'web', items: [{ name: 'HTML', icon: 'html' }, { name: 'CSS', icon: 'css' }, { name: 'JavaScript', icon: 'js' }, { name: 'TypeScript', icon: 'ts' }, { name: 'React', icon: 'react' }, { name: 'Node.js', icon: 'node' }, { name: 'Astro', icon: 'astro' }] },
  { area: 'seo', items: [{ name: 'technical' }, { name: 'keywords' }, { name: 'content' }, { name: 'Search Console', icon: 'gsc' }, { name: 'Analytics', icon: 'ga' }] },
];
