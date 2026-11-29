# Inventário HP 12C — Auditoria, Estágio 1

Gabarito: `manual-pt.pdf` (hp 12c guia do usuário, 4ª ed., HP 0012C-90004). Implementação lida em `packages/core/src/hp12c/*.ts` (motor) e `packages/web/src/components/hp12c/{teclas.ts,Hp12cPanel.tsx}` (painel), branch `hp12c-auditoria` @ fb2ecbd3.

## 0. Convenções e ressalvas

- **Páginas**: "p. N (PDF)" = página do arquivo PDF = número impresso no cabeçalho/rodapé da página (conferido nas 220 páginas; o PDF é uma reimpressão de 218 páginas). **As referências cruzadas internas do manual ("página 35") e o Sumário estão defasados em +1 a +6 páginas** (ex.: o Sumário dá "juros simples = 35"; está na p. 34; o Sumário dá Apêndice D = 197, está na p. 190–198). Todas as páginas deste inventário são as reais.
- **Teclado físico**: o PDF não traz figura do teclado completo. A posição física abaixo vem do conhecimento do layout da 12C (grade 10×4, ENTER ocupa 2 linhas) e dos códigos de tecla dos programas do manual (ex. `34` = x↔y, linha 3 coluna 4; `43 31` = g PSE; `43 34` = g x≤y; `45 1` = RCL 1; `25` = %; `36` = ENTER; pp. 95, 110, 113). Pontos NÃO confirmados no PDF estão marcados **[confirmar]**.
- **Status**: `implementada` = há comportamento no motor e a tecla do painel chega a ele; `parcial` = existe mas diverge/está incompleta (detalhe na coluna); `pendente` = não implementada (painel mostra "em breve" ou ignora a tecla). Status é por leitura de código (Estágio 1); a conformidade numérica será medida nos estágios seguintes com `casos.json`.
- Mapeamento de glifos do PDF (fonte de símbolos): ver `job/estagio1-brief.md`.

## 1. Teclas físicas (39 posições)

Colunas: Pos = linha.coluna; f = função dourada (acima da tecla); g = função azul (face inferior). Status entre parênteses.

### Linha 1

| Pos | Primária (pp.) | f (pp.) | g (pp.) |
|---|---|---|---|
| 1.1 | **n** — armazena/calcula nº de períodos (p. 33–34, 40–44) *(implementada; n calculado fracionário arredonda p/ cima, p. 40)* | **AMORT** — amortização de x períodos, atualiza PV e n (p. 55–59) *(implementada; atualiza n e PV, arredonda ao FIX)* | **12×** — x·12 → n (p. 40) *(implementada)* |
| 1.2 | **i** — taxa por período (p. 33–34, 44–45) *(implementada)* | **INT** — juros simples (p. 34–36) *(pendente: `fEmBreve`)* | **12÷** — x÷12 → i (p. 40) *(implementada)* |
| 1.3 | **PV** (p. 33–34, 45–46) *(implementada)* | **NPV** (p. 60–65) *(implementada)* | **CF0** — fluxo inicial (p. 65) *(implementada)* |
| 1.4 | **PMT** (p. 33–34, 47–48) *(implementada)* | **RND** — arredonda a mantissa ao FIX em vigor (p. 86) *(implementada)* | **CFj** — fluxo j (p. 65–66) *(implementada)* |
| 1.5 | **FV** (p. 33–34, 49–50) *(implementada)* | **IRR** (p. 65–66, 184–185) *(parcial: sem palpite `RCL g R/S`-estimativa do Apêndice B; grava i; Error 3/7 conforme motor — a verificar)* | **Nj** — repetições 1–99 (p. 63–64) *(implementada; limite 99 → Error 6 p. 188)* |
| 1.6 | **CHS** — troca sinal (p. 17) *(implementada; em expoente troca sinal do expoente)* | — | **DATE** — data + dias, mostra dia da semana (p. 30–31) *(implementada)* |
| 1.7 | **7** | — | **BEG** — modo início (p. 38–39) *(implementada)* |
| 1.8 | **8** | — | **END** — modo fim (p. 38–39) *(implementada)* |
| 1.9 | **9** | — | **MEM** — mapa de memória "P-08 r-20" (p. 96–97) *(pendente: `gEmBreve`)* |
| 1.10 | **÷** (p. 19–22) *(implementada; ÷0 → Error 0)* | — | — |

