/** Exportação do resultado: monta o relatório e baixa o arquivo. As bibliotecas pesadas só entram no clique. */
import type { CalculationResult } from '@/lib/api';
import type { FormSnapshot } from '@/lib/snapshot';
import { nomeArquivoExport } from '@/lib/exportNome';
import { montarRelatorio, type Relatorio } from './modelo';

export interface DadosExportacao { result: CalculationResult; snapshot?: FormSnapshot; calculadoEm?: Date }

function baixar(conteudo: BlobPart, tipo: string, nome: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Gera e baixa um relatório já montado. */
export async function baixarRelatorioPDF(relatorio: Relatorio, nome: string): Promise<void> {
  const { gerarPDF, carregarFontes } = await import('./pdf');
  const doc = await gerarPDF(relatorio, await carregarFontes());
  baixar(doc.output('arraybuffer'), 'application/pdf', nome);
}

export async function baixarRelatorioExcel(relatorio: Relatorio, nome: string): Promise<void> {
  const { gerarExcel } = await import('./excel');
  baixar(await gerarExcel(relatorio), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', nome);
}

export async function exportarPDF({ result, ...opcoes }: DadosExportacao): Promise<void> {
  await baixarRelatorioPDF(montarRelatorio(result, opcoes), nomeArquivoExport(result, 'pdf'));
}

export async function exportarExcel({ result, ...opcoes }: DadosExportacao): Promise<void> {
  await baixarRelatorioExcel(montarRelatorio(result, opcoes), nomeArquivoExport(result, 'xlsx'));
}
