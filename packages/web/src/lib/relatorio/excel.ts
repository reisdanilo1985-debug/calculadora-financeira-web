/**
 * Relatório em Excel com a identidade da plataforma.
 *  - Aba "Resumo": faixa grafite com a marca, valor principal, indicadores, resultados, parâmetros, memorial e gráfico.
 *  - Abas de dados ("Memória de Cálculo", "Cronograma", "Fluxos", "Comparação"): cabeçalho na linha 1 e uma linha por
 *    registro, prontas para filtro e tabela dinâmica. Números são números, datas são datas.
 *  - Totais e ligações do Resumo são fórmulas (com o valor já calculado gravado junto).
 *  - O gráfico é nativo do Excel e lê a aba de dados: entra no pacote depois do ExcelJS, que não gera gráficos.
 */
import type { Workbook, Worksheet, Cell, Borders } from 'exceljs';
import { COR, LOGO_PNG_BASE64, NOME_MARCA } from './marca';
import { textoIndicador } from './formato';
import { SIMBOLO, type Celula, type ColunaTabela, type Relatorio, type TabelaRelatorio, type TipoValor } from './modelo';

const TEXTO = 'Segoe UI';
const NUMERO = 'Consolas';
const ABA_RESUMO = 'Resumo';
const ULTIMA_COL = 5; // Resumo usa A:E

const argb = (h: string) => ({ argb: `FF${h}` });
const fundo = (h: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: argb(h) });
const borda = (h: string, estilo: 'thin' | 'medium' = 'thin') => ({ style: estilo, color: argb(h) });
const letra = (n: number): string => (n > 26 ? letra(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));

function formatoNumero(tipo: TipoValor, simbolo?: string): string | undefined {
  switch (tipo) {
    case 'moeda': return simbolo ? `"${simbolo}" #,##0.00;-"${simbolo}" #,##0.00` : '#,##0.00;-#,##0.00';
    case 'taxa': return '0.00##';
    case 'pct': return '0.0000%';
    case 'fator': return '0.00000000';
    case 'inteiro': return '#,##0';
    case 'anos': return '0.0000';
    case 'data': return 'dd/mm/yyyy';
    default: return undefined;
  }
}
/** `pct` vira fração (12,5 → 0,125) para o formato % do Excel. */
const valorExcel = (v: Celula, tipo: TipoValor): Celula => (tipo === 'pct' && typeof v === 'number' ? v / 100 : v);
const alinhado = (tipo: TipoValor): 'left' | 'right' => (tipo === 'texto' || tipo === 'data' ? 'left' : 'right');

const LARGURA: Partial<Record<TipoValor, number>> = { data: 13, taxa: 14, fator: 17, inteiro: 7, anos: 13 };
function larguraColuna(c: ColunaTabela, t: TabelaRelatorio): number {
  if (c.tipo === 'texto') {
    const maior = t.linhas.reduce((m, l) => Math.max(m, String(l[c.chave] ?? '').length), c.rotulo.length);
    return Math.min(60, Math.max(12, maior + 3));
  }
  if (c.tipo === 'moeda') {
    const maior = t.linhas.reduce((m, l) => Math.max(m, Math.abs(Number(l[c.chave] ?? 0))), 0);
    return Math.max(17, maior.toFixed(2).length * 1.35 + 3);
  }
  return Math.max(LARGURA[c.tipo] ?? 14, c.rotulo.length * 0.75 + 4);
}

