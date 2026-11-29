/**
 * Emulador RPN independente das funções financeiras de uma calculadora de
 * mesa clássica. TS puro, sem DOM. API: `tecla(codigo)`, `estado()`,
 * `serializar()` / `Calculadora12C.restaurar()`.
 * Emulador independente, não afiliado à Hewlett-Packard.
 */
import { CEM, D, Dec, UM, ZERO, arredondar, estoura, r10 } from './numero';
import { ErroHP, MENSAGENS_ERRO } from './erros';
import { formatarEntrada, formatarFix } from './formato';
import { ParamsTVM, VarTVM, resolver } from './tvm';
import { Fluxo, MAX_NJ, irr, npv } from './fluxo';
import { amortizar } from './amort';
import { Data, dias30360, diaDaSemana, diasReais, escreverData, lerData, somarDias } from './datas';
import { db, sl, soyd } from './depreciacao';
import { Somas, desvioAmostral, media, mediaPonderada, regressao, regressaoX } from './estatistica';

interface Entrada {
  mant: string;
  neg: boolean;
  exp: string | null;
  expNeg: boolean;
}
interface Pendente {
  tipo: 'STO' | 'RCL';
  op: '+' | '-' | '*' | '/' | null;
  ponto: boolean;
  /** RCL g …: aguardando CFj ou Nj (pp. 66–67) */
  g?: boolean;
}
interface Dados {
  x: Dec;
  y: Dec;
  z: Dec;
  t: Dec;
  lstx: Dec;
  reg: Dec[]; // 0..9 = R0..R9; 10..19 = R.0..R.9 (R1..R6 = somatórios da estatística)
  tvm: Record<VarTVM, Dec>;
  begin: boolean;
  c: boolean;
  fix: number;
  f: boolean;
  g: boolean;
  erro: number | null;
  entrada: Entrada | null;
  liftOk: boolean;
  pend: Pendente | null;
  /** Nj de CF0..CF20 (registradores especiais, p. 63); o valor de CFj fica em R0..R.9 (e CF20 em FV) e a contagem em n */
  nj: number[];
  amortizados: number;
  /** a última tecla executada foi n/i/PV/PMT/FV/12×/12÷ (a próxima tecla financeira CALCULA) */
  ultimaFin: boolean;
  dmy: boolean;
  diaSemana: number | null;
  /** true = padrão HP (1,234.56); false = BR (1.234,56). */
  decimalHp: boolean;
  /** ON foi tocado: a próxima tecla decimal troca o formato. */
  aguardandoSep: boolean;
}

export interface EstadoCalculadora12C {
  display: string;
  pilha: { x: string; y: string; z: string; t: string };
  lstx: string;
  f: boolean;
  g: boolean;
  modo: 'BEG' | 'END';
  fix: number;
  /** flag C (juros compostos na fração de período) */
  c: boolean;
  erro: { codigo: number; mensagem: string } | null;
  entrando: boolean;
  registradores: string[];
  tvm: Record<VarTVM, string>;
  fluxos: { valor: string; vezes: number }[];
  formatoData: 'DMY' | 'MDY';
  /** Padrão da 12C (HP) ou brasileiro (BR). ON + tecla decimal troca. */
  formatoDecimal: 'HP' | 'BR';
  amortizados: number;
}

