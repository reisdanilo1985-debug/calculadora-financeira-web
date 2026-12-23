/** Relatório (PDF e Excel) de um cálculo da Tesouraria ou da aba Contábil. */
import type { CalcDef, TipoSaida } from '@/components/tesouraria/calcConfig';
import { fmtNum } from '@/lib/formatacao';
import { formatarNumeroPtBr } from '@/lib/numeroPtBr';
import { exibirSeData } from '@/lib/utils';
import type { Celula, ColunaTabela, Indicador, ParTexto, Relatorio, TabelaRelatorio, TipoValor } from './modelo';

const TIPO: Record<TipoSaida, TipoValor> = { moeda: 'moeda', pct: 'pct', fator: 'fator', numero: 'anos', inteiro: 'inteiro', data: 'data', texto: 'texto' };

/** Fração → pontos percentuais; dia civil 'AAAA-MM-DD' → data. */
const celula = (v: unknown, tipo: TipoSaida): Celula => {
  if (v == null) return null;
  if (tipo === 'pct' && typeof v === 'number') return v * 100;
  if (tipo === 'data') { const [a, m, d] = String(v).split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)); }
  return typeof v === 'number' ? v : String(v);
};

/** Entradas como a pessoa digitou, só as visíveis e preenchidas. */
export function entradasDoCalculo(calc: CalcDef, valores: Record<string, any>): ParTexto[] {
  return calc.fields
    .filter(f => (!f.showIf || f.showIf(valores)) && String(valores[f.key] ?? '').trim() !== '')
    .map(f => {
      const v = valores[f.key];
      const texto = f.kind === 'select' ? f.options?.find(o => o.value === String(v))?.label ?? String(v)
        : typeof v === 'number' ? (f.kind === 'money' ? fmtNum(v, 2) : formatarNumeroPtBr(Number(v.toFixed(6)))) : exibirSeData(String(v));
      return { rotulo: f.label, valor: texto };
    });
}

export function relatorioDeCalculo(calc: CalcDef, valores: Record<string, any>, body: any, result: any, geradoEm = new Date()): Relatorio {
  const saida = calc.saida!;
  const escalares: Indicador[] = [];
  const tabelas: TabelaRelatorio[] = [];
  const avisos: string[] = [];
  for (const [chave, [rotulo, tipo]] of Object.entries(saida)) {
    const v = result[chave];
    if (v == null || chave.includes('.')) continue;
    if (Array.isArray(v)) {
      if (!v.length) continue;
      const colunas: ColunaTabela[] = Object.keys(saida).filter(k => k.startsWith(`${chave}.`)).map(k => ({ chave: k.slice(chave.length + 1), rotulo: saida[k][0], tipo: TIPO[saida[k][1]] }));
      tabelas.push({
        id: tabelas.length === 0 ? 'memoria' : tabelas.length === 1 ? 'fluxos' : 'comparacao',
        aba: rotulo.replace(/[[\]*?:/\\]/g, ' ').slice(0, 31), titulo: rotulo, colunas,
        linhas: v.map((l: any) => Object.fromEntries(colunas.map(c => [c.chave, celula(l[c.chave], saida[`${chave}.${c.chave}`][1])]))),
        destaques: v.map(() => undefined),
      });
    } else if (tipo === 'texto' && (chave.startsWith('aviso'))) avisos.push(String(v));
    else escalares.push({ rotulo, valor: celula(v, tipo) as number | string, tipo: TIPO[tipo] });
  }
  const principal = saida[calc.principal!][0];
  const veredito = calc.decidir?.(body, result);
  return {
    tese: calc.nome,
    titulo: calc.titulo,
    periodo: '',
    moeda: 'BRL',
    heroi: { rotulo: principal, valor: result[calc.principal!] },
    kpis: escalares.filter(e => e.rotulo !== principal).slice(0, 4),
    resultados: escalares,
    resultadosNoPdf: true,
    parametros: entradasDoCalculo(calc, valores),
    memorial: [
      ...(veredito ? [{ rotulo: 'Leitura', valor: veredito.frase }, { rotulo: 'Limite do cálculo', valor: veredito.criterio }] : []),
      ...(calc.formula ? [{ rotulo: 'Fórmula', valor: calc.formula }] : []),
      ...(calc.fonte ? [{ rotulo: 'Fonte', valor: calc.fonte }] : []),
    ],
    avisos,
    tabelas,
    geradoEm,
  };
}