/** Aba de dados: cabeçalho na linha 1 (sem linhas de título acima, para filtro/dinâmica funcionarem direto). */
function abaDados(wb: Workbook, t: TabelaRelatorio, rel: Relatorio): void {
  const ws = wb.addWorksheet(t.aba, {
    properties: { tabColor: argb(COR.linhaEscura) },
    views: [{ state: 'frozen', ySplit: 1, showGridLines: false, zoomScale: 100 }],
    pageSetup: { paperSize: 9, orientation: t.colunas.length > 7 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1', margins: { left: 0.4, right: 0.4, top: 0.7, bottom: 0.6, header: 0.3, footer: 0.3 } },
    headerFooter: { oddHeader: `&L&"${TEXTO},Bold"&9${NOME_MARCA.toUpperCase()}&R&"${TEXTO}"&8${rel.titulo.replace(/&/g, '&&')}`, oddFooter: `&L&"${TEXTO}"&8${t.titulo}&R&"${TEXTO}"&8Página &P de &N` },
  });
  ws.columns = t.colunas.map(c => ({ key: c.chave, width: larguraColuna(c, t) }));
  const cab = ws.getRow(1);
  cab.height = 32;
  t.colunas.forEach((c, j) => {
    const cel = cab.getCell(j + 1);
    cel.value = c.rotulo;
    cel.font = { name: TEXTO, size: 9, bold: true, color: argb(COR.ambar) };
    cel.fill = fundo(COR.grafite);
    cel.alignment = { vertical: 'middle', horizontal: alinhado(c.tipo), wrapText: true, indent: 1 };
    cel.border = { bottom: borda(COR.ambar, 'medium') };
  });
  const linhaFina: Partial<Borders> = { bottom: borda(COR.linha) };
  t.linhas.forEach((l, i) => {
    const row = ws.getRow(i + 2);
    row.height = 16.5;
    const d = t.destaques[i];
    const cor = d === 'premissa' ? COR.premissa : d === 'evento' ? COR.evento : d === 'carencia' ? COR.carencia : i % 2 ? COR.faixa : null;
    t.colunas.forEach((c, j) => {
      const cel = row.getCell(j + 1);
      const v = valorExcel(l[c.chave] ?? null, c.tipo);
      if (v !== null) cel.value = v as any;
      const nf = formatoNumero(c.tipo);
      if (nf) cel.numFmt = nf;
      cel.font = { name: c.tipo === 'texto' ? TEXTO : NUMERO, size: 9, color: argb(COR.texto) };
      cel.alignment = { vertical: 'middle', horizontal: alinhado(c.tipo), indent: 1 };
      cel.border = linhaFina;
      if (cor) cel.fill = fundo(cor);
    });
  });
  if (t.linhas.length > 12) {
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: t.linhas.length + 1, column: t.colunas.length } };
  }
}

