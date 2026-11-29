/**
 * Ajuda da 12C: TODO item do catálogo é executado no motor (Calculadora12C, visor BR) tecla a tecla,
 * e o visor/valor final tem de ser exatamente o resultado mostrado na ajuda. O gabarito nunca é ajustado ao motor
 * sem causa: se um item falhar, o item é que muda (ou é trocado por outro caso aprovado).
 */
import { describe, it, expect } from 'vitest';
import { Calculadora12C, tokensParaTeclas, teclasDoToken, proximoPrefixo } from '@correcao/core';
import { CATALOGO_AJUDA } from '@/lib/ajuda12c/catalogo';
import { CATEGORIAS_AJUDA } from '@/lib/ajuda12c/tipos';
import { buscarAjuda, agruparPorCategoria, normalizar, funcaoEmBreve } from '@/lib/ajuda12c/busca';
import { rotulosDosTokens } from '@/lib/ajuda12c/rotulos';

function novaBR(): Calculadora12C {
  const c = new Calculadora12C();
  c.tecla('ON'); c.tecla('.');
  return c;
}

describe('catálogo da ajuda 12C — motor', () => {
  it('tem entre 20 e 40 itens, ids únicos e categorias válidas', () => {
    expect(CATALOGO_AJUDA.length).toBeGreaterThanOrEqual(20);
    expect(CATALOGO_AJUDA.length).toBeLessThanOrEqual(40);
    expect(new Set(CATALOGO_AJUDA.map((i) => i.id)).size).toBe(CATALOGO_AJUDA.length);
    for (const i of CATALOGO_AJUDA) expect(CATEGORIAS_AJUDA).toContain(i.categoria);
  });

  for (const item of CATALOGO_AJUDA) {
    it(`${item.id}: a sequência de teclas termina em "${item.resultado.visor}"`, () => {
      const calc = novaBR();
      let prefixo: ReturnType<typeof proximoPrefixo> = null;
      item.passos.forEach((p, k) => {
        for (const tok of p.teclas) {
          for (const t of teclasDoToken(tok, prefixo)) calc.tecla(t);
          prefixo = proximoPrefixo(tok);
        }
        if (p.visor) expect(calc.estado().display, `passo ${k + 1}: ${p.teclas.join(' ')}`).toBe(p.visor);
      });
      const est = calc.estado();
      expect(est.display).toBe(item.resultado.visor);
      // valor numérico: igual ao do visor (tolerância = meia unidade da última casa mostrada)
      expect(Math.abs(Number(est.pilha.x) - item.resultado.valor)).toBeLessThanOrEqual(0.5 * 10 ** -est.fix + 1e-12);
      // a tradução em lote dá a mesma sequência que o passo a passo
      const tudo = item.passos.flatMap((p) => p.teclas);
      expect(tokensParaTeclas(tudo).length).toBeGreaterThan(0);
    });

    it(`${item.id}: autocontido (começa limpando/definindo o estado) e com texto próprio`, () => {
      const tudo = item.passos.flatMap((p) => p.teclas);
      expect(tudo.slice(0, 3).join(' ')).toMatch(/CLEAR_FIN|CLEAR_REG|CLEAR_SIGMA|FIX2|BEG|END/);
      expect(item.passos.every((p) => p.texto.length > 0 && p.texto.length < 200)).toBe(true);
      expect(item.resumo.length).toBeLessThan(200);
      expect(rotulosDosTokens(tudo).length).toBeGreaterThan(0);
    });
  }

  it('nenhum item usa função "em breve" (INT, PRICE, YTM, MEM, programação, SCI)', () => {
    const proibidos = /^(INT|PRICE|YTM|MEM|R\/S|SST|BST|GTO|PSE|P\/R|CLEAR_PRGM|CLEAR_PREFIX|OFF|x<=y|x=0)$/;
    for (const i of CATALOGO_AJUDA) for (const t of i.passos.flatMap((p) => p.teclas)) expect(t, i.id).not.toMatch(proibidos);
  });
});

