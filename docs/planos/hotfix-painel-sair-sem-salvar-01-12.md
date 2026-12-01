# Hotfix 01/12: painel "Sair sem salvar?" e total parcial da dieta

Pedido do Gustavo (01/12, "preciso de um hotfix AGORA"). Branch `hotfix-painel-sair-sem-salvar`, saída do `origin/main` (20fc691b). O ok para subir foi dado por ele na conversa da sessão principal (painel e total parcial); a melhoria do "Por refeição" e do "Total da opção A" vai em PR separado, logo depois.

## H-001 Painel "Sair sem salvar?" (`ui/PainelConfirmacao.tsx`)
- Defeito: com a 3ª ação ("Salvar e sair", lote-01-12) os botões não cabiam nos 480 px do painel e o rodapé quebrava, deixando "Salvar e sair" sozinho embaixo.
- Correção: com `acaoPrincipal` o painel tem `maxWidth` 600 (Continuar editando · Sair sem salvar · Salvar e sair numa linha, à direita); sem ela segue 480. Abaixo de 768 px o rodapé empilha como antes.
- Evidência: `e2e/painel-sair-sem-salvar-hotfix.spec.ts` (1920, 1366, 1024, 768 e 390 px, claro e escuro: mesma linha no PC, empilhado no celular, nenhum botão fora do painel). Capturas em `Documents\capturas\hotfix-painel-01-12\sair-sem-salvar-*`.

## H-002 Total parcial da dieta
- Defeito: com itens sem valor (Frutas e Legumes, sem valor por decisão), "Total do dia", os totais da refeição e da opção mostravam "—" em kcal, P, C e G, enquanto a fibra já somava o que tem e marcava "parcial".
- Regra (`dominio/dieta.ts`, `somar`): kcal e macros somam só os itens com valor; `parcial[macro]` diz que algum item ficou de fora; sem nenhum item com valor, "—" (nunca zero); opção sem item soma zero. Item sozinho nunca é parcial. `kcalPorRefeicao` devolve `parcial` e deixa a fração nula (sem barra) quando o total do dia é parcial.
- Tela: "(parcial)" junto da kcal nas linhas compactas (um só, quando algum dos quatro é parcial), legenda "parcial" sob cada ladrilho e coluna do total, nome acessível com ", parcial" em cada valor; o aviso âmbar dos itens sem valor continua. Treinador (editor do aluno, editor e prévia do modelo), tela do aluno e PDF mostram os mesmos números.
- Fica estrito (sem espaço para o "parcial"): lista de modelos (`listaDeModelosDeDieta`, `modelos.ts`) e o resumo do Início do aluno (`resumoDoInicio`) mostram "—" se faltar valor, via `kcalSeCompleta`. Decidir com o Gustavo se esses também passam a mostrar a soma parcial.
- Evidência: jest completo 656 suítes / 17.030 testes; e2e (171, 0 falhas): `dieta-total-parcial-hotfix` (1366 e 390, claro e escuro, editor do aluno, editor do modelo e tela do aluno) e os specs de dieta existentes que a mudança afeta (`dieta-editor-melhorias`, `usar-modelo-de-dieta-folha` atualizados). Capturas `dieta-parcial-*` na mesma pasta.

## H-003 Imagem web (Trivy)
- A base `caddy:2-alpine` traz libcrypto3 e libssl3 3.5.9-r0 (CVE-2026-124709, HIGH, corrigida na 3.5.9-r2). `app/Dockerfile` ganha as duas no `apk upgrade` (3.5.10-r0 no Alpine 3.24); reescaneado com o Trivy 0.76.2: 0 vulnerabilidades, sem ignore.

## Fora do hotfix
- Melhoria do "Por refeição" (barra por macro, % do dia, tocar leva à refeição) e do "Total da opção A" (rótulos e bolinhas, divisão das calorias, selo "parcial" com os itens sem valor): PR seguinte.
