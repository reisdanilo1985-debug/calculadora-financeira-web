import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OpcoesMock } from './mocks';

/**
 * REGISTRO ÚNICO das telas auditadas pela auditoria de layout (layout-overflow.e2e.ts).
 * Para incluir uma tela/estado novo: acrescente um item em TELAS (e, se for um diálogo novo,
 * em COBERTURA_DIALOGOS). O teste "cobertura" falha se uma aba/rota declarada no código,
 * um cálculo da Tesouraria ou um arquivo com diálogo ficar sem tela aqui.
 */

export const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'src');
const ler = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

export type Grupo = 'celular' | 'tablet' | 'desktop' | 'paisagem';

export interface Tela {
  id: string;
  /** Aba do terminal (#/app/<aba>) ou 'landing' (#/). */
  aba: string;
  descricao: string;
  /** Grupos de viewport em que a tela existe (padrão: celular, tablet, desktop). */
  grupos?: Grupo[];
  mocks?: OpcoesMock;
  /** Antes do goto (init scripts: user agent, eventos de instalação…). */
  antes?: (page: Page) => Promise<void>;
  /** Depois do goto: leva a tela ao estado a auditar, como um usuário faria. */
  preparar?: (page: Page) => Promise<void>;
}

// ── ações comuns ─────────────────────────────────────────────────────────────
const botao = (page: Page, nome: string | RegExp) => page.getByRole('button', { name: nome }).first();
const clicar = async (page: Page, nome: string | RegExp) => { await botao(page, nome).click(); };

async function calcularFluxoCompleto(page: Page) {
  await clicar(page, 'Fluxo Completo');
  await page.getByLabel('Principal', { exact: true }).fill('250000');
  await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/12/2025');
  await page.getByLabel('Taxa de remuneração').fill('1');
  await page.getByRole('button', { name: 'a.m.', exact: true }).click();
  await page.getByLabel('Número de parcelas').fill('24');
  await page.getByRole('button', { name: 'Price' }).last().click();
  await page.getByRole('button', { name: 'Calcular', exact: true }).click();
  await expect(page.locator('[data-resultado]')).toBeVisible({ timeout: 15_000 });
}

/** Tese Simples (CDI) preenchida e enviada à API (mockada: erro 500 ou 422 de premissas). */
async function calcularSimples(page: Page) {
  await page.getByLabel('Data Inicial', { exact: true }).fill('02/01/2025');
  await page.getByLabel('Data Final', { exact: true }).fill('03/02/2025');
  await clicar(page, /Montante e Spread/);
  await page.getByLabel('Valor', { exact: true }).fill('10000');
  await page.getByRole('button', { name: 'Calcular', exact: true }).click();
}

async function extrairPtax(page: Page) {
  await clicar(page, 'Extrair PTAX');
  await expect(page.getByText(/Dossiê PTAX - USD/)).toBeVisible();
}

async function tesouraria(page: Page, titulo: string) {
  await page.locator('#tes-calculo').click();
  await page.getByRole('option', { name: titulo, exact: true }).click();
  // Preço em reais pede o VNA do dia, que não tem valor inicial.
  const vna = page.getByLabel(/VNA na liquidação/);
  if (await vna.count()) await vna.fill('4.700,12');
  await page.getByRole('button', { name: 'Calcular', exact: true }).click();
  // resultado ou mensagem de erro do cálculo: ambos são estados reais da tela
  await expect(page.locator('main [role=alert], main .animate-fade-in').first()).toBeVisible({ timeout: 15_000 });
}

/** Cálculos declarados em calcConfig.ts e calcContabil.ts (nome → título e aba), lidos do código. */
export function calculosTesouraria(): { nome: string; titulo: string; aba: 'tesouraria' | 'contabil' }[] {
  const listar = (src: string, aba: 'tesouraria' | 'contabil') =>
    [...src.matchAll(/nome:\s*'([^']+)',\s*\n\s*titulo:\s*'([^']+)'/g)].map((m) => ({ nome: m[1], titulo: m[2], aba }));
  const [contabil, credito] = ler('components/tesouraria/calcContabil.ts').split('export const CALCULADORES_CREDITO');
  return [...listar(ler('components/tesouraria/calcConfig.ts'), 'tesouraria'), ...listar(credito, 'tesouraria'), ...listar(contabil, 'contabil')];
}

