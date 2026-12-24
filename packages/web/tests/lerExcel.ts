/** Leitura de .xlsx nos testes, no lugar do SheetJS (`xlsx`). */
import ExcelJS from 'exceljs';
import type { CellValue, Workbook, Worksheet } from 'exceljs';

export async function abrirExcel(conteudo: ArrayBuffer | Buffer | Uint8Array): Promise<Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(conteudo as ArrayBuffer);
  return wb;
}

export function valorCelula(v: CellValue): unknown {
  if (v == null) return null;
  if (typeof v === 'object' && !(v instanceof Date)) {
    const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] };
    if (o.result !== undefined) return o.result;
    if (Array.isArray(o.richText)) return o.richText.map(t => t.text).join('');
    if (o.text !== undefined) return o.text;
  }
  return v;
}

export function formulaCelula(v: CellValue): string | undefined {
  if (v && typeof v === 'object' && !(v instanceof Date) && 'formula' in v) return String((v as { formula: string }).formula);
  return undefined;
}

/** Equivale a `sheet_to_json` com cabeçalho na linha 1. */
export function linhasComoObjetos(ws: Worksheet): Record<string, unknown>[] {
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = String(valorCelula(cell.value) ?? '');
  });
  const out: Record<string, unknown>[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const obj: Record<string, unknown> = {};
    let preenchida = false;
    for (let c = 1; c < headers.length; c++) {
      if (!headers[c]) continue;
      const v = valorCelula(row.getCell(c).value);
      if (v != null && v !== '') preenchida = true;
      obj[headers[c]] = v;
    }
    if (preenchida) out.push(obj);
  }
  return out;
}

/** Equivale a `sheet_to_json(..., { header: 1 })`. */
export function matriz(ws: Worksheet): unknown[][] {
  const rows: unknown[][] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const vals: unknown[] = [];
    const cols = Math.max(ws.columnCount, row.cellCount);
    for (let c = 1; c <= cols; c++) vals.push(valorCelula(row.getCell(c).value) ?? '');
    rows.push(vals);
  }
  return rows;
}

export function textoPlanilha(wb: Workbook): string {
  return wb.worksheets.map(ws => matriz(ws).flat().join('\n')).join('\n');
}

export function letraParaColuna(letra: string): number {
  let n = 0;
  for (const ch of letra) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}
