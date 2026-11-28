import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

function hsl(h: number, s: number, l: number): [number, number, number] {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))) as [number, number, number];
}
const lum = (rgb: number[]) => {
  const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const razao = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const token = (css: string, nome: string) => {
  const m = new RegExp(`--${nome}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`).exec(css)!;
  return hsl(+m[1], +m[2], +m[3]);
};

describe('contraste do token de erro (≥ 4,5:1)', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../src/index.css'), 'utf8');
  const erro = token(css, 'erro');
  it('sobre o fundo do app', () => expect(razao(erro, token(css, 'background'))).toBeGreaterThanOrEqual(4.5));
  it('sobre a caixa de erro (vermelho 10% sobre o fundo)', () => {
    const bg = token(css, 'background'); const d = token(css, 'destructive');
    const caixa = bg.map((c, i) => c * 0.9 + d[i] * 0.1);
    expect(razao(erro, caixa)).toBeGreaterThanOrEqual(4.5);
  });
  it('o antigo --destructive como texto NÃO passa (motivo da troca)', () => {
    expect(razao(token(css, 'destructive'), token(css, 'background'))).toBeLessThan(4.5);
  });
});