const ALIAS: Record<string, string> = {
  '×': '*', x: '*', '÷': '/', '−': '-', ',': '.', 'X<>Y': 'x<>y', 'x≷y': 'x<>y',
  RDOWN: 'R↓', INV: '1/x', POW: 'y^x', SQRT: '√x', EXP: 'e^x', DPCT: 'Δ%', 'ΔDYS': 'DDYS',
  'Σ+': 'SIGMA+', 'Σ-': 'SIGMA-', 'ŷ,r': 'YR', 'x̄': 'MEDIA', s: 'DESVIO', 'x̄w': 'XW', 'x̂,r': 'XR', 'n!': 'FAT',
  '12×': '12x',
};
const FISICAS = new Set([
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', '*', '/', 'CHS', 'EEX', 'ENTER',
  'CLx', 'x<>y', 'R↓', '1/x', 'y^x', '%', 'Δ%', '%T', 'n', 'i', 'PV', 'PMT', 'FV', 'STO', 'RCL',
  'SST', 'R/S', 'ON',
]);
const MAPA_F: Record<string, string> = {
  n: 'AMORT', PV: 'NPV', PMT: 'RND', FV: 'IRR', '%T': 'SL', 'Δ%': 'SOYD', '%': 'DB',
  SST: 'CLEAR_SIGMA', 'x<>y': 'CLEAR_FIN', CLx: 'CLEAR_REG',
};
const MAPA_G: Record<string, string> = {
  n: '12x', i: '12÷', PV: 'CF0', PMT: 'CFj', FV: 'Nj', '7': 'BEG', '8': 'END', '4': 'D.MY',
  '5': 'M.DY', EEX: 'DDYS', CHS: 'DATE', 'y^x': '√x', '1/x': 'e^x', '%T': 'LN', 'Δ%': 'FRAC',
  '%': 'INTG', '0': 'MEDIA', '.': 'DESVIO', '1': 'XR', '2': 'YR', '6': 'XW', '3': 'FAT',
  // '+'/'-' → Σ+/Σ−: atalho legado (a 12C não tem função g nessas teclas; testes existentes o usam). 'SIGMA+' → Σ− (p. 81)
  '+': 'SIGMA+', '-': 'SIGMA-', 'SIGMA+': 'SIGMA-', ENTER: 'LSTx',
};
const VARS_TVM: VarTVM[] = ['n', 'i', 'PV', 'PMT', 'FV'].map((v) => v.toLowerCase() as VarTVM);

const SATURADO = new D('9.999999999e99');
const N_FLUXOS = 21; // CF0 + até 20 CFj (p. 63)
const novoNj = (): number[] => Array.from({ length: N_FLUXOS }, () => 1);

function novoDados(): Dados {
  return {
    x: ZERO, y: ZERO, z: ZERO, t: ZERO, lstx: ZERO,
    reg: Array.from({ length: 20 }, () => ZERO),
    tvm: { n: ZERO, i: ZERO, pv: ZERO, pmt: ZERO, fv: ZERO },
    begin: false, c: false, fix: 2, f: false, g: false, erro: null, entrada: null, liftOk: true,
    pend: null, nj: novoNj(), amortizados: 0, ultimaFin: false, dmy: false, diaSemana: null, decimalHp: true, aguardandoSep: false,
  };
}
function copiar(d: Dados): Dados {
  return {
    ...d,
    reg: [...d.reg],
    tvm: { ...d.tvm },
    entrada: d.entrada ? { ...d.entrada } : null,
    pend: d.pend ? { ...d.pend } : null,
    nj: [...d.nj],
  };
}

export class Calculadora12C {
  private s: Dados = novoDados();
  private marcouFin = false;
  /** g BEG/END/D.MY/M.DY não interrompem a sequência: a tecla financeira seguinte ainda CALCULA (pp. 12, 41) */
  private mantemFin = false;

  /** Restaura de `serializar()`. */
  static restaurar(json: string): Calculadora12C {
    const c = new Calculadora12C();
    const o = JSON.parse(json);
    if (!o || o.v !== 1) throw new Error('Estado serializado inválido');
    const d = (v: string) => new D(v);
    const s = c.s;
    s.x = d(o.x); s.y = d(o.y); s.z = d(o.z); s.t = d(o.t); s.lstx = d(o.lstx);
    s.reg = (o.reg as string[]).map(d);
    if (s.reg.length !== 20) throw new Error('Estado serializado inválido');
    s.tvm = { n: d(o.tvm.n), i: d(o.tvm.i), pv: d(o.tvm.pv), pmt: d(o.tvm.pmt), fv: d(o.tvm.fv) };
    s.begin = !!o.begin; s.c = !!o.c; s.fix = Math.min(9, Math.max(0, o.fix | 0));
    s.f = !!o.f; s.g = !!o.g; s.erro = o.erro ?? null; s.entrada = o.entrada ?? null;
    s.liftOk = !!o.liftOk; s.pend = o.pend ?? null;
    if (Array.isArray(o.nj) && o.nj.length === N_FLUXOS) s.nj = o.nj.map((v: number) => v | 0);
    else if (Array.isArray(o.fluxos) && o.fluxos.length > 0) {
      // estado salvo antes da unificação dos fluxos com os registradores (R0..R.9, FV, n)
      const lista = o.fluxos as { valor: string; vezes: number }[];
      lista.slice(0, N_FLUXOS).forEach((f, j) => { s.nj[j] = f.vezes | 0; if (j === 20) s.tvm.fv = d(f.valor); else s.reg[j] = d(f.valor); });
      s.tvm.n = new D(Math.min(lista.length, N_FLUXOS) - 1);
    }
    s.amortizados = o.amortizados | 0; s.ultimaFin = !!o.ultimaFin; s.dmy = !!o.dmy; s.diaSemana = o.diaSemana ?? null;
    s.decimalHp = o.decimalHp !== false; s.aguardandoSep = !!o.aguardandoSep;
    return c;
  }

