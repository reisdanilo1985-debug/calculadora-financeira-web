# Relatório de Auditoria — Calculadora HP 12C (emulador do projeto)

Branch `hp12c-auditoria` (criada de `origin/hp12c` @ fb2ecbd3) · 29/11/2026 · para Danilo
Todas as contagens vêm de execução real nesta data; as saídas estão em `/workspace/calc-fin/auditoria-12c/verif/*.out`.

## 1. Resumo executivo

**Veredito:** o emulador reproduz agora o que o manual oficial descreve para as funções **financeiras, de calendário, estatística, pilha e erros**, com 159 dos 161 casos executáveis do manual aprovados. **Ainda não é uma 12C completa**: faltam INT, PRICE, YTM, MEM e toda a programação (teclas R/S, SST, P/R, GTO etc.). Esses itens aparecem como "pendente" nos testes, nunca foram apagados. **Nenhum aparelho físico foi testado**: o gabarito é só o manual.

| Medida | Antes da auditoria (estágio 2) | Agora |
|---|---|---|
| Casos numéricos do manual | 227 | **229** (2 acrescentados) |
| Aprovados | 110 | **159** |
| Falhas confirmadas | 42 | **2** (ambas justificadas, ver §6) |
| Pendentes (função não implementada ou sem teclas no manual) | 75 | **68** (58 + 10) |
| Testes de tecla (`teclas.test.ts`) | 98 (78 ok / 11 falhas / 9+ pendentes) | **99** (84 ok · 1 falha justificada · 14 pendentes) |
| Testes de correção (um por bug, citam a página) | — | **48** (43 ativos · 5 pendentes) |
| Testes diferenciais (12C × calculadora principal) | 320 entradas × 17 comparações | **idem**, 0 regressões, 8 diferenças > 1e-9 todas explicadas |
| Suíte do core | 588 ok / 91 skip | **643 ok / 88 skip** (27 arquivos) |
| Suíte do web | 209 | **209 / 209** |
| E2E (Playwright) | 35 ok / 10 skip | auditoria 12C: **36 ok · 0 falha · 8 skip**; suíte completa do web: **202 ok · 0 falha · 8 skip** |
| Build (tsc core + web + vite) | ok | **ok** |
| Lint | 0 erros | **0 erros** (60 avisos, os mesmos que já existiam) |

Atenção a uma correção de números: o estágio 3 anotou "165 passam" no arquivo `casos-manual.test.ts`; esse 165 conta também testes de estrutura e de formato. O número correto, por caso do manual, é **159 aprovados + 2 falhas justificadas + 68 pendentes = 229**.

## 2. Manual usado (gabarito)

- **"hp 12c calculadora financeira – guia do usuário", 4ª edição, peça HP 0012C-90004** (PDF oficial HP, bpia5239): https://www.hp.com/ctg/Manual/bpia5239.pdf
- Cópia local: `/workspace/calc-fin/auditoria-12c/manual-pt.pdf` (218 páginas impressas; página do PDF = número impresso).
- O Sumário e as referências cruzadas do manual estão defasados em 1 a 6 páginas; este relatório usa sempre a página real ("p. N (PDF)").
- O manual da 12C Platinum foi usado só como apoio, nunca como gabarito.
- O PDF **não traz figura do teclado**. Posições de teclas vêm do conhecimento da face da 12C e dos códigos de tecla dos programas do manual (ver §7, item 5).

## 3. Cobertura

| Indicador | Resultado |
|---|---|
| Funções implementadas / inventário (87 funções: 39 teclas + 18 f + 30 g) | **69 implementadas (79,3%)** · 3 parciais (ON, IRR sem estimativa/Error 3, RCL g 12÷/12×/R/S) · 15 pendentes. Implementadas + parciais: 72 (82,8%) |
| Casos do manual aprovados / total | **159 / 229 = 69,4%** |
| Casos do manual aprovados / executáveis (descontando 58 de função não implementada e 10 sem teclas) | **159 / 161 = 98,8%** |
| Funções com ao menos um teste que executa e passa | **71 / 87 = 81,6%**; as 15 pendentes + ON têm teste `skip` com motivo |
| Teclas físicas com teste que executa | **37 / 39 = 94,9%** (sem teste executável: R/S e SST, só programação) |
| Casos pendentes por motivo | PROG 37 · ERRO 20 (PRICE/YTM 10, CLEAR PRGM 2, descritivos 8) · INT 2 · PRICE 2 · YTM 1 · MEM 3 · FMT/SCI 1 · MATH/CLEAR PREFIX 1 · IRR/estimativa 1 |

