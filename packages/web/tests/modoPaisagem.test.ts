import { describe, it, expect, vi } from 'vitest';
import { criarModoPaisagem, type AmbienteModo } from '@/lib/modoPaisagem';

/** Ambiente falso (vitest roda em Node, sem jsdom): registra chamadas e permite falhas/ausências. */
function ambiente(op: { fs?: 'ok' | 'rejeita' | 'lanca' | 'ausente'; lock?: 'ok' | 'rejeita' | 'ausente' } = {}) {
  const ouvintes: Record<string, () => void> = {};
  const chamadas: string[] = [];
  const doc = {
    fullscreenElement: null as unknown,
    documentElement: {} as AmbienteModo['doc']['documentElement'],
    exitFullscreen: vi.fn(async () => { chamadas.push('exit'); doc.fullscreenElement = null; }),
    addEventListener: (t: string, f: () => void) => { ouvintes[t] = f; },
    removeEventListener: (t: string) => { delete ouvintes[t]; },
  };
  if (op.fs !== 'ausente') {
    doc.documentElement.requestFullscreen = vi.fn(() => {
      chamadas.push('requestFullscreen');
      if (op.fs === 'lanca') throw new DOMException('x', 'SecurityError');
      if (op.fs === 'rejeita') return Promise.reject(new DOMException('x', 'NotSupportedError'));
      doc.fullscreenElement = doc.documentElement;
      return Promise.resolve();
    });
  }
  const orientacao = op.lock === 'ausente' ? null : {
    lock: vi.fn(async () => { chamadas.push('lock'); if (op.lock === 'rejeita') throw new DOMException('x', 'NotSupportedError'); }),
    unlock: vi.fn(() => { chamadas.push('unlock'); }),
  };
  return { amb: { doc, orientacao } as unknown as AmbienteModo, doc, orientacao, chamadas, ouvintes };
}

describe('modo paisagem (tela cheia + giro)', () => {
  it('entrar: requestFullscreen é chamado de forma síncrona (dentro do gesto) e só depois o lock landscape', async () => {
    const { amb, doc, orientacao, chamadas } = ambiente();
    const modo = criarModoPaisagem(amb);
    const p = modo.entrar();
    expect(chamadas).toEqual(['requestFullscreen']); // antes de qualquer await
    expect(modo.getEstado().entrou).toBe(true);
    expect(modo.getEstado().tentando).toBe(true);
    const r = await p;
    expect(chamadas).toEqual(['requestFullscreen', 'lock']);
    expect(orientacao!.lock).toHaveBeenCalledWith('landscape');
    expect(r).toEqual({ telaCheia: true, travado: true });
    expect(modo.getEstado()).toEqual({ entrou: true, telaCheia: true, travado: true, tentando: false });
    expect(doc.fullscreenElement).toBe(doc.documentElement);
  });

  it('sair: unlock + exitFullscreen e estado limpo', async () => {
    const { amb, chamadas } = ambiente();
    const modo = criarModoPaisagem(amb);
    await modo.entrar();
    modo.sair();
    await Promise.resolve();
    expect(chamadas).toEqual(['requestFullscreen', 'lock', 'unlock', 'exit']);
    expect(modo.getEstado()).toEqual({ entrou: false, telaCheia: false, travado: false, tentando: false });
  });

  it('sair sem ter entrado não chama nada', () => {
    const { amb, chamadas } = ambiente();
    criarModoPaisagem(amb).sair();
    expect(chamadas).toEqual([]);
  });

  it('sem nenhuma API (iOS/Safari): não lança, entra sem tela cheia nem trava', async () => {
    const { amb, chamadas } = ambiente({ fs: 'ausente', lock: 'ausente' });
    const modo = criarModoPaisagem(amb);
    await expect(modo.entrar()).resolves.toEqual({ telaCheia: false, travado: false });
    expect(modo.getEstado().entrou).toBe(true);
    modo.sair();
    expect(chamadas).toEqual([]);
  });

  it('sem ambiente (SSR/Node): não lança', async () => {
    const modo = criarModoPaisagem(null);
    await expect(modo.entrar()).resolves.toEqual({ telaCheia: false, travado: false });
    expect(() => modo.sair()).not.toThrow();
  });

  it.each(['rejeita', 'lanca'] as const)('requestFullscreen que %s (NotSupportedError/SecurityError) é engolido; o lock ainda é tentado', async (fs) => {
    const { amb, chamadas } = ambiente({ fs });
    const modo = criarModoPaisagem(amb);
    const r = await modo.entrar();
    expect(r.telaCheia).toBe(false);
    expect(r.travado).toBe(true);
    expect(chamadas).toContain('lock');
    expect(modo.getEstado().entrou).toBe(true);
  });

  it('lock rejeitado: tela cheia fica, travado=false, sem exceção', async () => {
    const { amb } = ambiente({ lock: 'rejeita' });
    const modo = criarModoPaisagem(amb);
    await expect(modo.entrar()).resolves.toEqual({ telaCheia: true, travado: false });
  });

  it('saída por gesto do sistema (Esc/voltar): vira telaCheia=false, destrava, NÃO reentra e a aba segue entrada', async () => {
    const { amb, doc, ouvintes, chamadas } = ambiente();
    const modo = criarModoPaisagem(amb);
    await modo.entrar();
    doc.fullscreenElement = null;
    ouvintes.fullscreenchange();
    expect(modo.getEstado()).toEqual({ entrou: true, telaCheia: false, travado: false, tentando: false });
    expect(chamadas.filter(c => c === 'requestFullscreen')).toHaveLength(1); // sem loop de reentrada
    expect(chamadas).toContain('unlock');
    // mudar de aba depois disso não tenta sair de novo da tela cheia
    modo.sair();
    await Promise.resolve();
    expect(chamadas.filter(c => c === 'exit')).toHaveLength(0);
  });

  it('sair() enquanto as promessas correm: desfaz o que acabou de conseguir', async () => {
    const { amb, chamadas } = ambiente();
    const modo = criarModoPaisagem(amb);
    const p = modo.entrar();
    modo.sair();
    await p;
    await Promise.resolve();
    expect(modo.getEstado().entrou).toBe(false);
    expect(chamadas).toContain('unlock');
    expect(chamadas).toContain('exit');
  });

  it('assinantes são avisados e podem cancelar; continuarSemTelaCheia só marca entrou', () => {
    const { amb, chamadas } = ambiente();
    const modo = criarModoPaisagem(amb);
    const f = vi.fn();
    const cancelar = modo.assinar(f);
    modo.continuarSemTelaCheia();
    expect(f).toHaveBeenCalledTimes(1);
    expect(modo.getEstado()).toEqual({ entrou: true, telaCheia: false, travado: false, tentando: false });
    cancelar();
    modo.sair();
    expect(f).toHaveBeenCalledTimes(1);
    expect(chamadas).toEqual([]);
  });
});

