import { INDICES_MENSAIS, NOVOS_MENSAIS } from '@/lib/indices';
import { enterCalcula } from '@/lib/enterCalcula';
import { hapticoErro } from '@/lib/haptico';
import React, { useState } from 'react';
import {
  Calculator, CalendarRange, Plus, Loader2, Info, Clock, TrendingDown,
  BarChart3, Percent, DollarSign, Sliders, RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NumberField, valorCampo } from '@/components/ui/number-field';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Section, Segmented, Panel } from '@/components/ui/instrumento';
import { DateInputBR } from '@/components/ui/date-input-br';
import { ActionBar } from '@/components/ui/action-bar';
import { FuturePremisesModal, FuturePremise } from './FuturePremisesModal';
import { SeletorSinal, SINAL_FLUXO } from '@/components/ui/seletor-sinal';
import { digitarComSinal, juntarSinal, semValor, separarSinal } from '@/lib/sinalValor';
import { FlowsEditor, FlowRow, linhasVazias } from '@/components/ui/flows-editor';
import {
  MODELO_AMORTIZACOES, MODELO_VALOR_PRESENTE, fluxosValidos, lerLinhaFluxo,
} from '@/lib/planilhaFluxos';
import { lerNumeroPtBr } from '@/lib/numeroPtBr';
import {
  runCalculation, CalculationResult, CalculationRequest,
  ThesisType, GracePeriodType, AmortizationSystem, Periodicity,
} from '@/lib/api';
import { INDEX_LABELS, BASIS_LABELS, formatCurrency, exibirSeData } from '@/lib/utils';
import { fmtBRL, fmtNum, fmtTaxa } from '@/lib/formatacao';
import { toAnnual, RateMode } from '@/lib/rateConversion';
import { hojeISO, somarMesesISO } from '@/lib/datas';
import axios from 'axios';
import { precarregarResultados } from '@/lib/precarga';
import { mensagemErro } from '@/lib/erros';
import type { FormSnapshot } from '@/lib/snapshot';
import { salvarNoHistorico, aoFalharHistorico } from '@/lib/historico';
import { resumirResultado, nomeTese } from '@/lib/resumo';
import { LinhaAcoes } from '@/components/ui/linha-acoes';

/** Pedido externo para preencher o formulário (histórico ou link). `id` muda a cada pedido. */
export interface PedidoRestaurar {
  id: number;
  snapshot: FormSnapshot;
  /** true = calcula em seguida ("reabrir"); false = só preenche ("duplicar"). */
  calcular: boolean;
}

interface CalculatorFormProps {
  onResult: (result: CalculationResult, snapshot: FormSnapshot) => void;
  /** Preenche o formulário (e opcionalmente calcula) a partir de um retrato salvo. */
  restaurar?: PedidoRestaurar | null;
  /** Botão do histórico, mostrado no cabeçalho do formulário. */
  acaoHistorico?: React.ReactNode;
  /** Chamado ao trocar de tese: o pai descarta o resultado da tese anterior. */
  onClear?: () => void;
  /** Entradas diferem das usadas no resultado exibido. */
  onObsoleto?: (obsoleto: boolean) => void;
  /** Avisa a tela quando o cálculo/consulta está em andamento (esqueleto do resultado). */
  onCalculando?: (calculando: boolean) => void;
}

function RateModeToggle({
  value,
  onChange,
}: {
  value: RateMode;
  onChange: (v: RateMode) => void;
}) {
  return (
    <Segmented
      aria-label="Periodicidade da taxa"
      value={value}
      onChange={onChange}
      className="segmentos-compacto shrink-0 w-32"
      options={[{ value: 'aa' as RateMode, label: 'a.a.' }, { value: 'am' as RateMode, label: 'a.m.' }]}
    />
  );
}

/* ── Thesis groups ── */
const CORRECTIONS_GROUP = [
  { value: 'CORRECAO_SIMPLES' as ThesisType, label: 'Simples', icon: TrendingDown, desc: 'Indexador' },
  { value: 'CORRECAO_COM_CARENCIA' as ThesisType, label: 'Carência', icon: Clock, desc: 'Período de graça' },
  { value: 'CORRECAO_COM_JUROS' as ThesisType, label: 'Juros', icon: Percent, desc: 'Remuneratórios' },
];

const ADVANCED_GROUP = [
  { value: 'VALOR_PRESENTE' as ThesisType, label: 'Valor Presente', icon: TrendingDown, desc: 'DCF' },
  { value: 'FLUXO_COMPLETO' as ThesisType, label: 'Fluxo Completo', icon: BarChart3, desc: 'SAC/Price/Bullet' },
];

const INDEX_OPTIONS = [
  { value: 'CDI', label: 'CDI', basis: [252, 360, 365] },
  { value: 'SELIC_META', label: 'Selic (Meta)', basis: [252, 360, 365] },
  { value: 'SELIC_OVER', label: 'Selic (Over)', basis: [252, 360, 365] },
  { value: 'IPCA', label: 'IPCA', basis: [360, 365] },
  { value: 'IGPM', label: 'IGP-M', basis: [360, 365] },
  { value: 'INCC', label: 'INCC', basis: [360, 365] },
  ...NOVOS_MENSAIS.map(i => ({ ...i, basis: [360, 365] })),
  { value: 'SOFR', label: 'SOFR (USD)', basis: [360] },
  { value: 'PREFIXADA', label: 'Pré-fixada', basis: [252, 360, 365] },
];

const DEFAULT_BASIS: Record<string, number> = {
  CDI: 252, SELIC_META: 252, SELIC_OVER: 252,
  SOFR: 360, PREFIXADA: 365, ...Object.fromEntries(INDICES_MENSAIS.map(i => [i, 365])),
};

// Datas pelo relógio local do usuário (toISOString daria a data UTC: "amanhã" à noite)
const QUICK_RANGES = [
  {
    label: 'YTD', tooltip: 'Início do ano até hoje',
    getDates: () => {
      const hoje = hojeISO();
      return { start: `${hoje.slice(0, 4)}-01-01`, end: hoje };
    },
  },
  {
    label: '12M', tooltip: 'Últimos 12 meses',
    getDates: () => {
      const hoje = hojeISO();
      return { start: somarMesesISO(hoje, -12), end: hoje };
    },
  },
  {
    label: '24M', tooltip: 'Últimos 24 meses',
    getDates: () => {
      const hoje = hojeISO();
      return { start: somarMesesISO(hoje, -24), end: hoje };
    },
  },
  {
    label: 'Max', tooltip: 'Desde 2000',
    getDates: () => ({ start: '2000-01-01', end: hojeISO() }),
  },
];

const GRACE_TYPE_LABELS: Record<GracePeriodType, string> = {
  A: 'A — Capitalização Total (juros ao saldo)',
  B: 'B — Sem Capitalização (saldo congelado)',
  C: 'C — Juros Pagos (principal preservado)',
  D: 'D — Personalizado',
};

const AMORT_SYSTEM_LABELS: Record<AmortizationSystem, string> = {
  SAC: 'SAC — Amortização Constante',
  PRICE: 'Price — Parcela Fixa',
  BULLET: 'Bullet — Pagamento no Vencimento',
};