  serializar(): string {
    const s = this.s;
    const t = (v: Dec) => v.toString();
    return JSON.stringify({
      v: 1, x: t(s.x), y: t(s.y), z: t(s.z), t: t(s.t), lstx: t(s.lstx), reg: s.reg.map(t),
      tvm: { n: t(s.tvm.n), i: t(s.tvm.i), pv: t(s.tvm.pv), pmt: t(s.tvm.pmt), fv: t(s.tvm.fv) },
      begin: s.begin, c: s.c, fix: s.fix, f: s.f, g: s.g, erro: s.erro, entrada: s.entrada,
      liftOk: s.liftOk, pend: s.pend, nj: s.nj,
      amortizados: s.amortizados, ultimaFin: s.ultimaFin, dmy: s.dmy, diaSemana: s.diaSemana, decimalHp: s.decimalHp, aguardandoSep: s.aguardandoSep,
    });
  }

  estado(): EstadoCalculadora12C {
    const s = this.s;
    const t = (v: Dec) => v.toString();
    const x = this.valorX();
    let display: string;
    const fmt = s.decimalHp ? 'HP' as const : 'BR' as const;
    if (s.erro !== null) display = `Error ${s.erro}`;
    else if (s.entrada) display = formatarEntrada(s.entrada.mant || '0', s.entrada.neg, s.entrada.exp, s.entrada.expNeg, fmt);
    else if (s.diaSemana !== null) display = this.formatarData(x);
    else display = formatarFix(x, s.fix, fmt);
    return {
      display,
      pilha: { x: t(x), y: t(s.y), z: t(s.z), t: t(s.t) },
      lstx: t(s.lstx),
      f: s.f, g: s.g, modo: s.begin ? 'BEG' : 'END', fix: s.fix, c: s.c,
      erro: s.erro === null ? null : { codigo: s.erro, mensagem: MENSAGENS_ERRO[s.erro] },
      entrando: s.entrada !== null,
      registradores: s.reg.map(t),
      tvm: { n: t(s.tvm.n), i: t(s.tvm.i), pv: t(s.tvm.pv), pmt: t(s.tvm.pmt), fv: t(s.tvm.fv) },
      fluxos: this.listaFluxos(false).map((f) => ({ valor: t(f.valor), vezes: f.vezes })),
      formatoData: s.dmy ? 'DMY' : 'MDY',
      formatoDecimal: s.decimalHp ? 'HP' : 'BR',
      amortizados: s.amortizados,
    };
  }

  // ---------------------------------------------------------------- teclas
  tecla(codigoBruto: string): void {
    const s = this.s;
    if (s.erro !== null) {
      // Qualquer tecla apenas limpa o erro (a pilha foi preservada).
      s.erro = null; s.f = false; s.g = false; s.pend = null;
      return;
    }
    const codigo = ALIAS[codigoBruto] ?? codigoBruto;
    const snap = copiar(s);
    try {
      s.diaSemana = null;
      this.marcouFin = false;
      this.mantemFin = false;
      this.despachar(codigo);
      // f/g e prefixos STO/RCL em aberto não mudam a marca; qualquer outra tecla a desliga
      // (as financeiras a ligam via marcouFin).
      if (this.marcouFin) this.s.ultimaFin = true;
      else if (codigo !== 'f' && codigo !== 'g' && !this.s.pend && !this.mantemFin) this.s.ultimaFin = false;
    } catch (e) {
      if (!(e instanceof ErroHP)) throw e;
      this.s = snap;
      this.s.erro = e.codigo;
      this.s.f = false; this.s.g = false; this.s.pend = null;
    }
  }