Inventário completo (39 teclas × primária/f/g, indicadores, modos, CLEAR, erros, pilha): `docs/auditoria-12c/inventario.md` (cópia de `auditoria-12c/inventario.md`).
Nota: o inventário foi escrito no estágio 1 (status por leitura de código); a coluna "status" dele ficou desatualizada em itens corrigidos depois (ex.: x̂,r, STO aritmético, 12×/12÷). O status vigente é o da tabela abaixo.

## 4. Tabela por função

Colunas de casos = casos do manual da família: total / passou / falhou / pendente. "Páginas" = páginas do PDF dos casos.

| Família (teclas) | Status | Total | Passou | Falhou | Pend. | Páginas dos casos |
|---|---|---:|---:|---:|---:|---|
| TVM: **n i PV PMT FV**, g 12×, g 12÷, g BEG, g END | implementada | 29 | 29 | 0 | 0 | 12–13, 41–50, 128–133, 155–164 |
| FMT: f 0–9 (FIX), EEX, f . (SCI) | FIX/EEX implementadas; **SCI pendente** | 4 | 3 | 0 | 1 | 18, 74–76 |
| ARIT: + − × ÷, yˣ, ENTER, CHS | implementada | 11 | 11 | 0 | 0 | 19–22, 90, 152, 182–183 |
| REG: STO, RCL (e aritmética R0–R4) | implementada (RCL g 12÷/12×/R/S pendente) | 3 | 3 | 0 | 0 | 23, 25, 101 |
| PCT: %, Δ%, %T | implementada | 5 | 5 | 0 | 0 | 26–29 |
| DATE: g DATE, g D.MY, g M.DY | implementada | 3 | 3 | 0 | 0 | 30–31 |
| DDYS: g ΔDYS | implementada | 1 | 1 | 0 | 0 | 31 |
| INT: f INT | **pendente** | 2 | 0 | 0 | 2 | 34–35 |
| MODO_C: STO EEX | implementada | 2 | 2 | 0 | 0 | 52–53 |
| AMORT: f AMORT | implementada | 3 | 3 | 0 | 0 | 55, 57 |
| NPV: f NPV, g CF0, g CFj, g Nj | implementada | 9 | 9 | 0 | 0 | 62–69, 138–139, 153 |
| IRR: f IRR | parcial (sem estimativa; sem Error 3) | 3 | 2 | 0 | 1 | 65, 162, 184 |
| PRICE / YTM: f PRICE, f YTM | **pendente** | 3 | 0 | 0 | 3 | 70, 189 |
| DB / SL / SOYD: f DB, f SL, f SOYD | implementada | 1 (+ dentro de PROG/ERRO) | 1 | 0 | 0 | 71 (e 188) |
| MEM: g MEM, memória contínua (OFF) | **pendente** | 3 | 0 | 0 | 3 | 73, 96–97 |
| STACK: R↓, x↔y, CLx, LSTx, pilha, lift | implementada | 11 | 11 | 0 | 0 | 77–79, 110, 174–181 |
| STAT: Σ+, g Σ−, x̄, s, x̂,r, ŷ,r | implementada | 9 | 8 | **1** | 0 | 82–85 |
| MATH: 1/x, √x, eˣ, LN, n!, INTG, FRAC, RND | implementada (CLEAR PREFIX pendente) | 7 | 6 | 0 | 1 | 86–88, 165 |
| PROG: R/S, SST, BST, GTO, PSE, x≤y, x=0, P/R, CLEAR PRGM | **pendente** | 37 | 0 | 0 | 37 | 91–169 |
| ERRO: Error 0–9 (Apêndice C) | implementada (Error 3, Pr Error pendentes) | 83 | 62 | **1** | 20 | 186–189 |
| **Total** | | **229** | **159** | **2** | **68** | |

As falhas são `S6-p85-01` (STAT) e `APC-p188-02` (ERRO); ver §6. Também há **99 testes de tecla** (um por tecla/função, em `teclas.test.ts`) e testes de classe de formato (§6).

## 5. Bugs encontrados e corrigidos (antes × depois)

Cada correção tem teste escrito antes (28 de 36 falharam contra o motor original) e citam a página no próprio teste (`correcoes.test.ts`). Commits: **3f242192** (motor), **abddbce9** (ajustes finos), **c33fe2f3** (DCF), **0651f7de** (legendas do painel/E2E).