### Linha 2

| Pos | Primária | f | g |
|---|---|---|---|
| 2.1 | **yˣ** (p. 88–89) *(implementada)* | **PRICE** (p. 69–70) *(pendente)* | **√x** (p. 86) *(implementada)* |
| 2.2 | **1/x** (p. 86) *(implementada)* | **YTM** (p. 70–71) *(pendente)* | **eˣ** (p. 86) *(implementada)* |
| 2.3 | **%T** (p. 28–29) *(implementada)* | **SL** (p. 71–73) *(implementada)* | **LN** (p. 86) *(implementada)* |
| 2.4 | **Δ%** (p. 27–28) *(implementada)* | **SOYD** (p. 71–73) *(implementada)* | **FRAC** (p. 87) *(implementada)* |
| 2.5 | **%** (p. 26–27) *(implementada)* | **DB** (p. 71–73) *(implementada)* | **INTG** (p. 86–87) *(implementada)* |
| 2.6 | **EEX** — expoente (p. 18) *(implementada)* | **[confirmar]** não há f nesta tecla na face da 12C | **ΔDYS** — dias entre datas (p. 31–32) *(implementada; mapeada como `DDYS`)* |
| 2.7 | **4** | — | **D.MY** (p. 30) *(implementada)* |
| 2.8 | **5** | — | **M.DY** (p. 30) *(implementada)* |
| 2.9 | **6** | — | **x̄w** média ponderada (p. 85–86) **[confirmar posição]** *(implementada, mas o painel/`MAPA_G` põe `x̄w` na tecla **2**, não na 6 — ver 1.7 abaixo)* |
| 2.10 | **×** (p. 19–22) *(implementada)* | — | — |

### Linha 3

| Pos | Primária | f | g |
|---|---|---|---|
| 3.1 | **R/S** — executa/para programa (p. 91, 104) *(pendente)* | **P/R** — alterna Programação/Execução (p. 90–91, 213) *(pendente)* | **PSE** — pausa (p. 100–104) *(pendente)* |
| 3.2 | **SST** — passo a passo (p. 94–98) *(pendente)* | **CLEAR Σ** (p. 18, 81) *(implementada)* | **BST** — passo atrás (p. 94, 98) *(pendente)* |
| 3.3 | **R↓** — rola a pilha (p. 177) *(implementada)* | **CLEAR PRGM** (p. 18, 90–91, 95) *(pendente)* | **GTO** (p. 98, 106–114) *(pendente)* |
| 3.4 | **x↔y** (p. 77, 177) *(implementada)* | **CLEAR FIN** (p. 18, 34) *(implementada)* | **x≤y** teste (p. 110–113) *(pendente)* |
| 3.5 | **CLx** (p. 18) *(implementada; desliga o stack lift)* | **CLEAR REG** (p. 18, 24) *(implementada)* | **x=0** teste (p. 110–113) *(pendente)* |
| 3.6/4.6 | **ENTER** (p. 19–20, 176) *(implementada)* | **CLEAR PREFIX** — mantissa de 10 dígitos enquanto pressionada; cancela f/g/STO/RCL/GTO (p. 17, 76) *(pendente — `f ENTER`/`f CLEAR PREFIX` sem efeito)* | **LSTx** (p. 78–79, 181) *(implementada)* |
| 3.7 | **1** | — | **ŷ,r** estimativa de y (p. 83–85) **[confirmar posição]** *(painel: tecla 1 → `YR` (ŷ,r))* |
| 3.8 | **2** | — | **x̂,r** estimativa de x e r (p. 83–85) **[confirmar posição]** *(pendente: **não há** `x̂,r` no motor nem no painel)* |
| 3.9 | **3** | — | **n!** (p. 86) *(implementada)* |
| 3.10 | **−** | — | — |

### Linha 4 (a coluna 6 é a metade inferior do ENTER)

