import { describe, it, expect, vi, afterEach } from 'vitest';
import fc from 'fast-check';
import { quadroContagem, iniciarContagem, temNumero, suavizar } from '@/lib/contador';
import { fmtNum, fmtPct } from '@/lib/formatacao';
import { hapticoToque, hapticoErro } from '@/lib/haptico';
import { iniciarEfeitos, suportaVidro } from '@/lib/efeitos';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** Elemento mínimo (o projeto roda vitest em Node, sem jsdom). */
const novoEl = (texto = '') => ({ dataset: {} as Record<string, string | undefined>, textContent: texto }) as unknown as HTMLElement;

describe('quadroContagem', () => {
  it('parâmetro de partida: de=0,85 começa em 85% e p=1 continua idêntico', () => {
    expect(quadroContagem('R$ 100.000,00', 0, 0.85)).toBe('R$ 85.000,00');
    expect(quadroContagem('R$ 100.000,00', 1, 0.85)).toBe('R$ 100.000,00');
  });
  it('p=0 zera mantendo casas, agrupamento e texto ao redor', () => {
    expect(quadroContagem('R$ 106.618,55', 0)).toBe('R$ 0,00');
    expect(quadroContagem('12,6825% a.a.', 0)).toBe('0,0000% a.a.');
    expect(quadroContagem('12 parcelas', 0)).toBe('0 parcelas');
  });
  it('p=1 devolve o texto final idêntico', () => {
    for (const t of ['R$ 106.618,55', '-R$ 1.234,50', '+0,1234%', '1.000.000,00', '—', 'IPCA']) {
      expect(quadroContagem(t, 1)).toBe(t);
    }
  });
  it('quadro intermediário usa pt-BR (milhar com ponto, vírgula decimal) e é monótono', () => {
    const q = quadroContagem('R$ 106.618,55', 0.5);
    expect(q).toMatch(/^R\$ \d{1,3}(\.\d{3})*,\d{2}$/);
    const num = (s: string) => Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
    expect(num(q)).toBeGreaterThan(0);
    expect(num(q)).toBeLessThan(106618.55);
    expect(num(quadroContagem('R$ 106.618,55', 0.8))).toBeGreaterThan(num(q));
  });
  it('propriedade: nunca muda o prefixo/sufixo nem as casas; p=1 é idêntico', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 1e9, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (v, p) => {
      const final = `R$ ${fmtNum(v)} a.a.`;
      const q = quadroContagem(final, p);
      expect(q.startsWith('R$ ') && q.endsWith(' a.a.')).toBe(true);
      expect(q.replace(/^R\$ /, '').replace(/ a\.a\.$/, '')).toMatch(/^\d{1,3}(\.\d{3})*,\d{2}$/);
      expect(quadroContagem(final, 1)).toBe(final);
    }));
    expect(quadroContagem(fmtPct(12.5, 4), 1)).toBe(fmtPct(12.5, 4));
  });
  it('temNumero / suavizar', () => {
    expect(temNumero('—')).toBe(false);
    expect(temNumero('R$ 1,00')).toBe(true);
    expect(suavizar(0)).toBe(0); expect(suavizar(1)).toBe(1);
  });
});

