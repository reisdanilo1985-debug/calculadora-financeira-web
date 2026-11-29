import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { lerCampo, parseNumeroPtBr, formatarNumeroPtBr, type ConfigCampo } from '@/lib/numeroPtBr';
import { numeroPtBrSchema } from '@/lib/numeroSchema';

const taxa: ConfigCampo = { tipo: 'taxa' };
const din: ConfigCampo = { tipo: 'monetario' };
const int: ConfigCampo = { tipo: 'inteiro' };
const val = (e: string, c: ConfigCampo) => {
  const r = lerCampo(e, c);
  return r.tipo === 'ok' ? r.valor : r.tipo;
};

describe('lerCampo — formas aceitas', () => {
  it.each(['1,5', '1.5'])('taxa "%s" = 1,5', (t) => expect(val(t, taxa)).toBe(1.5));
  it('1.234,56 e 1234,56 e 1234.56 = 1234,56', () => {
    for (const t of ['1.234,56', '1234,56', '1234.56']) {
      expect(val(t, taxa)).toBe(1234.56);
      expect(val(t, din)).toBe(1234.56);
    }
  });
  it('12,682503 e 0,95 e .5', () => {
    expect(val('12,682503', taxa)).toBe(12.682503);
    expect(val('0,95', taxa)).toBe(0.95);
    expect(val('0.5', taxa)).toBe(0.5);
  });
  it('colar: R$, espaços, nbsp, %', () => {
    expect(val('R$ 1.234,56', din)).toBe(1234.56);
    expect(val('R$ 1.234,56', din)).toBe(1234.56);
    expect(val(' 12,5 % ', taxa)).toBe(12.5);
    // moeda do campo (item 4 da revisão): USD só em campo USD
    expect(val('USD 1.000.000,00', din)).toBe('erro');
    expect(val('USD 1.000.000,00', { ...din, moeda: 'USD' })).toBe(1000000);
    expect(val('R$ 10,00', { ...din, moeda: 'USD' })).toBe('erro');
    expect(val('R$ -1.234,56', { ...din, negativo: true })).toBe(-1234.56);
  });
  it('colagem malformada vira erro, nunca outro número (item 4)', () => {
    for (const t of ['1 2', '1%2', '1 000', '12 %%', 'R$ R$ 5', '1,5 2', '1.2 3', '-- 5', '- -5', '5 -']) {
      expect(val(t, { ...taxa, negativo: true })).toBe('erro');
      expect(val(t, { ...din, negativo: true })).toBe('erro');
    }
    expect(val('12%', din)).toBe('erro'); // % fora de taxa
    expect(val('R$ 5', taxa)).toBe('erro'); // moeda em taxa
  });
  it('ponto ambíguo traz aviso explicando a convenção', () => {
    const t = lerCampo('1.234', taxa);
    expect(t.tipo === 'ok' && t.valor).toBe(1.234);
    expect(t.tipo === 'ok' && t.aviso).toMatch(/decimal/);
    const m = lerCampo('1.234', din);
    expect(m.tipo === 'ok' && m.valor).toBe(1234);
    expect(m.tipo === 'ok' && m.aviso).toMatch(/milhar/);
    const n = lerCampo('1.234,5', din);
    expect(n.tipo === 'ok' && n.aviso).toBeUndefined();
  });
  it('vazio', () => {
    expect(val('', taxa)).toBe('vazio');
    expect(val('   ', din)).toBe('vazio');
  });
  it('inválidos', () => {
    for (const t of ['abc', '1,2,3', '1,234.56', '12..3', '--1', '1e3']) expect(val(t, taxa)).toBe('erro');
  });
});

describe('regra de ambiguidade "1.234"', () => {
  it('taxa = decimal (1,234)', () => expect(val('1.234', taxa)).toBe(1.234));
  it('monetário = milhar (1234)', () => expect(val('1.234', din)).toBe(1234));
  it('inteiro = milhar (1234)', () => expect(val('1.234', int)).toBe(1234));
  it('taxa com milhar explícito', () => {
    expect(val('1.234,00', taxa)).toBe(1234);
    expect(val('1.234.567', taxa)).toBe(1234567);
  });
  it('"10.000" monetário = 10000; "1.5" monetário = 1,5', () => {
    expect(val('10.000', din)).toBe(10000);
    expect(val('1.5', din)).toBe(1.5);
  });
});

describe('inteiros, sinais e limites', () => {
  it('inteiro rejeita decimal', () => {
    expect(val('1,5', int)).toBe('erro');
    expect(val('1.5', int)).toBe('erro');
    expect(val('360', int)).toBe(360);
  });
  it('negativos só onde aceitos', () => {
    expect(val('-1,5', taxa)).toBe('erro');
    expect(val('-1,5', { tipo: 'taxa', negativo: true })).toBe(-1.5);
    expect(val('−2,5', { tipo: 'taxa', negativo: true })).toBe(-2.5);
  });
  it('min/max inclusivos', () => {
    const c: ConfigCampo = { tipo: 'inteiro', min: 1, max: 600 };
    expect(val('1', c)).toBe(1);
    expect(val('600', c)).toBe(600);
    expect(val('0', c)).toBe('erro');
    expect(val('601', c)).toBe('erro');
    const e = lerCampo('601', c);
    expect(e.tipo === 'erro' && e.mensagem).toBe('O máximo é 600.');
  });
  it('zero é número válido (não vazio)', () => expect(val('0', taxa)).toBe(0));
});

describe('ida-e-volta formatar ↔ parsear (propriedade)', () => {
  it('parse(format(n)) = n para qualquer double finito', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e12, max: 1e12 }), (n) => {
        const t = formatarNumeroPtBr(n);
        const r = parseNumeroPtBr(t);
        expect(r.tipo).toBe('ok');
        if (r.tipo === 'ok') expect(Object.is(r.valor, n) || r.valor === n).toBe(true);
      }),
      { numRuns: 1000, seed: 7 },
    );
  });
  it('campo taxa: lerCampo(format(n)) = n, inclusive com ".ddd" ambíguo evitado pela vírgula', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true, min: 0, max: 1e6 }), (n) => {
        const r = lerCampo(formatarNumeroPtBr(n), { tipo: 'taxa' });
        expect(r.tipo === 'ok' && r.valor === n).toBe(true);
      }),
      { numRuns: 1000, seed: 11 },
    );
  });
  it('valor monetário com milhar e 2 casas: "1.234.567,89" ida e volta', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 99_999_999_999 }), (centavos) => {
        const n = centavos / 100;
        const t = n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const r = lerCampo(t, din);
        expect(r.tipo === 'ok' && Math.round(r.valor * 100) === centavos).toBe(true);
      }),
      { numRuns: 1000, seed: 13 },
    );
  });
});

describe('schema zod (integração com react-hook-form)', () => {
  const s = numeroPtBrSchema({ tipo: 'taxa', min: 0, max: 100 });
  it('texto → number', () => expect(s.parse('12,5')).toBe(12.5));
  it('number passa', () => expect(s.parse(3)).toBe(3));
  it('erro com mensagem em pt-BR', () => {
    const r = s.safeParse('101');
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe('O máximo é 100.');
  });
  it('vazio: obrigatório × opcional', () => {
    expect(s.safeParse('').success).toBe(false);
    expect(numeroPtBrSchema({ tipo: 'taxa' }, { opcional: true }).parse('')).toBeUndefined();
  });
});