const PERIODICITY_LABELS: Record<Periodicity, string> = {
  ANNUAL: 'Anual',
  SEMIANNUAL: 'Semestral',
  QUARTERLY: 'Trimestral',
  MONTHLY: 'Mensal',
};

const MESES_POR_PERIODO: Record<Periodicity, number> = { MONTHLY: 1, QUARTERLY: 3, SEMIANNUAL: 6, ANNUAL: 12 };

/** Unidade do período das parcelas, no plural: "meses", "trimestres"… */
const PERIODO_PLURAL: Record<Periodicity, string> = {
  MONTHLY: 'meses', QUARTERLY: 'trimestres', SEMIANNUAL: 'semestres', ANNUAL: 'anos',
};

/** Valor de fluxo em pt-BR: vírgula decimal, ponto de milhar ("-10.000" = −10.000). */
const lerValorFluxo = (v: unknown) => lerNumeroPtBr(semValor(v) ? '' : v);

const BASIS_TOOLTIPS: Record<number, string> = {
  252: 'Dias úteis (exclui sábados, domingos e feriados). Padrão para CDI e Selic.',
  360: 'Dias corridos com ano de 360 dias (convenção bancária). Padrão SOFR.',
  365: 'Dias corridos com ano de 365 dias (calendário real). Padrão para índices de preço.',
};

