import { describe, it, expect, vi, afterEach } from 'vitest';
import { hapticoToque } from '@/lib/haptico';
import {
  aoPointerDownTecla, aoClickTecla, aoPointerUpTecla, marcarVibDoPointerDown, agendaFimDoToque, movimentoReduzido, deveHapticoNoPonteiro,
  alvoDoToque, ALVOS_TOQUE, ligarToqueTatil, DURACAO_TOQUE_MS, HOLD_TOQUE_MS, VIBRACAO_TOQUE_MS, CLASSE_TOQUE,
} from '@/lib/toqueTecla';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const elFake = () => ({ dataset: {} as Record<string, string> }) as unknown as HTMLElement;

describe('toque da tecla (util compartilhado)', () => {
  it('vibração do toque está na faixa 20–30 ms e hapticoToque usa esse valor', () => {
    expect(VIBRACAO_TOQUE_MS).toBeGreaterThanOrEqual(20);
    expect(VIBRACAO_TOQUE_MS).toBeLessThanOrEqual(30);
    const v = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate: v });
    expect(hapticoToque()).toBe(true);
    expect(v).toHaveBeenLastCalledWith(VIBRACAO_TOQUE_MS);
  });
  it('iOS sem API e exceção não lançam', () => {
    vi.stubGlobal('navigator', {});
    expect(() => hapticoToque()).not.toThrow();
    vi.stubGlobal('navigator', { vibrate: () => { throw new Error('x'); } });
    expect(() => hapticoToque()).not.toThrow();
    expect(hapticoToque()).toBe(false);
  });
  it('prefers-reduced-motion reduz o fade visual, mas o tátil continua (no Samsung “remover animações” liga esse media e não deve silenciar o clique)', () => {
    const v = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate: v });
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    expect(movimentoReduzido()).toBe(true);
    expect(hapticoToque()).toBe(true);
    expect(v).toHaveBeenCalledWith(VIBRACAO_TOQUE_MS);
  });
  it('deveHapticoNoPonteiro: mouse nunca; touch sempre; resto depende de pointer: coarse', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    expect(deveHapticoNoPonteiro({ pointerType: 'mouse' })).toBe(false);
    expect(deveHapticoNoPonteiro({ pointerType: 'touch' })).toBe(true);
    expect(deveHapticoNoPonteiro({ pointerType: 'pen' })).toBe(true);
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    expect(deveHapticoNoPonteiro({ pointerType: 'touch' })).toBe(true);
    expect(deveHapticoNoPonteiro({ pointerType: 'pen' })).toBe(false);
    expect(deveHapticoNoPonteiro({})).toBe(false);
  });
  it('pointerdown marca o gesto; click seguinte é suprimido; teclado ativa', () => {
    const el = elFake();
    expect(aoPointerDownTecla({ button: 1, currentTarget: el })).toBe(false);
    expect(aoPointerDownTecla({ button: 0, currentTarget: el })).toBe(true);
    expect(aoClickTecla({ currentTarget: el })).toBe('suprimido');
    expect(aoClickTecla({ currentTarget: el })).toBe('ativado');
  });
  it('pointerup tenta vibrar de novo só se o pointerdown falhou (ativação do Chrome Android)', () => {
    const el = elFake();
    const v = vi.fn(() => true);
    marcarVibDoPointerDown(el, false);
    aoPointerUpTecla({ button: 1, currentTarget: el }, v);
    expect(v).not.toHaveBeenCalled();
    aoPointerUpTecla({ button: 0, currentTarget: el }, v);
    expect(v).toHaveBeenCalledTimes(1);
    aoPointerUpTecla({ button: 0, currentTarget: el }, v);
    expect(v).toHaveBeenCalledTimes(1); // já vingou
  });
  it('agendaFimDoToque: 150–250 ms; imediato com reduced-motion', () => {
    expect(DURACAO_TOQUE_MS).toBeGreaterThanOrEqual(150);
    expect(DURACAO_TOQUE_MS).toBeLessThanOrEqual(250);
    vi.useFakeTimers();
    const timer = { current: 0 };
    let fim = 0;
    agendaFimDoToque(timer, () => { fim += 1; }, HOLD_TOQUE_MS);
    vi.advanceTimersByTime(HOLD_TOQUE_MS - 1);
    expect(fim).toBe(0);
    vi.advanceTimersByTime(1);
    expect(fim).toBe(1);
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    agendaFimDoToque(timer, () => { fim += 1; }, HOLD_TOQUE_MS);
    vi.advanceTimersByTime(0);
    expect(fim).toBe(2);
  });
});

