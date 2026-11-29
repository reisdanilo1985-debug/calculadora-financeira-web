import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  LIMITE_LINK, deBase64Url, entradasLegiveis, compactarSnapshot, hashDoCalculo, lerCalculoDoHash, linkDoCalculo, paraBase64Url,
  semQuery, textoCompartilhamento,
} from '../src/lib/compartilhar';
import { SNAPSHOT_PADRAO, projetarSnapshot, type FormSnapshot } from '../src/lib/snapshot';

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
    const lido = lerCalculoDoHash(`#/app/calculadora?s=1&t=${base.thesis}&d=${paraBase64Url(JSON.stringify({ ...base, email: 'a@b.c' }))}`)!;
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

describe('itens 8/9 da revisão: projeção mínima e validação do link', () => {
  const sujo: FormSnapshot = {
    ...base,
    // sobras de outras teses que não podem vazar
    dcfRows: [{ date: '2025-03-01', amount: '123456' }], discountRate: 9.9, remunerationRate: 7, numberOfPeriods: 99,
    interestRate: 4.5, gracePeriodEndDate: '2025-06-01', perpBase: 'segredo', prefixedRate: 13.3,
    amortRows: [{ date: '2025-06-01', amount: '-500', unit: 'R$' }, { date: '', amount: '', unit: 'R$' }],
  };
  const lerD = (h: string) => JSON.parse(deBase64Url(new URLSearchParams(h.slice(h.indexOf('?') + 1)).get('d')!));

  it('o link leva só os campos da tese usada (CORRECAO_SIMPLES, spread %)', () => {
    const d = lerD(hashDoCalculo(sujo, '1'));
    expect(d.dcfRows).toEqual(SNAPSHOT_PADRAO.dcfRows);
    expect(d.discountRate).toBeUndefined();
    expect(d.remunerationRate).toBeUndefined();
    expect(d.interestRate).toBe(0);
    expect(d.perpBase).toBe('');
    expect(d.prefixedRate).toBe(0); // indexador CDI: taxa pré-fixada não é usada
    expect(d.amortRows).toEqual([{ date: '2025-06-01', amount: '-500', unit: 'R$' }]);
    expect(d.amount).toBe(100000);
  });

  it('Fluxo Completo e Valor Presente: projeção por tese', () => {
    const ff = projetarSnapshot({ ...sujo, thesis: 'FLUXO_COMPLETO' });
    expect(ff.numberOfPeriods).toBe(99);
    expect(ff.remunerationRate).toBe(7);
    expect(ff.dcfRows).toEqual(SNAPSHOT_PADRAO.dcfRows);
    expect(ff.endDate).toBe('');
    const vp = projetarSnapshot({ ...sujo, thesis: 'VALOR_PRESENTE' });
    expect(vp.dcfRows).toHaveLength(1);
    expect(vp.amount).toBe(0);
    expect(vp.perpBase).toBe(''); // sem perpetuidade
  });

  it('a prévia lista os valores compartilhados (fluxos e lançamentos), não só contagens', () => {
    const txt = entradasLegiveis({ ...sujo, thesis: 'VALOR_PRESENTE' }).map(i => `${i.rotulo} ${i.valor}`).join('|');
    expect(txt).toContain('123456');
    expect(txt).not.toContain('segredo');
    const t2 = entradasLegiveis(sujo).map(i => `${i.rotulo} ${i.valor}`).join('|');
    expect(t2).toContain('-500');
    expect(t2).not.toContain('123456');
  });

  it('o link não herda a query nem o hash da página de origem', () => {
    const l = linkDoCalculo(base, 'https://app.exemplo/p?token=abc&utm=1#/app/cambio');
    expect(l).toMatch(/^https:\/\/app\.exemplo\/p#\/app\/calculadora\?/);
    expect(l).not.toContain('token');
  });

  it('recusa rota errada, versão de esquema desconhecida/ausente e tese que não bate', () => {
    const h = hashDoCalculo(base, '1');
    expect(lerCalculoDoHash(h)).not.toBeNull();
    expect(lerCalculoDoHash(h.replace('#/app/calculadora', '#/app/cambio'))).toBeNull();
    expect(lerCalculoDoHash(h.replace('s=1', 's=2'))).toBeNull();
    expect(lerCalculoDoHash(h.replace('s=1&', ''))).toBeNull();
    expect(lerCalculoDoHash(h.replace(`t=${base.thesis}`, 't=FLUXO_COMPLETO'))).toBeNull();
  });

  it('recusa datas inexistentes e limites de domínio (600 parcelas)', () => {
    const q = (o: object) => `#/app/calculadora?s=1&t=${(o as FormSnapshot).thesis}&d=${paraBase64Url(JSON.stringify(o))}`;
    expect(lerCalculoDoHash(q({ ...base, startDate: '2025-02-30' }))).toBeNull();
    expect(lerCalculoDoHash(q({ ...base, endDate: '0001-01-01' }))).toBeNull();
    const ff = { ...SNAPSHOT_PADRAO, thesis: 'FLUXO_COMPLETO', amount: 1000, startDate: '2025-01-01', remunerationRate: 10 } as FormSnapshot;
    expect(lerCalculoDoHash(q({ ...ff, numberOfPeriods: 600 }))).not.toBeNull();
    expect(lerCalculoDoHash(q({ ...ff, numberOfPeriods: 601 }))).toBeNull();
    expect(lerCalculoDoHash(q({ ...ff, numberOfPeriods: 12, ffGracePeriodMonths: 1200 }))).toBeNull();
    expect(lerCalculoDoHash(q({ ...base, amount: 1e30 }))).toBeNull();
  });
});