| # | Antes (comportamento errado) | Depois | Página (PDF) | Commit |
|---|---|---|---|---|
| G1 | `g BEG`/`g END`/`g D.MY`/`g M.DY` zeravam a marca "última tecla financeira": `5 n … 540000 FV g END PV` **gravava** em vez de **calcular** (ex.: −369.494,09 × 540.000,00) — 15 casos do manual | calculam | 12, 41, 43–50 | 3f242192 |
| G2 | CF0/CFj/Nj não atualizavam `n` nem R0..Rn; NPV não gravava em PV; IRR sem Error 6; sem `RCL g CFj/Nj` | CF0→R0, CFj→Rj, CF20 em FV, `n` = contagem, NPV→PV, IRR→i, Error 6, `RCL g CFj/Nj` | 59, 62–69, 153, 188 | 3f242192 |
| G3 | FIX 9 mostrava 9 casas (`14,874563200`) | `14,87456320` | 75 | 3f242192 |
| G4 | x̄w = Σxy/Σy (1,19 × 12,16) | Σxy/Σx; Error 2 se Σx = 0 | 85, 187 | 3f242192 |
| G5 | funções de dois resultados (ŷ,r, x̂,r) não levantavam a pilha | Y vai a Z | 85 | 3f242192 |
| — | `x̂,r` inexistente | implementada | 83–85 | 3f242192 |
| G6 | Error 0 no lugar de Error 1 (12× estourando), Error 4 (STO aritmético em R5–R9/R.x), Error 5 (AMORT x=0; SL/SOYD/DB), Error 6 (Nj inválido) | códigos conforme Apêndice C | 186–188 | 3f242192 |
| TK-01/02 | 12× e 12÷ deixavam o lift ligado | desligam | 176 | 3f242192 |
| TK-03/04/05 | TVM calculando levantava a pilha; AMORT/SL/SOYD/DB sem x em Z e y em T | conforme tabela de pilha | 180 | 3f242192 |
| TK-10 | estouro mostrava Error 0 | satura em `9,999999 99`; notação científica do manual | 77 | 3f242192 |
| TK-11 | `g Σ+` por tecla física não era Σ− | Σ− | 81 | 3f242192 |
| — | regra de arredondamento de `n` fracionário (fração < 0,005) | conforme nota | 41 | 3f242192 |
| — | AMORT: sinal dos juros com PMT oposto | INT = \|PV·i\|·sinal(PMT) (fórmula) | 191 | 3f242192 |
| — | SL/SOYD/DB: laço proporcional a n (vida 10¹⁰ não terminava); vida fracionária dava Error | forma fechada; vida fracionária | 195 | 3f242192 |
| — | `STO n/i/PV/PMT/FV` ignorado | grava | 209 | 3f242192 |
| — | `s` com variância negativa não dava Error 2; `5 f STO 1` virava 51 (f/g + STO/RCL engolidos) | Error 2; f/g + STO/RCL cancelam o prefixo | 17, 176, 187 | abddbce9 |
| — | **Calculadora principal** (DCF): "Não há TIR" para fluxos com duas raízes muito próximas (10,1% e 10,2%) | acha as raízes | — (fórmula) | c33fe2f3 |
| — | legendas do painel: g 1 / g 2 / g 6 | x̂,r / ŷ,r / x̄w | 83–85 | 0651f7de |

## 6. Falhas que continuam abertas (todas com `it.fails` + motivo)

| Item | Motivo |
|---|---|
| `S6-p85-01` (0,001 em FIX 2, p. 85) | O valor interno é 0,0011260…; em FIX 2 o visor mostraria 0,00. Erro de impressão do manual (compatível com FIX 3). O valor interno está conferido em `correcoes.test.ts` e a pilha foi corrigida. |
| `APC-p188-02` (PMT com i = 0 → Error 5) | A tabela diz "i ≤ 100" e contradiz os exemplos do próprio manual (PMT com taxa zero é linear). Provável erro de impressão (i ≤ −100). Gabarito duvidoso, não "ajustado". |
| Vírgula final em inteiros ("15,") — 12 ocorrências (classe + TK-07) | Só apresentação do LCD; o valor confere. Mudar exige mexer no visor/layout (fora do escopo). |
| Separador de data ("11-09-2004 6" × "11,09,2004 6") | Idem. |
| Total | **5 `it.fails` no repositório** |

## 7. Discrepâncias 12C × calculadora principal (teste diferencial)

Semente fixa, 320 entradas por família × 17 comparações; limiar: diferença relativa > 1e-9.