  private despachar(codigo: string): void {
    const s = this.s;
    if (s.aguardandoSep) {
      s.aguardandoSep = false;
      if (codigo === '.') {
        s.decimalHp = !s.decimalHp;
        s.f = false; s.g = false;
        return;
      }
      // outra tecla: o ON era só prefixo; cai no fluxo normal
    }
    if (codigo === 'ON') { s.aguardandoSep = true; s.f = false; s.g = false; return; }
    if (s.pend && this.resolverPendente(codigo)) return;
    if (codigo === 'f') { s.f = true; s.g = false; return; }
    if (codigo === 'g') { s.g = true; s.f = false; return; }
    let nome: string | null = codigo;
    if (s.f || s.g) {
      const mapa = s.f ? MAPA_F : MAPA_G;
      if (mapa[codigo]) nome = mapa[codigo];
      else if (s.f && /^[0-9]$/.test(codigo)) nome = 'FIX' + codigo;
      else if (codigo === 'STO' || codigo === 'RCL') { /* prefixo: desliga f/g e vale no lugar (p. 17, 176) */ }
      else if (FISICAS.has(codigo)) nome = null;
      s.f = false; s.g = false;
    }
    if (nome !== null) {
      this.executar(nome);
      // só as teclas financeiras deixam a marca (executar() a liga de volta no fim delas)
    }
  }

  private resolverPendente(codigo: string): boolean {
    const s = this.s;
    const p = s.pend as Pendente;
    if (p.g) {
      // RCL g CFj / RCL g Nj (pp. 66–67); qualquer outra tecla cancela sem ser executada
      s.pend = null; s.f = false; s.g = false;
      if (codigo === 'PMT') this.recuperarFluxo(false);
      else if (codigo === 'FV') this.recuperarFluxo(true);
      return true;
    }
    if (p.tipo === 'RCL' && !p.op && !p.ponto && codigo === 'g') { p.g = true; return true; }
    // outra tecla de prefixo cancela o STO/RCL pendente e vale no lugar (p. 17)
    if (codigo === 'f' || codigo === 'g') { s.pend = null; s.f = codigo === 'f'; s.g = codigo === 'g'; return true; }
    if (p.tipo === 'STO' && !p.op && ['+', '-', '*', '/'].includes(codigo)) { p.op = codigo as Pendente['op']; return true; }
    if (p.tipo === 'STO' && !p.op && !p.ponto && codigo === 'EEX') { s.c = !s.c; s.pend = null; return true; }
    if (codigo === '.' && !p.ponto) { p.ponto = true; return true; }
    if (/^[0-9]$/.test(codigo)) {
      const idx = Number(codigo) + (p.ponto ? 10 : 0);
      s.pend = null;
      if (p.tipo === 'STO') this.armazenar(idx, p.op);
      else this.empurrar(s.reg[idx]);
      return true;
    }
    // STO n/i/PV/PMT/FV guarda X no registrador financeiro, sem calcular (índice de teclas, p. 209: "STO seguida de uma tecla financeira da primeira linha")
    if (p.tipo === 'STO' && !p.op && !p.ponto && (VARS_TVM as string[]).includes(codigo.toLowerCase()) && FISICAS.has(codigo)) {
      s.pend = null;
      s.tvm[codigo.toLowerCase() as VarTVM] = s.x;
      s.amortizados = 0;
      return true;
    }
    if (p.tipo === 'RCL' && !p.ponto && (VARS_TVM as string[]).includes(codigo.toLowerCase()) && FISICAS.has(codigo)) {
      s.pend = null;
      this.empurrar(s.tvm[codigo.toLowerCase() as VarTVM]);
      return true;
    }
    s.pend = null; s.f = false; s.g = false; // sequência inválida: cancela e ignora
    return true;
  }

