/** Falhas confirmadas pelos testes de tecla (teclas.test.ts, `itF`). Valores "obtido" vêm de execução real do motor. */
export const FALHAS_TECLAS = [
  { id: 'TK-01', pag: '176', teclas: '9 ENTER 5 g 12× 7', esperado: 'Y=9, X=7 (12× desliga o lift)', obtido: 'T,Z,Y,X = 0,9,60,7 (lift ligado)', hip: 'executar(\'12x\') deixa liftOk=true; manual p. 176 lista 12× e 12÷ entre as teclas que desligam o lift' },
  { id: 'TK-02', pag: '176', teclas: '9 ENTER 6 g 12÷ 7', esperado: 'Y=9, X=7', obtido: 'T,Z,Y,X = 0,9,0.5,7', hip: 'idem TK-01 para 12÷' },
  { id: 'TK-03', pag: '180', teclas: '7 ENTER 8 ENTER 9 ENTER 100000 PV 1 i 360 n PMT FV', esperado: 'T,Z,Y preservados = 7,8,9 (n,i,PV,PMT,FV calculando só substituem X)', obtido: 'T,Z,Y,X = 8,9,−1028,612597,0,00026', hip: 'teclaTVM() usa empurrar() ao calcular: com liftOk=true (depois de um cálculo anterior) levanta a pilha; a tabela da p. 180 mostra T,Z,Y inalterados' },
  { id: 'TK-04', pag: '180', teclas: '7 ENTER 12 n 1 i 1000 PV 100 CHS PMT 3 f AMORT', esperado: 'Z = x = 3 e T = y anterior = 7', obtido: 'T=0, Z=3', hip: 'AMORT só preenche Z com x; a tabela da p. 180 põe y em T (função de dois resultados levanta a pilha com y→T)' },
  { id: 'TK-05', pag: '180', teclas: '5 n 1000 PV 100 FV 5 ENTER 1 f SL', esperado: 'T,Z,Y,X = 5,1,720,180 (x em Z, y em T)', obtido: 'T,Z,Y,X = 0,0,720,180', hip: 'dupla() não preserva x/y em Z/T para SL/SOYD/DB (p. 180, coluna V Ý #)' },
  { id: 'TK-07', pag: '75', teclas: '19.8745632 ENTER 5 − f 0', esperado: '15,', obtido: '15', hip: 'formatarFix(x, 0) omite a vírgula final (classe "ponto-final-inteiro")' },
  { id: 'TK-08', pag: '75', teclas: '19.8745632 ENTER 5 − f 9', esperado: '14,87456320 (8 casas)', obtido: '14,874563200', hip: 'FIX 9 deveria mostrar só 8 casas' },
  { id: 'TK-09', pag: '25, 187', teclas: '1 STO + 5', esperado: 'Error 4', obtido: '1,00 (executou)', hip: 'armazenar() aceita aritmética em R5–R9/R.x; a 12C só admite R0–R4' },
  { id: 'TK-10', pag: '77', teclas: '9.999999999 EEX 99 ENTER 10 ×', esperado: '9,999999 99', obtido: 'Error 0', hip: 'validar() converte estouro em Error 0; o manual manda parar e exibir ±9,999999 99' },
  { id: 'TK-11', pag: '81', teclas: 'f CLEAR Σ 3 ENTER 5 Σ+ 3 ENTER 5 g Σ+', esperado: 'Σ−: n volta a 0', obtido: 'n = 2 (g Σ+ executa Σ+)', hip: 'MAPA_G não tem SIGMA+ (nem Σ−); o painel contorna enviando o código SIGMA- (codigoG). Na API de teclas físicas g Σ+ = Σ+ e g + = Σ+ (entrada espúria em MAPA_G[\'+\'])' },
];
