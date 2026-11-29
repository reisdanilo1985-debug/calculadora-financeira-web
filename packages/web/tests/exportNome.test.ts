import { describe, it, expect } from 'vitest';
import { nomeArquivoExport, slugArquivo } from '@/lib/exportNome';

const D = '2026-11-28';
describe('nome do arquivo exportado', () => {
  it('Fluxo Completo por sistema', () => {
    const f = (s: string) => ({ thesisType: 'FLUXO_COMPLETO', indexType: 'PREFIXADA', fullFlowResult: { amortizationSystem: s } });
    expect(nomeArquivoExport(f('PRICE'), 'pdf', D)).toBe('fluxo-price_2026-11-28.pdf');
    expect(nomeArquivoExport(f('PRICE'), 'xlsx', D)).toBe('fluxo-price_2026-11-28.xlsx');
    expect(nomeArquivoExport(f('SAC'), 'pdf', D)).toBe('fluxo-sac_2026-11-28.pdf');
    expect(nomeArquivoExport(f('BULLET'), 'xlsx', D)).toBe('fluxo-bullet_2026-11-28.xlsx');
  });
  it('Valor Presente', () => {
    expect(nomeArquivoExport({ thesisType: 'VALOR_PRESENTE', indexType: 'CDI' }, 'pdf', D)).toBe('valor-presente_2026-11-28.pdf');
  });
  it('correções por indexador (nunca "CDI" para outra tese)', () => {
    expect(nomeArquivoExport({ thesisType: 'CORRECAO_SIMPLES', indexType: 'CDI' }, 'pdf', D)).toBe('correcao-cdi_2026-11-28.pdf');
    expect(nomeArquivoExport({ thesisType: 'CORRECAO_SIMPLES', indexType: 'SELIC_META' }, 'xlsx', D)).toBe('correcao-selic-meta_2026-11-28.xlsx');
    expect(nomeArquivoExport({ thesisType: 'CORRECAO_SIMPLES', indexType: 'IGPM' }, 'pdf', D)).toBe('correcao-igpm_2026-11-28.pdf');
    expect(nomeArquivoExport({ thesisType: 'CORRECAO_COM_CARENCIA', indexType: 'IPCA' }, 'pdf', D)).toBe('correcao-carencia-ipca_2026-11-28.pdf');
    expect(nomeArquivoExport({ thesisType: 'CORRECAO_COM_JUROS', indexType: 'CDI' }, 'pdf', D)).toBe('correcao-juros-cdi_2026-11-28.pdf');
  });
  it('sem tese/índice: nome seguro', () => {
    expect(nomeArquivoExport({}, 'pdf', D)).toBe('correcao-indice_2026-11-28.pdf');
  });
  it('slug', () => {
    expect(slugArquivo('Pré-fixada (252)')).toBe('pre-fixada-252');
  });
  it('data padrão = hoje local no formato AAAA-MM-DD', () => {
    expect(nomeArquivoExport({ thesisType: 'VALOR_PRESENTE' }, 'pdf')).toMatch(/^valor-presente_\d{4}-\d{2}-\d{2}\.pdf$/);
  });
});