describe('ligarToqueTatil (DOM mínimo)', () => {
  function montar() {
    const listeners: Record<string, (e: Event) => void> = {};
    const doc = {
      addEventListener: (t: string, f: (e: Event) => void) => { listeners[t] = f; },
      removeEventListener: (t: string) => { delete listeners[t]; },
    } as unknown as Document;
    const classes = new Set<string>();
    const btn = {
      dataset: {} as Record<string, string>, disabled: false,
      classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) },
      getAttribute: () => null, matches: () => true,
    };
    const alvo = { closest: () => btn };
    return { listeners, doc, classes, btn, alvo };
  }
  it('toque: vibra 1x e acende; click seguinte não vibra de novo; mouse não vibra', () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    const { listeners, doc, classes, btn, alvo } = montar();
    const vib = vi.fn();
    const off = ligarToqueTatil(doc, vib);
    listeners.pointerdown({ target: alvo, button: 0, pointerType: 'touch' } as unknown as Event);
    expect(vib).toHaveBeenCalledTimes(1);
    expect(classes.has(CLASSE_TOQUE)).toBe(true);
    listeners.click({ target: alvo, detail: 1 } as unknown as Event);
    expect(vib).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HOLD_TOQUE_MS);
    expect(classes.has(CLASSE_TOQUE)).toBe(false);
    listeners.pointerdown({ target: alvo, button: 0, pointerType: 'mouse' } as unknown as Event);
    expect(vib).toHaveBeenCalledTimes(1);
    expect(classes.has(CLASSE_TOQUE)).toBe(true); // realce sim, vibração não
    btn.disabled = true;
    expect(alvoDoToque(alvo as unknown as EventTarget)).toBeNull();
    off();
    expect(Object.keys(listeners)).toHaveLength(0);
  });
  it('pointerup retenta o háptico só se o pointerdown falhou; não duplica se já vingou', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    const { listeners, doc, alvo } = montar();
    const vib = vi.fn();
    vib.mockReturnValueOnce(false).mockReturnValue(true);
    ligarToqueTatil(doc, vib);
    listeners.pointerdown({ target: alvo, button: 0, pointerType: 'touch' } as unknown as Event);
    expect(vib).toHaveBeenCalledTimes(1);
    listeners.pointerup({ target: alvo, button: 0, pointerType: 'touch' } as unknown as Event);
    expect(vib).toHaveBeenCalledTimes(2);
    listeners.pointerup({ target: alvo, button: 0, pointerType: 'touch' } as unknown as Event);
    expect(vib).toHaveBeenCalledTimes(2);
    vib.mockClear();
    vib.mockReturnValue(true);
    listeners.pointerdown({ target: alvo, button: 0, pointerType: 'touch' } as unknown as Event);
    listeners.pointerup({ target: alvo, button: 0, pointerType: 'touch' } as unknown as Event);
    expect(vib).toHaveBeenCalledTimes(1);
  });
  it('teclado (click sem pointerdown) acende e não quebra; sem coarse não vibra', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    const { listeners, doc, classes, alvo } = montar();
    const vib = vi.fn();
    ligarToqueTatil(doc, vib);
    expect(() => listeners.click({ target: alvo, detail: 0 } as unknown as Event)).not.toThrow();
    expect(classes.has(CLASSE_TOQUE)).toBe(true);
    expect(vib).not.toHaveBeenCalled();
  });
});

describe('ALVOS_TOQUE cobre a aplicação inteira', () => {
  it('lista as classes/áreas esperadas', () => {
    for (const sel of ['.botao-tatil', '.segmentos > button', '.chips > button', '.atalho-periodo', '.secao-cab', '[data-action-bar] button', '[data-bottom-nav] button']) {
      expect(ALVOS_TOQUE).toContain(sel);
    }
  });
});

describe('alvoDoToque ignora a 12C', () => {
  it('não captura botão dentro de [data-hp12c] (a 12C tem handler próprio)', () => {
    const root = { node: 'hp12c' };
    const btn = {
      disabled: false,
      getAttribute: () => null,
      matches: () => true,
      closest: (sel: string) => (sel === 'button' ? btn : sel === '[data-hp12c]' ? root : null),
    };
    expect(alvoDoToque(btn as unknown as EventTarget)).toBeNull();
  });
});