| Família | Tamanho da diferença | Causa | Bug ou convenção? |
|---|---|---|---|
| F5c — saldo da AMORT × Price ao quitar (6 casos) | resíduo absoluto ≤ 2,5×10⁻⁷ | o saldo é ≈ 0; a diferença relativa perde o sentido; a 12C arredonda a casas por parcela | **Convenção** (sem correção) |
| F8a — PMT digitado × função pura (2 casos) | 1,2×10⁻⁹ | o teclado guarda 10 dígitos de entrada (o 0 inicial conta), o que dá taxa `0,157790064`. O Codex mostrou que a explicação inicial ("PMT com 10 dígitos") estava incompleta | **Convenção** (coerente com visor de 10 posições; o manual não diz o contrário) |
| F4b — IRR (12C × DCF) | 3 casos do Codex (raízes 10,1% e 10,2%) | passo da varredura do DCF pulava raízes próximas | **Bug do DCF**, corrigido (c33fe2f3) |
| TIR escolhida com várias raízes (0% × 50%) | — | critérios de escolha distintos; as duas zeram o VPL | Convenção |
| Sinal do PMT / taxa a.a. × período | — | a 12C devolve PMT com sinal oposto a PV e recebe taxa já por período; o core usa a.a. | Convenção (normalizado no teste) |
| Demais famílias (PMT, FV, PV, NPV, AMORT juros/principal, ΔDYS, 30/360, DATE, dia da semana, ida e volta de datas) | 0 diferenças | — | — |

Sem equivalente no core (não comparável): INT (nem implementado), solver de n e i, INT365.

## 8. Pareceres das segundas opiniões

**Codex** (`codex-auditoria.md`) — veredito "fidelidade parcial": 12 achados (2 críticos: BEG/END gravam em vez de calcular; fluxos NPV separados dos registradores). Conferiu 75 dos 227 casos e apontou erratas. Revisou também o diferencial.
- **Acatado e corrigido** (reproduzido e sustentado pelo manual): 12C-01, 02, 03a, 04 (Nj/Error 6), 05, 06, 07, 08, 09, 10 (FIX 9/saturação), a raiz próxima do DCF, os 2 casos que faltavam (p. 83 `g x̄ g Σ−` e log decimal p. 86) e as erratas p. 132 (17→9%), APC-p187-09, APC-p188-08.
- **Recusado/não confirmado**: 12C-03b (limite de 10.000% no solver de i: o manual não dá valor), AMORT com PMT = 0 e limite de 9.999 parcelas (manual não lista), o "750,00" do SOYD (pela fórmula da p. 195 dá 500,00), RND em SCI, e a tolerância ampla `toBeCloseTo(-10, 0)` (sugestão de qualidade, não aplicada).
- **Fora de escopo** (pendentes): INT, PRICE, YTM, MEM, programação, TIR com estimativa/Error 3, separadores de data.
- A restrição dele: as suítes Vitest não rodaram no ambiente dele; ele reproduziu em Node direto.

**Antigravity** (`agy-auditoria.md`, somente leitura) — 17 achados de fluxo de teclas e UX (UX-01 a UX-17).
- **Acatado e corrigido**: UX-01, 02 (marca/digitação com BEG/END/D.MY/M.DY), UX-03 (fluxos × n), UX-04 (`RCL g CFj/Nj`), UX-05/06 (f/g/STO/RCL como prefixo), UX-07 (x̂,r e x̄w), UX-08, UX-09 (Errors 0/1/4/5/6), UX-10 (FIX 9, científica, overflow), UX-11 (`STO n/i/PV/PMT/FV`).
- **Recusado/não confirmado**: STO EEX/f FIX/ON entre teclas financeiras (nenhum exemplo do manual exige), `STO . + 1`, "1e-12 deveria ir para científica", 3º dígito do expoente, RND/AMORT com PMT = 0. **Mantido de propósito** (Detalhe): `g +`/`g −` como Σ+/Σ− (atalho legado usado por testes existentes; o manual não dá função g a essas teclas).
- **Fora de escopo** (visual/layout/CSS, proibido nesta auditoria): posição dos indicadores no visor, indicador `FIX n` extra, glifos `running`, toast "em breve" (1,6 s, sem nome da função), UX-12 a UX-17.
- Observação do próprio Antigravity: os prints que ele usou vinham de dois builds diferentes (um é do worktree `work`), então os achados visuais não valem para esta branch.

## 9. O que falta (pendências e limites)

