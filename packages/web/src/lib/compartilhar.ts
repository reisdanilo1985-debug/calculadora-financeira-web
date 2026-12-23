/**
 * Compartilhar resultado: link com as entradas no hash (`#/app/calculadora?v=…&d=…`), texto-resumo,
 * e a lista legível do que será compartilhado (consentimento). Nada pessoal entra: só entradas do cálculo,
 * o resumo do resultado e a versão do app. O hash não é enviado ao servidor em requisições HTTP.
 */
import { semValor } from '@/lib/sinalValor';
import { lerSnapshot, snapshotCompleto, projetarSnapshot, type FormSnapshot } from '@/lib/snapshot';
import { fmtBRL, fmtNum, fmtTaxa } from '@/lib/formatacao';
import { INDEX_LABELS, BASIS_LABELS, exibirSeData } from '@/lib/utils';
import { nomeTese, type ResumoResultado } from '@/lib/resumo';

/** Acima disto o link fica grande demais para mensageiros/URL: compartilha só o texto. */
export const LIMITE_LINK = 2000;

export const versaoApp = (): string => (typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev');

/* ───── base64url de texto UTF-8 ───── */
export function paraBase64Url(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function deBase64Url(b64: string): string {
  const pad = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(pad + '='.repeat((4 - (pad.length % 4)) % 4));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

const linhaVazia = (l: { date: string; amount: string | number }) => !l.date && (l.amount === 0 || semValor(l.amount));

/** Versão do ESQUEMA do link (muda quando o formato das entradas muda; links de outra versão são recusados). */
export const VERSAO_ESQUEMA_LINK = 1;
/** Rota aceita no fragmento. */
export const ROTA_LINK = '#/app/calculadora';

/** Entradas que vão no link: projeção mínima da tese (nada de outras teses nem linhas em branco). */
export const compactarSnapshot = projetarSnapshot;

/** Parte do hash: `#/app/calculadora?s=1&v=1.0.0&t=CDI…&d=…`. */
export function hashDoCalculo(s: FormSnapshot, versao = versaoApp()): string {
  const c = projetarSnapshot(s);
  const q = new URLSearchParams({ s: String(VERSAO_ESQUEMA_LINK), v: versao, t: c.thesis, d: paraBase64Url(JSON.stringify(c)) });
  return `${ROTA_LINK}?${q.toString()}`;
}

/** Link = origem + caminho da página + fragmento. A query e o hash da página de origem NÃO são herdados. */
export function linkDoCalculo(s: FormSnapshot, base: string, versao = versaoApp()): string {
  let origemCaminho: string;
  try { const u = new URL(base); origemCaminho = u.origin + u.pathname; } catch { origemCaminho = base.replace(/[?#].*$/, ''); }
  return origemCaminho + hashDoCalculo(s, versao);
}

export interface CalculoDoLink { snapshot: FormSnapshot; versao: string }

/**
 * Lê `?…` do hash. Exige a rota certa, versão de esquema reconhecida, tese coerente com o conteúdo e
 * entradas dentro dos limites do domínio. Dado malformado, adulterado ou incompleto → null (a tela abre normal).
 */
export function lerCalculoDoHash(hash: string): CalculoDoLink | null {
  const i = hash.indexOf('?');
  if (i < 0 || hash.slice(0, i) !== ROTA_LINK) return null;
  const q = new URLSearchParams(hash.slice(i + 1));
  if (q.get('s') !== String(VERSAO_ESQUEMA_LINK)) return null;
  const d = q.get('d');
  if (!d || d.length > 12000) return null;
  try {
    const snapshot = lerSnapshot(JSON.parse(deBase64Url(d)));
    if (!snapshot || !snapshotCompleto(snapshot)) return null;
    if (q.get('t') !== snapshot.thesis) return null;
    return { snapshot, versao: (q.get('v') ?? '').slice(0, 20) };
  } catch {
    return null;
  }
}

/** Hash sem a query (para o roteador: `#/app/calculadora?x` → `#/app/calculadora`). */
export const semQuery = (hash: string): string => hash.replace(/\?.*$/, '');

/* ───── o que será compartilhado (consentimento) ───── */

export interface ItemCompartilhado { rotulo: string; valor: string }

const PERIODO_PT: Record<string, string> = { MONTHLY: 'mensais', QUARTERLY: 'trimestrais', SEMIANNUAL: 'semestrais', ANNUAL: 'anuais' };
const sn = (b: boolean) => (b ? 'sim' : 'não');
const data = (iso: string) => (iso ? exibirSeData(iso) : '—');
const taxa = (v: number | undefined, modo: 'aa' | 'am') => (v === undefined ? '—' : `${fmtTaxa(v)} ${modo === 'aa' ? 'a.a.' : 'a.m.'}`);

/** Entradas relevantes para a tese, em pt-BR, exatamente o que vai no link. */
export function entradasLegiveis(bruto: FormSnapshot, maxLinhas = Infinity): ItemCompartilhado[] {
  const s = projetarSnapshot(bruto);
  const listar = (rot: string, linhas: { date: string; amount: string | number; unit?: string }[]): ItemCompartilhado[] => {
    const out = linhas.slice(0, maxLinhas).map((l, k) => ({ rotulo: `${rot} ${k + 1}`, valor: `${data(l.date)} · ${l.unit === '%' ? `${l.amount}%` : l.amount === '' ? '—' : String(l.amount)}` }));
    if (linhas.length > maxLinhas) out.push({ rotulo: '…', valor: `e mais ${linhas.length - maxLinhas} (no link)` });
    return out;
  };
  const it: ItemCompartilhado[] = [{ rotulo: 'Tese', valor: nomeTese(s.thesis) }];
  const moeda = (v: number) => (s.indexType === 'SOFR' ? `USD ${fmtNum(v)}` : fmtBRL(v));
  if (s.thesis === 'VALOR_PRESENTE') {
    it.push({ rotulo: 'Data de referência', valor: data(s.referenceDate || s.startDate) });
    it.push({ rotulo: 'Taxa de desconto', valor: taxa(s.discountRate, s.discountRateMode) });
    it.push({ rotulo: 'Base', valor: BASIS_LABELS[s.basis] ?? String(s.basis) });
    it.push(...listar('Fluxo', s.dcfRows));
    if (s.hasPerpetuity) it.push({ rotulo: 'Perpetuidade', valor: `crescimento ${taxa(s.perpGrowth, s.perpGrowthMode)}` });
    return it;
  }
  if (s.thesis === 'FLUXO_COMPLETO') {
    it.push({ rotulo: 'Principal', valor: fmtBRL(s.amount) });
    it.push({ rotulo: 'Início', valor: data(s.startDate) });
    it.push({ rotulo: 'Remuneração', valor: taxa(s.remunerationRate, s.remunerationRateMode) });
    it.push({ rotulo: 'Sistema', valor: s.amortizationSystem });
    it.push({ rotulo: 'Parcelas', valor: `${s.numberOfPeriods} (${PERIODO_PT[s.installmentPeriodicity] ?? s.installmentPeriodicity})` });
    if (s.hasGracePeriod) it.push({ rotulo: 'Carência', valor: `${s.ffGracePeriodMonths} período(s), tipo ${s.ffGracePeriodType}` });
    return it;
  }
  it.push({ rotulo: 'Indexador', valor: `${INDEX_LABELS[s.indexType] ?? s.indexType} · ${BASIS_LABELS[s.basis] ?? s.basis}` });
  it.push({ rotulo: 'Período', valor: `${data(s.startDate)} → ${data(s.endDate)}` });
  it.push({ rotulo: 'Montante', valor: moeda(s.amount) });
  if (s.indexType === 'PREFIXADA') it.push({ rotulo: 'Taxa pré-fixada', valor: taxa(s.prefixedRate, s.prefixedRateMode) });
  if (s.spreadMode !== 'none') it.push({ rotulo: 'Spread', valor: s.spreadMode === 'percentage' ? `${fmtTaxa(s.spreadValue)} do índice` : `+ ${fmtTaxa(s.spreadValue)} a.a.` });
  if (s.thesis === 'CORRECAO_COM_CARENCIA') it.push({ rotulo: 'Carência', valor: `tipo ${s.gracePeriodType} até ${data(s.gracePeriodEndDate)}` });
  if (s.thesis === 'CORRECAO_COM_JUROS') it.push({ rotulo: 'Juros', valor: `${taxa(s.interestRate, s.interestRateMode)} · ${s.interestType === 'SIMPLES' ? `simples sobre o valor ${s.simpleInterestBase === 'CORRIGIDO' ? 'corrigido' : 'original'}` : 'composta'}` });
  it.push(...listar('Lançamento', s.amortRows));
  s.premises.slice(0, maxLinhas).forEach((p, k) => it.push({ rotulo: `Premissa ${k + 1}`, valor: `${data(p.startDate)} → ${data(p.endDate)} · ${fmtTaxa(p.rate)}` }));
  return it;
}

/** Texto do compartilhamento (Web Share e "copiar resumo"). */
export function textoCompartilhamento(s: FormSnapshot, r: ResumoResultado, link: string | null, versao = versaoApp()): string {
  const linhas = [
    `Correção Financeira — ${nomeTese(s.thesis)}`,
    ...entradasLegiveis(s, 12).slice(1).map(i => `${i.rotulo}: ${i.valor}`),
    `${r.rotulo}: ${r.valor}`,
    ...r.detalhes,
    `Versão do app ${versao}`,
  ];
  if (link) linhas.push(link);
  return linhas.join('\n');
}
