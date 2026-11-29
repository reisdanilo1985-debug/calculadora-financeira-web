/**
 * Runner da auditoria 12C: traduz os tokens de casos-manual.json em teclas do motor
 * (a MESMA API `tecla()` que o painel usa) e confere o visor depois de cada token indicado.
 * Divergência do motor NUNCA é corrigida aqui: o gabarito é o manual.
 */
import { Calculadora12C } from '../../../src';
import { readFileSync } from 'node:fs';
import { ERRATA, TECLA_F, TECLA_G, TECLA_PRIMARIA, aplicarErrata, motivoPendente, type Caso, type Esperado } from './casos-util';
export { ERRATA, aplicarErrata, motivoPendente, type Caso, type Esperado } from './casos-util';
import { fileURLToPath } from 'node:url';

/** Lido por fs (e não `import`) para funcionar igual no vitest e no loader ESM do Playwright. */
export const CASOS = JSON.parse(readFileSync(fileURLToPath(new URL('./casos-manual.json', import.meta.url)), 'utf8')) as Caso[];

/** Pressiona UM token; devolve true se executou. */
function pressionar(calc: Calculadora12C, tok: string, prefixo: 'f' | 'g' | null): void {
  if (/^-?\d*\.?\d+$/.test(tok)) {
    const neg = tok.startsWith('-');
    for (const ch of neg ? tok.slice(1) : tok) calc.tecla(ch);
    if (neg) calc.tecla('CHS');
    return;
  }
  if (tok === 'f' || tok === 'g') { calc.tecla(tok); return; }
  if (prefixo === 'f') {
    const m = /^FIX(\d)$/.exec(tok);
    calc.tecla(m ? m[1] : TECLA_F[tok] ?? tok);
  } else if (prefixo === 'g') calc.tecla(TECLA_G[tok] ?? tok); // 'SIGMA-' segue direto: é o código que o painel envia (codigoG)
  else calc.tecla(TECLA_PRIMARIA[tok] ?? tok);
}

export interface Falha { esperadoIdx: number; tokenIdx: number; esperado: string; obtido: string; nota?: string }
/** Diferença só de apresentação (o número/valor confere); testada em separado, por classe. */
export interface DifFormato extends Falha { classe: 'ponto-final-inteiro' | 'separador-data' }
export interface Resultado { caso: Caso; pendente: string | null; falhas: Falha[]; formato: DifFormato[]; conferidos: number; erroRunner?: string; errata?: string }



function aplicarSetup(calc: Calculadora12C, c: Caso): void {
  const s = c.setup;
  const e = calc.estado();
  if (s.fix !== null && e.fix !== s.fix) { calc.tecla('f'); calc.tecla(String(s.fix)); }
  if (s.modo === 'BEG' && e.modo !== 'BEG') { calc.tecla('g'); calc.tecla('7'); }
  if (s.modo === 'END' && e.modo !== 'END') { calc.tecla('g'); calc.tecla('8'); }
  if (s.data === 'DMY' && e.formatoData !== 'DMY') { calc.tecla('g'); calc.tecla('4'); }
  if (s.data === 'MDY' && e.formatoData !== 'MDY') { calc.tecla('g'); calc.tecla('5'); }
  if (s.flagC !== null && e.c !== s.flagC) { calc.tecla('STO'); calc.tecla('EEX'); }
  const r = s.registradores;
  if (r && ('X' in r || 'Y' in r)) {
    const dig = (v: string) => { for (const ch of v.startsWith('-') ? v.slice(1) : v) calc.tecla(ch); if (v.startsWith('-')) calc.tecla('CHS'); };
    if (r.LSTx && r.LSTx !== '0') { dig(r.LSTx); calc.tecla('1/x'); }
    for (const k of ['T', 'Z', 'Y']) { dig(r[k] ?? '0'); calc.tecla('ENTER'); }
    dig(r.X ?? '0');
    calc.tecla('x<>y'); calc.tecla('x<>y'); // encerra a digitação sem mexer na pilha
  }
}

function normalizar(esp: string, obt: string): { ok: boolean; classe?: DifFormato['classe'] } {
  if (obt === esp) return { ok: true };
  if (/^\d\d,\d\d,\d{4} \d$/.test(esp) && obt.replace(/-/g, ',') === esp) return { ok: true, classe: 'separador-data' };
  if (/^-?[\d.]+,$/.test(esp) && obt === esp.slice(0, -1)) return { ok: true, classe: 'ponto-final-inteiro' };
  return { ok: false };
}

/** Calculadora nova com visor no padrão BR do manual (ON + ponto, uma vez, em calc zerada). */
function novaBR(): Calculadora12C {
  const c = new Calculadora12C();
  c.tecla('ON'); c.tecla('.');
  return c;
}

/** Executa todos os casos em ordem; casos com `pre_requisito` continuam a calculadora do caso anterior. */
export function executarTodos(): Resultado[] {
  const out: Resultado[] = [];
  let calc = novaBR();
  let anteriorUsavel = false;
  for (const c0 of CASOS) {
    const er = ERRATA[c0.id];
    const c: Caso = aplicarErrata(c0);
    const pendente = motivoPendente(c);
    if (pendente) { out.push({ caso: c, pendente, falhas: [], formato: [], conferidos: 0 }); anteriorUsavel = false; continue; }
    if (!(c.setup.pre_requisito && anteriorUsavel)) calc = novaBR();
    const falhas: Falha[] = [];
    const formato: DifFormato[] = [];
    let conferidos = 0;
    let erroRunner: string | undefined;
    try {
      aplicarSetup(calc, c);
      const porIdx = new Map<number, Esperado[]>();
      c.esperados.forEach((e) => porIdx.set(e.apos_token_indice, [...(porIdx.get(e.apos_token_indice) ?? []), e]));
      let prefixo: 'f' | 'g' | null = null;
      c.teclas.forEach((tok, k) => {
        pressionar(calc, tok, prefixo);
        prefixo = tok === 'f' ? 'f' : tok === 'g' ? 'g' : null;
        for (const e of porIdx.get(k) ?? []) {
          conferidos++;
          const est = calc.estado();
          const base = { esperadoIdx: c.esperados.indexOf(e), tokenIdx: k, esperado: e.visor, obtido: est.display, nota: e.nota };
          if (c.id.startsWith('APA-')) {
            // diagrama da pilha: o manual mostra só o VALOR de X (sem formatação) → compara o valor interno
            if (e.valor === null || Math.abs(Number(est.pilha.x) - e.valor) > 1e-9 * Math.max(1, Math.abs(e.valor))) falhas.push({ ...base, obtido: est.pilha.x });
            continue;
          }
          const r = normalizar(e.visor, est.display);
          if (!r.ok) falhas.push(base);
          else if (r.classe) formato.push({ ...base, classe: r.classe });
        }
      });
    } catch (err) { erroRunner = String(err); }
    out.push({ caso: c, pendente: null, falhas, formato, conferidos, erroRunner, errata: er?.motivo });
    anteriorUsavel = true;
  }
  return out;
}
