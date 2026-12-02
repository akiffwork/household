// Family pictures: flat, faceless portraits drawn as vectors (viewBox 0 0 100 100), one per member.
// Each is built from the same parts so they sit together: background, shoulders, neck, face, hair or headscarf.
const SKIN = {light: ['#f1c3a3', '#dfa585'], tan: ['#e2a982', '#c98a66'], brown: ['#b97a55', '#9c6142']};
const HAIR = '#2b211d';

const face = (s, rx = 14.5, ry = 17.5, cy = 44) => `<ellipse cx="50" cy="${cy}" rx="${rx}" ry="${ry}" fill="${s[0]}"/>`;
const ears = s => `<ellipse cx="35.6" cy="46" rx="2.6" ry="4" fill="${s[1]}"/><ellipse cx="64.4" cy="46" rx="2.6" ry="4" fill="${s[1]}"/>`;
const neck = s => `<path d="M43 56h14v13c0 3-14 3-14 0z" fill="${s[1]}"/>`;
const body = (c, y = 70) => `<path d="M12 100C13 ${y + 9} 28 ${y} 50 ${y}S87 ${y + 9} 88 100z" fill="${c}"/>`;
const collar = (c, line) => `<path d="M41 68l9 9 9-9" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>${line ? `<path d="M50 77v23" stroke="${c}" stroke-width="1.4"/><circle cx="50" cy="84" r="1" fill="${c}"/><circle cx="50" cy="92" r="1" fill="${c}"/>` : ''}`;
const crew = c => `<path d="M42 69c3 4 13 4 16 0" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
const shortHair = (c = HAIR) => `<path d="M35 46c-3-17 5-27 15-27 11 0 19 6 16 27-2-9-5-13-9-14-6 2-13 2-19 0-2 2-3 6-3 14z" fill="${c}"/>`;
const beard = (c = HAIR) => `<path d="M35.5 45c0 13 6 21 14.5 21s14.5-8 14.5-21c-1 5-3 8-5 9-3-2-6-3-9.5-3s-6.5 1-9.5 3c-2-1-4-4-5-9z" fill="${c}"/>`;
const boyHair = (c = HAIR) => `<path d="M35 45c-3-15 4-25 15-25 9 0 17 5 16 14 0 3-1 7-1 11-2-7-4-10-7-11-3 3-9 4-14 2l-4-3c-3 2-4 6-5 12z" fill="${c}"/><path d="M58 20c3-1 6 0 7 2-2 0-4 0-7-2z" fill="${c}"/>`;
const curls = (c = HAIR) => { let o = ''; const pts = [[36,40],[35,33],[38,27],[43,22],[50,20],[57,22],[62,27],[65,33],[64,40],[40,31],[47,26],[54,26],[60,31],[44,30],[56,30]]; pts.forEach(([x, y]) => { o += `<circle cx="${x}" cy="${y}" r="5.2" fill="${c}"/>`; }); return o; };
const capHair = (c = HAIR) => `<path d="M35 47c-4-18 5-29 15-29s19 9 15 29c-1-9-6-15-15-16-8 0-14 6-15 16z" fill="${c}"/>`;
const sideTail = (c = HAIR) => `<path d="M60 42c9 4 12 12 9 20-2 6 1 11 5 14-7 1-12-4-12-10 0-6 3-11-2-24z" fill="${c}"/>`;
const backTail = (c = HAIR) => `<path d="M37 40c-8 8-10 22-6 34 2 6 6 10 10 11-4-6-5-12-3-19 1-6 2-14-1-26z" fill="${c}"/>`;
const hijab = (c, edge) => `<path d="M50 17c-19 0-25 15-24 32 1 13-4 21-9 30-3 6-4 13-4 21h74c0-8-1-15-4-21-5-9-10-17-9-30 1-17-5-32-24-32z" fill="${c}"/><path d="M50 26c-9 0-15 7-15 18 0 9 4 17 9 21h12c5-4 9-12 9-21 0-11-6-18-15-18z" fill="${edge}"/>`;
const swirl = c => `<g fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" opacity=".9"><path d="M30 72c4-6 10-5 11 0s-5 7-7 3"/><path d="M60 80c5-5 11-3 11 2s-6 5-7 1"/><path d="M28 50c3-3 7-2 7 1"/><path d="M69 47c-3-3-7-2-7 1"/><path d="M44 92c3-4 8-4 9 0"/><path d="M33 86c2 3 6 4 8 1"/></g>`;

let n = 0;
const pic = (bg, parts) => { const id = 'avc' + (n++); return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#${id})"><rect width="100" height="100" fill="${bg}"/>${parts}</g></svg>`; };

export const AVATARS = [
  ['dad', 'Bearded man, green shirt', pic('#e9ebe8', body('#a9c49b') + collar('#8eab80', true) + neck(SKIN.tan) + ears(SKIN.tan) + face(SKIN.tan) + shortHair() + beard())],
  ['mom', 'Patterned hijab', pic('#ead9c6', body('#a9c4e2') + hijab('#5d7393', '#4e6382') + face(SKIN.light, 12, 15.5, 45) + swirl('#d6b25c'))],
  ['woman', 'Side ponytail, red top', pic('#a96671', body('#8a3a46') + `<path d="M46 69l4 6 4-6" fill="none" stroke="#6f2934" stroke-width="2"/>` + neck(SKIN.light) + ears(SKIN.light) + face(SKIN.light) + capHair() + sideTail())],
  ['man', 'Bearded man, yellow polo', pic('#2f7a78', body('#f2e2a6') + collar('#d8c47f') + neck(SKIN.brown) + ears(SKIN.brown) + face(SKIN.brown) + shortHair() + beard())],
  ['boy', 'Boy, school shirt', pic('#a9d3df', body('#6f9fd8', 74) + collar('#5a88c0') + `<rect x="60" y="86" width="9" height="2.6" rx="1" fill="#fff"/>` + neck(SKIN.light) + ears(SKIN.light) + face(SKIN.light, 14, 16.5, 46) + boyHair())],
  ['girl', 'Girl, white telekung', pic('#cfdbe6', hijab('#fbfbfb', '#e8edf2') + `<path d="M50 70v30M38 80c-2 8-3 14-3 20M62 80c2 8 3 14 3 20" stroke="#d9dfe6" stroke-width="1.2" fill="none"/>` + face(SKIN.light, 12, 15.5, 45))],
  ['daughter', 'Girl, ponytail, pink tee', pic('#ecc6cf', body('#ee8ea3', 74) + crew('#d97890') + neck(SKIN.light) + backTail() + ears(SKIN.light) + face(SKIN.light, 14, 16.5, 46) + capHair())],
  ['son', 'Boy, curly hair, grey tee', pic('#a9d6dc', body('#8a8f99', 74) + crew('#757a84') + neck(SKIN.brown) + ears(SKIN.brown) + face(SKIN.brown, 14, 16.5, 46) + curls())],
];
export const AVMAP = Object.fromEntries(AVATARS.map(a => [a[0], a]));
