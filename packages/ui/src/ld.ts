export const PERSON = {
  '@type': 'Person',
  '@id': 'https://saeed.cool/#me',
  name: 'Saeed',
  alternateName: 'سعيد',
  url: 'https://saeed.cool/',
  image: 'https://saeed.cool/art/me.webp',
  sameAs: ['https://github.com/saeeedhany', 'https://x.com/saeeedhany'],
};

export const ME = { '@id': PERSON['@id'] };

export function graph(...items: object[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': items }).replace(/</g, '\\u003c');
}