describe('modo paisagem — corridas e variante prefixada (Etapa 13)', () => {
  it('saída do sistema DURANTE o lock pendente: não deixa telaCheia/travado fantasmas', async () => {
    const { amb, doc, ouvintes, orientacao, chamadas } = ambiente();
    let soltar!: () => void;
    (orientacao!.lock as ReturnType<typeof vi.fn>).mockImplementation(() => new Promise<void>(r => { soltar = r; }));
    const modo = criarModoPaisagem(amb);
    const p = modo.entrar();
    await new Promise(r => setTimeout(r, 0));
    doc.fullscreenElement = null; ouvintes.fullscreenchange(); // usuário saiu enquanto o lock aguardava
    soltar();
    await p;
    expect(modo.getEstado()).toEqual({ entrou: true, telaCheia: false, travado: false, tentando: false });
    expect(chamadas).toContain('unlock');
  });

  it('duas tentativas: a antiga não sobrescreve a nova', async () => {
    const { amb, orientacao } = ambiente();
    const soltar: Array<() => void> = [];
    (orientacao!.lock as ReturnType<typeof vi.fn>).mockImplementation(() => new Promise<void>(r => { soltar.push(r); }));
    const modo = criarModoPaisagem(amb);
    const a = modo.entrar();
    await new Promise(r => setTimeout(r, 0));
    const b = modo.entrar();
    await new Promise(r => setTimeout(r, 0));
    soltar.forEach(f => f());
    expect(await a).toEqual({ telaCheia: false, travado: false }); // antiga: descartada
    expect(await b).toEqual({ telaCheia: true, travado: true });
    expect(modo.getEstado()).toEqual({ entrou: true, telaCheia: true, travado: true, tentando: false });
  });

  it('variante só com prefixo WebKit: ouve webkitfullscreenchange e sai por webkitExitFullscreen', async () => {
    const ouvintes: Record<string, () => void> = {};
    const chamadas: string[] = [];
    const doc = {
      webkitFullscreenElement: null as unknown,
      documentElement: { webkitRequestFullscreen: () => { chamadas.push('wkReq'); doc.webkitFullscreenElement = doc.documentElement; } },
      webkitExitFullscreen: () => { chamadas.push('wkExit'); doc.webkitFullscreenElement = null; },
      addEventListener: (t: string, f: () => void) => { ouvintes[t] = f; },
      removeEventListener: (t: string) => { delete ouvintes[t]; },
    };
    const modo = criarModoPaisagem({ doc, orientacao: null } as unknown as AmbienteModo);
    await modo.entrar();
    expect(modo.getEstado().telaCheia).toBe(true);
    expect(ouvintes.webkitfullscreenchange).toBeTypeOf('function');
    modo.sair();
    await Promise.resolve();
    expect(chamadas).toEqual(['wkReq', 'wkExit']);
    // saída do sistema pelo evento prefixado
    await modo.entrar();
    doc.webkitFullscreenElement = null; ouvintes.webkitfullscreenchange();
    expect(modo.getEstado().telaCheia).toBe(false);
  });
});
