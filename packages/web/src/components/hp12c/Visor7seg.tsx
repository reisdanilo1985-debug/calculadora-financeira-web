import * as React from 'react';

/** Mapa de segmentos A–G desenhado do zero (não é fonte de terceiros). */
const SEG: Record<string, string> = {
  '0': 'ABCDEF',
  '1': 'BC',
  '2': 'ABGED',
  '3': 'ABGCD',
  '4': 'FGBC',
  '5': 'AFGCD',
  '6': 'AFGCDE',
  '7': 'ABC',
  '8': 'ABCDEFG',
  '9': 'ABFGCD',
  '-': 'G',
  E: 'AFGED',
  e: 'AFGED',
  r: 'EG',
  o: 'GCDE',
  ' ': '',
};

const W = 16;
const H = 24;
const T = 3.4; // segmentos grossos, estilo LCD clássico
const G = 0.4;

function horiz(x: number, y: number, w: number): string {
  const t = T / 2;
  return `${x + G},${y} ${x + t + G},${y - t} ${x + w - t - G},${y - t} ${x + w - G},${y} ${x + w - t - G},${y + t} ${x + t + G},${y + t}`;
}
function vert(x: number, y0: number, y1: number): string {
  const t = T / 2;
  return `${x},${y0 + G} ${x + t},${y0 + t + G} ${x + t},${y1 - t - G} ${x},${y1 - G} ${x - t},${y1 - t - G} ${x - t},${y0 + t + G}`;
}

const PATHS: Record<string, string> = {
  A: horiz(1.8, 2.4, W - 3.6),
  B: vert(W - 2.4, 2.4, H / 2),
  C: vert(W - 2.4, H / 2, H - 2.4),
  D: horiz(1.8, H - 2.4, W - 3.6),
  E: vert(2.4, H / 2, H - 2.4),
  F: vert(2.4, 2.4, H / 2),
  G: horiz(1.8, H / 2, W - 3.6),
};

function Digito({ ch }: { ch: string }) {
  const segs = SEG[ch] ?? '';
  if (ch === '-') {
    // barra curta, mais estreita que um dígito (evita um vão enorme antes do 1)
    return (
      <svg viewBox="0 0 10 24" className="hp-seg-menos" aria-hidden="true">
        <polygon points={horiz(0.6, H / 2, 8.8)} className="hp-seg-on" />
      </svg>
    );
  }
  // O "1" só acende B e C (haste direita). Recorta a célula para não abrir um vão
  // enorme entre o dígito anterior e o 1 (ex.: 61 em -1,028.61).
  const vw = ch === '1' ? 8 : W;
  const vx = ch === '1' ? W - 8 : 0;
  return (
    <svg viewBox={`${vx} 0 ${vw} ${H}`} className={ch === '1' ? 'hp-seg-um' : 'hp-seg-dig'} aria-hidden="true">
      {Object.entries(PATHS).map(([k, d]) => (
        segs.includes(k) ? <polygon key={k} points={d} className="hp-seg-on" /> : null
      ))}
    </svg>
  );
}

/** Ponto decimal (bolinha) ou vírgula de milhar (bolinha + cauda), segmento separado. */
function Ponto({ virgula }: { virgula: boolean }) {
  return (
    <svg viewBox="0 0 3.6 24" className="hp-seg-pt" aria-hidden="true">
      <circle cx="1.2" cy="21.2" r="1.25" className="hp-seg-on" />
      {virgula && <rect x="1.5" y="21.5" width="1.15" height="2.5" rx="0.3" className="hp-seg-on" />}
    </svg>
  );
}

/** Visor de 7 segmentos (inclinado ~9°), alinhado à esquerda. O texto acessível fica no sr-only do pai. */
export function Visor7seg({ texto }: { texto: string }) {
  const pecas: React.ReactNode[] = [];
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === ',' || c === '.') {
      pecas.push(<Ponto key={`p${i}`} virgula={c === ','} />);
      continue;
    }
    if (c === ' ') {
      pecas.push(<span key={`s${i}`} className="hp-seg-esp" aria-hidden="true" />);
      continue;
    }
    const ch = SEG[c] !== undefined ? c : SEG[c.toUpperCase()] !== undefined ? c.toUpperCase() : ' ';
    if (ch === ' ') {
      pecas.push(<span key={`s${i}`} className="hp-seg-esp" aria-hidden="true" />);
      continue;
    }
    pecas.push(<Digito key={`d${i}`} ch={ch} />);
  }
  return <div className="hp-segs" aria-hidden="true">{pecas}</div>;
}
