/**
 * Demo portraits: small illustrated headshots drawn as SVG and embedded as data URIs, so a recording never depends on
 * an external image. To use real photos instead, drop `<key>.jpg` (or .webp / .png) into public/demo-avatars/
 * (keys: alon, noa, omer, maya, itay, dana, nadav, shira, yuval, tamar, ron, michal, uri, gal, hila, amir, inbar, tal).
 */
type HairStyle = 'short' | 'buzz' | 'long' | 'wavy' | 'curly' | 'bun';
interface Look {
  skin: string;
  shade: string;
  hair: string;
  style: HairStyle;
  shirt: string;
  bg: [string, string];
  glasses?: boolean;
  beard?: boolean;
}

const SKIN = {
  fair: ['#F6D3B4', '#E8B995'],
  light: ['#EDBF98', '#DAA37A'],
  olive: ['#D9A67B', '#C48B61'],
  tan: ['#BF875E', '#A86F48'],
  deep: ['#8E5B3C', '#764729'],
} as const;
const sk = (k: keyof typeof SKIN) => ({ skin: SKIN[k][0], shade: SKIN[k][1] });

const LOOKS: Record<string, Look> = {
  alon: { ...sk('olive'), hair: '#3A2A20', style: 'short', shirt: '#1E3A5F', bg: ['#BFDBFE', '#7DB1F0'], beard: true },
  noa: { ...sk('light'), hair: '#4B3123', style: 'wavy', shirt: '#2F8F6B', bg: ['#C9F0E0', '#7FD1B5'] },
  omer: { ...sk('olive'), hair: '#241A15', style: 'curly', shirt: '#4B5563', bg: ['#E2E8F0', '#AAB6C8'], glasses: true },
  maya: { ...sk('tan'), hair: '#17110E', style: 'long', shirt: '#D9A21B', bg: ['#FDE7C2', '#F3C27A'] },
  itay: { ...sk('fair'), hair: '#5A3B27', style: 'short', shirt: '#7B2D3B', bg: ['#E7D8F5', '#B9A0DD'], glasses: true },
  dana: { ...sk('olive'), hair: '#1B1411', style: 'bun', shirt: '#C2587A', bg: ['#FBD5E2', '#EE9DB8'] },
  nadav: { ...sk('fair'), hair: '#8A6A3F', style: 'short', shirt: '#334155', bg: ['#D8E4F2', '#9FB7D6'], glasses: true, beard: true },
  shira: { ...sk('fair'), hair: '#7A3E22', style: 'long', shirt: '#6D4BC4', bg: ['#E6DDFB', '#B6A4EE'] },
  yuval: { ...sk('light'), hair: '#3B3A3C', style: 'buzz', shirt: '#26303B', bg: ['#D9DEE5', '#9AA6B4'], beard: true },
  tamar: { ...sk('fair'), hair: '#A24A22', style: 'curly', shirt: '#1F8A8A', bg: ['#CDEFEF', '#85CFCF'] },
  ron: { ...sk('olive'), hair: '#4A3426', style: 'buzz', shirt: '#E07B2B', bg: ['#FFE0C7', '#F5B07F'] },
  michal: { ...sk('fair'), hair: '#C9A15B', style: 'wavy', shirt: '#4A90C2', bg: ['#DDF0FB', '#97CBEB'] },
  uri: { ...sk('tan'), hair: '#1A1411', style: 'short', shirt: '#5C6B2E', bg: ['#E8EFD0', '#B7C97A'], glasses: true },
  gal: { ...sk('fair'), hair: '#B5522A', style: 'short', shirt: '#E5674F', bg: ['#FFE0D8', '#F2A595'] },
  hila: { ...sk('olive'), hair: '#1F1612', style: 'long', shirt: '#233B63', bg: ['#D2DEF5', '#93ADDD'] },
  amir: { ...sk('deep'), hair: '#15100E', style: 'curly', shirt: '#2E7D4F', bg: ['#D2EEDB', '#86C99F'], beard: true },
  inbar: { ...sk('olive'), hair: '#5B3B2A', style: 'bun', shirt: '#8E6BC9', bg: ['#EADFFA', '#BDA5EA'] },
  tal: { ...sk('light'), hair: '#4A3A2E', style: 'short', shirt: '#6B7280', bg: ['#E6E9EE', '#B3BBC8'] },
};

