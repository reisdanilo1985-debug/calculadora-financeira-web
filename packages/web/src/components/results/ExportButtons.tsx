import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CalculationResult } from '@/lib/api';
import { nomeArquivoExport } from '@/lib/exportNome';
import { montarCronograma, colunasCronograma, notaCronograma } from '@/lib/cronograma';
import { fmtPct, fmtTaxa, fmtFator } from '@/lib/formatacao';
import { formatCurrency, formatDate, formatFactor, INDEX_LABELS, BASIS_LABELS } from '@/lib/utils';

interface ExportButtonsProps {
  result: CalculationResult;
}

async function exportToExcel(result: CalculationResult) {
  const XLSX = await import('xlsx');

  const wb = XLSX.utils.book_new();

  if (result.thesisType === 'FLUXO_COMPLETO' && result.fullFlowResult) {
    const ff = result.fullFlowResult;
    const c = montarCronograma(ff);
    const resumo = XLSX.utils.aoa_to_sheet([
      ['FLUXO COMPLETO — ' + ff.amortizationSystem],
      [],
      ['Principal', c.principal],
      ['Taxa (a.a.)', fmtTaxa(ff.annualRate)],
      ['Parcelas', c.linhas.length],
      ['Total pago', c.totalPago],
      ['Total de juros', c.totalJuros],
      ['Total amortizado', c.totalAmortizado],
      [],
      ['Total de juros capitalizados na carência', c.totalCapitalizado],
      ['Total de juros diferidos na carência', c.totalDiferido],
      [],
      ['Regra: ' + notaCronograma(c)],
      ['Gerado em', new Date().toLocaleString('pt-BR')],
    ]);
    resumo['!cols'] = [{ wch: 25 }, { wch: 25 }];
    XLSX.utils.book_append_sheet(wb, resumo, 'Resumo');
    const colsC = colunasCronograma(c);
    const cron = XLSX.utils.aoa_to_sheet([
      ['#', 'Data', ...colsC.map(k => `${k.rotulo} (R$)`), 'Observação'],
      ...c.linhas.map(l => [l.numero, formatDate(new Date(l.data)), ...colsC.map(k => l[k.chave]), l.descricao ?? (l.carencia ? 'Carência' : '')]),
    ]);
    cron['!cols'] = [{ wch: 5 }, { wch: 12 }, ...colsC.map(() => ({ wch: 16 })), { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, cron, 'Cronograma');
    XLSX.writeFile(wb, nomeArquivoExport(result, 'xlsx'));
    return;
  }

  // Aba Resumo
  const resumoData = [
    ['CALCULADORA DE CORREÇÃO FINANCEIRA'],
    [],
    ['Indexador', INDEX_LABELS[result.indexType] || result.indexType],
    ['Base de Cálculo', BASIS_LABELS[result.dayCountBasis]],
    ['Data Inicial', formatDate(new Date(result.startDate))],
    ['Data Final', formatDate(new Date(result.endDate))],
    [],
    ['Montante Inicial', result.initialAmount],
    ['Valor Corrigido', result.finalAmount],
    ['Variação (%)', fmtPct(result.variationPercent, 6)],
    ['Fator Acumulado', result.accumulatedFactor],
    ['Total Amortizado', result.totalAmortized],
    [],
    ['Gerado em', new Date().toLocaleString('pt-BR')],
    ['Contém Premissas Futuras', result.hasProjections ? 'Sim' : 'Não'],
  ];
  const wsResumo = XLSX.utils.aoa_to_sheet(resumoData);
  wsResumo['!cols'] = [{ wch: 25 }, { wch: 25 }];
  XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo');

  // Aba Memória de Cálculo
  const headers = [
    'Data', 'Taxa (%)', 'Fator Diário/Mensal', 'Fator Acumulado',
    'Saldo (R$)', 'Amortização (R$)', 'Premissa Futura', 'Observação',
  ];
  const memoriaData = [
    headers,
    ...result.memoryRows.map(r => [
      formatDate(new Date(r.date)),
      r.indexRate,
      r.dailyFactor,
      r.accumulatedFactor,
      r.balance,
      r.amortizationAmount ?? 0,
      r.isProjected ? 'Sim' : 'Não',
      r.description ?? '',
    ]),
  ];
  const wsMemoria = XLSX.utils.aoa_to_sheet(memoriaData);
  wsMemoria['!cols'] = [
    { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 16 },
    { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMemoria, 'Memória de Cálculo');

  XLSX.writeFile(wb, nomeArquivoExport(result, 'xlsx'));
}

async function exportToPDF(result: CalculationResult) {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Cabeçalho
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Calculadora de Correção Financeira', 14, 12);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, 14, 20);

  if (result.thesisType === 'FLUXO_COMPLETO' && result.fullFlowResult) {
    const ff = result.fullFlowResult;
    const c = montarCronograma(ff);
    doc.setTextColor(30, 30, 30);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(`Fluxo Completo — ${ff.amortizationSystem}`, 14, 36);
    autoTable(doc, {
      startY: 40,
      body: [
        ['Principal', formatCurrency(c.principal)],
        ['Taxa', `${fmtTaxa(ff.annualRate)} a.a.`],
        ['Parcelas', String(c.linhas.length)],
        ['Total pago', formatCurrency(c.totalPago)],
        ['Total de juros', formatCurrency(c.totalJuros)],
        ['Total amortizado', formatCurrency(c.totalAmortizado)],
        ...(c.totalCapitalizado > 0 ? [['Juros capitalizados', formatCurrency(c.totalCapitalizado)]] : []),
        ...(c.totalDiferido > 0 ? [['Juros diferidos', formatCurrency(c.totalDiferido)]] : []),
      ],
      theme: 'grid',
      styles: { fontSize: 9, font: 'helvetica' },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 55 } },
    });
    const fim = (doc as any).lastAutoTable?.finalY ?? 100;
    autoTable(doc, {
      startY: fim + 6,
      head: [['#', 'Data', ...colunasCronograma(c).map(k => k.rotulo)]],
      body: c.linhas.map(l => [String(l.numero), formatDate(new Date(l.data)), ...colunasCronograma(c).map(k => formatCurrency(l[k.chave]))]),
      theme: 'striped',
      headStyles: { fillColor: [29, 78, 216], fontSize: 7 },
      bodyStyles: { fontSize: 7 },
      styles: { font: 'helvetica', cellPadding: 1.5 },
    });
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(doc.splitTextToSize(notaCronograma(c), 182), 14, doc.internal.pageSize.height - 11);
    doc.save(nomeArquivoExport(result, 'pdf'));
    return;
  }

  // Resumo
  doc.setTextColor(30, 30, 30);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Resumo do Cálculo', 14, 36);

  autoTable(doc, {
    startY: 40,
    body: [
      ['Indexador', INDEX_LABELS[result.indexType] || result.indexType],
      ['Base de Cálculo', BASIS_LABELS[result.dayCountBasis]],
      ['Período', `${formatDate(new Date(result.startDate))} → ${formatDate(new Date(result.endDate))}`],
      ['Montante Inicial', formatCurrency(result.initialAmount)],
      ['Valor Corrigido', formatCurrency(result.finalAmount)],
      ['Variação Total', fmtPct(result.variationPercent, 6)],
      ['Fator Acumulado', formatFactor(result.accumulatedFactor)],
      ['Total Amortizado', formatCurrency(result.totalAmortized)],
      ['Contém Premissas', result.hasProjections ? 'Sim' : 'Não'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [29, 78, 216] },
    alternateRowStyles: { fillColor: [240, 245, 255] },
    styles: { fontSize: 9, font: 'helvetica' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 55 } },
  });

  // Memória de cálculo (primeiros 500 registros)
  const endY = (doc as any).lastAutoTable?.finalY ?? 100;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Memória de Cálculo', 14, endY + 10);

  const sampleRows = result.memoryRows.slice(0, 500);

  autoTable(doc, {
    startY: endY + 14,
    head: [['Data', 'Taxa (%)', 'Fator Diário', 'Fator Acum.', 'Saldo (R$)', 'Amort. (R$)', 'Projetado']],
    body: sampleRows.map(r => [
      formatDate(new Date(r.date)),
      fmtTaxa(r.indexRate),
      fmtFator(r.dailyFactor, 8),
      fmtFator(r.accumulatedFactor, 8),
      formatCurrency(r.balance),
      r.amortizationAmount ? formatCurrency(r.amortizationAmount) : '—',
      r.isProjected ? 'Sim' : 'Não',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [29, 78, 216], fontSize: 7 },
    bodyStyles: { fontSize: 7 },
    styles: { font: 'helvetica', cellPadding: 1.5 },
    didParseCell: (data) => {
      if (data.row.index < sampleRows.length) {
        const row = sampleRows[data.row.index];
        if (row.isProjected) {
          data.cell.styles.fillColor = [255, 248, 220];
        }
        if (row.amortizationAmount) {
          data.cell.styles.fillColor = [220, 235, 255];
        }
      }
    },
  });

  // Nota de rodapé
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(150);
    doc.text(
      `Página ${i}/${pageCount} — Este documento é gerado automaticamente e não substitui análise profissional.`,
      14,
      doc.internal.pageSize.height - 6
    );
  }

  doc.save(nomeArquivoExport(result, 'pdf'));
}

export function ExportButtons({ result }: ExportButtonsProps) {
  const [loadingPDF, setLoadingPDF] = useState(false);
  const [loadingXLS, setLoadingXLS] = useState(false);

  const handlePDF = async () => {
    setLoadingPDF(true);
    try { await exportToPDF(result); }
    finally { setLoadingPDF(false); }
  };

  const handleExcel = async () => {
    setLoadingXLS(true);
    try { await exportToExcel(result); }
    finally { setLoadingXLS(false); }
  };

  return (
    <div className="flex flex-wrap gap-2 min-w-0">
      <Button
        variant="outline" size="sm"
        onClick={handlePDF}
        disabled={loadingPDF}
        className="gap-1.5"
      >
        <FileText className="h-4 w-4" />
        {loadingPDF ? 'Gerando...' : 'Exportar PDF'}
      </Button>
      <Button
        variant="outline" size="sm"
        onClick={handleExcel}
        disabled={loadingXLS}
        className="gap-1.5"
      >
        <FileSpreadsheet className="h-4 w-4" />
        {loadingXLS ? 'Gerando...' : 'Exportar Excel'}
      </Button>
    </div>
  );
}