  // ------------------------------------------------------------- utilitários
  private valorX(): Dec {
    const e = this.s.entrada;
    if (!e) return this.s.x;
    return r10(new D(`${e.neg ? '-' : ''}${e.mant || '0'}e${e.exp === null || e.exp === '' ? 0 : (e.expNeg ? '-' : '') + e.exp}`));
  }
  private finalizar(): void {
    const s = this.s;
    if (s.entrada) { s.x = this.valorX(); s.entrada = null; s.liftOk = true; }
  }
  private levantar(): void { const s = this.s; s.t = s.z; s.z = s.y; s.y = s.x; }
  private empurrar(v: Dec): void {
    const s = this.s;
    this.finalizar();
    if (s.liftOk) this.levantar();
    s.x = this.validar(v);
    s.liftOk = true;
  }
  /**
   * Valida/arredonda um resultado. Estouro (|x| > 9,999999999×10^99): com `erro` 0 o cálculo é parado e o
   * valor satura em ±9,999999999×10^99 (p. 77); com outro código (ex.: 1 = estouro de registrador) vira erro.
   */
  private validar(v: Dec, erro = 0): Dec {
    if (v.isNaN()) throw new ErroHP(erro);
    const r = v.isFinite() ? r10(v) : v;
    if (!r.isFinite() || estoura(r)) {
      if (erro !== 0) throw new ErroHP(erro);
      return r.isNeg() ? SATURADO.neg() : SATURADO;
    }
    return r.abs().lt('1e-99') ? ZERO : r;
  }
  private binaria(fn: (y: Dec, x: Dec) => Dec): void {
    const s = this.s;
    this.finalizar();
    const r = this.validar(fn(s.y, s.x));
    s.lstx = s.x; s.x = r; s.y = s.z; s.z = s.t; s.liftOk = true;
  }
  private unaria(fn: (x: Dec) => Dec): void {
    const s = this.s;
    this.finalizar();
    const r = this.validar(fn(s.x));
    s.lstx = s.x; s.x = r; s.liftOk = true;
  }
  /**
   * Resultado de dois valores (X e Y). Efeito na pilha (Apêndice A, p. 180):
   *  - 'dois'  (ΔDYS): X e Y são substituídos; Z e T ficam;
   *  - 'zt'    (AMORT, SL, SOYD, DB): x vai para Z e y para T (a pilha sobe duas posições);
   *  - 'sobe'  (ŷ,r e x̂,r): consome x e devolve dois valores — Y e Z sobem uma posição (o y anterior fica em Z).
   */
  private dupla(vx: Dec, vy: Dec, modo: 'dois' | 'zt' | 'sobe' = 'dois'): void {
    const s = this.s;
    const a = this.validar(vx), b = this.validar(vy);
    const x0 = s.x, y0 = s.y, z0 = s.z;
    s.lstx = x0; s.x = a; s.y = b;
    if (modo === 'zt') { s.z = x0; s.t = y0; }
    else if (modo === 'sobe') { s.t = z0; s.z = y0; }
    s.liftOk = true;
  }
  /** n (contagem de CFj) como índice 0..20; senão Error 6 (p. 188). */
  private contagem(): number {
    const n = this.s.tvm.n;
    if (!n.isInteger() || n.isNeg() || n.gt(N_FLUXOS - 1)) throw new ErroHP(6);
    return n.toNumber();
  }
  private valorCF(j: number): Dec { return j === 20 ? this.s.tvm.fv : this.s.reg[j]; }
  /** CF0..CFn com seus Nj; `estrito` valida n (Error 6), senão trunca silenciosamente (só para o estado). */
  private listaFluxos(estrito: boolean): Fluxo[] {
    const vazio = !estrito && this.s.tvm.n.isZero(); // nenhum CFj guardado
    if (vazio) return [];
    const n = estrito ? this.contagem() : Math.max(0, Math.min(N_FLUXOS - 1, Math.trunc(this.s.tvm.n.toNumber() || 0)));
    return Array.from({ length: n + 1 }, (_, j) => ({ valor: this.valorCF(j), vezes: this.s.nj[j] }));
  }
  /** RCL g CFj (devolve CFn e decrementa n) / RCL g Nj (devolve Nn) — pp. 66–67. */
  private recuperarFluxo(nj: boolean): void {
    const s = this.s;
    const n = this.contagem();
    this.empurrar(nj ? new D(s.nj[n]) : this.valorCF(n));
    if (!nj) s.tvm.n = new D(n - 1);
  }
  private armazenar(idx: number, op: Pendente['op']): void {
    const s = this.s;
    this.finalizar();
    if (idx < 0 || idx > 19) throw new ErroHP(6);
    const x = s.x;
    if (!op) { s.reg[idx] = x; return; }
    if (idx >= 5) throw new ErroHP(4); // aritmética só em R0–R4 (pp. 25, 187)
    const r0 = s.reg[idx];
    let r: Dec;
    if (op === '+') r = r0.plus(x);
    else if (op === '-') r = r0.minus(x);
    else if (op === '*') r = r0.times(x);
    else { if (x.isZero()) throw new ErroHP(0); r = r0.div(x); }
    s.reg[idx] = this.validar(r, 1);
  }
  private params(): ParamsTVM {
    const s = this.s;
    return { ...s.tvm, begin: s.begin, composto: s.c };
  }
  private formatarData(x: Dec): string {
    const s = this.s;
    const dt = lerData(x, s.dmy);
    const dd = String(dt.d).padStart(2, '0'), mm = String(dt.m).padStart(2, '0');
    return `${s.dmy ? dd : mm}-${s.dmy ? mm : dd}-${dt.y} ${s.diaSemana}`;
  }
  private somas(): Somas {
    const r = this.s.reg;
    return [r[1], r[2], r[3], r[4], r[5], r[6]];
  }