const MOBILE: Grupo[] = ['celular'];

export const TELAS: Tela[] = [
  { id: 'landing', aba: 'landing', descricao: 'Página inicial (landing)' },
  { id: 'landing-calculo-rapido', aba: 'landing', descricao: 'Landing com o cálculo rápido preenchido',
    preparar: async (page) => {
      const b = page.getByRole('button', { name: /Calcular|Simular/ }).first();
      if (await b.count()) await b.click();
    } },

  // ── Calculadora ──
  { id: 'calc-vazio', aba: 'calculadora', descricao: 'Calculadora, estado vazio (tese Simples)' },
  { id: 'calc-ajuda', aba: 'calculadora', descricao: 'Calculadora com o popover "Como usar"', preparar: (p) => clicar(p, 'Como usar') },
  { id: 'calc-carencia', aba: 'calculadora', descricao: 'Tese Carência', preparar: (p) => clicar(p, /Carência/i) },
  { id: 'calc-juros', aba: 'calculadora', descricao: 'Tese Juros remuneratórios', preparar: (p) => clicar(p, /^Juros/i) },
  { id: 'calc-valor-presente', aba: 'calculadora', descricao: 'Tese Valor Presente (editor de fluxos)', preparar: (p) => clicar(p, /Valor Presente/i) },
  { id: 'calc-valor-presente-preenchido', aba: 'calculadora', descricao: 'Valor Presente com entrada, saída, perpetuidade e gerador periódico abertos',
    preparar: async (p) => {
      await clicar(p, /Valor Presente/i);
      await p.getByLabel('Data do fluxo 1').fill('01/01/2026');
      await p.getByLabel('Valor do fluxo 1').fill('-1.250.000,00');
      await p.getByLabel('Data do fluxo 2').fill('31/12/2027');
      await p.getByLabel('Valor do fluxo 2').fill('1.350.000,00');
      await p.locator('#dcf-perpetuity').check();
      await clicar(p, /periódicos/i);
    } },
  { id: 'calc-fluxo-completo', aba: 'calculadora', descricao: 'Tese Fluxo Completo', preparar: (p) => clicar(p, 'Fluxo Completo') },
  { id: 'calc-secoes-abertas', aba: 'calculadora', descricao: 'Montante/spread e Amortizações abertos',
    preparar: async (p) => { await clicar(p, /Montante e Spread/); await clicar(p, /Amortizações e aportes/i); } },
  { id: 'calc-importar-planilha', aba: 'calculadora', descricao: 'Diálogo "Importar planilha" de fluxos',
    preparar: async (p) => { await clicar(p, /Amortizações e aportes/i); await clicar(p, /Importar planilha/); await expect(p.getByRole('dialog')).toBeVisible(); } },
  { id: 'calc-resultado', aba: 'calculadora', descricao: 'Resultado do Fluxo Completo (Price, 24x)', preparar: calcularFluxoCompleto },
  { id: 'calc-erro', aba: 'calculadora', descricao: 'Erro 500 ao calcular', mocks: { erroCalcular: 500 },
    preparar: async (p) => { await calcularSimples(p); await expect(p.getByRole('alert').filter({ hasText: /servidor/ }).first()).toBeVisible(); } },
  { id: 'calc-premissas-futuras', aba: 'calculadora', descricao: 'Modal de premissas futuras (422)', mocks: { premissas422: true },
    preparar: async (p) => { await calcularSimples(p); await expect(p.getByRole('dialog')).toBeVisible(); } },
  { id: 'calc-historico', aba: 'calculadora', descricao: 'Diálogo Histórico com um cálculo salvo',
    preparar: async (p) => { await calcularFluxoCompleto(p); await p.getByTestId('abrir-historico').click(); await expect(p.getByRole('dialog')).toBeVisible(); await expect(p.getByTestId('historico-reabrir').first()).toBeVisible(); } },
  { id: 'calc-compartilhar', aba: 'calculadora', descricao: 'Diálogo Compartilhar resultado',
    preparar: async (p) => { await calcularFluxoCompleto(p); await clicar(p, /Compartilhar/); await expect(p.getByRole('dialog')).toBeVisible(); } },
  { id: 'menu-gaveta', aba: 'calculadora', descricao: 'Gaveta de navegação (botão Mais / menu)', grupos: MOBILE,
    preparar: async (p) => { await clicar(p, 'Abrir menu'); await expect(p.getByRole('dialog', { name: 'Menu de seções' })).toBeVisible(); } },

  // ── Comparador ──
  { id: 'comparador-vazio', aba: 'comparador', descricao: 'Comparador, estado vazio' },
  { id: 'comparador-resultado', aba: 'comparador', descricao: 'Comparador com 3 cenários (dados sintéticos)',
    preparar: async (p) => { await clicar(p, 'Comparar Cenários'); await expect(p.getByText('Comparação de Cenários')).toBeVisible(); } },
  { id: 'comparador-premissas', aba: 'comparador', descricao: 'Modal de premissas do Comparador', mocks: { comparadorPremissas: true },
    preparar: async (p) => { await clicar(p, 'Comparar Cenários'); await expect(p.getByRole('dialog')).toBeVisible(); } },

  // ── Câmbio ──
  { id: 'cambio-vazio', aba: 'cambio', descricao: 'Câmbio e conversor' },
  { id: 'cambio-relatorio', aba: 'cambio', descricao: 'Relatório de câmbio (dados sintéticos)',
    preparar: async (p) => { await clicar(p, 'Gerar Relatório'); await p.waitForTimeout(300); } },
  { id: 'cambio-erro', aba: 'cambio', descricao: 'Relatório de câmbio com falha de rede', mocks: { erroDados: true },
    preparar: async (p) => { await clicar(p, 'Gerar Relatório'); await expect(p.getByRole('alert').first()).toBeVisible(); } },

  // ── PTAX (em "Mais") ──
  { id: 'ptax-vazio', aba: 'ptax', descricao: 'PTAX, estado vazio' },
  { id: 'ptax-resultado', aba: 'ptax', descricao: 'Dossiê PTAX + Conversão de Demonstrações Contábeis (bug do Android)',
    preparar: async (p) => { await extrairPtax(p); await p.getByLabel('Valor em USD').fill('100000'); } },
  { id: 'ptax-ajuda-boletim', aba: 'ptax', descricao: 'Modal "O que é cada boletim?"', preparar: (p) => clicar(p, /O que é cada boletim/) },
  { id: 'ptax-erro', aba: 'ptax', descricao: 'PTAX com falha de rede', mocks: { erroDados: true },
    preparar: async (p) => { await clicar(p, 'Extrair PTAX'); await expect(p.getByRole('alert').first()).toBeVisible(); } },

  // ── Tesouraria ──
  { id: 'tesouraria-vazio', aba: 'tesouraria', descricao: 'Tesouraria, estado vazio' },
  { id: 'contabil-vazio', aba: 'contabil', descricao: 'Contábil e débitos, estado vazio' },
  ...calculosTesouraria().map(({ nome, titulo, aba }): Tela => ({
    id: `tesouraria-${nome}`, aba, descricao: `${aba === 'contabil' ? 'Contábil' : 'Tesouraria'} · ${titulo} (resultado)`, preparar: (p) => tesouraria(p, titulo),
  })),

  // ── 12C ──
  { id: 'hp12c-entrada', aba: 'hp12c', descricao: 'Entrada da 12C (antes de abrir)' },
  { id: 'hp12c-aberta', aba: 'hp12c', descricao: '12C aberta (celular: tela cheia/gire; paisagem: teclado; desktop: modal)',
    grupos: ['celular', 'tablet', 'desktop', 'paisagem'],
    preparar: async (p) => { await clicar(p, /Entrar em modo 12C|Abrir a calculadora 12C/); await p.waitForTimeout(300); } },
  { id: 'hp12c-ajuda', aba: 'hp12c', descricao: 'Ajuda da 12C (busca e passo a passo)', grupos: ['tablet', 'desktop', 'paisagem'],
    preparar: async (p) => {
      await clicar(p, /Entrar em modo 12C|Abrir a calculadora 12C/);
      await clicar(p, 'Ajuda da 12C');
      await expect(p.getByRole('dialog').last()).toBeVisible();
    } },

  // ── Mais: Opções, WACC, Aposentadoria, Índices ──
  { id: 'opcoes-vazio', aba: 'opcoes', descricao: 'Opções, estado vazio' },
  { id: 'opcoes-resultado', aba: 'opcoes', descricao: 'Opções: estratégia simulada (API local)',
    preparar: async (p) => { await clicar(p, 'Simular estratégia'); await p.waitForTimeout(800); } },
  { id: 'wacc-vazio', aba: 'wacc', descricao: 'WACC, estado vazio' },
  { id: 'wacc-resultado', aba: 'wacc', descricao: 'WACC calculado (API local)',
    preparar: async (p) => {
      const setor = p.locator('main select').first();
      await setor.selectOption({ index: 1 });
      await p.getByLabel('Valor de mercado do patrimônio').fill('1000000');
      await p.getByLabel('Dívida bruta').fill('400000');
      await p.getByLabel('Custo da dívida pré-impostos').fill('12,5');
      await clicar(p, /Calcular WACC/);
      await p.waitForTimeout(800);
    } },
  { id: 'aposentadoria-vazio', aba: 'aposentadoria', descricao: 'Aposentadoria, estado vazio' },
  { id: 'aposentadoria-resultado', aba: 'aposentadoria', descricao: 'Aposentadoria simulada (API local)',
    preparar: async (p) => { await clicar(p, 'Simular Aposentadoria'); await p.waitForTimeout(1500); } },
  { id: 'indices', aba: 'indices', descricao: 'Índices / Admin com status sintético do cache' },

  // ── PWA ──
  { id: 'pwa-convite-instalar', aba: 'calculadora', descricao: 'Convite de instalação (beforeinstallprompt)', grupos: MOBILE,
    preparar: async (p) => {
      await p.evaluate(() => {
        const ev = new Event('beforeinstallprompt') as Event & { prompt?: () => Promise<void>; userChoice?: Promise<unknown> };
        ev.prompt = () => Promise.resolve();
        ev.userChoice = Promise.resolve({ outcome: 'dismissed', platform: 'web' });
        window.dispatchEvent(ev);
      });
      await p.waitForTimeout(200);
    } },
  { id: 'pwa-ios', aba: 'calculadora', descricao: 'iPhone: convite + folha "Instalar no iPhone"', grupos: MOBILE,
    antes: async (p) => {
      await p.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
      });
    },
    preparar: async (p) => {
      const instalar = p.getByRole('button', { name: /Instalar/ }).first();
      await instalar.click();
      await expect(p.getByRole('dialog')).toBeVisible();
    } },
  { id: 'offline', aba: 'calculadora', descricao: 'Aviso de sem conexão',
    preparar: async (p) => { await p.context().setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline'))); await p.waitForTimeout(200); } },
];

/**
 * Arquivos com diálogo/modal/folha → telas que os abrem (ou o motivo de não haver tela).
 * O teste de cobertura procura em src/ por DialogContent, role="dialog" e modais "fixed inset-0".
 */
export const COBERTURA_DIALOGOS: Record<string, string[] | { motivo: string }> = {
  'components/ui/dialog.tsx': ['calc-historico', 'calc-compartilhar', 'calc-importar-planilha'],
  'components/ui/flows-import-dialog.tsx': ['calc-importar-planilha'],
  'components/calculator/FuturePremisesModal.tsx': ['calc-premissas-futuras'],
  'components/calculator/HistoricoDialog.tsx': ['calc-historico'],
  'components/results/CompartilharDialog.tsx': ['calc-compartilhar'],
  'components/comparador/ComparadorPremisesModal.tsx': ['comparador-premissas'],
  'components/ptax/PtaxPanel.tsx': ['ptax-ajuda-boletim'],
  'components/hp12c/Hp12cPanel.tsx': ['hp12c-aberta'],
  'components/hp12c/AjudaPanel.tsx': ['hp12c-ajuda'],
  'components/pwa/IosInstallSheet.tsx': ['pwa-ios'],
  'pages/HomePage.tsx': ['menu-gaveta', 'calc-ajuda'],
};

/** Abas declaradas no código: NAV_ITEMS, VALID_TABS (App.tsx) e <TabsContent value> (HomePage.tsx). */
export function abasDoCodigo(): string[] {
  const nav = [...ler('lib/navItems.ts').matchAll(/key:\s*'([^']+)'/g)].map((m) => m[1]);
  const app = ler('App.tsx');
  const validas = [...(app.match(/VALID_TABS = new Set\(\[([\s\S]*?)\]\)/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const conteudos = [...ler('pages/HomePage.tsx').matchAll(/<TabsContent value="([^"]+)"/g)].map((m) => m[1]);
  return [...new Set([...nav, ...validas, ...conteudos])];
}