describe('iniciarContagem', () => {
  function ambiente() {
    let t = 0; const fila: Array<(n: number) => void> = [];
    return {
      agora: () => t,
      raf: (cb: (n: number) => void) => { fila.push(cb); return fila.length; },
      cancelarRaf: () => undefined,
      avancar(ms: number) { t += ms; const cbs = fila.splice(0); cbs.forEach(cb => cb(t)); },
    };
  }
  it('anima e termina removendo os atributos (texto final intocado no DOM)', () => {
    const el = novoEl('R$ 100.000,00');
    const a = ambiente();
    iniciarContagem(el, 'R$ 100.000,00', { reduzir: false, duracao: 700, de: 0, ...a });
    expect(el.dataset.contando).toBe('');
    expect(el.dataset.frame).toBe('R$ 0,00');
    a.avancar(350);
    expect(el.dataset.frame).not.toBe('R$ 100.000,00');
    expect(el.textContent).toBe('R$ 100.000,00');
    a.avancar(400);
    expect(el.dataset.contando).toBeUndefined();
    expect(el.dataset.frame).toBeUndefined();
    expect(el.textContent).toBe('R$ 100.000,00');
  });
  it('por padrão parte de 85% do valor (assenta, não conta do zero) e escreve na camada aria-hidden', () => {
    const camada = { textContent: '' };
    const el = { dataset: {} as Record<string, string | undefined>, textContent: 'R$ 100.000,00', querySelector: () => camada } as unknown as HTMLElement;
    const a = ambiente();
    iniciarContagem(el, 'R$ 100.000,00', { reduzir: false, ...a });
    expect(el.dataset.frame).toBe('R$ 85.000,00');
    expect(camada.textContent).toBe('R$ 85.000,00');
    a.avancar(1000);
    expect(camada.textContent).toBe('');
    expect(el.textContent).toBe('R$ 100.000,00');
  });
  it('prefers-reduced-motion pula a animação (nenhum atributo)', () => {
    const el = novoEl(); const a = ambiente();
    iniciarContagem(el, 'R$ 1,00', { reduzir: true, ...a });
    expect(el.dataset.contando).toBeUndefined();
    vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: q.includes('reduce'), media: q }) });
    iniciarContagem(el, 'R$ 1,00', { ...a });
    expect(el.dataset.contando).toBeUndefined();
  });
  it('texto sem número não anima; cancelar deixa o estado final', () => {
    const el = novoEl(); const a = ambiente();
    iniciarContagem(el, '—', { reduzir: false, ...a });
    expect(el.dataset.contando).toBeUndefined();
    const cancela = iniciarContagem(el, 'R$ 5,00', { reduzir: false, ...a });
    expect(el.dataset.contando).toBe('');
    cancela();
    expect(el.dataset.contando).toBeUndefined();
  });
  it('rede de segurança: com rAF parado, o timeout encerra a contagem', () => {
    vi.useFakeTimers();
    const el = novoEl();
    iniciarContagem(el, 'R$ 5,00', { reduzir: false, duracao: 700, raf: () => 1, cancelarRaf: () => undefined, agora: () => 0 });
    expect(el.dataset.contando).toBe('');
    vi.advanceTimersByTime(1000);
    expect(el.dataset.contando).toBeUndefined();
  });
});

describe('haptico', () => {
  it('com API: toque 10 ms e padrão curto de erro', () => {
    const v = vi.fn(() => true); vi.stubGlobal('navigator', { vibrate: v });
    expect(hapticoToque()).toBe(true); expect(v).toHaveBeenLastCalledWith(25);
    hapticoErro(); expect(v).toHaveBeenLastCalledWith([30, 60, 30]);
  });
  it('sem API (iOS) ou com exceção: não lança', () => {
    vi.stubGlobal('navigator', {});
    expect(() => hapticoToque()).not.toThrow(); expect(hapticoToque()).toBe(false);
    vi.stubGlobal('navigator', { vibrate: () => { throw new Error('bloqueado'); } });
    expect(() => hapticoErro()).not.toThrow(); expect(hapticoErro()).toBe(false);
  });
});

describe('efeitos', () => {
  it('suportaVidro respeita CSS.supports; sem suporte marca html[data-sem-vidro]', () => {
    vi.stubGlobal('CSS', { supports: () => false });
    expect(suportaVidro()).toBe(false);
    const doc = { hidden: false, documentElement: { dataset: {} as Record<string, string> }, addEventListener: () => undefined } as unknown as Document;
    iniciarEfeitos(doc);
    expect('semVidro' in doc.documentElement.dataset).toBe(true);
    vi.stubGlobal('CSS', { supports: () => true });
    expect(suportaVidro()).toBe(true);
  });
});
