import fs from 'node:fs';
import path from 'node:path';

const docConfigs = [
  { file: 'doc-11.svg', bg1: '#EFF6FF', bg2: '#DBEAFE', skin: '#D49A73', hair: '#1E293B', scrub: '#2563EB', gender: 'M', glasses: false, beard: true },
  { file: 'doc-12.svg', bg1: '#ECFDF5', bg2: '#D1FAE5', skin: '#E0AC84', hair: '#27272A', scrub: '#0D9488', gender: 'F', glasses: true, beard: false },
  { file: 'doc-13.svg', bg1: '#F3E8FF', bg2: '#E9D5FF', skin: '#C98A63', hair: '#334155', scrub: '#6D28D9', gender: 'M', glasses: true, beard: false },
  { file: 'doc-14.svg', bg1: '#FFF1E6', bg2: '#FED7AA', skin: '#DFAA80', hair: '#1F2937', scrub: '#0284C7', gender: 'F', glasses: false, beard: false },
  { file: 'doc-15.svg', bg1: '#EFF6FF', bg2: '#E0E7FF', skin: '#C5855E', hair: '#111827', scrub: '#1D4ED8', gender: 'M', glasses: false, beard: true },
  { file: 'doc-16.svg', bg1: '#ECFDF5', bg2: '#CCFBF1', skin: '#E2AF89', hair: '#1E293B', scrub: '#16A34A', gender: 'F', glasses: false, beard: false },
  { file: 'doc-17.svg', bg1: '#F3E8FF', bg2: '#EDE9FE', skin: '#CE916B', hair: '#0F172A', scrub: '#4F46E5', gender: 'M', glasses: true, beard: false },
  { file: 'doc-18.svg', bg1: '#FFF1E6', bg2: '#FFEDD5', skin: '#DC9F78', hair: '#374151', scrub: '#2563EB', gender: 'F', glasses: true, beard: false },
  { file: 'doc-19.svg', bg1: '#EFF6FF', bg2: '#DBEAFE', skin: '#CA8E67', hair: '#1E293B', scrub: '#0891B2', gender: 'M', glasses: false, beard: false },
  { file: 'doc-20.svg', bg1: '#ECFDF5', bg2: '#D1FAE5', skin: '#E1AC85', hair: '#292524', scrub: '#7C3AED', gender: 'F', glasses: false, beard: false },
];

const docDir = path.resolve(process.cwd(), 'public/assets/images/doctors');
fs.mkdirSync(docDir, { recursive: true });