const hairBack = (s: HairStyle, c: string) => {
  if (s === 'long') return `<path d="M42 72 C36 38 58 26 80 26 C102 26 124 38 118 72 L124 122 C124 132 110 134 102 128 L58 128 C50 134 36 132 36 122 Z" fill="${c}"/>`;
  if (s === 'wavy') return `<path d="M43 72 C38 38 58 27 80 27 C102 27 122 38 117 72 C124 90 122 112 112 124 C104 130 98 122 94 126 C88 132 72 132 66 126 C62 122 56 130 48 124 C38 112 36 90 43 72 Z" fill="${c}"/>`;
  if (s === 'bun') return `<circle cx="80" cy="25" r="14" fill="${c}"/>`;
  return '';
};
const hairFront = (s: HairStyle, c: string) => {
  switch (s) {
    case 'buzz':
      return `<path d="M47 68 C46 44 63 36 80 36 C97 36 114 44 113 68 C105 55 95 52 80 52 C65 52 55 55 47 68 Z" fill="${c}" opacity=".92"/>`;
    case 'curly':
      return [[50, 54], [64, 42], [80, 38], [96, 42], [110, 54], [45, 70], [115, 70], [58, 50], [102, 50]]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="${c}"/>`)
        .join('');
    case 'long':
    case 'wavy':
      return `<path d="M46 70 C46 44 63 36 82 36 C99 36 114 46 114 70 C104 55 94 50 80 52 C64 52 53 58 46 70 Z" fill="${c}"/>`;
    case 'bun':
      return `<path d="M47 68 C46 44 63 35 80 35 C97 35 114 44 113 68 C104 55 94 50 80 52 C66 52 55 56 47 68 Z" fill="${c}"/>`;
    default:
      return `<path d="M46 72 C42 40 62 29 82 29 C102 29 119 41 114 72 C110 58 100 49 82 49 C62 49 52 58 46 72 Z" fill="${c}"/>`;
  }
};

/** A portrait as a data URI. Unknown keys get a neutral one. */
export function portrait(key: string): string {
  const L = LOOKS[key] ?? LOOKS.tal;
  const g = `g${key}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
<defs>
<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${L.bg[0]}"/><stop offset="1" stop-color="${L.bg[1]}"/></linearGradient>
<radialGradient id="${g}s" cx=".42" cy=".34" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<clipPath id="${g}c"><circle cx="80" cy="80" r="80"/></clipPath>
</defs>
<g clip-path="url(#${g}c)">
<rect width="160" height="160" fill="url(#${g})"/>
${hairBack(L.style, L.hair)}
<path d="M14 162 C16 128 50 114 80 114 C110 114 144 128 146 162 Z" fill="${L.shirt}"/>
<path d="M64 116 L80 138 L96 116 Z" fill="${L.shade}"/>
<rect x="68" y="94" width="24" height="28" rx="11" fill="${L.shade}"/>
<circle cx="47" cy="80" r="7" fill="${L.skin}"/><circle cx="113" cy="80" r="7" fill="${L.skin}"/>
<ellipse cx="80" cy="77" rx="33" ry="38" fill="${L.skin}"/>
<ellipse cx="80" cy="77" rx="33" ry="38" fill="url(#${g}s)"/>
${L.beard ? `<path d="M47 84 C47 114 64 124 80 124 C96 124 113 114 113 84 C109 101 97 109 80 109 C63 109 51 101 47 84 Z" fill="${L.hair}" opacity=".88"/>` : ''}
${hairFront(L.style, L.hair)}
<path d="M62 70 Q68 66 74 69" stroke="${L.hair}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<path d="M86 69 Q92 66 98 70" stroke="${L.hair}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<ellipse cx="68" cy="79" rx="3.3" ry="3.7" fill="#241A15"/><ellipse cx="92" cy="79" rx="3.3" ry="3.7" fill="#241A15"/>
<circle cx="69.1" cy="77.6" r="1.1" fill="#fff"/><circle cx="93.1" cy="77.6" r="1.1" fill="#fff"/>
<path d="M80 82 Q76.5 91 81 92.5" stroke="${L.shade}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
<path d="M70 99 Q80 107.5 90 99" stroke="#B4524B" stroke-width="2.8" fill="none" stroke-linecap="round"/>
<ellipse cx="60" cy="92" rx="6.5" ry="4" fill="#FF7A6E" opacity=".16"/><ellipse cx="100" cy="92" rx="6.5" ry="4" fill="#FF7A6E" opacity=".16"/>
${L.glasses ? `<g fill="none" stroke="#1F2937" stroke-width="2.2"><rect x="55" y="70" width="21" height="17" rx="7"/><rect x="84" y="70" width="21" height="17" rx="7"/><path d="M76 77 H84"/></g>` : ''}
</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Real photos win when present in public/demo-avatars (a missing file would otherwise "succeed" as the SPA's index.html). */
export async function photoOverrides(keys: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    keys.map(async (k) => {
      for (const ext of ['jpg', 'webp', 'png']) {
        try {
          const res = await fetch(`/demo-avatars/${k}.${ext}`, { method: 'HEAD' });
          if (res.ok && (res.headers.get('content-type') ?? '').startsWith('image/')) {
            out[k] = `/demo-avatars/${k}.${ext}`;
            return;
          }
        } catch {
          /* no such file */
        }
      }
    }),
  );
  return out;
}

export const AVATAR_KEYS = Object.keys(LOOKS);
