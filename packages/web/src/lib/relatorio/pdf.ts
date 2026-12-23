/**
 * Relatório em PDF com a identidade da plataforma: faixa grafite com a marca, valor principal em âmbar,
 * indicadores, parâmetros, memorial, gráfico vetorial e tabelas completas (sem corte silencioso).
 */
import type { jsPDF as TipoJsPDF } from 'jspdf';
import { COR, NOME_MARCA, rgb } from './marca';
import { textoCelula, textoIndicador } from './formato';
import { SIMBOLO, type ParTexto, type Relatorio, type TabelaRelatorio } from './modelo';
import { fmtNum, fmtInt } from '@/lib/formatacao';
import urlRegular from '@/assets/fontes/IBMPlexMono-Regular.ttf?url';
import urlSemi from '@/assets/fontes/IBMPlexMono-SemiBold.ttf?url';

/** Fonte dos números (a mesma do site), em base64. Sem ela, o PDF usa Courier. */
export interface FontesPDF { regular: string; semi: string }

const M = 14; // margem (mm)
/** Acima disto a memória vai resumida (fecho de cada mês e todos os eventos), com aviso; o Excel leva todas as linhas. */
export const LIMITE_LINHAS_PDF = 2600;

async function base64De(url: string): Promise<string> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`fonte ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export async function carregarFontes(): Promise<FontesPDF | null> {
  try {
    const [regular, semi] = await Promise.all([base64De(urlRegular), base64De(urlSemi)]);
    return { regular, semi };
  } catch {
    return null; // offline no primeiro uso: segue com a fonte padrão do PDF
  }
}

/** As fontes do PDF não têm estes sinais: troca por texto equivalente em vez de sair caractere quebrado. */
export function textoPdf(t: string): string {
  return t
    .replace(/Π fatores/g, 'produto dos fatores')
    .replace(/Π/g, 'produto de').replace(/Σ/g, 'soma de')
    .replace(/→/g, 'a').replace(/≥/g, '>=').replace(/≤/g, '<=')
    .replace(/[−–]/g, '-').replace(/—/g, '-').replace(/[\u00a0\u202f]/g, ' ');
}

/** Linhas que vão ao PDF: todas, ou o fecho de cada mês + eventos quando a memória é longa demais. */
export function linhasParaPdf(t: TabelaRelatorio, limite = LIMITE_LINHAS_PDF): { indices: number[]; resumida: boolean } {
  const n = t.linhas.length;
  const todos = Array.from({ length: n }, (_, i) => i);
  if (n <= limite) return { indices: todos, resumida: false };
  const mes = (i: number) => (t.linhas[i].data instanceof Date ? (t.linhas[i].data as Date).toISOString().slice(0, 7) : String(i));
  return {
    indices: todos.filter(i => i === 0 || i === n - 1 || mes(i) !== mes(i + 1) || t.destaques[i] === 'evento'),
    resumida: true,
  };
}

export async function gerarPDF(rel: Relatorio, fontes: FontesPDF | null): Promise<TipoJsPDF> {
  const modPdf: any = await import('jspdf');
  const modTab: any = await import('jspdf-autotable');
  const JsPDF = modPdf.jsPDF ?? modPdf.default?.jsPDF ?? modPdf.default;
  const autoTable = modTab.default?.default ?? modTab.default;

  const doc: TipoJsPDF = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: `${rel.titulo} · ${NOME_MARCA}`, creator: NOME_MARCA, subject: 'Relatório de cálculo' });
  let mono = 'courier';
  if (fontes) {
    doc.addFileToVFS('PlexMono.ttf', fontes.regular); doc.addFont('PlexMono.ttf', 'PlexMono', 'normal');
    doc.addFileToVFS('PlexMonoSB.ttf', fontes.semi); doc.addFont('PlexMonoSB.ttf', 'PlexMono', 'bold');
    mono = 'PlexMono';
  }
  const larg = () => doc.internal.pageSize.getWidth();
  const alt = () => doc.internal.pageSize.getHeight();
  const cheio = (h: string) => doc.setFillColor(...rgb(h));
  const traco = (h: string, w = 0.2) => { doc.setDrawColor(...rgb(h)); doc.setLineWidth(w); };
  const tinta = (h: string) => doc.setTextColor(...rgb(h));
  const fonte = (f: string, estilo: 'normal' | 'bold', pt: number) => { doc.setFont(f, estilo); doc.setFontSize(pt); };
  const escrever = (t: string, x: number, y: number, o?: { align?: 'left' | 'right' | 'center' }) => doc.text(textoPdf(t), x, y, o);
  /** Reduz a fonte até o texto caber em `max` mm (nunca corta valor). */
  const caber = (t: string, max: number, pt: number, min: number, f = mono, e: 'normal' | 'bold' = 'bold') => {
    let p = pt;
    fonte(f, e, p);
    while (p > min && doc.getTextWidth(textoPdf(t)) > max) { p -= 0.5; doc.setFontSize(p); }
    return p;
  };
  /** Rótulo em caixa-alta espaçada, como `.lbl` no site. */
  const rotulo = (t: string, x: number, y: number, cor: string, pt = 6.5) => {
    fonte('helvetica', 'bold', pt); tinta(cor);
    doc.setCharSpace(0.25); escrever(t.toUpperCase(), x, y); doc.setCharSpace(0);
  };
  /** Marca do cabeçalho, em vetor: moldura 14 × 14 com traço 2 e miolo recuado 3. */
  const marca = (x: number, y: number, lado: number) => {
    const u = lado / 14;
    cheio(COR.ambar);
    doc.rect(x, y, lado, 2 * u, 'F'); doc.rect(x, y + 12 * u, lado, 2 * u, 'F');
    doc.rect(x, y, 2 * u, lado, 'F'); doc.rect(x + 12 * u, y, 2 * u, lado, 'F');
    doc.rect(x + 5 * u, y + 5 * u, 4 * u, 4 * u, 'F');
  };
  const nomeMarca = (x: number, y: number, pt: number) => {
    fonte('helvetica', 'bold', pt); tinta(COR.textoClaro);
    doc.setCharSpace(0.35); escrever(NOME_MARCA.toUpperCase(), x, y); doc.setCharSpace(0);
  };

  // ── Capa: faixa grafite com marca, valor principal e indicadores ──
  const H = 78;
  cheio(COR.grafite); doc.rect(0, 0, larg(), H, 'F');
  marca(M, 10.5, 5);
  nomeMarca(M + 8, 14.6, 10);
  fonte('helvetica', 'normal', 7.5); tinta(COR.apagadoClaro);
  escrever('Relatório de cálculo', larg() - M, 12.4, { align: 'right' });
  escrever(`Gerado em ${rel.geradoEm.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`, larg() - M, 16.2, { align: 'right' });
  traco(COR.linhaEscura); doc.line(M, 21, larg() - M, 21);

  fonte('helvetica', 'bold', 12); tinta(COR.textoClaro); escrever(rel.titulo, M, 29);
  fonte('helvetica', 'normal', 8.5); tinta(COR.apagadoClaro); escrever(rel.periodo, larg() - M, 29, { align: 'right' });

  rotulo(rel.heroi.rotulo, M, 38, COR.apagadoClaro);
  const simbolo = `${rel.heroi.valor < 0 ? '-' : ''}${SIMBOLO[rel.moeda]}`;
  fonte(mono, 'normal', 11); tinta(COR.apagadoClaro); escrever(simbolo, M, 49);
  const xValor = M + doc.getTextWidth(simbolo) + 2.5;
  const valor = fmtNum(Math.abs(rel.heroi.valor), 2);
  caber(valor, larg() - M - xValor, 27, 12); tinta(COR.ambar); escrever(valor, xValor, 49);

  const wK = (larg() - 2 * M) / rel.kpis.length;
  cheio(COR.painel); traco(COR.linhaEscura); doc.rect(M, 55, larg() - 2 * M, 16.5, 'FD');
  rel.kpis.forEach((k, i) => {
    const x = M + i * wK;
    if (i) doc.line(x, 55, x, 71.5);
    rotulo(k.rotulo, x + 3, 60.2, COR.apagadoClaro, 6);
    const t = textoIndicador(k, rel.moeda);
    caber(t, wK - 6, 10.5, 5.5);
    tinta(k.tom === 'alta' ? COR.alta : k.tom === 'queda' ? COR.queda : COR.textoClaro);
    escrever(t, x + 3, 67);
  });
  cheio(COR.ambar); doc.rect(0, H, larg(), 0.8, 'F');

  // ── Parâmetros e memorial, lado a lado ──
  let y = H + 10;
  const wCol = (larg() - 2 * M - 8) / 2;
  const bloco = (titulo: string, itens: ParTexto[], x: number, fmtValor: string, topo = y): number => {
    rotulo(titulo, x, topo, COR.ambarEscuro, 7);
    traco(COR.linha); doc.line(x, topo + 2, x + wCol, topo + 2);
    let yy = topo + 6.5;
    for (const p of itens) {
      fonte('helvetica', 'normal', 7.5); tinta(COR.apagado);
      const rot = doc.splitTextToSize(textoPdf(p.rotulo), 27) as string[];
      doc.text(rot, x, yy);
      fonte(fmtValor, 'normal', 7.5); tinta(COR.texto);
      const val = doc.splitTextToSize(textoPdf(p.valor), wCol - 30) as string[];
      doc.text(val, x + 30, yy);
      yy += Math.max(rot.length, val.length) * 3.3 + 1.4;
    }
    return yy;
  };
  let y1 = bloco('Parâmetros', rel.parametros, M, mono);
  if (rel.resultadosNoPdf) {
    const noTopo = new Set([rel.heroi.rotulo, ...rel.kpis.map(k => k.rotulo)]);
    const demais = rel.resultados.filter(r => !noTopo.has(r.rotulo));
    if (demais.length) y1 = bloco('Demais resultados', demais.map(r => ({ rotulo: r.rotulo, valor: textoIndicador(r, rel.moeda) })), M, mono, y1 + 5);
  }
  const y2 = bloco('Memorial auditável', rel.memorial, M + wCol + 8, mono);
  y = Math.max(y1, y2) + 3;

  if (rel.avisos.length) {
    fonte('helvetica', 'normal', 7.5);
    const linhas = rel.avisos.flatMap(a => doc.splitTextToSize(textoPdf(a), larg() - 2 * M - 8) as string[]);
    const h = linhas.length * 3.4 + 4.6;
    cheio(COR.premissa); doc.rect(M, y, larg() - 2 * M, h, 'F');
    cheio(COR.ambar); doc.rect(M, y, 0.9, h, 'F');
    tinta(COR.texto); doc.text(linhas, M + 4, y + 4.9);
    y += h + 8;
  } else y += 5;

  // ── Gráfico vetorial (mesma série da tabela) ──
  if (rel.grafico) {
    const g = rel.grafico;
    const t = rel.tabelas.find(k => k.id === g.tabela)!;
    const pts = t.linhas.map(l => ({ d: l.data as Date, v: l[g.chaveY] as number }));
    const h = 42;
    if (y + h + 14 < alt() - 18) {
      rotulo(g.titulo, M, y, COR.ambarEscuro, 7);
      traco(COR.linha); doc.line(M, y + 2, larg() - M, y + 2);
      const x0 = M + 24, x1 = larg() - M - 1, yBase = y + 6 + h;
      const vs = pts.map(p => p.v);
      let min = Math.min(...vs), max = Math.max(...vs);
      const folga = (max - min || Math.abs(max) || 1) * 0.08;
      min = min >= 0 ? Math.max(0, min - folga) : min - folga; max += folga;
      const t0 = pts[0].d.getTime(), t1 = pts[pts.length - 1].d.getTime();
      const px = (d: Date) => x0 + ((d.getTime() - t0) / (t1 - t0 || 1)) * (x1 - x0);
      const py = (v: number) => yBase - ((v - min) / (max - min)) * h;
      const milhar = Math.max(Math.abs(min), Math.abs(max));
      const [div, suf] = milhar >= 1e9 ? [1e9, ' bi'] : milhar >= 1e6 ? [1e6, ' mi'] : milhar >= 1e4 ? [1e3, ' mil'] : [1, ''];
      const casas = (max - min) / div < 0.4 ? 3 : (max - min) / div < 4 ? 2 : (max - min) / div < 40 ? 1 : 0;
      for (let k = 0; k <= 4; k++) {
        const v = min + ((max - min) * k) / 4;
        traco(COR.linha, 0.15); doc.line(x0, py(v), x1, py(v));
        fonte(mono, 'normal', 6); tinta(COR.apagado); escrever(`${fmtNum(v / div, casas)}${suf}`, x0 - 2, py(v) + 0.8, { align: 'right' });
      }
      const passo = Math.max(1, Math.ceil(pts.length / 400));
      const usados = pts.filter((_, i) => i % passo === 0 || i === pts.length - 1);
      const segs = usados.slice(1).map((p, i) => [px(p.d) - px(usados[i].d), py(p.v) - py(usados[i].v)]);
      cheio(COR.premissa);
      doc.lines([...segs, [0, yBase - py(usados[usados.length - 1].v)], [x0 - x1, 0]] as any, x0, py(usados[0].v), [1, 1], 'F', true);
      traco(COR.ambar, 0.6); doc.lines(segs as any, x0, py(usados[0].v), [1, 1], 'S', false);
      const nx = Math.min(6, pts.length);
      for (let k = 0; k < nx; k++) {
        const d = new Date(t0 + ((t1 - t0) * k) / (nx - 1 || 1));
        fonte(mono, 'normal', 6); tinta(COR.apagado);
        escrever(`${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`, px(d), yBase + 4, { align: k === 0 ? 'left' : k === nx - 1 ? 'right' : 'center' });
      }
      y = yBase + 13;
    }
  }

  // ── Tabelas ──
  const TOPO = 22, RODAPE = 16;
  for (const t of rel.tabelas) {
    const { indices, resumida } = linhasParaPdf(t);
    const cab = t.colunas.map(c => textoPdf(c.rotulo));
    const corpo = indices.map(i => t.colunas.map(c => textoPdf(textoCelula(t.linhas[i][c.chave], c.tipo))));
    const pe = t.totais
      ? [t.colunas.map((c, i) => (i === 0 ? 'Total' : t.totais![c.chave] !== undefined ? textoCelula(t.totais![c.chave], c.tipo) : ''))]
      : undefined;
    // Larguras medidas no texto real: se não couber em retrato, deita a página; se ainda não couber, reduz a fonte
    const medir = (pt: number) => t.colunas.map((c, j) => {
      fonte(mono, 'normal', pt);
      const obs = c.tipo === 'texto' && c.chave === 'obs';
      const nums = [...corpo, ...(pe ?? [])].reduce((m, l) => (l[j].length > m.length ? l[j] : m), '');
      const wNum = doc.getTextWidth(nums) * 1.02;
      fonte('helvetica', 'bold', pt - 0.3);
      const palavra = cab[j].split(' ').reduce((m, p) => (p.length > m.length ? p : m), '');
      return (obs ? Math.min(wNum, 46) : Math.max(wNum, doc.getTextWidth(palavra))) + 3.6;
    });
    const soma = (v: number[]) => v.reduce((a, b) => a + b, 0);
    const util = (paisagem: boolean) => (paisagem ? 297 : 210) - 2 * M;
    let pt = 7.2, ws = medir(pt), deitada = false;
    if (soma(ws) > util(false)) { ws = medir(6.4); if (soma(ws) <= util(false)) pt = 6.4; else { deitada = true; ws = medir(pt); } }
    while (deitada && soma(ws) > util(true) && pt > 4.6) { pt -= 0.3; ws = medir(pt); }
    const alvo = util(deitada);
    const sobra = Math.max(0, alvo - soma(ws));
    ws = ws.map(w => w + sobra / ws.length);

    const alturaMinima = 14 + 6 * Math.min(4, corpo.length);
    if (deitada !== (larg() > alt()) || y + alturaMinima > alt() - RODAPE) {
      doc.addPage('a4', deitada ? 'landscape' : 'portrait'); y = TOPO + 4;
    }
    rotulo(t.titulo, M, y, COR.ambarEscuro, 7);
    fonte('helvetica', 'normal', 7); tinta(COR.apagado);
    escrever(resumida
      ? `${fmtInt(indices.length)} de ${fmtInt(t.linhas.length)} linhas: fecho de cada mês e eventos. O Excel traz todas.`
      : `${fmtInt(t.linhas.length)} ${t.linhas.length === 1 ? 'linha' : 'linhas'}`, larg() - M, y, { align: 'right' });

    autoTable(doc, {
      startY: y + 3,
      margin: { left: M, right: M, top: TOPO, bottom: RODAPE },
      head: [cab], body: corpo, foot: pe, showFoot: 'lastPage', showHead: 'everyPage',
      theme: 'plain', rowPageBreak: 'avoid',
      styles: { font: mono, fontSize: pt, cellPadding: { top: 1.15, bottom: 1.15, left: 1.8, right: 1.8 }, textColor: rgb(COR.texto), lineColor: rgb(COR.linha), lineWidth: { bottom: 0.1 }, overflow: 'linebreak', valign: 'middle' },
      headStyles: { font: 'helvetica', fontStyle: 'bold', fontSize: pt - 0.3, fillColor: rgb(COR.grafite), textColor: rgb(COR.textoClaro), lineColor: rgb(COR.ambar), lineWidth: { bottom: 0.5 }, valign: 'middle' },
      footStyles: { font: mono, fontStyle: 'bold', fillColor: rgb(COR.premissa), textColor: rgb(COR.texto), lineColor: rgb(COR.ambar), lineWidth: { top: 0.4 } },
      columnStyles: Object.fromEntries(t.colunas.map((c, i) => [i, { cellWidth: ws[i] }])),
      didParseCell: (d: any) => {
        const c = t.colunas[d.column.index];
        d.cell.styles.halign = c.tipo === 'texto' || c.tipo === 'data' ? 'left' : 'right';
        if (d.section === 'body') {
          const marcaLinha = t.destaques[indices[d.row.index]];
          if (marcaLinha === 'premissa') d.cell.styles.fillColor = rgb(COR.premissa);
          else if (marcaLinha === 'evento') d.cell.styles.fillColor = rgb(COR.evento);
          else if (marcaLinha === 'carencia') d.cell.styles.fillColor = rgb(COR.carencia);
          else if (d.row.index % 2) d.cell.styles.fillColor = rgb(COR.faixa);
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 4;
    const legenda = [
      t.destaques.includes('evento') ? { c: COR.evento, t: 'amortização ou aporte' } : null,
      t.id === 'memoria' && t.destaques.includes('premissa') ? { c: COR.premissa, t: 'premissa futura' } : null,
      t.destaques.includes('carencia') ? { c: COR.carencia, t: 'carência' } : null,
    ].filter(Boolean) as { c: string; t: string }[];
    if (legenda.length && y < alt() - RODAPE) {
      let x = M;
      for (const l of legenda) {
        cheio(l.c); traco(COR.linha); doc.rect(x, y - 2.2, 2.8, 2.8, 'FD');
        fonte('helvetica', 'normal', 6.8); tinta(COR.apagado); escrever(l.t, x + 4, y); x += doc.getTextWidth(l.t) + 10;
      }
      y += 4;
    }
    y += 7;
  }

  // ── Cabeçalho das páginas seguintes e rodapé de todas ──
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    if (p > 1) {
      cheio(COR.grafite); doc.rect(0, 0, larg(), 14, 'F');
      cheio(COR.ambar); doc.rect(0, 14, larg(), 0.5, 'F');
      marca(M, 5.2, 3.6); nomeMarca(M + 6, 8.2, 7.5);
      fonte('helvetica', 'normal', 7.5); tinta(COR.apagadoClaro);
      escrever([rel.titulo, rel.periodo].filter(Boolean).join('  |  '), larg() - M, 8.2, { align: 'right' });
    }
    traco(COR.linha); doc.line(M, alt() - 11, larg() - M, alt() - 11);
    fonte('helvetica', 'normal', 6.5); tinta(COR.apagado);
    escrever('Documento gerado automaticamente a partir das entradas informadas. Não substitui análise profissional.', M, alt() - 7);
    escrever(`Página ${p} de ${total}`, larg() - M, alt() - 7, { align: 'right' });
  }
  return doc;
}
