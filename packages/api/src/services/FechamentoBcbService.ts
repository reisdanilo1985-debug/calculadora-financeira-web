/**
 * Cotação de fechamento do BCB para moedas fora da API Olinda e do SGS (ex.: CNY).
 *
 * O BCB publica o fechamento diário de ~150 moedas em CSV ("Cotações e boletins"):
 *  - por período: ptax.bcb.gov.br, uma consulta por moeda (o id da moeda vem do formulário da página);
 *  - por dia: www4.bcb.gov.br/Download/fechamento/AAAAMMDD.csv, com todas as moedas.
 *
 * Os dois têm 8 colunas separadas por ";", sem cabeçalho, vírgula decimal:
 *   data;código;tipo;símbolo;compra (R$);venda (R$);paridade compra;paridade venda
 *
 * A linha só vale se trouxer o símbolo pedido: trocar CNY (onshore, 795) por CNH (offshore, 796) seria erro silencioso.
 */
import axios from 'axios';
import { proxyConfig } from './marketdata/proxyAgent';
import logger from '../middleware/logger';

const URL_PERIODO = 'https://ptax.bcb.gov.br/ptax_internet/consultaBoletim.do';
const URL_DIARIO = 'https://www4.bcb.gov.br/Download/fechamento';
/** Acima disto o plano B (um arquivo por dia) faria consultas demais. */
const MAX_DIAS_PLANO_B = 62;
const DIA_MS = 864e5;

/** Moedas atendidas aqui: código do BCB (conferido em cada linha) e nome no formulário de boletins. */
const MOEDAS: Record<string, { codigo: number; nome: RegExp; fora?: RegExp }> = {
  CNY: { codigo: 795, nome: /RENMIMBI|RENMINBI|IUAN|YUAN/i, fora: /HONG|CNH|OFF/i },
};

export interface FechamentoBcb { /** AAAA-MM-DD */ dia: string; compra: number; venda: number }

export const atendePorFechamento = (moeda: string): boolean => moeda in MOEDAS;

const dois = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const br = (d: Date) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
const numero = (t: string) => Number(t.trim().replace(/\./g, '').replace(',', '.'));

/** Lê o CSV de fechamento e devolve só as linhas da moeda, em ordem de data. */
export function lerCsvFechamento(texto: string, moeda: string): FechamentoBcb[] {
  const { codigo } = MOEDAS[moeda];
  const pontos: FechamentoBcb[] = [];
  for (const linha of texto.split(/\r?\n/)) {
    const c = linha.split(';').map(x => x.trim());
    if (c.length < 6 || c[3] !== moeda || Number(c[1]) !== codigo) continue;
    // "22122026" (período) ou "22/12/2026" (diário)
    const m = /^(\d{2})\/?(\d{2})\/?(\d{4})$/.exec(c[0]);
    const compra = numero(c[4]), venda = numero(c[5]);
    if (!m || !(compra > 0) || !(venda > 0)) continue;
    pontos.push({ dia: `${m[3]}-${m[2]}-${m[1]}`, compra, venda });
  }
  return pontos.sort((a, b) => a.dia.localeCompare(b.dia));
}

/** Ids do formulário cujo nome é o da moeda (a conferência definitiva é pelo código na linha do CSV). */
export function idsDoFormulario(html: string, moeda: string): string[] {
  const { nome, fora } = MOEDAS[moeda];
  const select = /<select[^>]*name=["']?ChkMoeda["']?[^>]*>([\s\S]*?)<\/select>/i.exec(html)?.[1] ?? '';
  return [...select.matchAll(/<option[^>]*value=["']?(\d+)["']?[^>]*>([^<]*)/gi)]
    .filter(([, , texto]) => nome.test(texto) && !fora?.test(texto))
    .map(([, id]) => id);
}

const obter = async (url: string, params?: Record<string, string>): Promise<string> => {
  const { data } = await axios.get(url, { params, timeout: 15000, responseType: 'text', transformResponse: x => x, ...proxyConfig() });
  return String(data);
};

const idConhecido = new Map<string, string>();

async function porPeriodo(moeda: string, inicio: Date, fim: Date): Promise<FechamentoBcb[]> {
  const conhecido = idConhecido.get(moeda);
  const ids = conhecido ? [conhecido] : idsDoFormulario(await obter(URL_PERIODO, { method: 'exibeFormularioConsultaBoletim' }), moeda);
  if (ids.length === 0) throw new Error(`moeda ${moeda} ausente do formulário de boletins`);
  for (const id of ids) {
    const texto = await obter(URL_PERIODO, { method: 'gerarCSVFechamentoMoedaNoPeriodo', ChkMoeda: id, DATAINI: br(inicio), DATAFIM: br(fim) });
    const pontos = lerCsvFechamento(texto, moeda);
    if (pontos.length > 0) {
      idConhecido.set(moeda, id);
      return pontos;
    }
  }
  throw new Error('boletim por período sem cotação da moeda');
}

/** Arquivos diários já lidos: o fechamento publicado não muda. */
const cacheDia = new Map<string, FechamentoBcb[]>();

async function porDia(moeda: string, inicio: Date, fim: Date): Promise<FechamentoBcb[]> {
  const dias: Date[] = [];
  for (let d = new Date(inicio); iso(d) <= iso(fim); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)) {
    if (d.getDay() !== 0 && d.getDay() !== 6) dias.push(d);
  }
  const ler = async (d: Date): Promise<FechamentoBcb[]> => {
    const chave = `${moeda}-${iso(d)}`;
    const guardado = cacheDia.get(chave);
    if (guardado) return guardado;
    let pontos: FechamentoBcb[] = [];
    try {
      pontos = lerCsvFechamento(await obter(`${URL_DIARIO}/${iso(d).replace(/-/g, '')}.csv`), moeda);
    } catch (e: any) {
      if (e?.response?.status !== 404) throw e; // 404 = dia sem boletim (feriado, ou ainda não publicado)
    }
    if (pontos.length > 0) cacheDia.set(chave, pontos);
    return pontos;
  };
  const saida: FechamentoBcb[] = [];
  for (let i = 0; i < dias.length; i += 5) saida.push(...(await Promise.all(dias.slice(i, i + 5).map(ler))).flat());
  return saida;
}

/**
 * Fechamentos da moeda no período ([] = nenhum publicado). Fonte fora do ar → lança.
 * `inicio` e `fim` são datas civis (Date local ao meio-dia), como nos demais serviços de câmbio.
 */
export async function getFechamentos(moeda: string, inicio: Date, fim: Date): Promise<FechamentoBcb[]> {
  const dias = Math.round((fim.getTime() - inicio.getTime()) / DIA_MS) + 1;
  try {
    return (await porPeriodo(moeda, inicio, fim)).filter(p => p.dia >= iso(inicio) && p.dia <= iso(fim));
  } catch (e: any) {
    logger.warn(`Fechamento BCB por período (${moeda}): ${e.message}`);
    if (dias > MAX_DIAS_PLANO_B) throw e;
  }
  return porDia(moeda, inicio, fim);
}

/** Só para testes. */
export function limparCacheFechamento(): void {
  idConhecido.clear();
  cacheDia.clear();
}