  // --------------------------------------------------------------- funções
  private executar(nome: string): void {
    const s = this.s;
    if (/^[0-9]$/.test(nome) || nome === '.' || nome === 'EEX') return this.entradaTecla(nome);
    if (/^FIX[0-9]$/.test(nome)) { this.finalizar(); s.fix = Number(nome[3]); return; }
    switch (nome) {
      case 'CHS':
        if (s.entrada) {
          if (s.entrada.exp !== null) s.entrada.expNeg = !s.entrada.expNeg;
          else s.entrada.neg = !s.entrada.neg;
        } else s.x = s.x.neg().isZero() ? ZERO : s.x.neg();
        return;
      case 'ENTER': this.finalizar(); this.levantar(); s.liftOk = false; return;
      case 'CLx': s.entrada = null; s.x = ZERO; s.liftOk = false; return;
      case 'x<>y': this.finalizar(); [s.x, s.y] = [s.y, s.x]; s.liftOk = true; return;
      case 'R↓': this.finalizar(); [s.x, s.y, s.z, s.t] = [s.y, s.z, s.t, s.x]; s.liftOk = true; return;
      case 'LSTx': this.empurrar(s.lstx); return;
      case '+': return this.binaria((y, x) => y.plus(x));
      case '-': return this.binaria((y, x) => y.minus(x));
      case '*': return this.binaria((y, x) => y.times(x));
      case '/': return this.binaria((y, x) => { if (x.isZero()) throw new ErroHP(0); return y.div(x); });
      case 'y^x':
        return this.binaria((y, x) => {
          if (y.isZero() && x.lte(0)) throw new ErroHP(0);
          if (y.isNeg() && !x.isInteger()) throw new ErroHP(0);
          return y.pow(x);
        });
      case '1/x': return this.unaria((x) => { if (x.isZero()) throw new ErroHP(0); return UM.div(x); });
      case '√x': return this.unaria((x) => { if (x.isNeg()) throw new ErroHP(0); return x.sqrt(); });
      case 'e^x': return this.unaria((x) => x.exp());
      case 'LN': return this.unaria((x) => { if (x.lte(0)) throw new ErroHP(0); return x.ln(); });
      case 'INTG': return this.unaria((x) => x.trunc());
      case 'FRAC': return this.unaria((x) => x.minus(x.trunc()));
      case 'ABS': return this.unaria((x) => x.abs());
      case 'RND': return this.unaria((x) => arredondar(x, s.fix));
      case 'FAT':
        return this.unaria((x) => {
          if (!x.isInteger() || x.isNeg()) throw new ErroHP(0);
          if (x.gt(69)) return SATURADO; // 70! estoura: o cálculo para em 9,999999 99 (p. 77)
          let r = UM;
          for (let k = 2; k <= x.toNumber(); k++) r = r.times(k);
          return r;
        });
      case '%': this.finalizar(); { const r = this.validar(s.y.times(s.x).div(CEM)); s.lstx = s.x; s.x = r; s.liftOk = true; } return;
      case 'Δ%':
        this.finalizar();
        if (s.y.isZero()) throw new ErroHP(0);
        { const r = this.validar(s.x.minus(s.y).div(s.y).times(CEM)); s.lstx = s.x; s.x = r; s.liftOk = true; }
        return;
      case '%T':
        this.finalizar();
        if (s.y.isZero()) throw new ErroHP(0);
        { const r = this.validar(s.x.div(s.y).times(CEM)); s.lstx = s.x; s.x = r; s.liftOk = true; }
        return;
      case 'STO': this.finalizar(); s.pend = { tipo: 'STO', op: null, ponto: false }; return;
      case 'RCL': this.finalizar(); s.pend = { tipo: 'RCL', op: null, ponto: false }; return;
      case 'n': case 'i': case 'PV': case 'PMT': case 'FV': return this.teclaTVM(nome.toLowerCase() as VarTVM);
      case '12x': this.finalizar(); { const v = this.validar(s.x.times(12), 1); s.x = v; s.tvm.n = v; s.amortizados = 0; s.liftOk = false; this.marcouFin = true; } return;
      case '12÷': this.finalizar(); { const v = this.validar(s.x.div(12)); s.x = v; s.tvm.i = v; s.amortizados = 0; s.liftOk = false; this.marcouFin = true; } return;
      case 'BEG': case 'END': case 'D.MY': case 'M.DY': {
        // encerram a digitação; sem digitação em curso, a tecla financeira seguinte ainda calcula (pp. 12, 31, 41)
        const digitando = s.entrada !== null;
        this.finalizar();
        if (nome === 'BEG') s.begin = true;
        else if (nome === 'END') s.begin = false;
        else s.dmy = nome === 'D.MY';
        this.mantemFin = !digitando;
        return;
      }
      case 'CLEAR_FIN':
        this.finalizar();
        s.tvm = { n: ZERO, i: ZERO, pv: ZERO, pmt: ZERO, fv: ZERO };
        s.nj = novoNj(); s.amortizados = 0;
        return;
      case 'CLEAR_REG': {
        const f = novoDados();
        Object.assign(s, { x: f.x, y: f.y, z: f.z, t: f.t, lstx: f.lstx, reg: f.reg, tvm: f.tvm, nj: f.nj, amortizados: 0, entrada: null, liftOk: true });
        return;
      }
      case 'CLEAR_SIGMA':
        this.finalizar();
        for (let k = 1; k <= 6; k++) s.reg[k] = ZERO;
        s.x = s.y = s.z = s.t = ZERO;
        s.liftOk = true;
        return;
      // Fluxos de caixa (pp. 61–69): CF0 em R0, CFj em Rj (CF10..CF19 em R.0..R.9, CF20 em FV), Nj em registros
      // próprios e a contagem de CFj no registrador n.
      case 'CF0': this.finalizar(); s.reg[0] = s.x; s.tvm.n = ZERO; s.nj = novoNj(); s.liftOk = true; return;
      case 'CFj': {
        this.finalizar();
        const n = this.contagem();
        if (n >= N_FLUXOS - 1) throw new ErroHP(6);
        const j = n + 1;
        if (j === 20) s.tvm.fv = s.x; else s.reg[j] = s.x;
        s.nj[j] = 1;
        s.tvm.n = new D(j);
        return;
      }
      case 'Nj': {
        this.finalizar();
        const n = this.contagem();
        if (!s.x.isInteger() || s.x.isNeg() || s.x.gt(MAX_NJ)) throw new ErroHP(6);
        s.nj[n] = s.x.toNumber();
        return;
      }
      case 'NPV': {
        this.finalizar();
        const v = this.validar(npv(this.listaFluxos(true), s.tvm.i), 5);
        s.tvm.pv = v; s.x = v; s.liftOk = true; // o VPL fica também em PV (p. 61) e só substitui X (p. 180)
        return;
      }
      case 'IRR': {
        this.finalizar();
        const r = this.validar(irr(this.listaFluxos(true)), 7);
        s.tvm.i = r; s.x = r; s.liftOk = true;
        return;
      }
      case 'AMORT': {
        this.finalizar();
        const q = s.x;
        if (!q.isInteger() || q.lte(0)) throw new ErroHP(5);
        if (s.tvm.pmt.isZero()) throw new ErroHP(5);
        const nAntes = s.tvm.n.trunc();
        const r = amortizar({
          saldo: s.tvm.pv, pmt: s.tvm.pmt, i: s.tvm.i, begin: s.begin,
          jaAmortizados: nAntes.isNeg() ? 0 : nAntes.toNumber(), quantidade: q.toNumber(), casas: s.fix,
        });
        const novoPv = this.validar(r.saldo, 5);
        const novoN = this.validar(s.tvm.n.plus(q), 5);
        this.dupla(r.juros, r.principal, 'zt');
        s.tvm.pv = novoPv;
        s.tvm.n = novoN; // a 12C soma as parcelas amortizadas ao registrador n
        s.amortizados += q.toNumber();
        return;
      }
      case 'DDYS': {
        this.finalizar();
        const d2 = lerData(s.x, s.dmy), d1 = lerData(s.y, s.dmy);
        this.dupla(new D(diasReais(d1, d2)), new D(dias30360(d1, d2)));
        return;
      }
      case 'DATE': {
        this.finalizar();
        const dt: Data = lerData(s.y, s.dmy);
        const nova = somarDias(dt, s.x.trunc().toNumber());
        this.binaria(() => escreverData(nova, s.dmy));
        s.diaSemana = diaDaSemana(nova);
        return;
      }
      case 'SL': case 'SOYD': case 'DB': {
        this.finalizar();
        const { n, pv, fv, i } = s.tvm;
        const r = nome === 'SL' ? sl(n, pv, fv, s.x) : nome === 'SOYD' ? soyd(n, pv, fv, s.x) : db(n, pv, fv, i, s.x);
        this.dupla(r.depreciacao, r.restante, 'zt');
        return;
      }
      case 'SIGMA+': case 'SIGMA-': {
        this.finalizar();
        const sg = nome === 'SIGMA+' ? UM : UM.neg();
        const { x, y } = s;
        const inc = [sg, x.times(sg), x.times(x).times(sg), y.times(sg), y.times(y).times(sg), x.times(y).times(sg)];
        for (let k = 0; k < 6; k++) s.reg[k + 1] = s.reg[k + 1].plus(inc[k]);
        s.lstx = s.x; s.x = this.validar(s.reg[1]); s.liftOk = false;
        return;
      }
      case 'MEDIA': case 'DESVIO': {
        this.finalizar();
        const r = nome === 'MEDIA' ? media(this.somas()) : desvioAmostral(this.somas());
        const a = this.validar(r.y), b = this.validar(r.x);
        s.liftOk = true; this.empurrar(a); this.empurrar(b);
        return;
      }
      case 'XW': this.finalizar(); this.empurrar(mediaPonderada(this.somas())); return;
      case 'YR': {
        this.finalizar();
        const r = regressao(this.somas(), s.x);
        this.dupla(r.yEst, r.r, 'sobe');
        return;
      }
      case 'XR': {
        this.finalizar();
        const r = regressaoX(this.somas(), s.x);
        this.dupla(r.xEst, r.r, 'sobe');
        return;
      }
      case 'XR': {
        this.finalizar();
        const r = regressaoX(this.somas(), s.x);
        this.dupla(r.xEst, r.r);
        return;
      }
      default:
        return; // código desconhecido: ignorado
    }
  }