export function CalculatorForm({ onResult, onClear, onObsoleto, onCalculando, restaurar, acaoHistorico }: CalculatorFormProps) {
  // Controle de respostas atrasadas: só a requisição mais recente (e da tese atual) pode publicar resultado
  const requisicaoId = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => abortRef.current?.abort(), []);
  // Thesis
  const [thesis, setThesis] = useState<ThesisType>('CORRECAO_SIMPLES');

  // Common fields
  const [indexType, setIndexType] = useState('CDI');
  const [amount, setAmount] = useState<number>(0);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [basis, setBasis] = useState<number>(252);
  const [spreadMode, setSpreadMode] = useState<'none' | 'percentage' | 'additive'>('none');
  const [spreadValue, setSpreadValue] = useState<number>(0);
  // CDI/Selic: índices diários brasileiros (spread aditivo em 252 dias úteis)
  const isDailyBrIndex = indexType === 'CDI' || indexType === 'SELIC_META' || indexType === 'SELIC_OVER';
  const additiveBaseLabel = isDailyBrIndex ? '252 d.u.' : indexType === 'SOFR' ? 'ACT/360' : `dias corridos/${basis === 360 ? 360 : 365}`;
  const [prefixedRate, setPrefixedRate] = useState<number>(0);
  const [prefixedRateMode, setPrefixedRateMode] = useState<RateMode>('aa');
  // Amortizações (valor negativo) e aportes (positivo), em R$ ou % do saldo
  const [amortRows, setAmortRows] = useState<FlowRow[]>(() => linhasVazias(2, MODELO_AMORTIZACOES));
  const [amortTocados, setAmortTocados] = useState<Record<number, boolean>>({});
  const [amortTentouEnviar, setAmortTentouEnviar] = useState(false);
  const [premises, setPremises] = useState<FuturePremise[]>([]);
  const [premisesModal, setPremisesModal] = useState<{
    open: boolean; requiredFrom: string;
    lastAvailableRate: number | null; lastAvailableDate: string | null;
  }>({ open: false, requiredFrom: '', lastAvailableRate: null, lastAvailableDate: null });

  // T2 – DCF fields
  const [dcfRows, setDcfRows] = useState<FlowRow[]>(() => linhasVazias());
  /** Linhas que já perderam o foco (o erro só aparece depois disso ou ao calcular) */
  const [dcfTocados, setDcfTocados] = useState<Record<number, boolean>>({});
  const [dcfTentouEnviar, setDcfTentouEnviar] = useState(false);
  const [discountRate, setDiscountRate] = useState<number | undefined>(undefined);
  const [discountRateMode, setDiscountRateMode] = useState<RateMode>('aa');
  const [referenceDate, setReferenceDate] = useState('');
  const [hasPerpetuity, setHasPerpetuity] = useState(false);
  const [perpGrowth, setPerpGrowth] = useState<number | undefined>(undefined);
  const [perpGrowthMode, setPerpGrowthMode] = useState<RateMode>('aa');
  const [perpPeriodicity, setPerpPeriodicity] = useState<Periodicity>('ANNUAL');
  const [perpBase, setPerpBase] = useState('');

  // T3 – Grace period
  const [gracePeriodType, setGracePeriodType] = useState<GracePeriodType>('A');
  const [gracePeriodEndDate, setGracePeriodEndDate] = useState('');

  // T5 – Correção com Juros
  const [interestRate, setInterestRate] = useState<number>(0);
  const [interestRateMode, setInterestRateMode] = useState<RateMode>('aa');
  const [interestType, setInterestType] = useState<'SIMPLES' | 'COMPOSTA'>('COMPOSTA');
  const [simpleInterestBase, setSimpleInterestBase] = useState<'ORIGINAL' | 'CORRIGIDO'>('ORIGINAL');

  // T4 – Full flow
  const [amortizationSystem, setAmortizationSystem] = useState<AmortizationSystem>('SAC');
  const [remunerationRate, setRemunerationRate] = useState<number | undefined>(undefined);
  const [remunerationRateMode, setRemunerationRateMode] = useState<RateMode>('aa');
  const [numberOfPeriods, setNumberOfPeriods] = useState<number>(12);
  const [installmentPeriodicity, setInstallmentPeriodicity] = useState<Periodicity>('MONTHLY');
  const [hasGracePeriod, setHasGracePeriod] = useState(false);
  const [ffGracePeriodType, setFfGracePeriodType] = useState<GracePeriodType>('A');
  /** Carência em períodos da parcela (meses, trimestres…) */
  const [ffGracePeriodMonths, setFfGracePeriodMonths] = useState<number>(0);

  const [loading, setLoading] = useState(false);
  React.useEffect(() => { onCalculando?.(loading); }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const [avisoHistorico, setAvisoHistorico] = useState<string | null>(null);
  React.useEffect(() => aoFalharHistorico(setAvisoHistorico), []);
  const [error, setError] = useState<string | null>(null);

  const selectedIndex = INDEX_OPTIONS.find(o => o.value === indexType)!;

  /** Descarta a requisição em andamento; o resultado já exibido fica (com o aviso de desatualizado). */
  const cancelarEmAndamento = () => {
    requisicaoId.current += 1;
    abortRef.current?.abort();
    setLoading(false);
    setError(null);
  };

  /** Invalida requisição em andamento e o resultado exibido (limpar, trocar tese). */
  const invalidar = () => {
    cancelarEmAndamento();
    retratoCalculado.current = null;
    onClear?.();
  };

  const handleIndexChange = (val: string) => {
    if (val !== indexType) cancelarEmAndamento();
    setIndexType(val);
    setBasis(DEFAULT_BASIS[val] || 365);
    setSpreadMode('none');
    setSpreadValue(0);
  };

  const handleThesisChange = (t: ThesisType) => {
    if (t === thesis) return;
    // invalida qualquer cálculo em andamento e limpa o resultado da tese anterior
    invalidar();
    setThesis(t);
  };

  const resetForm = () => {
    invalidar();
    setThesis('CORRECAO_SIMPLES');
    setIndexType('CDI');
    setAmount(0);
    setStartDate('');
    setEndDate('');
    setBasis(252);
    setSpreadMode('none');
    setSpreadValue(0);
    setPrefixedRate(0);
    setPrefixedRateMode('aa');
    setAmortRows(linhasVazias(2, MODELO_AMORTIZACOES));
    setAmortTocados({});
    setAmortTentouEnviar(false);
    setPremises([]);
    setDcfRows(linhasVazias());
    setDcfTocados({});
    setDcfTentouEnviar(false);
    setDiscountRate(undefined);
    setDiscountRateMode('aa');
    setReferenceDate('');
    setHasPerpetuity(false);
    setPerpGrowth(undefined);
    setPerpGrowthMode('aa');
    setPerpPeriodicity('ANNUAL');
    setPerpBase('');
    setGracePeriodType('A');
    setGracePeriodEndDate('');
    setInterestRate(0);
    setInterestRateMode('aa');
    setInterestType('COMPOSTA');
    setAmortizationSystem('SAC');
    setRemunerationRate(undefined);
    setRemunerationRateMode('aa');
    setNumberOfPeriods(12);
    setInstallmentPeriodicity('MONTHLY');
    setHasGracePeriod(false);
    setFfGracePeriodType('A');
    setFfGracePeriodMonths(0);
    setError(null);
  };

  // ── Fluxos (Valor Presente e amortizações): mesma regra do editor e da planilha ──
  const erroLinhaFluxo = (i: number): string | undefined => {
    const r = dcfRows[i];
    const leitura = r ? lerLinhaFluxo(r, MODELO_VALOR_PRESENTE) : null;
    return leitura?.tipo === 'erro' ? leitura.mensagem : undefined;
  };
  const erroLinhaVisivel = (i: number) => (dcfTentouEnviar || dcfTocados[i] ? erroLinhaFluxo(i) : undefined);

  const fluxosDcf = (): { date: string; amount: number }[] =>
    fluxosValidos(dcfRows, MODELO_VALOR_PRESENTE).map(f => ({ date: f.date, amount: f.valor }));

  const erroLinhaAmort = (i: number): string | undefined => {
    const r = amortRows[i];
    const leitura = r ? lerLinhaFluxo(r, MODELO_AMORTIZACOES) : null;
    return leitura?.tipo === 'erro' ? leitura.mensagem : undefined;
  };
  const erroLinhaAmortVisivel = (i: number) => (amortTentouEnviar || amortTocados[i] ? erroLinhaAmort(i) : undefined);
  const lancamentosAmort = fluxosValidos(amortRows, MODELO_AMORTIZACOES);

  const leituraBasePerpetuidade = lerValorFluxo(perpBase);
  const crescimentoPerpetuidade = perpGrowth ?? NaN;

  const calcT4GraceEndDate = (): string => {
    if (!startDate || ffGracePeriodMonths <= 0) return '';
    return somarMesesISO(startDate, ffGracePeriodMonths * MESES_POR_PERIODO[installmentPeriodicity]);
  };

  /** Retrato de todos os campos (histórico e link). */
  const tirarSnapshot = (): FormSnapshot => ({
    thesis, indexType: indexType as FormSnapshot['indexType'], amount, startDate, endDate,
    basis: basis as FormSnapshot['basis'], spreadMode, spreadValue, prefixedRate, prefixedRateMode,
    amortRows, premises, dcfRows, discountRate, discountRateMode, referenceDate, hasPerpetuity,
    perpGrowth, perpGrowthMode, perpPeriodicity, perpBase, gracePeriodType, gracePeriodEndDate,
    interestRate, interestRateMode, interestType, simpleInterestBase, amortizationSystem, remunerationRate,
    remunerationRateMode, numberOfPeriods, installmentPeriodicity, hasGracePeriod,
    ffGracePeriodType, ffGracePeriodMonths,
  });

  // Resultado desatualizado: entradas atuais diferem das usadas no último cálculo exibido
  const retratoCalculado = React.useRef<string | null>(null);
  const chaveEntradas = JSON.stringify(tirarSnapshot());
  // Mexeu nas entradas: o erro anterior deixa de valer
  React.useEffect(() => { setError(null); }, [chaveEntradas]);
  React.useEffect(() => {
    onObsoleto?.(retratoCalculado.current !== null && retratoCalculado.current !== chaveEntradas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveEntradas]);

  const aplicarSnapshot = (n: FormSnapshot) => {
    requisicaoId.current += 1;
    abortRef.current?.abort();
    setLoading(false);
    setError(null);
    setThesis(n.thesis); setIndexType(n.indexType); setAmount(n.amount);
    setStartDate(n.startDate); setEndDate(n.endDate); setBasis(n.basis);
    setSpreadMode(n.spreadMode); setSpreadValue(n.spreadValue);
    setPrefixedRate(n.prefixedRate); setPrefixedRateMode(n.prefixedRateMode);
    setAmortRows(n.amortRows.length ? n.amortRows : linhasVazias(2, MODELO_AMORTIZACOES));
    setAmortTocados({}); setAmortTentouEnviar(false);
    setPremises(n.premises);
    setDcfRows(n.dcfRows.length ? n.dcfRows : linhasVazias());
    setDcfTocados({}); setDcfTentouEnviar(false);
    setDiscountRate(n.discountRate); setDiscountRateMode(n.discountRateMode);
    setReferenceDate(n.referenceDate); setHasPerpetuity(n.hasPerpetuity);
    setPerpGrowth(n.perpGrowth); setPerpGrowthMode(n.perpGrowthMode);
    setPerpPeriodicity(n.perpPeriodicity); setPerpBase(n.perpBase);
    setGracePeriodType(n.gracePeriodType); setGracePeriodEndDate(n.gracePeriodEndDate);
    setInterestRate(n.interestRate); setInterestRateMode(n.interestRateMode); setInterestType(n.interestType); setSimpleInterestBase(n.simpleInterestBase ?? 'ORIGINAL');
    setAmortizationSystem(n.amortizationSystem);
    setRemunerationRate(n.remunerationRate); setRemunerationRateMode(n.remunerationRateMode);
    setNumberOfPeriods(n.numberOfPeriods); setInstallmentPeriodicity(n.installmentPeriodicity);
    setHasGracePeriod(n.hasGracePeriod); setFfGracePeriodType(n.ffGracePeriodType);
    setFfGracePeriodMonths(n.ffGracePeriodMonths);
  };

  // Pedido externo (histórico/link): preenche agora e, se pedido, calcula depois que os estados assentarem
  const [calcularApos, setCalcularApos] = useState(0);
  const ultimoPedido = React.useRef(0);
  React.useEffect(() => {
    if (!restaurar || restaurar.id === ultimoPedido.current) return;
    ultimoPedido.current = restaurar.id;
    aplicarSnapshot(restaurar.snapshot);
    onClear?.();
    if (restaurar.calcular) setCalcularApos(restaurar.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurar]);
  React.useEffect(() => {
    if (calcularApos) { setCalcularApos(0); void submit(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calcularApos]);

  const buildRequest = (withPremises: FuturePremise[] = premises): CalculationRequest => {
    const base: CalculationRequest = {
      thesisType: thesis,
      startDate: startDate + 'T12:00:00',
      endDate: endDate ? endDate + 'T12:00:00' : startDate + 'T12:00:00',
      indexType: indexType as any,
      dayCountBasis: basis,
      currency: indexType === 'SOFR' ? 'USD' : 'BRL',
      initialAmount: 0,
    };

    if (thesis === 'VALOR_PRESENTE') {
      const fluxos = fluxosDcf();
      return {
        ...base,
        initialAmount: fluxos.reduce((s, f) => s + f.amount, 0),
        cashFlows: fluxos.map(f => ({
          date: f.date + 'T12:00:00',
          amount: f.amount,
        })),
        discountRate: toAnnual(discountRate ?? 0, discountRateMode),
        referenceDate: referenceDate
          ? referenceDate + 'T12:00:00'
          : base.startDate,
        dayCountBasis: basis,
        perpetuity: hasPerpetuity
          ? {
              growthRate: toAnnual(crescimentoPerpetuidade, perpGrowthMode),
              periodicity: perpPeriodicity,
              baseCashFlow: leituraBasePerpetuidade.tipo === 'ok' ? leituraBasePerpetuidade.valor : undefined,
            }
          : undefined,
      };
    }

    if (thesis === 'FLUXO_COMPLETO') {
      const graceEnd = hasGracePeriod ? calcT4GraceEndDate() : undefined;
      return {
        ...base,
        initialAmount: amount,
        amortizationSystem,
        remunerationRate: toAnnual(remunerationRate ?? 0, remunerationRateMode),
        numberOfPeriods,
        installmentPeriodicity,
        gracePeriod: hasGracePeriod && graceEnd
          ? { type: ffGracePeriodType, endDate: graceEnd + 'T12:00:00' }
          : undefined,
      };
    }

    // T1, T3, T5
    const req: CalculationRequest = {
      ...base,
      initialAmount: amount,
      prefixedRate: indexType === 'PREFIXADA' ? toAnnual(prefixedRate, prefixedRateMode) : undefined,
      spread: spreadMode !== 'none'
        ? {
            mode: spreadMode,
            value: spreadValue,
            // CDI/Selic + taxa: Fator de Spread B3 em 252 dias úteis
            additiveBase: spreadMode === 'additive' && isDailyBrIndex ? 252 : undefined,
          }
        : undefined,
      // Valor negativo = amortização (sai do saldo); positivo = aporte (entra no saldo)
      amortizations: lancamentosAmort.map(f => ({
        date: f.date + 'T12:00:00',
        type: f.unit === '%' ? 'PERCENTAGE' : 'FIXED',
        value: Math.abs(f.valor),
        direction: f.valor < 0 ? 'OUT' : 'IN',
      })),
      futurePremises: withPremises.map(p => ({
        startDate: p.startDate + 'T12:00:00',
        endDate: p.endDate + 'T12:00:00',
        rate: p.rate,
      })),
    };

    if (thesis === 'CORRECAO_COM_CARENCIA' && gracePeriodEndDate) {
      req.gracePeriod = {
        type: gracePeriodType,
        endDate: gracePeriodEndDate + 'T12:00:00',
      };
    }

    if (thesis === 'CORRECAO_COM_JUROS') {
      req.interestRate = toAnnual(interestRate, interestRateMode);
      req.interestType = interestType;
      if (interestType === 'SIMPLES') req.simpleInterestBase = simpleInterestBase;
    }

    return req;
  };

  /** Campos numéricos com texto inválido (NaN), só os visíveis na tese atual, com a seção que os contém. */
  const camposInvalidos = (): { secao: string; nome: string }[] => {
    const lista: { secao: string; nome: string; v: number | undefined }[] = [];
    if (thesis === 'VALOR_PRESENTE') {
      lista.push({ secao: 'params', nome: 'Taxa de desconto', v: discountRate });
      if (hasPerpetuity) lista.push({ secao: 'params', nome: 'Crescimento da perpetuidade', v: perpGrowth });
    } else if (thesis === 'FLUXO_COMPLETO') {
      lista.push({ secao: 'params', nome: 'Principal', v: amount }, { secao: 'params', nome: 'Taxa de remuneração', v: remunerationRate },
        { secao: 'params', nome: 'Número de parcelas', v: numberOfPeriods });
      if (hasGracePeriod) lista.push({ secao: 'params', nome: 'Duração da carência', v: ffGracePeriodMonths });
    } else {
      lista.push({ secao: 'montante', nome: 'Montante inicial', v: amount });
      if (indexType === 'PREFIXADA') lista.push({ secao: 'params', nome: 'Taxa pré-fixada', v: prefixedRate });
      if (spreadMode !== 'none') lista.push({ secao: 'montante', nome: 'Spread', v: spreadValue });
      if (thesis === 'CORRECAO_COM_JUROS') lista.push({ secao: 'juros', nome: 'Taxa de juros', v: interestRate });
    }
    return lista.filter(c => typeof c.v === 'number' && Number.isNaN(c.v));
  };

  /** "Preencha: montante inicial e data final." (null quando nada falta). */
  const faltando = (campos: [nome: string, preenchido: boolean][]): string | null => {
    const nomes = campos.filter(([, ok]) => !ok).map(([nome]) => nome);
    if (!nomes.length) return null;
    return `Preencha: ${nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0]}.`;
  };

  const validate = (): string | null => {
    // Entrada inválida NUNCA vira 0: bloqueia mesmo com a seção recolhida (abre a seção com o erro)
    const invalidos = camposInvalidos();
    if (invalidos.length) {
      const secoes = Array.from(new Set(invalidos.map(c => c.secao)));
      setAbertas(a => Array.from(new Set([...a, ...secoes])));
      return `Corrija o campo inválido: ${invalidos.map(c => c.nome).join(', ')}.`;
    }
    if (thesis === 'VALOR_PRESENTE') {
      if (dcfRows.some((_, i) => erroLinhaFluxo(i))) return 'Corrija os fluxos de caixa destacados.';
      if (!fluxosDcf().length) return 'Adicione ao menos um fluxo de caixa.';
      if (discountRate === undefined) return 'Informe a taxa de desconto (pode ser 0).';
      if (!startDate) return 'Informe a data de referência.';
      if (hasPerpetuity) {
        if (!Number.isFinite(crescimentoPerpetuidade)) return 'Informe o crescimento da perpetuidade (pode ser 0).';
        if (toAnnual(crescimentoPerpetuidade, perpGrowthMode) >= toAnnual(discountRate, discountRateMode)) {
          return 'Na perpetuidade, a taxa de desconto precisa ser maior que o crescimento.';
        }
        if (leituraBasePerpetuidade.tipo === 'erro') return `Fluxo base da perpetuidade: ${leituraBasePerpetuidade.mensagem}`;
      }
      return null;
    }
    if (thesis === 'FLUXO_COMPLETO') {
      if (!amount || amount <= 0) return 'Informe o valor do principal.';
      if (remunerationRate === undefined) return 'Informe a taxa de remuneração (pode ser 0).';
      if (!numberOfPeriods || numberOfPeriods <= 0) return 'Informe o número de períodos.';
      if (!startDate) return 'Informe a data de início.';
      return null;
    }
    // T1, T3, T5: lançamentos de amortizações e aportes com erro bloqueiam o cálculo
    if (amortRows.some((_, i) => erroLinhaAmort(i))) return 'Corrija os lançamentos de amortizações e aportes destacados.';
    const basicos: [string, boolean][] = [['montante inicial', amount > 0], ['data inicial', !!startDate], ['data final', !!endDate]];
    if (thesis === 'CORRECAO_COM_JUROS') {
      return faltando([...basicos, ['taxa de juros', interestRate > 0]]);
    }
    return faltando(basicos);
  };

  const submit = async (withPremises: FuturePremise[] = premises) => {
    if (thesis === 'VALOR_PRESENTE') setDcfTentouEnviar(true);
    if (thesis !== 'VALOR_PRESENTE' && thesis !== 'FLUXO_COMPLETO') setAmortTentouEnviar(true);
    const validationError = validate();
    if (validationError) {
      hapticoErro();
      setError(validationError);
      // leva o primeiro campo com erro à vista (a barra fixa mostra a mensagem)
      (document.activeElement as HTMLElement | null)?.blur?.(); // mostra o erro do campo que estava em edição
      window.setTimeout(() => {
        const el = document.querySelector<HTMLElement>('[aria-invalid="true"]');
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el?.focus({ preventScroll: true });
      }, 60);
      return;
    }

    setLoading(true);
    setError(null);
    abortRef.current?.abort();
    const controle = new AbortController();
    abortRef.current = controle;
    const meuId = ++requisicaoId.current;
    const atual = () => meuId === requisicaoId.current;

    try {
      // O chunk do resultado carrega em paralelo à requisição: a tela de resultado já nasce pronta
      const [result] = await Promise.all([
        runCalculation(buildRequest(withPremises), controle.signal),
        precarregarResultados().catch(() => undefined),
      ]);
      if (!atual()) return; // resposta atrasada (tese trocada ou novo cálculo): ignora
      const retrato = tirarSnapshot();
      retratoCalculado.current = JSON.stringify(retrato);
      onObsoleto?.(false);
      onResult(result, retrato);
      // histórico local (só neste aparelho); falha de armazenamento nunca atrapalha o cálculo
      const resumo = resumirResultado(result);
      setAvisoHistorico(null);
      void salvarNoHistorico({
        tese: retrato.thesis,
        titulo: `${nomeTese(retrato.thesis)} · ${retrato.thesis === 'VALOR_PRESENTE' || retrato.thesis === 'FLUXO_COMPLETO' ? 'fluxo' : INDEX_LABELS[retrato.indexType] ?? retrato.indexType}`,
        resumo: resumo.linha,
        snapshot: retrato,
      });
    } catch (err: any) {
      if (!atual()) return;
      if (axios.isAxiosError(err) && err.response?.status === 422 && err.response.data?.premisesRequiredFrom) {
        const data = err.response.data;
        setPremisesModal({
          open: true,
          requiredFrom: data.premisesRequiredFrom,
          lastAvailableRate: data.lastAvailableRate ?? null,
          lastAvailableDate: data.lastAvailableDate ?? null,
        });
      } else {
        hapticoErro();
        setError(mensagemErro(err, 'Erro ao calcular.') || null);
      }
    } finally {
      if (atual()) setLoading(false);
    }
  };

  const handleConfirmPremises = async () => {
    setPremisesModal(m => ({ ...m, open: false }));
    await submit(premises);
  };

  const isT2 = thesis === 'VALOR_PRESENTE';
  const isT3 = thesis === 'CORRECAO_COM_CARENCIA';
  const isT4 = thesis === 'FLUXO_COMPLETO';
  const isT5 = thesis === 'CORRECAO_COM_JUROS';
  const isStandardCorrection = !isT2 && !isT4;



  // ── Seções numeradas (mockup 02): quais estão abertas e o resumo de cada uma quando fechada ──
  const [abertas, setAbertas] = useState<string[]>(['tese', 'params']);
  const idsSecoes = [
    'tese', 'params',
    ...(isStandardCorrection ? ['montante'] : []),
    ...(isT3 ? ['carencia'] : []),
    ...(isT5 ? ['juros'] : []),
    ...(isStandardCorrection ? ['avancado'] : []),
  ];
  const sec = (id: string, titulo: string, resumo: string) => ({
    id,
    titulo,
    resumo,
    n: String(idsSecoes.indexOf(id) + 1).padStart(2, '0'),
    aberta: abertas.includes(id),
    onAlternar: () => setAbertas(a => (a.includes(id) ? a.filter(x => x !== id) : [...a, id])),
  });
  const dataCurta = (iso: string) => (iso ? exibirSeData(iso) : '—');
  const moedaMontante = indexType === 'SOFR' ? 'USD' : 'R$';
  const rotuloIndice = INDEX_LABELS[indexType] ?? indexType;
  const todasTeses = [...CORRECTIONS_GROUP, ...ADVANCED_GROUP];
  const resumoTese = `${todasTeses.find(t => t.value === thesis)?.label ?? ''} · ${todasTeses.find(t => t.value === thesis)?.desc ?? ''}`;
  const resumoParams = isT4
    ? `${amount > 0 ? `${fmtBRL(amount)} · ` : ''}${AMORT_SYSTEM_LABELS[amortizationSystem].split(' — ')[0]} · ${numberOfPeriods} ${PERIODO_PLURAL[installmentPeriodicity]}`
    : isT2
      ? `ref ${dataCurta(referenceDate || startDate)} · ${discountRate === undefined ? 'taxa —' : `${fmtTaxa(discountRate)} ${discountRateMode === 'aa' ? 'a.a.' : 'a.m.'}`} · ${fluxosDcf().length} fluxo${fluxosDcf().length === 1 ? '' : 's'}`
      : `${rotuloIndice} · ${BASIS_LABELS[basis] ?? basis} · ${dataCurta(startDate)} → ${dataCurta(endDate)}`;
  const resumoMontante = `${amount > 0 ? (indexType === 'SOFR' ? `USD ${fmtNum(amount)}` : fmtBRL(amount)) : `${moedaMontante} —`} · ${
    spreadMode === 'percentage' ? `${fmtTaxa(spreadValue)} do ${rotuloIndice}`
      : spreadMode === 'additive' ? `${rotuloIndice} + ${fmtTaxa(spreadValue)} a.a.`
        : 'sem spread'}`;
  const resumoCarencia = `${GRACE_TYPE_LABELS[gracePeriodType].split(' — ')[0]} · até ${dataCurta(gracePeriodEndDate)}`;
  const resumoJuros = interestRate > 0
    ? `${fmtTaxa(interestRate)} ${interestRateMode === 'aa' ? 'a.a.' : 'a.m.'} · ${interestType === 'SIMPLES' ? 'simples' : 'composta'}`
    : 'taxa —';
  const resumoAvancado = lancamentosAmort.length > 0
    ? `${lancamentosAmort.length} lançamento${lancamentosAmort.length > 1 ? 's' : ''}`
    : 'nenhum evento';

  return (
    <>
      <Card className="animate-fade-in bg-transparent border-0">
        <CardHeader className="p-0 pb-3">
          {/* mr-11: espaço do botão "Como usar" (absoluto, no canto da barra lateral) */}
          <LinhaAcoes
            empilhar={false}
            className="mr-11"
            titulo={
              <CardTitle className="lbl flex items-center gap-2">
                <Calculator className="h-4 w-4 text-primary" aria-hidden="true" />
                Parâmetros do cálculo
              </CardTitle>
            }
            acoes={acaoHistorico}
          />
        </CardHeader>
        <CardContent className="space-y-0 p-0" onKeyDown={enterCalcula(() => { if (!loading) void submit(); })}>
          <div className="grid gap-2">

            {/* ═══════════════════════════════════════════════════════════════
                SEÇÃO 1: TESE DE CÁLCULO
            ═══════════════════════════════════════════════════════════════ */}
            <Section {...sec('tese', 'Tese de Cálculo', resumoTese)}>
                <div className="grid gap-1.5">
                  <span className="lbl text-primary">Correções</span>
                  <Segmented
                    aria-label="Tese de correção"
                    value={thesis}
                    onChange={handleThesisChange}
                    options={CORRECTIONS_GROUP.map(o => ({ value: o.value, label: o.label, dica: o.desc }))}
                  />
                </div>
                <div className="grid gap-1.5">
                  <span className="lbl text-primary">Análise avançada</span>
                  <Segmented
                    aria-label="Tese de análise avançada"
                    value={thesis}
                    onChange={handleThesisChange}
                    options={ADVANCED_GROUP.map(o => ({ value: o.value, label: o.label, dica: o.desc }))}
                  />
                </div>
              </Section>

            {/* ═══════════════════════════════════════════════════════════════
                SEÇÃO 2: PARÂMETROS PRINCIPAIS (campos dinâmicos por tese)
            ═══════════════════════════════════════════════════════════════ */}
            <Section {...sec('params', isT4 ? 'Fluxo Completo' : isT2 ? 'Valor Presente (DCF)' : 'Indexador e Período', resumoParams)}>

                {/* ── T2: Valor Presente (DCF) ── */}
                {isT2 && (
                  <>
                    <div className="space-y-1.5">
                      <Label>Data de Referência</Label>
                      <DateInputBR
                        value={referenceDate || startDate}
                        onChange={(iso) => { setReferenceDate(iso); setStartDate(iso); }}
                      />
                      <p className="text-xs text-muted-foreground">Data base para o desconto (geralmente hoje). Fluxo nesta data entra sem desconto (ex.: preço pago).</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Taxa de Desconto ({discountRateMode === 'aa' ? '% a.a.' : '% a.m.'})</Label>
                      <div className="flex gap-2">
                        <NumberField
 bloquearInvalido
                          tipo="taxa" min={0} aria-label="Taxa de desconto"
                          value={discountRate}
                          onValueChange={setDiscountRate}
                          placeholder={discountRateMode === 'aa' ? 'ex: 12,5' : 'ex: 0,95'}
                          className="font-mono" wrapperClassName="flex-1"
                        />
                        <RateModeToggle value={discountRateMode} onChange={setDiscountRateMode} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="flex items-center gap-1">
                        Base de Cálculo
                        <span className="inline-flex" title="Define como os dias do período são contados para cálculo de juros.">
                          <Info className="h-3 w-3 text-muted-foreground" />
                        </span>
                      </Label>
                      <Segmented
                        aria-label="Base de cálculo"
                        variante="chips"
                        value={basis}
                        onChange={setBasis}
                        options={[252, 360, 365].map(b => ({ value: b, label: BASIS_LABELS[b], title: BASIS_TOOLTIPS[b] }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>
                        Fluxos de Caixa
                        {fluxosDcf().length > 0 && <Badge variant="secondary" className="ml-2">{fluxosDcf().length}</Badge>}
                      </Label>
                      <FlowsEditor
                        rows={dcfRows}
                        onChange={setDcfRows}
                        erroLinha={erroLinhaVisivel}
                        onBlurLinha={i => setDcfTocados(t => (t[i] ? t : { ...t, [i]: true }))}
                        modelo={MODELO_VALOR_PRESENTE}
                      />
                      {fluxosDcf().length > 0 && (
                        <div className="text-xs text-muted-foreground">
                          Total nominal: {formatCurrency(fluxosDcf().reduce((s, f) => s + f.amount, 0))}
                        </div>
                      )}
                    </div>

                    {/* Perpetuidade (valor terminal de Gordon) */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox" id="dcf-perpetuity"
                          checked={hasPerpetuity}
                          onChange={e => setHasPerpetuity(e.target.checked)}
                          className="h-4 w-4 rounded border-border"
                        />
                        <Label htmlFor="dcf-perpetuity" className="cursor-pointer">Perpetuidade (valor terminal)</Label>
                      </div>
                      {hasPerpetuity && (
                        <div className="pl-6 space-y-3 border-l-2 border-cyan-500/30">
                          <div className="space-y-1.5">
                            <Label className="text-sm">Crescimento na perpetuidade ({perpGrowthMode === 'aa' ? '% a.a.' : '% a.m.'})</Label>
                            <div className="flex gap-2">
                              <NumberField
 bloquearInvalido
                                tipo="taxa" negativo aria-label="Crescimento na perpetuidade"
                                value={perpGrowth}
                                onValueChange={setPerpGrowth}
                                placeholder={perpGrowthMode === 'aa' ? 'ex: 3' : 'ex: 0,25'}
                                className="font-mono" wrapperClassName="flex-1"
                              />
                              <RateModeToggle value={perpGrowthMode} onChange={setPerpGrowthMode} />
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-sm">Periodicidade do fluxo</Label>
                            <Select value={perpPeriodicity} onValueChange={v => setPerpPeriodicity(v as Periodicity)}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {(Object.keys(PERIODICITY_LABELS) as Periodicity[]).map(p => (
                                  <SelectItem key={p} value={p}>{PERIODICITY_LABELS[p]}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-sm">
                              Fluxo base <span className="text-muted-foreground font-normal">(opcional)</span>
                            </Label>
                            <div className="flex flex-wrap gap-2">
                              <SeletorSinal
                                aria-label="Sinal do fluxo base" className="grow basis-[136px]" rotulos={SINAL_FLUXO}
                                negativo={separarSinal(perpBase).negativo}
                                onChange={n => setPerpBase(juntarSinal(n, separarSinal(perpBase).texto))}
                              />
                              <Input
                                type="text" inputMode="decimal" autoComplete="off" aria-label="Fluxo base"
                                value={separarSinal(perpBase).texto}
                                onChange={e => setPerpBase(digitarComSinal(perpBase, e.target.value))}
                                aria-invalid={leituraBasePerpetuidade.tipo === 'erro' ? true : undefined}
                                placeholder="padrão: último fluxo"
                                className="grow basis-[180px] min-w-0 font-mono tabular-nums text-base"
                              />
                            </div>
                            {leituraBasePerpetuidade.tipo === 'erro' && (
                              <p className="text-xs text-erro">{leituraBasePerpetuidade.mensagem}</p>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            O fluxo base se repete a cada período após o último fluxo, crescendo g.
                            Valor terminal na data do último fluxo = fluxo base × (1 + g) ÷ (taxa − g), com as taxas equivalentes ao período.
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* ── T4: Fluxo Completo ── */}
                {isT4 && (
                  <>
                    <div className="space-y-1.5">
                      <Label>Principal</Label>
                      <NumberField
 bloquearInvalido
                        tipo="monetario" prefixo="R$ " aria-label="Principal"
                        placeholder="R$ 100.000,00"
                        value={valorCampo(amount)}
                        onValueChange={v => setAmount(v ?? 0)}
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Data Inicial (Emissão)</Label>
                      <DateInputBR value={startDate} onChange={setStartDate} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Taxa de Remuneração ({remunerationRateMode === 'aa' ? '% a.a.' : '% a.m.'})</Label>
                      <div className="flex gap-2">
                        <NumberField
 bloquearInvalido
                          tipo="taxa" min={0} aria-label="Taxa de remuneração"
                          value={remunerationRate}
                          onValueChange={setRemunerationRate}
                          placeholder={remunerationRateMode === 'aa' ? 'ex: 12,5' : 'ex: 0,95'}
                          className="font-mono" wrapperClassName="flex-1"
                        />
                        <RateModeToggle value={remunerationRateMode} onChange={setRemunerationRateMode} />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Periodicidade</Label>
                        <Select value={installmentPeriodicity} onValueChange={v => setInstallmentPeriodicity(v as Periodicity)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL'] as Periodicity[]).map(p => (
                              <SelectItem key={p} value={p}>{PERIODICITY_LABELS[p]}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Nº de parcelas</Label>
                        <NumberField
 bloquearInvalido
                          tipo="inteiro" min={1} max={600} aria-label="Número de parcelas"
                          value={valorCampo(numberOfPeriods)}
                          onValueChange={v => setNumberOfPeriods(v ?? 0)}
                          className="font-mono"
                        />
                      </div>
                    </div>
                    {installmentPeriodicity !== 'MONTHLY' && (
                      <p className="text-xs text-muted-foreground -mt-2">
                        Prazo de {numberOfPeriods * MESES_POR_PERIODO[installmentPeriodicity]} meses; a taxa vira a equivalente ao período.
                      </p>
                    )}
                    <div className="space-y-2">
                      <Label>Sistema de Amortização</Label>
                      <Segmented
                        aria-label="Sistema de Amortização"
                        value={amortizationSystem}
                        onChange={(v: AmortizationSystem) => setAmortizationSystem(v)}
                        className="segmentos-1col"
                        options={(['SAC', 'PRICE', 'BULLET'] as AmortizationSystem[]).map(sys => ({ value: sys, label: AMORT_SYSTEM_LABELS[sys] }))}
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox" id="ff-grace"
                          checked={hasGracePeriod}
                          onChange={e => setHasGracePeriod(e.target.checked)}
                          className="h-4 w-4 rounded border-border"
                        />
                        <Label htmlFor="ff-grace" className="cursor-pointer">Período de Carência</Label>
                      </div>
                      {hasGracePeriod && (
                        <div className="pl-6 space-y-3 border-l-2 border-orange-500/30">
                          <div className="space-y-1.5">
                            <Label className="text-sm">Duração da Carência ({PERIODO_PLURAL[installmentPeriodicity]})</Label>
                            <NumberField
 bloquearInvalido
                              tipo="inteiro" min={0} max={Math.max(0, numberOfPeriods - 1)} aria-label="Duração da carência"
                              value={valorCampo(ffGracePeriodMonths)}
                              onValueChange={v => setFfGracePeriodMonths(v ?? 0)}
                              className="font-mono"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-sm">Tipo de Carência</Label>
                            <Select value={ffGracePeriodType} onValueChange={v => setFfGracePeriodType(v as GracePeriodType)}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {(Object.keys(GRACE_TYPE_LABELS) as GracePeriodType[]).map(t => (
                                  <SelectItem key={t} value={t}>{GRACE_TYPE_LABELS[t]}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* ── T1/T3/T5: Standard Correction Form ── */}
                {isStandardCorrection && (
                  <>
                    {/* Indexador */}
                    <div className="space-y-1.5">
                      <Label>Indexador</Label>
                      <Select value={indexType} onValueChange={handleIndexChange}>
                        <SelectTrigger className="text-base font-medium">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {INDEX_OPTIONS.map(o => (
                            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Base de Cálculo */}
                    <div className="space-y-2">
                      <Label className="flex items-center gap-1">
                        Base de Cálculo
                        <span className="inline-flex" title="Define como os dias do período são contados para cálculo de juros.">
                          <Info className="h-3 w-3 text-muted-foreground" />
                        </span>
                      </Label>
                      <Segmented
                        aria-label="Base de cálculo"
                        variante="chips"
                        value={basis}
                        onChange={setBasis}
                        options={selectedIndex.basis.map(b => ({ value: b, label: BASIS_LABELS[b], title: BASIS_TOOLTIPS[b] }))}
                      />
                    </div>

                    {/* Período */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="flex items-center gap-1">
                          <CalendarRange className="h-3.5 w-3.5" />
                          Período
                        </Label>
                      </div>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Atalhos de período">
                        {QUICK_RANGES.map(r => (
                          <button
                            key={r.label}
                            type="button"
                            title={r.tooltip}
                            onClick={() => {
                              const { start, end } = r.getDates();
                              setStartDate(start);
                              setEndDate(end);
                            }}
                            className="atalho-periodo"
                          >
                            {r.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Data Inicial</Label>
                          <DateInputBR value={startDate} onChange={setStartDate} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Data Final</Label>
                          <DateInputBR value={endDate} onChange={setEndDate} />
                        </div>
                      </div>
                    </div>

                    {/* Taxa Pré-fixada */}
                    {indexType === 'PREFIXADA' && (
                      <div className="space-y-1.5">
                        <Label>Taxa Pré-fixada ({prefixedRateMode === 'aa' ? '% a.a.' : '% a.m.'})</Label>
                        <div className="flex gap-2">
                          <NumberField
 bloquearInvalido
                            tipo="taxa" min={0} aria-label="Taxa pré-fixada"
                            value={valorCampo(prefixedRate)}
                            onValueChange={v => setPrefixedRate(v ?? 0)}
                            placeholder={prefixedRateMode === 'aa' ? 'ex: 12,5' : 'ex: 0,95'}
                            className="font-mono" wrapperClassName="flex-1"
                          />
                          <RateModeToggle value={prefixedRateMode} onChange={setPrefixedRateMode} />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </Section>

            {/* ═══════════════════════════════════════════════════════════════
                SEÇÃO 3: MONTANTE E SPREAD (só para T1/T3/T5)
            ═══════════════════════════════════════════════════════════════ */}
            {isStandardCorrection && (
              <Section {...sec('montante', 'Montante e Spread', resumoMontante)}>
                  {/* Montante */}
                  <div className="space-y-1.5">
                    <Label>Montante Inicial</Label>
                    <NumberField
 bloquearInvalido
                      tipo="monetario" aria-label="Valor"
                      prefixo={indexType === 'SOFR' ? 'USD ' : 'R$ '}
                      placeholder={indexType === 'SOFR' ? 'USD 1.000.000,00' : 'R$ 100.000,00'}
                      value={valorCampo(amount)}
                      onValueChange={v => setAmount(v ?? 0)}
                      className="font-mono"
                    />
                  </div>

                  {/* Spread */}
                  {indexType !== 'PREFIXADA' && (
                    <div className="space-y-2">
                      <Label className="flex items-center gap-1">
                        Composição / Spread
                        <span className="text-muted-foreground font-normal">(opcional)</span>
                      </Label>
                      <Segmented
                        variante="chips"
                        className="mb-2"
                        aria-label="Composição / Spread"
                        value={spreadMode}
                        onChange={(v: string) => setSpreadMode(v as any)}
                        options={[
                          { value: 'none', label: 'Nenhum' },
                          { value: 'percentage', label: '% do Índice' },
                          { value: 'additive', label: 'Índice + taxa' },
                        ]}
                      />
                      {spreadMode !== 'none' && (
                        <div className="flex items-center gap-2">
                          <NumberField
 bloquearInvalido
                            tipo="taxa" min={0} aria-label="Valor do spread"
                            value={valorCampo(spreadValue)}
                            onValueChange={v => setSpreadValue(v ?? 0)}
                            placeholder={spreadMode === 'percentage' ? 'ex: 110' : 'ex: 6'}
                            className="font-mono" wrapperClassName="max-w-32"
                          />
                          <span className="text-sm text-muted-foreground">
                            {spreadMode === 'percentage'
                              ? `% do ${INDEX_LABELS[indexType]}`
                              : `% a.a. sobre ${INDEX_LABELS[indexType]} (${additiveBaseLabel})`}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </Section>
            )}

            {/* ═══════════════════════════════════════════════════════════════
                SEÇÃO 4: CAMPOS ESPECÍFICOS DA TESE (Carência / Juros)
            ═══════════════════════════════════════════════════════════════ */}
            {isT3 && (
              <Section {...sec('carencia', 'Período de Carência', resumoCarencia)}>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Data de Término da Carência</Label>
                    <DateInputBR
                      value={gracePeriodEndDate}
                      min={startDate} max={endDate}
                      onChange={setGracePeriodEndDate}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Tipo de Carência</Label>
                    <Select value={gracePeriodType} onValueChange={v => setGracePeriodType(v as GracePeriodType)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {(Object.keys(GRACE_TYPE_LABELS) as GracePeriodType[]).map(t => (
                          <SelectItem key={t} value={t}>{GRACE_TYPE_LABELS[t]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </Section>
            )}

            {isT5 && (
              <Section {...sec('juros', 'Juros Remuneratórios', resumoJuros)}>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Taxa de Juros ({interestRateMode === 'aa' ? '% a.a.' : '% a.m.'})</Label>
                    <div className="flex gap-2">
                      <NumberField
 bloquearInvalido
                        tipo="taxa" min={0} aria-label="Taxa de juros"
                        placeholder={interestRateMode === 'aa' ? 'ex: 6' : 'ex: 0,5'}
                        value={valorCampo(interestRate)}
                        onValueChange={v => setInterestRate(v ?? 0)}
                        wrapperClassName="flex-1"
                      />
                      <RateModeToggle value={interestRateMode} onChange={setInterestRateMode} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Tipo de Capitalização</Label>
                    <Segmented
                      aria-label="Tipo de Capitalização"
                      value={interestType}
                      onChange={(v: 'COMPOSTA' | 'SIMPLES') => setInterestType(v)}
                      options={[
                        { value: 'COMPOSTA', label: 'Juros Compostos' },
                        { value: 'SIMPLES', label: 'Juros Simples' },
                      ]}
                    />
                  </div>
                  {interestType === 'SIMPLES' && (
                    <div className="space-y-1.5">
                      <Label className="text-sm">Juros sobre</Label>
                      <Segmented
                        aria-label="Base dos juros simples"
                        value={simpleInterestBase}
                        onChange={(v: 'ORIGINAL' | 'CORRIGIDO') => setSimpleInterestBase(v)}
                        options={[
                          { value: 'ORIGINAL', label: 'Valor original' },
                          { value: 'CORRIGIDO', label: 'Valor corrigido' },
                        ]}
                      />
                    </div>
                  )}
                </Section>
            )}

            {/* ═══════════════════════════════════════════════════════════════
                SEÇÃO 5: OPÇÕES AVANÇADAS (Amortizações — colapsado)
            ═══════════════════════════════════════════════════════════════ */}
            {isStandardCorrection && (
              <Section {...sec('avancado', 'Amortizações e aportes', resumoAvancado)}>
                  <FlowsEditor
                    rows={amortRows}
                    onChange={setAmortRows}
                    erroLinha={erroLinhaAmortVisivel}
                    onBlurLinha={i => setAmortTocados(t => (t[i] ? t : { ...t, [i]: true }))}
                    modelo={MODELO_AMORTIZACOES}
                  />
                </Section>
            )}

          </div>

          {/* Erro */}
          {error && (
            <div role="alert" className="flex items-start gap-2 text-sm text-erro bg-destructive/10 border border-destructive/30 rounded-md p-3 mt-3">
              <Info className="h-4 w-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          {avisoHistorico && <p role="status" data-testid="aviso-historico" className="mt-2 text-xs text-muted-foreground">{avisoHistorico}</p>}

          {/* Barra de ação: fixa no celular (mockup 02), em linha no desktop */}
          <ActionBar erro={error}>
            <Button
              variant="outline"
              className="h-12 px-4 text-sm gap-1.5 text-muted-foreground hover:text-foreground"
              onClick={resetForm}
              disabled={loading}
              title="Limpar todos os campos e começar do zero"
            >
              <RotateCcw className="h-4 w-4" /> Limpar
            </Button>
            <Button
              className="flex-1 h-12 text-sm uppercase tracking-[0.1em] gap-2"
              onClick={() => { void submit(); }}
              disabled={loading}
              aria-busy={loading}
            >
              {loading ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Calculando...</>
              ) : (
                <><Calculator className="h-4 w-4" /> Calcular</>
              )}
            </Button>
          </ActionBar>
        </CardContent>
      </Card>


      <FuturePremisesModal
        open={premisesModal.open}
        onOpenChange={open => setPremisesModal(m => ({ ...m, open }))}
        premisesRequiredFrom={premisesModal.requiredFrom}
        calcEndDate={endDate}
        indexType={indexType}
        premises={premises}
        onChange={setPremises}
        onConfirm={handleConfirmPremises}
        lastAvailableRate={premisesModal.lastAvailableRate}
        lastAvailableDate={premisesModal.lastAvailableDate}
      />

    </>
  );
}
