/**
 * Auditoria 12C · Estágio 2: cada caso de casos-manual.json vira um `it` (id + página).
 *  - pendente → it.skip("pendente: <função> (p. N)")
 *  - falha que continua aberta → it.fails (registrada em falhas-conhecidas.ts; Estágio 3: restam 2 casos + 2 classes de formato, ver triagem.md)
 * Os valores esperados NUNCA são alterados para passar.
 */
import { describe, it, expect } from 'vitest';
import { Calculadora12C } from '../../../src';
import { CASOS, executarTodos, type DifFormato } from './runner';
import { CLASSES_FORMATO, FALHAS_CONHECIDAS } from './falhas-conhecidas';

const RES = executarTodos();

function titulo(r: (typeof RES)[number]): string {
  const c = r.caso;
  return `${c.id} · ${c.funcao} · p. ${c.pagina_pdf} (PDF)${c.pagina_impressa !== c.pagina_pdf ? ` / ${c.pagina_impressa} (impr.)` : ''}${r.errata ? ' [errata]' : ''} — ${c.descricao.slice(0, 90)}`;
}
function conferir(r: (typeof RES)[number]): void {
  expect(r.erroRunner, 'erro do runner').toBeUndefined();
  expect(r.conferidos, 'nenhum esperado conferido').toBeGreaterThan(0);
  expect(r.falhas.map((f) => `idx ${f.tokenIdx}: esperado "${f.esperado}" obtido "${f.obtido}"`)).toEqual([]);
}

describe('casos do manual (visor após cada token)', () => {
  it('o JSON tem os 229 casos (227 do Estágio 1 + 2 do Estágio 3) e todos os ids são únicos', () => {
    expect(CASOS).toHaveLength(229);
    expect(new Set(CASOS.map((c) => c.id)).size).toBe(229);
  });
  for (const r of RES) {
    if (r.pendente) it.skip(`${titulo(r)} — ${r.pendente}`, () => {});
    else if (FALHAS_CONHECIDAS[r.caso.id]) it.fails(`${titulo(r)} — FALHA CONFIRMADA ${FALHAS_CONHECIDAS[r.caso.id].grupo}`, () => conferir(r));
    else it(titulo(r), () => conferir(r));
  }
  it('toda falha conhecida ainda corresponde a um caso executado (sem entradas órfãs)', () => {
    const ids = new Set(RES.filter((r) => !r.pendente).map((r) => r.caso.id));
    expect(Object.keys(FALHAS_CONHECIDAS).filter((k) => !ids.has(k))).toEqual([]);
  });
});

// Estágio 3 — it.fails que PERMANECEM, com motivo: são só apresentação do LCD (o valor confere). Corrigir exige mudar o texto
// que o Visor7seg e os testes/E2E das etapas 12–15 consomem (vírgula final em inteiros; "," no lugar de "-" nas datas) e
// ficou fora de escopo para não mexer no visor/layout (pendência em triagem.md).
describe('formato do visor (valor confere; só a apresentação difere do manual)', () => {
  const todos: DifFormato[] = RES.flatMap((r) => r.formato.map((f) => ({ ...f, esperado: `${r.caso.id}: ${f.esperado}` })));
  for (const [classe, info] of Object.entries(CLASSES_FORMATO)) {
    const lista = todos.filter((f) => f.classe === classe);
    if (classe === 'separador-data') continue; // coberto abaixo com calculadora limpa (nos casos do manual a cascata G1 vem antes)
    it.fails(`[formato] ${info.titulo} — ${lista.length} ocorrência(s)`, () => {
      expect(lista.map((f) => `${f.esperado} ≠ "${f.obtido}"`)).toEqual([]);
    });
  }
});

describe('formato de data (p. 30–31)', () => {
  it.fails(`[formato] ${CLASSES_FORMATO['separador-data'].titulo}`, () => {
    const c = new Calculadora12C();
    c.tecla('ON'); c.tecla('.');
    for (const t of ['g', '4', '1', '4', '.', '0', '5', '2', '0', '0', '4', 'ENTER', '1', '2', '0', 'g', 'CHS']) c.tecla(t);
    expect(c.estado().display).toBe('11,09,2004 6');
  });
});