  private teclaTVM(v: VarTVM): void {
    const s = this.s;
    // Como a 12C: a tecla ARMAZENA o X quando houve digitação ou quando a tecla anterior não foi
    // financeira (ex.: `2 ENTER 3 + PV` grava 5); CALCULA quando a anterior foi n/i/PV/PMT/FV.
    if (s.entrada || !s.ultimaFin) {
      this.finalizar();
      s.tvm[v] = s.x;
      s.amortizados = 0;
      // gravar desabilita o stack lift (o próximo dígito substitui X), como ENTER/CLx
      s.liftOk = false;
      this.marcouFin = true;
      return;
    }
    let r = resolver(v, this.params());
    if (v === 'n') {
      // Como a 12C: n fracionário calculado é arredondado PARA CIMA (p. 41).
      // Fração menor que 0,005 arredonda para baixo (nota da p. 41); caso contrário, para o próximo inteiro.
      const base = r.floor();
      r = r.minus(base).lt('0.005') ? base : base.plus(1);
    }
    let valido: Dec;
    try { valido = this.validar(r, 5); } catch { throw new ErroHP(5); }
    s.tvm[v] = valido;
    s.amortizados = 0;
    // calculando, só X é substituído: Y, Z e T ficam (p. 180)
    s.x = valido; s.liftOk = true;
    this.marcouFin = true;
  }

  private entradaTecla(c: string): void {
    const s = this.s;
    if (!s.entrada) {
      if (s.liftOk) this.levantar();
      s.entrada = { mant: '', neg: false, exp: null, expNeg: false };
    }
    const e = s.entrada;
    if (c === 'EEX') {
      if (e.exp === null) { if (e.mant === '') e.mant = '1'; e.exp = ''; }
      return;
    }
    if (e.exp !== null) {
      if (c !== '.' && e.exp.length < 2) e.exp += c;
      return;
    }
    if (c === '.') {
      if (!e.mant.includes('.')) e.mant = (e.mant || '0') + '.';
      return;
    }
    if (e.mant.replace('.', '').length >= 10) return;
    e.mant = e.mant === '0' ? c : e.mant + c;
  }
}
