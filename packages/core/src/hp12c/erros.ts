/** Códigos de erro 0–9 (mapeamento documentado em NOTAS.md; 4 e 9 reservados). */
export const MENSAGENS_ERRO: Record<number, string> = {
  0: 'Operação matemática inválida (divisão por zero, raiz/log fora do domínio, estouro)',
  1: 'Estouro de registrador de armazenamento',
  2: 'Estatística: dados insuficientes ou degenerados',
  3: 'TIR complexa (possíveis múltiplas raízes; reservado ao Apêndice B)',
  4: 'Memória: aritmética de armazenamento em R5–R9 ou R.0–R.9 (p. 187)',
  5: 'Juros compostos: sem solução para a variável pedida',
  6: 'Registrador inexistente; n > 20, n inválido ou Nj inválido (p. 188)',
  7: 'TIR sem solução (sem troca de sinal ou não convergiu)',
  8: 'Data inválida',
  9: 'Serviço (não utilizado neste emulador)',
};

export class ErroHP extends Error {
  constructor(public readonly codigo: number) {
    super(`Error ${codigo}`);
    this.name = 'ErroHP';
  }
}
