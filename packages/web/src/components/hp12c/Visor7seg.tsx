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

const W = 14;
const H = 24;
const T = 2.2; // espessura
const G = 0.6; // folga entre segmentos

function horiz(x: number, y: number, w: number): string {
  const t = T / 2;
  return `${x + G},${y} ${x + t + G},${y - t} ${x + w - t - G},${y - t} ${x + w - G},${y} ${x + w - t - G},${y + t} ${x + t + G},${y + t}`;
}
function vert(x: number, y0: number, y1: number): string {
  const t = T / 2;
  return `${x},${y0 + G} ${x + t},${y0 + t + G} ${x + t},${y1 - t - G} ${x},${y1 - G} ${x - t},${y1 - t - G} ${x - t},${y0 + t + G}`;
}

const PATHS: Record<string, string> = {
  A: horiz(1.5, 2.2, W - 3),
  B: vert(W - 2.2, 2.2, H / 2),
  C: vert(W - 2.2, H / 2, H - 2.2),
  D: horiz(1.5, H - 2.2, W - 3),
  E: vert(2.2, H / 2, H - 2.2),
  F: vert(2.2, 2.2, H / 2),
  G: horiz(1.5, H / 2, W - 3),
};

function Digito({ ch }: { ch: string }) {
  const segs = SEG[ch] ?? '';
  // Menos: só a barra do meio (sem "8" fantasma à esquerda). Espaço: dígito apagado (casas vazias do LCD).
  const mostrarApagados = ch !== '-';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="hp-seg-dig" aria-hidden="true">
      {Object.entries(PATHS).map(([k, d]) => (
        (segs.includes(k) || mostrarApagados) ? (
          <polygon key={k} points={d} className={segs.includes(k) ? 'hp-seg-on' : 'hp-seg-off'} />
        ) : null
      ))}
    </svg>
  );
}

function Ponto({ virgula }: { virgula: boolean }) {
  return (
    <svg viewBox="0 0 5 24" className="hp-seg-pt" aria-hidden="true">
      <circle cx="2.2" cy="21.2" r="1.35" className="hp-seg-on" />
      {virgula && <rect x="2.6" y="21.6" width="1.1" height="2.4" rx="0.3" className="hp-seg-on" />}
    </svg>
  );
}

/** Visor de 7 segmentos (inclinado), alinhado à esquerda. O texto acessível fica no sr-only do pai. */
export function Visor7seg({ texto }: { texto: string }) {
  const pecas: React.ReactNode[] = [];
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === ',' || c === '.') {
      pecas.push(<Ponto key={`p${i}`} virgula={c === ','} />);
      continue;
    }
    if (c === ' ') {
      pecas.push(<Digito key={`s${i}`} ch=" " />);
      continue;
    }
    const ch = SEG[c] !== undefined ? c : SEG[c.toUpperCase()] !== undefined ? c.toUpperCase() : ' ';
    pecas.push(<Digito key={`d${i}`} ch={ch} />);
  }
  // HP 12C: 10 casas de dígito; as vazias à direita ficam com segmentos apagados.
  const casas = [...texto].filter((c) => c !== ',' && c !== '.' && c !== ' ').length;
  for (let i = casas; i < 10; i++) pecas.push(<Digito key={`g${i}`} ch=" " />);
  return <div className="hp-segs" aria-hidden="true">{pecas}</div>;
}