function abaResumo(wb: Workbook, ws: Worksheet, rel: Relatorio): { linhaGrafico: number } {
  const simbolo = SIMBOLO[rel.moeda];
  ws.columns = [{ width: 31 }, { width: 27 }, { width: 3 }, { width: 27 }, { width: 45 }];
  const pintar = (l: number, cor: string) => { for (let c = 1; c <= ULTIMA_COL; c++) ws.getCell(l, c).fill = fundo(cor); };
  const por = (l: number, c: number, v: any, f: Partial<Cell['font']>, a: Partial<Cell['alignment']> = {}) => {
    const cel = ws.getCell(l, c);
    cel.value = v; cel.font = { name: TEXTO, size: 9, color: argb(COR.texto), ...f };
    cel.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, ...a };
    return cel;
  };

  // ── Faixa grafite: marca, título, valor principal e indicadores ──
  [10, 26, 14, 24, 10, 16, 40, 12, 18, 26, 10].forEach((h, i) => { ws.getRow(i + 1).height = h; pintar(i + 1, COR.grafite); });
  const logo = wb.addImage({ base64: LOGO_PNG_BASE64, extension: 'png' });
  ws.addImage(logo, { tl: { col: 0.28, row: 1.16 } as any, ext: { width: 22, height: 22 }, editAs: 'oneCell' });
  por(2, 1, NOME_MARCA.toUpperCase(), { size: 13, bold: true, color: argb(COR.textoClaro) }, { indent: 4 });
  por(2, 5, 'Relatório de cálculo', { color: argb(COR.apagadoClaro) }, { horizontal: 'right' });
  por(3, 5, `Gerado em ${rel.geradoEm.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`, { size: 8, color: argb(COR.apagadoClaro) }, { horizontal: 'right' });
  ws.mergeCells(4, 1, 4, 4);
  por(4, 1, rel.titulo, { size: 14, bold: true, color: argb(COR.textoClaro) });
  por(4, 5, rel.periodo, { size: 10, color: argb(COR.apagadoClaro) }, { horizontal: 'right' });
  for (let c = 1; c <= ULTIMA_COL; c++) ws.getCell(5, c).border = { top: borda(COR.linhaEscura) };
  por(6, 1, rel.heroi.rotulo.toUpperCase(), { size: 8, bold: true, color: argb(COR.apagadoClaro) });
  ws.mergeCells(7, 1, 7, 4);
  const heroi = por(7, 1, rel.heroi.valor, { name: NUMERO, size: 26, bold: true, color: argb(COR.ambar) }, { horizontal: 'left' });
  heroi.numFmt = formatoNumero('moeda', simbolo)!;
  const colsKpi = [1, 2, 4, 5];
  for (let c = 1; c <= ULTIMA_COL; c++) {
    ws.getCell(9, c).fill = fundo(COR.painel); ws.getCell(10, c).fill = fundo(COR.painel);
    ws.getCell(9, c).border = { top: borda(COR.linhaEscura) }; ws.getCell(10, c).border = { bottom: borda(COR.linhaEscura) };
  }
  rel.kpis.slice(0, 4).forEach((k, i) => {
    const c = colsKpi[i];
    por(9, c, k.rotulo.toUpperCase(), { size: 8, bold: true, color: argb(COR.apagadoClaro) });
    // Bilhões não cabem no corpo 13: reduz em vez de deixar o Excel mostrar ####
    const n = textoIndicador(k, rel.moeda).length;
    const cel = por(10, c, valorExcel(k.valor ?? '—', k.tipo), { name: NUMERO, size: n > 20 ? 9 : n > 16 ? 11 : 13, bold: true, color: argb(k.tom === 'alta' ? COR.alta : k.tom === 'queda' ? COR.queda : COR.textoClaro) }, { horizontal: 'left' });
    const nf = formatoNumero(k.tipo, simbolo);
    if (nf) cel.numFmt = nf;
  });
  for (let c = 1; c <= ULTIMA_COL; c++) ws.getCell(11, c).border = { bottom: borda(COR.ambar, 'medium') };
  ws.getRow(12).height = 12;

  const tituloSecao = (l: number, c1: number, c2: number, t: string) => {
    ws.getRow(l).height = 20;
    por(l, c1, t.toUpperCase(), { size: 9, bold: true, color: argb(COR.ambarEscuro) });
    for (let c = c1; c <= c2; c++) ws.getCell(l, c).border = { bottom: borda(COR.ambarEscuro) };
  };
  const linhaFina = (l: number, c1: number, c2: number) => { for (let c = c1; c <= c2; c++) ws.getCell(l, c).border = { bottom: borda(COR.linha) }; };

  // ── Resultados (A:B): rótulo + número; totais e ligações como fórmula ──
  let le = 13;
  tituloSecao(le++, 1, 2, 'Resultados');
  /** Tabela que alimenta as fórmulas; cálculo sem tabela sai só com o Resumo. */
  const principal = rel.tabelas[0] as Relatorio['tabelas'][number] | undefined;
  const fim = (principal?.linhas.length ?? 0) + 1;
  const colDe = (chave: string) => letra((principal?.colunas.findIndex(c => c.chave === chave) ?? 0) + 1);
  const ref = `'${principal?.aba}'!`;
  const onde = new Map<string, string>();
  rel.resultados.forEach((r, i) => { if (r.id) onde.set(r.id, `B${le + i}`); });
  const formula = (r: Relatorio['resultados'][number]): string | null => {
    if (!principal) return null;
    if (r.total) return `SUM(${ref}${colDe(r.total)}2:${colDe(r.total)}${fim})`;
    if (principal.id !== 'memoria') return null;
    if (r.id === 'final') return `${ref}${colDe('saldo')}${fim}`;
    if (r.id === 'fator') return `${ref}${colDe('acumulado')}${fim}`;
    if (r.id === 'variacao') return `${onde.get('fator')}-1`;
    if (r.id === 'ganho') {
      const mais = onde.has('amortizado') ? `+${onde.get('amortizado')}` : '';
      const menos = onde.has('aportado') ? `-${onde.get('aportado')}` : '';
      return `${onde.get('final')}${mais}-${onde.get('inicial')}${menos}`;
    }
    return null;
  };
  for (const r of rel.resultados) {
    ws.getRow(le).height = 18;
    por(le, 1, r.rotulo, { color: argb(COR.apagado) });
    const v = valorExcel(r.valor, r.tipo);
    const f = typeof v === 'number' ? formula(r) : null;
    const cel = por(le, 2, f ? { formula: f, result: v } : v, { name: r.tipo === 'texto' ? TEXTO : NUMERO, size: 10, bold: r.tipo === 'moeda', color: argb(COR.texto) }, { horizontal: 'right' });
    const nf = formatoNumero(r.tipo);
    if (nf) cel.numFmt = nf;
    linhaFina(le, 1, 2);
    le++;
  }

  // ── Parâmetros e memorial (D:E) ──
  let ld = 13;
  const lista = (titulo: string, itens: { rotulo: string; valor: string }[]) => {
    tituloSecao(ld++, 4, 5, titulo);
    for (const p of itens) {
      const n = Math.ceil(p.valor.length / 46);
      ws.getRow(ld).height = Math.max(ws.getRow(ld).height ?? 18, 18, n * 13 + 5);
      por(ld, 4, p.rotulo.charAt(0).toUpperCase() + p.rotulo.slice(1), { color: argb(COR.apagado) });
      por(ld, 5, p.valor, { name: NUMERO }, { wrapText: true });
      linhaFina(ld, 4, 5);
      ld++;
    }
    ld++;
  };
  lista('Parâmetros', rel.parametros);
  lista('Memorial auditável', rel.memorial);

  let l = Math.max(le + 1, ld);
  for (const a of rel.avisos) {
    ws.mergeCells(l, 1, l, ULTIMA_COL);
    ws.getRow(l).height = Math.max(22, Math.ceil(a.length / 125) * 13 + 9);
    const cel = por(l, 1, a, {}, { wrapText: true });
    cel.fill = fundo(COR.premissa);
    cel.border = { left: borda(COR.ambar, 'medium') };
    l++;
  }
  if (rel.avisos.length) l++;
  let linhaGrafico = 0;
  if (rel.grafico) {
    tituloSecao(l, 1, ULTIMA_COL, rel.grafico.titulo);
    linhaGrafico = l; // 0-based da linha seguinte ao título
    l += 17;
  }
  ws.mergeCells(l, 1, l, ULTIMA_COL);
  por(l, 1, 'Documento gerado automaticamente a partir das entradas informadas. Não substitui análise profissional.', { size: 8, color: argb(COR.apagado) });
  ws.pageSetup.printArea = `A1:E${l}`;
  return { linhaGrafico };
}

