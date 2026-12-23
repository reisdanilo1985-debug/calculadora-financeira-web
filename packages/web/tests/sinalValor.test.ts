/**
 * Botão de sinal: o valor guardado é o mesmo texto que existiria se o menos fosse digitado,
 * e digitar, colar ou importar um negativo não troca o sinal duas vezes.
 */
import { describe, it, expect } from 'vitest';
import { digitarComSinal, juntarSinal, semValor, separarSinal } from '@/lib/sinalValor';
import { MODELO_AMORTIZACOES, MODELO_VALOR_PRESENTE, fluxosValidos, lerLinhaFluxo } from '@/lib/planilhaFluxos';
import { CALCULADORES, erroCampo, pct } from '@/components/tesouraria/calcConfig';
import { CALCULADORES_CREDITO } from '@/components/tesouraria/calcContabil';
import { projetarSnapshot, SNAPSHOT_PADRAO } from '@/lib/snapshot';

const vp = (amount: string | number) => fluxosValidos([{ date: '2026-01-01', amount }], MODELO_VALOR_PRESENTE)[0]?.valor;

describe('sinal do valor', () => {
  it('escolher "saída" dá o mesmo valor que digitar o menos', () => {
    const peloBotao = juntarSinal(true, '100.000,50');
    expect(peloBotao).toBe('-100.000,50');
    expect(vp(peloBotao)).toBe(vp('-100.000,50'));
    expect(vp(peloBotao)).toBe(-100000.5);
  });

  it('digitar depois de escolher "saída" mantém a saída, tecla a tecla', () => {
    let v: string = juntarSinal(true, '');
    for (const t of ['1', '10', '100', '1000']) v = digitarComSinal(v, t);
    expect(v).toBe('-1000');
  });

  it('colar ou digitar um valor já negativo marca "saída" e não inverte duas vezes', () => {
    for (const menos of ['-1.000', '−1.000', ' - 1.000']) {
      expect(vp(digitarComSinal('', menos))).toBe(-1000);
      expect(vp(digitarComSinal('-500', menos))).toBe(-1000);
      expect(vp(digitarComSinal('500', menos))).toBe(-1000);
    }
    expect(vp(digitarComSinal('-500', '+1.000'))).toBe(1000);
  });

  it('valor vindo da planilha (número) aparece com o botão certo', () => {
    expect(separarSinal(-100000)).toEqual({ negativo: true, texto: '100000' });
    expect(separarSinal(35000).negativo).toBe(false);
    expect(vp(juntarSinal(false, separarSinal(-100000).texto))).toBe(100000);
  });

  it('só o sinal, sem número, é campo vazio e nunca vira zero', () => {
    expect(semValor('-')).toBe(true);
    expect(semValor('0')).toBe(false);
    expect(lerLinhaFluxo({ date: '', amount: '-' }, MODELO_VALOR_PRESENTE)).toEqual({ tipo: 'vazia' });
    expect(lerLinhaFluxo({ date: '2026-01-01', amount: '-' }, MODELO_VALOR_PRESENTE)).toEqual({ tipo: 'erro', mensagem: 'Informe o valor do fluxo.' });
    const s = { ...SNAPSHOT_PADRAO, thesis: 'VALOR_PRESENTE' as const, dcfRows: [{ date: '', amount: '-' }] };
    expect(projetarSnapshot(s).dcfRows).toEqual([]);
  });

  it('amortização: sinal e unidade continuam independentes', () => {
    expect(fluxosValidos([{ date: '2026-03-15', amount: juntarSinal(true, '10'), unit: '%' }], MODELO_AMORTIZACOES))
      .toEqual([{ date: '2026-03-15', valor: -10, unit: '%' }]);
  });
});

describe('taxas negativas da Tesouraria', () => {
  const TODOS = [...new Set([...CALCULADORES, ...CALCULADORES_CREDITO])];
  const campo = (nome: string, key: string) => TODOS.find(c => c.nome === nome)!.fields.find(f => f.key === key)!;
  it('campos que aceitam negativo no uso normal têm o botão', () => {
    const com = TODOS.flatMap(c => c.fields.filter(f => f.negativo).map(f => `${c.nome}.${f.key}`));
    expect(com).toEqual(expect.arrayContaining(['titulo-vna.taxaReal', 'titulo-vna.taxaLft']));
    expect(com.length).toBeGreaterThanOrEqual(6);
  });
  it('taxa lida é a mesma do menos digitado; só o sinal conta como vazio', () => {
    expect(pct(juntarSinal(true, '0,05'))).toBeCloseTo(-0.0005, 12);
    expect(pct('-')).toBeUndefined();
    expect(erroCampo(campo('titulo-vna', 'taxaLft'), '-')).toBe('Preencha este campo.');
  });
});