for (const c of docConfigs) {
  const hairBack =
    c.gender === 'F'
      ? `<path d="M128 158 C126 98, 274 98, 272 158 L280 232 C265 245, 240 245, 232 232 L168 232 C160 245, 135 245, 120 232 Z" fill="${c.hair}"/>`
      : '';
  const hairTop =
    c.gender === 'F'
      ? `<path d="M132 148 C132 95, 268 95, 268 148 C252 126, 212 120, 200 132 C188 120, 148 126, 132 148 Z" fill="${c.hair}"/>`
      : `<path d="M136 145 C136 92, 264 92, 264 145 C255 122, 224 114, 200 118 C176 114, 145 122, 136 145 Z" fill="${c.hair}"/>`;
  const glasses = c.glasses
    ? `<g stroke="#1E293B" stroke-width="3.2" fill="none" opacity="0.88">
         <rect x="155" y="152" width="36" height="24" rx="8"/>
         <rect x="209" y="152" width="36" height="24" rx="8"/>
         <line x1="191" y1="162" x2="209" y2="162"/>
       </g>`
    : '';
  const beard = c.beard
    ? `<path d="M150 184 C152 218, 178 230, 200 230 C222 230, 248 218, 250 184 C244 198, 226 208, 200 208 C174 208, 156 198, 150 184 Z" fill="${c.hair}" opacity="0.28"/>`
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 440" width="400" height="440">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c.bg1}"/>
      <stop offset="100%" stop-color="${c.bg2}"/>
    </linearGradient>
    <linearGradient id="coat" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#F1F5F9"/>
    </linearGradient>
  </defs>
  <rect width="400" height="440" fill="url(#bg)"/>
  <circle cx="200" cy="195" r="145" fill="#FFFFFF" opacity="0.45"/>
  <circle cx="200" cy="195" r="110" fill="#FFFFFF" opacity="0.45"/>
  ${hairBack}
  <!-- Scrubs & White Coat -->
  <path d="M84 440 C88 320, 134 282, 200 282 C266 282, 312 320, 316 440 Z" fill="url(#coat)" stroke="#E2E8F0" stroke-width="2"/>
  <path d="M162 282 L200 370 L238 282 Z" fill="${c.scrub}"/>
  <path d="M162 282 L144 344 L178 368 L200 340 Z" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5"/>
  <path d="M238 282 L256 344 L222 368 L200 340 Z" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5"/>
  <!-- Neck -->
  <rect x="178" y="228" width="44" height="58" rx="18" fill="${c.skin}"/>
  <!-- Head -->
  <ellipse cx="200" cy="168" rx="56" ry="66" fill="${c.skin}"/>
  <!-- Ears -->
  <ellipse cx="142" cy="172" rx="9" ry="14" fill="${c.skin}"/>
  <ellipse cx="258" cy="172" rx="9" ry="14" fill="${c.skin}"/>
  ${hairTop}
  ${beard}
  <!-- Eyes & Smile -->
  <circle cx="174" cy="164" r="5" fill="#0F172A"/>
  <circle cx="226" cy="164" r="5" fill="#0F172A"/>
  <path d="M162 150 Q174 144 185 150" stroke="#1E293B" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M215 150 Q226 144 238 150" stroke="#1E293B" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M182 195 Q200 209 218 195" stroke="#7C2D12" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  ${glasses}
  <!-- Stethoscope -->
  <path d="M158 278 C148 332, 160 368, 198 372 C236 376, 254 334, 242 278" stroke="#2E2A4A" stroke-width="7" fill="none" stroke-linecap="round"/>
  <circle cx="198" cy="390" r="14" fill="#2E2A4A" stroke="#CBD5E1" stroke-width="4"/>
  <circle cx="198" cy="390" r="5" fill="#16A34A"/>
</svg>`;
  fs.writeFileSync(path.join(docDir, c.file), svg);
}

const hospConfigs = [
  { file: 'hosp-01.svg', bg1: '#EFF6FF', bg2: '#DBEAFE', accent: '#2563EB', roof: '#2E2A4A' },
  { file: 'hosp-02.svg', bg1: '#ECFDF5', bg2: '#D1FAE5', accent: '#16A34A', roof: '#0F172A' },
  { file: 'hosp-03.svg', bg1: '#F3E8FF', bg2: '#EDE9FE', accent: '#7C3AED', roof: '#2E2A4A' },
  { file: 'hosp-04.svg', bg1: '#FFF1E6', bg2: '#FFEDD5', accent: '#EA580C', roof: '#1E293B' },
  { file: 'hosp-05.svg', bg1: '#EFF6FF', bg2: '#E0F2FE', accent: '#0284C7', roof: '#2E2A4A' },
  { file: 'hosp-06.svg', bg1: '#F0FDFA', bg2: '#CCFBF1', accent: '#0D9488', roof: '#0F172A' },
];

const hospDir = path.resolve(process.cwd(), 'public/assets/images/hospitals');
fs.mkdirSync(hospDir, { recursive: true });

for (const h of hospConfigs) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${h.bg1}"/>
      <stop offset="100%" stop-color="${h.bg2}"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#sky)"/>
  <circle cx="520" cy="85" r="46" fill="#FFFFFF" opacity="0.65"/>
  <rect x="0" y="295" width="640" height="65" fill="#E2E8F0" opacity="0.55"/>
  <!-- Side wings -->
  <rect x="85" y="145" width="120" height="155" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
  <rect x="435" y="145" width="120" height="155" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
  <!-- Main Tower -->
  <rect x="190" y="88" width="260" height="212" rx="18" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2.5"/>
  <rect x="215" y="64" width="210" height="34" rx="12" fill="${h.roof}"/>
  <!-- Medical Cross -->
  <rect x="308" y="106" width="24" height="58" rx="6" fill="${h.accent}"/>
  <rect x="291" y="123" width="58" height="24" rx="6" fill="${h.accent}"/>
  <!-- Windows -->
  <g fill="${h.bg2}" stroke="#CBD5E1" stroke-width="1.5">
    <rect x="220" y="182" width="44" height="32" rx="6"/>
    <rect x="298" y="182" width="44" height="32" rx="6"/>
    <rect x="376" y="182" width="44" height="32" rx="6"/>
    <rect x="108" y="172" width="32" height="28" rx="6"/>
    <rect x="152" y="172" width="32" height="28" rx="6"/>
    <rect x="108" y="214" width="32" height="28" rx="6"/>
    <rect x="152" y="214" width="32" height="28" rx="6"/>
    <rect x="456" y="172" width="32" height="28" rx="6"/>
    <rect x="500" y="172" width="32" height="28" rx="6"/>
    <rect x="456" y="214" width="32" height="28" rx="6"/>
    <rect x="500" y="214" width="32" height="28" rx="6"/>
  </g>
  <!-- Entrance Canopy -->
  <rect x="262" y="238" width="116" height="62" rx="12" fill="${h.bg1}" stroke="${h.accent}" stroke-width="2"/>
  <rect x="294" y="252" width="52" height="48" rx="6" fill="${h.accent}" opacity="0.22"/>
  <!-- Trees -->
  <circle cx="56" cy="268" r="24" fill="#16A34A" opacity="0.35"/>
  <circle cx="584" cy="268" r="24" fill="#16A34A" opacity="0.35"/>
</svg>`;
  fs.writeFileSync(path.join(hospDir, h.file), svg);
}
console.log('Generated SVG doctor portraits (11-20) and hospital graphics (01-06)');
