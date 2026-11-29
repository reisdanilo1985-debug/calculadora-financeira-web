import { describe, it, expect, vi, afterEach } from 'vitest';
import { hapticoToque } from '@/lib/haptico';
import {
  aoPointerDownTecla,
  aoClickTecla,
  aoPointerUpTecla,
  marcarVibDoPointerDown,
  agendaFimDoToque,
  movimentoReduzido,
  DURACAO_TOQUE_MS,
  HOLD_TOQUE_MS,
  VIBRACAO_TOQUE_MS,
} from '@/components/hp12c/toqueTecla';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

function elFake() {
  return { dataset: {} as Record<string, string> } as unknown as HTMLElement;
}

describe('toque da tecla 12C', () => {
  it('vibração do toque está na faixa 20–30 ms e hapticoToque usa esse valor', () => {
    expect(VIBRACAO_TOQUE_MS).toBeGreaterThanOrEqual(20);
    expect(VIBRACAO_TOQUE_MS).toBeLessThanOrEqual(30);
    const v = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate: v });
    expect(hapticoToque()).toBe(true);
    expect(v).toHaveBeenCalledTimes(1);
    expect(v).toHaveBeenLastCalledWith(VIBRACAO_TOQUE_MS);
  });

  it('sem navigator.vibrate (iOS) o tátil falha em silêncio', () => {
    vi.stubGlobal('navigator', {});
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

  it('pointerdown do botão primário marca o gesto, acende o realce e deixa o click seguinte ser ignorado', () => {
    vi.useFakeTimers();
    const el = elFake();
    const timer = { current: 0 };
    const apertar = vi.fn();
    expect(aoPointerDownTecla({ button: 1, currentTarget: el })).toBe(false);
    expect(aoPointerDownTecla({ button: 0, currentTarget: el })).toBe(true);
    expect(el.dataset.hpTratado).toBe('1');
    // o painel, no mesmo gesto, chama haptico+entrada e agenda o fim do verde
    apertar();
    let fim = 0;
    agendaFimDoToque(timer, () => { fim += 1; }, HOLD_TOQUE_MS);
    expect(apertar).toHaveBeenCalledTimes(1);
    expect(aoClickTecla({ currentTarget: el })).toBe('suprimido');
    expect(el.dataset.hpTratado).toBeUndefined();
    expect(aoClickTecla({ currentTarget: el })).toBe('ativado'); // teclado: sem pointerdown
    vi.advanceTimersByTime(HOLD_TOQUE_MS);
    expect(fim).toBe(1);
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

  it('com movimento reduzido o realce termina na hora; no caso normal o fade dura 150–250 ms', () => {
    expect(DURACAO_TOQUE_MS).toBeGreaterThanOrEqual(150);
    expect(DURACAO_TOQUE_MS).toBeLessThanOrEqual(250);
    vi.useFakeTimers();
    const timer = { current: 0 };
    let fim = 0;
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    agendaFimDoToque(timer, () => { fim += 1; }, HOLD_TOQUE_MS);
    vi.runAllTimers();
    expect(fim).toBe(1);
  });
});
