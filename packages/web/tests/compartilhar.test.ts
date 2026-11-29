import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  LIMITE_LINK, deBase64Url, entradasLegiveis, compactarSnapshot, hashDoCalculo, lerCalculoDoHash, linkDoCalculo, paraBase64Url,
  semQuery, textoCompartilhamento,
} from '../src/lib/compartilhar';
import { SNAPSHOT_PADRAO, type FormSnapshot } from '../src/lib/snapshot';

const base: FormSnapshot = {
  ...SNAPSHOT_PADRAO, amount: 100000, startDate: '2025-01-01', endDate: '2025-12-31', spreadMode: 'percentage', spreadValue: 110,
};

describe('base64url', () => {
  it('ida e volta com acentos e emoji', () => {
    fc.assert(fc.property(fc.string({ unit: 'binary' }), t => {
      const s = paraBase64Url(t);
      expect(s).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(deBase64Url(s)).toBe(t);
    }));
  });
});

describe('link no hash', () => {
  it('reproduz as entradas (ida e volta) e leva a versão', () => {
    const h = hashDoCalculo(base, '1.2.3');
    expect(h.startsWith('#/app/calculadora?')).toBe(true);
    const lido = lerCalculoDoHash(h)!;
    expect(lido.versao).toBe('1.2.3');
    expect(lido.snapshot).toEqual(compactarSnapshot(base));
  });
  it('tese de fluxo de caixa: preserva datas/valores e descarta linhas em branco', () => {
    const vp: FormSnapshot = {
      ...SNAPSHOT_PADRAO, thesis: 'VALOR_PRESENTE', startDate: '2026-01-01', discountRate: 10,
      dcfRows: [{ date: '2026-01-01', amount: '-1000' }, { date: '', amount: '' }, { date: '2027-01-01', amount: 1100 }],
    };
    const lido = lerCalculoDoHash(hashDoCalculo(vp))!;
    expect(lido.snapshot.dcfRows).toEqual([{ date: '2026-01-01', amount: '-1000' }, { date: '2027-01-01', amount: 1100 }]);
  });
  it('propriedade: qualquer combinação válida faz a ida e a volta', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 1e9 }), fc.double({ min: 0, max: 500, noNaN: true }), fc.constantFrom('CDI', 'IPCA', 'IGPM', 'SELIC_META') as fc.Arbitrary<FormSnapshot['indexType']>,
      fc.constantFrom('none', 'percentage', 'additive') as fc.Arbitrary<FormSnapshot['spreadMode']>,
      (amount, spreadValue, indexType, spreadMode) => {
        const s: FormSnapshot = { ...base, amount, spreadValue, indexType, spreadMode, basis: indexType === 'IPCA' || indexType === 'IGPM' ? 365 : 252 };
        expect(lerCalculoDoHash(hashDoCalculo(s))!.snapshot).toEqual(compactarSnapshot(s));
      }));
  });
  it('rejeita lixo, adulteração e dados fora do esquema (sem lançar)', () => {
    const q = (o: unknown) => `#/app/calculadora?d=${paraBase64Url(JSON.stringify(o))}`;
    expect(lerCalculoDoHash('#/app/calculadora')).toBeNull();
    expect(lerCalculoDoHash('#/app/calculadora?d=@@@')).toBeNull();
    expect(lerCalculoDoHash('#/app/calculadora?d=' + paraBase64Url('{não json'))).toBeNull();
    expect(lerCalculoDoHash(q({ ...base, indexType: 'DROP TABLE' }))).toBeNull();
    expect(lerCalculoDoHash(q({ ...base, amount: 'muito' }))).toBeNull();
    expect(lerCalculoDoHash(q({ ...base, basis: 999 }))).toBeNull();
    expect(lerCalculoDoHash(q({ ...base, dcfRows: new Array(2001).fill({ date: '', amount: '' }) }))).toBeNull();
    expect(lerCalculoDoHash(q({ ...base, amount: 0 }))).toBeNull(); // incompleto: não abre cálculo vazio
    expect(lerCalculoDoHash(q({ ...base, startDate: '<script>' }))).toBeNull();
  });
  it('ignora campos extras (não repassa nada além do esquema)', () => {
    const lido = lerCalculoDoHash(`#/x?d=${paraBase64Url(JSON.stringify({ ...base, email: 'a@b.c' }))}`)!;
    expect(lido.snapshot).not.toHaveProperty('email');
  });
  it('link de um cálculo típico cabe no limite', () => {
    expect(linkDoCalculo(base, 'https://app.exemplo/').length).toBeLessThan(LIMITE_LINK);
  });
  it('semQuery tira só a query', () => {
    expect(semQuery('#/app/calculadora?v=1&d=x')).toBe('#/app/calculadora');
    expect(semQuery('#/app/cambio')).toBe('#/app/cambio');
  });
  it('linkDoCalculo troca o hash da base', () => {
    expect(linkDoCalculo(base, 'https://app.exemplo/x#/app/cambio')).toMatch(/^https:\/\/app\.exemplo\/x#\/app\/calculadora\?/);
  });
});

describe('o que será compartilhado', () => {
  it('lista as entradas em pt-BR e não inclui nada além do cálculo', () => {
    const itens = entradasLegiveis(base);
    const txt = itens.map(i => `${i.rotulo}: ${i.valor}`).join('\n');
    expect(txt).toContain('Indexador: CDI');
    expect(txt).toContain('Período: 01/01/2025 → 31/12/2025');
    expect(txt).toMatch(/Montante: R\$\s100\.000,00/);
    expect(txt).toContain('Spread: 110,00% do índice');
  });
  it('texto traz entradas, resultado, versão e link', () => {
    const t = textoCompartilhamento(base, { rotulo: 'Valor corrigido', valor: 'R$ 114.836,69', detalhes: ['+14,8367%'], linha: '' }, 'https://x/#/app/calculadora?d=1', '9.9.9');
    expect(t).toContain('Valor corrigido: R$ 114.836,69');
    expect(t).toContain('Versão do app 9.9.9');
    expect(t.endsWith('https://x/#/app/calculadora?d=1')).toBe(true);
  });
});
