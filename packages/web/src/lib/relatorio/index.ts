/** Exportação do resultado: monta o relatório e baixa o arquivo. As bibliotecas pesadas só entram no clique. */
import type { CalculationResult } from '@/lib/api';
import type { FormSnapshot } from '@/lib/snapshot';
import { nomeArquivoExport } from '@/lib/exportNome';
import { montarRelatorio } from './modelo';

export interface DadosExportacao { result: CalculationResult; snapshot?: FormSnapshot; calculadoEm?: Date }

function baixar(conteudo: BlobPart, tipo: string, nome: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function exportarPDF({ result, ...opcoes }: DadosExportacao): Promise<void> {
  const { gerarPDF, carregarFontes } = await import('./pdf');
  const doc = await gerarPDF(montarRelatorio(result, opcoes), await carregarFontes());
  baixar(doc.output('arraybuffer'), 'application/pdf', nomeArquivoExport(result, 'pdf'));
}

export async function exportarExcel({ result, ...opcoes }: DadosExportacao): Promise<void> {
  const { gerarExcel } = await import('./excel');
  const pacote = await gerarExcel(montarRelatorio(result, opcoes));
  baixar(pacote, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', nomeArquivoExport(result, 'xlsx'));
}
