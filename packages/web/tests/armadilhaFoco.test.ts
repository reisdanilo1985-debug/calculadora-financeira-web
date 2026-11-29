import { describe, it, expect } from 'vitest';
import { proximoFoco } from '@/lib/armadilhaFoco';

describe('proximoFoco (Tab dentro da gaveta)', () => {
  it('dá a volta no fim e no início', () => {
    expect(proximoFoco(4, 3, false)).toBe(0);
    expect(proximoFoco(4, 0, true)).toBe(3);
    expect(proximoFoco(4, 1, false)).toBe(2);
    expect(proximoFoco(4, 2, true)).toBe(1);
  });
  it('foco fora da gaveta entra no primeiro/último; sem focáveis não faz nada', () => {
    expect(proximoFoco(4, -1, false)).toBe(0);
    expect(proximoFoco(4, -1, true)).toBe(3);
    expect(proximoFoco(0, -1, false)).toBe(-1);
  });
});