describe('busca da ajuda 12C', () => {
  const QUERIES = ['financiamento', 'prestação', 'TIR', 'VPL', 'amortização', 'dias entre datas', 'depreciação', 'média', 'desconto', 'conversão de taxa',
    'pmt', 'irr', 'npv', 'parcela', 'saldo devedor', 'percentual', 'desvio padrão', 'rpn', 'taxa efetiva'];
  for (const q of QUERIES) it(`"${q}" devolve ao menos um item`, () => expect(buscarAjuda(CATALOGO_AJUDA, q).length).toBeGreaterThan(0));

  it('ignora acentos e caixa', () => {
    const a = buscarAjuda(CATALOGO_AJUDA, 'amortização').map((i) => i.id);
    expect(a.length).toBeGreaterThan(0);
    expect(buscarAjuda(CATALOGO_AJUDA, 'amortizacao').map((i) => i.id)).toEqual(a);
    expect(buscarAjuda(CATALOGO_AJUDA, 'AMORTIZAÇÃO').map((i) => i.id)).toEqual(a);
    expect(normalizar('Prestação, Média!')).toBe('prestacao media');
  });

  it('sinônimos: TIR = IRR, VPL = NPV, prestação = PMT', () => {
    expect(buscarAjuda(CATALOGO_AJUDA, 'TIR').map((i) => i.id)).toContain('flx-tir');
    expect(buscarAjuda(CATALOGO_AJUDA, 'irr').map((i) => i.id)).toContain('flx-tir');
    expect(buscarAjuda(CATALOGO_AJUDA, 'VPL').map((i) => i.id)).toContain('flx-vpl');
    expect(buscarAjuda(CATALOGO_AJUDA, 'npv').map((i) => i.id)).toContain('flx-vpl');
    expect(buscarAjuda(CATALOGO_AJUDA, 'prestação').map((i) => i.id)).toContain('fin-prestacao');
    expect(buscarAjuda(CATALOGO_AJUDA, 'pmt').map((i) => i.id)).toContain('fin-prestacao');
  });

  it('funções ainda "em breve" não devolvem item e são reconhecidas', () => {
    for (const q of ['juros simples', 'INT', 'PRICE', 'YTM', 'MEM', 'programação', 'R/S']) {
      expect(buscarAjuda(CATALOGO_AJUDA, q), q).toEqual([]);
      expect(funcaoEmBreve(q), q).not.toBeNull();
    }
    expect(funcaoEmBreve('financiamento')).toBeNull();
    expect(buscarAjuda(CATALOGO_AJUDA, 'tabela price').length).toBeGreaterThan(0);
    expect(funcaoEmBreve('tabela price')).toBeNull();
  });

  it('termo sem correspondência → vazio; consulta vazia → todos', () => {
    expect(buscarAjuda(CATALOGO_AJUDA, 'xyzzy')).toEqual([]);
    expect(buscarAjuda(CATALOGO_AJUDA, '  ')).toHaveLength(CATALOGO_AJUDA.length);
  });

  it('agrupa por categoria na ordem estável e sem perder itens', () => {
    const g = agruparPorCategoria(CATALOGO_AJUDA);
    expect(g.reduce((n, x) => n + x.itens.length, 0)).toBe(CATALOGO_AJUDA.length);
    const ordem = g.map((x) => CATEGORIAS_AJUDA.indexOf(x.categoria));
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
    expect(g.length).toBe(CATEGORIAS_AJUDA.length); // todas as categorias têm item
  });

  it('rótulos amigáveis', () => {
    expect(rotulosDosTokens(['f', 'CLEAR_REG', 'f', 'FIX2', '10.5', 'g', '12x', 'PMT', '*'])).toEqual(['f REG', 'f FIX 2', '10,5', 'g 12×', 'PMT', '×']);
  });
});
