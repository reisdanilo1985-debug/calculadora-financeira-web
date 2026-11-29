// Verifica os pares de contraste dos tokens de src/index.css (:root). Sai com código 1 se algum falhar.
// Texto ≥ 4,5:1 (WCAG 1.4.3); bordas de controle e foco ≥ 3:1 (WCAG 1.4.11).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('../src/index.css', import.meta.url)), 'utf8');
const raiz = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
const tokens = {};
for (const m of raiz.matchAll(/--([a-z-]+):\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/g)) {
  tokens[m[1]] = [Number(m[2]), Number(m[3]) / 100, Number(m[4]) / 100];
}

function rgb([h, s, l]) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}
function lum(c) {
  const [r, g, b] = rgb(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const SUPERFICIES = ['background', 'card', 'popover', 'muted', 'secondary'];
const pares = [];
const texto = (fg, bgs) => bgs.forEach((bg) => pares.push([fg, bg, 4.5, 'texto']));
texto('foreground', SUPERFICIES);
texto('muted-foreground', SUPERFICIES);
texto('primary', SUPERFICIES);
texto('erro', SUPERFICIES);
texto('up', SUPERFICIES);
texto('ref', SUPERFICIES);
pares.push(['primary-foreground', 'primary', 4.5, 'texto']);
pares.push(['destructive-foreground', 'destructive', 4.5, 'texto']);
for (const bg of ['background', 'card', 'popover']) {
  pares.push(['input', bg, 3, 'borda de controle']);
  pares.push(['ring', bg, 3, 'foco']);
  pares.push(['primary', bg, 3, 'borda/ícone']);
}

let falhas = 0;
for (const [fg, bg, min, tipo] of pares) {
  if (!tokens[fg] || !tokens[bg]) { console.log(`?? token ausente: ${fg}/${bg}`); falhas++; continue; }
  const r = contraste(tokens[fg], tokens[bg]);
  const ok = r >= min;
  if (!ok) falhas++;
  console.log(`${ok ? 'ok ' : 'FALHA'} ${r.toFixed(2).padStart(5)}:1 (mín ${min}) ${tipo}: ${fg} sobre ${bg}`);
}
console.log(falhas ? `\n${falhas} par(es) abaixo do mínimo` : `\n${pares.length} pares ≥ mínimo`);
process.exit(falhas ? 1 : 0);