| Pos | Primária | f | g |
|---|---|---|---|
| 4.1 | **ON** (p. 16) *(parcial/sem efeito: `emBreve`; sem desligar, sem Pr Error, sem ON+funções de teste)* | — | — |
| 4.2 | **f** prefixo dourado (p. 16–17) *(implementada; `f CLEAR PREFIX` ausente)* | — | — |
| 4.3 | **g** prefixo azul (p. 16–17) *(implementada)* | — | — |
| 4.4 | **STO** (p. 23–25) *(parcial: aritmética `STO + − × ÷` aceita R0–R9 e R.0–R.9; o manual (p. 25, 187) só admite R0–R4 e dá Error 4 em R5–R9/R.0–R.9)* | — | — |
| 4.5 | **RCL** (p. 23–25) *(implementada; RCL n/i/PV/PMT/FV aceito)* | — | — |
| 4.7 | **0** | — | **x̄** média (p. 81–82) *(implementada)* |
| 4.8 | **.** ponto decimal (p. 17) | **SCI** `f .` notação científica (p. 75–76) *(pendente: `f .` ignorado)* | **s** desvio-padrão (p. 83–84) *(implementada)* |
| 4.9 | **Σ+** (p. 80–81) *(implementada)* | — | **Σ−** (p. 81) *(implementada)* |
| 4.10 | **+** | — | — |

**f + dígito (0–9) = FIX n** (p. 74–75): *implementada* (FIX 0–9; com 9 casas a 12C exibe só 8 — p. 75 — **a conferir** no formatador). Dígitos `0`–`9`, `.`: *implementadas*; entrada limitada a 10 dígitos.