**Pendentes (todos com `skip`/`it.fails` e motivo; nada foi apagado):**
1. Não implementados: **INT, PRICE, YTM, g MEM, programação inteira** (f P/R, R/S, SST, BST, GTO, PSE, x≤y, x=0, CLEAR PRGM), **SCI** (`f .`), **CLEAR PREFIX** com mantissa, **ON / ON+− (Pr Error) / OFF e memória contínua**, indicador `running` e `PRGM`.
2. `RCL g 12÷ / 12× / R/S` (hoje cancelam sem executar).
3. IRR com estimativa (`RCL g R/S`, Apêndice B) e **Error 3** (TIR complexa).
4. Apresentação do visor: vírgula final em inteiros, `,` nas datas, `.` decimal e `ON` + `.`.
5. **Posição das teclas g 1/2/6** (x̂,r / ŷ,r / x̄w): o manual não traz figura do teclado. Adotei a face real da 12C, coerente com o exemplo da p. 84 (`48 g x̂,r` = 28.818,93). Isso mudou 3 rótulos em `teclas.ts` (texto, não CSS). **Se o worktree `work` mexeu no mesmo trecho, o merge deve coincidir; conferir.** Precisa de confirmação com um aparelho ou foto do teclado.
6. Itens que o manual descreve sem valores e que ficaram sem caso: p. 33 (`RCL FV FV PV`), p. 17 (separadores), pp. 200–201 (autotestes), fronteiras das pp. 77 e 184–185.
7. Erratas do manual aplicadas no runner (3, justificadas em `falhas.md`): p. 132 (17→9), APC-p187-09 (índice do erro), APC-p188-08 (n > 10¹⁰ com `1 EEX 11`).

**Segunda opinião de IA:** nenhum bug resistiu a 3 rodadas de correção; portanto, nenhuma pendência técnica foi submetida a terceira IA. Decisões de produto (implementar INT/PRICE/YTM/programação, mudar o visor/layout) ficam para você.

**Limites desta auditoria:**
- **Nenhum aparelho HP 12C físico foi testado**; o gabarito é o manual (com 3 erratas e 2 casos de gabarito duvidoso, §6).
- Parte dos casos (74 sintetizados) vem de condições do Apêndice C com sequências criadas por mim; valem como teste de condição, não como exemplo impresso do manual.
- Só parte das páginas foi conferida em imagem; o restante foi conferido pelo texto extraído do PDF (587 visores achados no texto, 101 não, ver `inventario.md` §12).
- **A API real não sobe neste ambiente** (`better-sqlite3` não compila no Node 24; porta 3001 também estava ocupada). O E2E rodou com a config sem API (`playwright.12c.config.ts`), com os mesmos specs, porque os testes da 12C só mocam `/api`. A suíte E2E padrão com a API (`playwright.config.ts`) **não foi executada**.
- A porta 4173 (preview do worktree `work`) e a 3001 não foram tocadas; usei 4190 e 4191 com `CI=1`.
- Não toquei CSS, layout nem o worktree `work`.

## 10. Commits da branch `hp12c-auditoria` (desde fb2ecbd3)

| Commit | Conteúdo |
|---|---|
| 6c41e950 | Estágio 1: casos numéricos extraídos do manual |
| a26ddda2 | Estágio 2: testes automatizados, diferencial e E2E |
| 3f242192 | Estágio 3: correções do motor |
| c33fe2f3 | TIR do DCF acha raízes próximas |
| abddbce9 | `s` com variância negativa, f/g + STO/RCL, justificativas |
| 0651f7de | Legendas g 1/2/6 e E2E/UI alinhados |
| (final) | Estágio 4: relatório e inventário em `docs/auditoria-12c/` |

## 11. Como foi verificado (estágio 4)

| Verificação | Comando | Resultado | Saída |
|---|---|---|---|
| Core | `npm test -w @correcao/core` | 643 ok · 88 skip · 0 falha (27 arquivos) | `verif/core.out` |
| Casos/teclas/correções (JSON) | `vitest --reporter=json` em `tests/hp12c/__auditoria__` | 381 ok · 0 falha · 68+14+5+1 skip | `verif/auditoria-vitest.json` |
| Web | `npm test -w @correcao/web` | 209 / 209 | `verif/web.out` |
| Build | `npm run build -w @correcao/core` e `-w @correcao/web` (tsc + vite) | sem erro | `verif/build-core.out`, `verif/build-web.out` |
| Lint | `npx eslint .` | 0 erros, 60 avisos | `verif/lint.out` |
| E2E auditoria 12C | `E2E_BROWSER=playwright E2E_PORT=4190 CI=1 playwright test -c playwright.12c.config.ts auditoria12c` | 36 ok · 8 skip · 0 falha | `verif/e2e-auditoria12c.out` |
| E2E suíte completa (sem API) | idem, porta 4191, sem filtro | 202 ok · 8 skip · 0 falha | `verif/e2e-suite-completa.out` |
| **Não verificado** | E2E com API real; qualquer aparelho físico | — | ver §9 |