export async function gerarExcel(rel: Relatorio): Promise<ArrayBuffer> {
  const mod: any = await import('exceljs');
  const ExcelJS = mod.Workbook ? mod : mod.default;
  const wb: Workbook = new ExcelJS.Workbook();
  wb.creator = NOME_MARCA; wb.title = rel.titulo; wb.created = rel.geradoEm;
  const resumo = wb.addWorksheet(ABA_RESUMO, {
    properties: { tabColor: argb(COR.ambar) },
    views: [{ showGridLines: false, zoomScale: 100 }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.2, footer: 0.2 } },
  });
  const { linhaGrafico } = abaResumo(wb, resumo, rel);
  for (const t of rel.tabelas) abaDados(wb, t, rel);
  const pacote = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  return rel.grafico ? comGrafico(pacote, rel, linhaGrafico) : pacote;
}

const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Acrescenta ao pacote um gráfico de área nativo, ligado à aba de dados. */
async function comGrafico(pacote: ArrayBuffer, rel: Relatorio, linha: number): Promise<ArrayBuffer> {
  const mod: any = await import('jszip');
  const JSZip = mod.default ?? mod;
  const zip = await JSZip.loadAsync(pacote);
  const caminho = 'xl/drawings/drawing1.xml', caminhoRels = 'xl/drawings/_rels/drawing1.xml.rels';
  if (!zip.file(caminho) || !zip.file(caminhoRels)) return pacote; // sem o desenho da marca não há onde ancorar
  const g = rel.grafico!;
  const t = rel.tabelas.find(k => k.id === g.tabela)!;
  const fim = t.linhas.length + 1;
  const col = (chave: string) => letra(t.colunas.findIndex(c => c.chave === chave) + 1);
  const faixa = (chave: string) => `'${t.aba}'!$${col(chave)}$2:$${col(chave)}$${fim}`;
  const vs = t.linhas.map(l => l[g.chaveY] as number);
  const min = Math.min(...vs), max = Math.max(...vs);
  // Mesmo recorte do PDF: eixo do zero só quando a série chega perto dele
  const bruto = min > 0 && (max - min) / max < 0.6 ? Math.max(0, min - (max - min) * 0.1) : null;
  const ordem = bruto ? 10 ** Math.floor(Math.log10(max - min || max)) / 2 : 1;
  const minimo = bruto ? Math.floor(bruto / ordem) * ordem : null;
  const serial = (d: Date) => d.getTime() / 864e5 + 25569;
  const cache = (vals: number[], fmt: string) => `<c:numCache><c:formatCode>${fmt}</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache>`;
  const txt = `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="800"><a:solidFill><a:srgbClr val="${COR.apagado}"/></a:solidFill><a:latin typeface="${NUMERO}"/></a:defRPr></a:pPr><a:endParaRPr lang="pt-BR"/></a:p></c:txPr>`;
  const dias = (serial(t.linhas[t.linhas.length - 1].data as Date) - serial(t.linhas[0].data as Date));
  const meses = Math.max(1, Math.round(dias / 30 / 8));
  const chart = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/><c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${xml(g.titulo)}</c:v></c:tx><c:spPr><a:solidFill><a:srgbClr val="${COR.ambar}"><a:alpha val="25000"/></a:srgbClr></a:solidFill><a:ln w="22225"><a:solidFill><a:srgbClr val="${COR.ambar}"/></a:solidFill></a:ln></c:spPr><c:cat><c:numRef><c:f>${xml(faixa('data'))}</c:f>${cache(t.linhas.map(l => serial(l.data as Date)), 'dd/mm/yyyy')}</c:numRef></c:cat><c:val><c:numRef><c:f>${xml(faixa(g.chaveY))}</c:f>${cache(vs, '#,##0.00')}</c:numRef></c:val></c:ser><c:axId val="501"/><c:axId val="502"/></c:areaChart><c:dateAx><c:axId val="501"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="mm/yyyy" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="${COR.linha}"/></a:solidFill></a:ln></c:spPr>${txt}<c:crossAx val="502"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblOffset val="100"/><c:baseTimeUnit val="days"/><c:majorUnit val="${meses}"/><c:majorTimeUnit val="months"/></c:dateAx><c:valAx><c:axId val="502"/><c:scaling><c:orientation val="minMax"/>${minimo !== null ? `<c:min val="${minimo}"/>` : ''}</c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="${COR.linha}"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txt}<c:crossAx val="501"/><c:crosses val="min"/><c:crossBetween val="midCat"/></c:valAx><c:spPr><a:noFill/></c:spPr></c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="${COR.papel}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`;
  zip.file('xl/charts/chart1.xml', chart);

  const tipos = await zip.file('[Content_Types].xml')!.async('string');
  zip.file('[Content_Types].xml', tipos.replace('</Types>', '<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>'));
  const rels = await zip.file(caminhoRels)!.async('string');
  zip.file(caminhoRels, rels.replace('</Relationships>', '<Relationship Id="rIdGrafico1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/></Relationships>'));
  const desenho = await zip.file(caminho)!.async('string');
  const ancora = `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>0</xdr:col><xdr:colOff>60000</xdr:colOff><xdr:row>${linha}</xdr:row><xdr:rowOff>60000</xdr:rowOff></xdr:from><xdr:to><xdr:col>${ULTIMA_COL}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${linha + 15}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="90" name="Gráfico" descr="${xml(g.titulo)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdGrafico1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
  zip.file(caminho, desenho.replace('</xdr:wsDr>', `${ancora}</xdr:wsDr>`));
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}