### 1.7 Discrepâncias de posição a confirmar (candidatas a bug de UI)
O PDF não traz figura do teclado. Pelo conhecimento do layout da 12C: `x̄w` fica sobre a tecla **6** e `ŷ,r`/`x̂,r` sobre **1**/**2**. O painel atual põe `x̄w` na **2**, deixa a **6** sem função g e não tem `x̂,r`. Estágio seguinte: confirmar com imagem do teclado (p. ex. face física/figura em outro manual HP) antes de alterar.

## 2. Resumo por função (status)

- **Implementadas (≈57 funções)**: n, i, PV, PMT, FV, CHS, EEX, ENTER, CLx, x↔y, R↓, + − × ÷, yˣ, 1/x, %T, Δ%, %, √x, eˣ, LN, n!, INTG, FRAC, RND, STO/RCL (+aritmética), g 12×, g 12÷, CF0, CFj, Nj, NPV, IRR, AMORT, BEG, END, DATE, ΔDYS, D.MY, M.DY, SL, SOYD, DB, Σ+, Σ−, x̄, s, ŷ,r, x̄w, LSTx, FIX 0–9, CLEAR FIN/REG/Σ, modo C (`STO EEX`).
- **Parciais**: IRR (sem palpite), STO/RCL aritmética (faixa de registradores/Error 4), ON.
- **Pendentes**: INT, PRICE, YTM, SCI, CLEAR PREFIX, x̂,r, MEM, e **toda a Parte II (programação)**: P/R, PRGM, CLEAR PRGM, R/S, SST, BST, GTO, PSE, x≤y, x=0, ΔPrograma "Pr Error".

## 3. Indicadores do visor (p. 16, 30, 38, 52–54, 74, 77, 90)

O manual fala em **sete** indicadores de estado (p. 74) sem enumerá-los; os descritos no texto: **f**, **g** (p. 17), **BEGIN** (p. 38), **D.MY** (p. 30), **C** (p. 52–54), **PRGM** (p. 90), **USER** (existe na face; sem função na 12C — **[confirmar]**) e o ícone de **bateria fraca** (p. 16). Palavra **running** (p. 77) durante cálculo longo; **Error n**, **Pr Error** (p. 77, 189).
Implementação: f, g, BEGIN, C, D.MY ✔; **PRGM ✘**, running ✘, bateria ✘, Pr Error ✘; `FIX n` é um indicador **extra** do painel (não existe na 12C real).

## 4. Modos

| Modo | Como se liga | Páginas | Status |
|---|---|---|---|
| END (padrão)/BEGIN | `g END` / `g BEG` | 38–39 | implementada |
| C (juros compostos em período fracionário) | `STO EEX` (alterna) | 51–54 | implementada (flag `c`) |
| D.MY / M.DY | `g D.MY` / `g M.DY` | 29–30 | implementada |
| PRGM | `f P/R` | 90–91 | **pendente** |
| FIX n | `f n` | 74–75 | implementada |
| SCI | `f .` | 75–76 | **pendente** |
| ENG | — **a 12C clássica não tem ENG** (só FIX e SCI); o pedido mencionava "FIX/SCI/ENG?" | — | n/a |
| Mantissa (PREFIX) | `f CLEAR PREFIX` mantida | 76 | **pendente** |
| Separador `.`/`,` | desligar; segurar `.` e apertar ON | 17 | n/a no painel (usa pt-BR fixo) |

## 5. Formatos de exibição (pp. 74–77)

- Padrão: 2 casas (p. 74); cálculos sempre com 10 dígitos internos; exibição arredonda (≥5 sobe).
- `f 0..9`: FIX n; FIX 9 mostra 8 casas (p. 75: "somente oito são exibidas"); FIX 0 mostra o ponto final, ex. "15," (p. 75).
- Número grande/pequeno demais para FIX → muda automaticamente para científica (p. 75).
- `f .` SCI: mantissa de 7 dígitos + expoente de 2 (ex.: `1,487456 01`, p. 76). 
- Estouro > 9,999999999×10⁹⁹ → exibe `9,999999 99` (ou negativo) e para (p. 77); < 10⁻⁹⁹ → vira 0.
- RND: arredonda o valor armazenado ao FIX em vigor (p. 86).
- Dígitos de entrada: até 10; separadores de milhar automáticos (p. 17).
- Memória contínua (p. 73): dados/estados/programas persistem ao desligar; "Pr Error" quando reinicializada (p. 77, 189).

## 6. CLEAR (p. 18, 24, 34, 81, 90, 213)

| Tecla | Zera | Status |
|---|---|---|
| CLx | X e visor (também cancela prefixo? não — só X) | implementada |
| f CLEAR Σ | R1–R6, pilha (X,Y,Z,T) e visor | implementada |
| f CLEAR PRGM | memória de programação (só no modo PRGM) | pendente |
| f CLEAR FIN | registradores financeiros (n,i,PV,PMT,FV; e fluxos NPV/IRR) | implementada |
| f CLEAR REG | armazenamento, financeiros, pilha e LSTx e visor | implementada |
| f CLEAR PREFIX | cancela prefixo; mostra mantissa | pendente |

## 7. Erros (Apêndice C, pp. 186–189)

| Erro | Condições no manual | Status no motor (`erros.ts`/`calculadora.ts`) |
|---|---|---|
| 0 Matemática | ÷ com x=0; 1/x com x=0; √x com x<0; LN com x≤0; yˣ com y=0 e x≤0, ou y<0 e x não inteiro; Δ% com y=0; %T com y=0; STO÷ (R0–R4) com x=0; n! com x não inteiro ou x<0 | implementada (n! > 69 → Error 0: **a conferir** vs. 12C) |
| 1 Estouro de registrador | STO + − × ÷ (R0–R4) com resultado > 9,999999999×10⁹⁹ | implementada (`armazenar`) |
| 2 Estatística | x̄ com n=0 ou Σx=0 [sic]; s com n=0, n=1, nΣx²−(Σx)²<0…; ŷ,r / x̂,r com variâncias nulas | parcial — mensagem de `erros.ts` existe; a verificar condição a condição |
| 3 IRR | Apêndice B (p. 184–185) | motor usa Error 3 para **fluxo malformado/Nj** (divergência de semântica a verificar) |
| 4 Memória | >99 linhas de programa; GTO para linha inexistente; aritmética STO em R5–R9 ou R.0–R.9 | **pendente** (motor usa Error 6 para registrador >19; sem Error 4) |
| 5 Juros compostos | n: PMT ≤ −PV·i; PMT = FV·i; i ≤ −100; sem solução. i: PMT=0 e n<0; fluxos todos do mesmo sinal. PV/PMT/FV/NPV com i ≤ −100 etc.; AMORT x≤0 ou x não inteiro; SL/SOYD n≤0, DB x≤0 ou não inteiro | parcial/implementada (a verificar caso a caso) |
| 6 Registradores | STO/RCL em registro inexistente/convertido em programa; CFj/Nj/NPV com n>20; Nj: x<0, x não inteiro, x>99 | parcial (limites 20 fluxos e Nj≤99 existem) |
| 7 IRR | Apêndice B | implementada como "TIR sem solução" |
| 8 Calendário | data inválida (ΔDYS, DATE); somar dias além do limite; PRICE/YTM: data inválida, >500 anos, vencimento < liquidação, sem cupom 6 meses antes | implementada para datas; PRICE/YTM pendentes |
| 9 Assistência técnica | falha de hardware | n/a |
| Pr Error | Memória Contínua reinicializada | n/a (sem equivalente) |

Comportamento: "qualquer tecla apaga o erro; a tecla não é executada" (p. 77) — motor: a primeira tecla após erro só limpa (✔).

## 8. Pilha, LSTx e stack lift (Apêndice A, pp. 174–183)

- Pilha de 4 níveis X,Y,Z,T (implementada). T replica ao descer (✔ `binaria`).
- ENTER copia X em Y, desabilita o lift (o próximo número substitui X). CLx, Σ+, Σ−, 12×, 12÷ também desabilitam o lift (p. 176); **gravar num registro financeiro** (`100000 PV`) também (nota p. 176) — motor: `liftOk=false` após armazenar TVM (✔), CLx (✔), ENTER (✔), Σ+ (✔), 12×/12÷: motor deixa `liftOk=true` (**divergência provável**, a verificar no Estágio 2).
- Funções de 1 número (1/x, √x, LN, eˣ, n!, RND, INTG, FRAC): não deslocam a pilha, salvam LSTx (✔).
- Funções de 2 números (+ − × ÷ yˣ % Δ% %T): resultado em X, LSTx = x, pilha desce; **% Δ% %T não descem a pilha** (p. 179) — motor: usa `s.x = r` sem mexer em Y/Z/T (✔).
- Funções que devolvem 2 valores (ΔDYS, INT, AMORT, PRICE, YTM, SL, SOYD, DB, x̄, s, ŷ,r, x̂,r): X e Y; `x↔y` mostra o segundo (p. 177) — tabela p. 180; motor: `dupla`.
- LSTx é gravado por: + − × ÷ 1/x yˣ eˣ LN √x RND FRAC INTG Σ+ Σ− x̂,r ŷ,r n! % Δ% %T DATE ΔDYS (p. 181). Motor: `Σ+` grava `lstx` (✔); financeiras n/i/PV/PMT/FV **não** gravam (✔ conforme lista).
- `g LSTx` desloca a pilha (salvo lift desligado) e copia LSTx para X (✔ `empurrar`).
- Constante em T: `k ENTER ENTER ENTER` (p. 182–183) (✔ por construção).

## 9. STO/RCL, registradores e memória (pp. 23–25, 96–97)

- Registradores de dados R0–R9 e R.0–R.9 (R.0..R.9 só livres sem programa); aritmética `STO + − × ÷` só **R0–R4** (p. 25). Estatística usa R1–R6 (Σ+). Implementação: 20 registradores; aritmética em todos (**divergência**).
- RCL n/i/PV/PMT/FV: p. 33–34. Implementada.
- `g MEM` p. 96–97: "P-08 r-20" (inicial); +7 linhas de programa por registrador convertido; 99 linhas ⇒ 7 registradores (R0–R6). **Pendente**.
- Memória contínua: `serializar()`/`restaurar()` em localStorage (painel) — **parcial** (não cobre programa).

## 10. Programação (Parte II, pp. 90–126) — tudo **pendente**

PRGM (`f P/R`), CLEAR PRGM, instruções com código de tecla "NN- cc" (p. 93–95), `g GTO nn` / `GTO .nnn`?? (conferir em p. 98), `R/S`, `SST`, `BST`, `PSE`, `x≤y`, `x=0`, `GTO` em ciclos (p. 106–109), modificação de programas (pp. 116–122), múltiplos programas (pp. 123–126), `g MEM`, expansão da memória (8 linhas + 7 por registrador, p. 96).

## 11. Vocabulário de tokens (usado em `casos.json`)

Um token por pressionamento; números inteiros num único token (ponto decimal; sem milhar; negativo = número + `CHS`); notação científica = mantissa, `EEX`, expoente. `f` e `g` são tokens; a função secundária vem pelo **nome da função**.

- **Primárias**: `0`..`9` (avulso, p. ex. após STO/RCL), `.`, `ENTER`, `CHS`, `EEX`, `+ - * /`, `n i PV PMT FV`, `yx`, `1/x`, `%T`, `DELTA%`, `%`, `R/S`, `SST`, `RDOWN`, `x<>y`, `CLx`, `STO`, `RCL`, `ON`, `SIGMA+`, `f`, `g`.
- **Após STO/RCL**: registrador (`0`..`9`, `.0`..`.9`; `n i PV PMT FV` só em RCL), com operador opcional entre STO e o registrador (`["STO","+","1"]`). `STO EEX` liga/desliga o modo C.
- **f**: `AMORT INT NPV RND IRR PRICE YTM SL SOYD DB PRGM P/R CLEAR_SIGMA CLEAR_PRGM CLEAR_FIN CLEAR_REG CLEAR_PREFIX FIX0..FIX9 SCI0..SCI9`.
- **g**: `12x 12div CF0 CFj Nj BEG END MEM D.MY M.DY DDYS DATE SQRT EXP LN FRAC INTG MEAN STDEV YHAT_R XHAT_R XW FACT SIGMA- PSE BST GTO x<=y x=0 LSTx`.
- Em programas, dígitos de linha (`GTO 0 5`) são tokens avulsos.
- Tokens extras criados pelos extratores estão listados na seção 12.
- **Esperados**: `apos_token_indice` = índice (0-based) do token depois do qual o visor mostra `visor` (texto idêntico ao do manual: vírgula decimal, ponto de milhar; sinal menos como `-`; as notações "–" e "−" do PDF foram normalizadas para `-`).
- Funções (`funcao`): TVM NPV IRR AMORT INT PRICE YTM SL SOYD DB DATE DDYS STAT PCT MATH STACK MEM FMT CLEAR ERRO MODO_C BEGEND PROG ARIT REG.

## 12. Contagens de `casos.json` (gerado por job/merge.js)

Total: **227** casos, **1668** valores esperados. Origem: manual 142, derivado 1, sequencia_sintetizada 74, resumo_sem_teclas 10.

- `manual`: exemplo impresso (teclas + visor) — gabarito direto.
- `sequencia_sintetizada`: condição de erro do Apêndice C (pp. 186–189) com sequência mínima de teclas **criada** pelo extrator (o manual não imprime sequência); valem como testes de condição, não como exemplo impresso.
- `resumo_sem_teclas`: condição descritiva sem sequência (Error 3, Error 9, Pr Error etc.).
- `derivado`: 1 caso deduzido do texto (S8-p96-01, P-15 r-19).
- Removidos na fusão por serem inventados: S8-p96-02 (programa de 8 instruções) e S8-p97-02 (P-99 r-07, sem teclas).

| funcao | casos |
|---|---|
| ERRO | 83 |
| PROG | 37 |
| TVM | 29 |
| ARIT | 11 |
| STACK | 11 |
| NPV | 9 |
| STAT | 8 |
| MATH | 6 |
| PCT | 5 |
| FMT | 4 |
| REG | 3 |
| DATE | 3 |
| AMORT | 3 |
| IRR | 3 |
| MEM | 3 |
| INT | 2 |
| MODO_C | 2 |
| PRICE | 2 |
| DDYS | 1 |
| YTM | 1 |
| DB | 1 |

Tokens além do vocabulário da seção 11 usados pelos extratores: `OFF`, `MINUS_HOLD` (segurar `-` e apertar ON, p. 73), `f` + `.` sem dígito (SCI sem casas, p. 76), `STO .0`/`RCL .0`, `RCL g 12div` (códigos `45 43 12`, pp. 135/158/159: semântica de `RCL g <tecla>` a esclarecer no Estágio 2 — idem o palpite de IRR `RCL g R/S` do Apêndice B, p. 185).

Verificação cruzada: dos visores numéricos dos casos `manual` não-PROG, 587 foram achados literalmente no texto das págs. citada..+2 e 101 não (repetições de passos de exemplos anteriores, valores só em imagem como `P-08 r-20`, ou a mesma tela em página vizinha) — nenhum foi inventado pelo script; revisar no Estágio 2 quando o caso falhar.

Possíveis erros de impressão registrados em `observacoes`: p. 13 (10.925,75 vs 10.925,76), p. 85 (B=0,001 em FIX 2), p. 132 (17 vs 9%), p. 168 (93.34), p. 188 ("i ≤ 100"), p. 154 (rótulos VPL/TIRM), pp. 53–54 (rótulo de STO EEX).
