import React, { useState } from 'react';
import { FileText, FileSpreadsheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exportarExcel, exportarPDF, type DadosExportacao } from '@/lib/relatorio';

type Formato = 'PDF' | 'Excel';
const ICONE: Record<Formato, typeof FileText> = { PDF: FileText, Excel: FileSpreadsheet };

/** Exportar o resultado da Calculadora em PDF ou Excel. */
export function ExportButtons(dados: DadosExportacao) {
  return <BotoesExportar gerar={{ PDF: () => exportarPDF(dados), Excel: () => exportarExcel(dados) }} />;
}

/** Botões de exportação. Se a geração falhar, diz na tela em vez de não acontecer nada. */
export function BotoesExportar({ gerar }: { gerar: Record<Formato, () => Promise<void>> }) {
  const [gerando, setGerando] = useState<Formato | null>(null);
  const [falhou, setFalhou] = useState<Formato | null>(null);

  const exportar = async (formato: Formato) => {
    setGerando(formato);
    setFalhou(null);
    try {
      await gerar[formato]();
    } catch (e) {
      console.error(`Falha ao gerar o ${formato}`, e);
      setFalhou(formato);
    } finally {
      setGerando(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      {(['PDF', 'Excel'] as const).map(formato => { const Icone = ICONE[formato]; return (
        <Button key={formato} variant="outline" size="sm" onClick={() => exportar(formato)} disabled={gerando !== null} className="gap-1.5">
          <Icone className="h-4 w-4" />
          {gerando === formato ? 'Gerando...' : `Exportar ${formato}`}
        </Button>
      ); })}
      {falhou && (
        <p role="alert" className="basis-full text-sm text-erro">
          Não foi possível gerar o {falhou}. Verifique a conexão e tente de novo.
        </p>
      )}
    </div>
  );
}
