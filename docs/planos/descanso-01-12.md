# Descanso no editor de treino (F3, 01/12)

Situação: Entregue sem commit · Onde: branch descanso-01-12 (saída de editores-planejamento-01-12, base 59d50786) · Atualizado: 01/12/2026

## Objetivo
Treino importado sem descanso é válido: o editor para de acusar "descanso faltando", dá para limpar o descanso de uma série e o aviso do plano sem dia de folga na semana deixa de ser lido como erro (reuniões 28/11 e 30/11: R1128-C18, C19, C20 e R1130-C16).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Treino sem descanso é válido (C19) | Nas séries comuns (entre séries e entre exercícios; drop-set, rest pause e as demais técnicas também) nada acusa descanso vazio e publica normal; a importação continua sem inventar descanso | Gustavo, 01/12 |
| D2 | Descanso do cluster | Continua exigido (regra de 27/11): cluster sem descanso é ponto para revisar âmbar ("Falta o descanso" na lista e na tabela, "Defina o descanso…" na série aberta), sem travar publicar | Gustavo, 01/12 (resposta 4 do lote) |
| D3 | Limpar o descanso (C18) | Opção "Nenhum" no topo da lista do Descanso = `null`; 0 continua digitável ("0 s"). Para o aluno nulo e 0 dão o mesmo (só vê descanso acima de 0) | F3 |
| D4 | Texto do aviso do plano sem dia de descanso (C16) | Continua aviso (não trava publicar; já aparecia em âmbar com o selo "Aviso" no Validar, no "Publicar com avisos?" e no Publicar tudo da pasta). Texto novo, igual na API (`ValidadorTreino`) e no app (`validacaoDoTreino`): "Nenhuma sessão da semana é de Descanso ou Descanso ativo. É só um aviso: dá para publicar assim." | F3, pedido do Gustavo |
| D5 | Causa do "falta descanso" do Bruce (28/11) | A regra antiga acusava toda série sem descanso; saiu em 2caa98b9 (28/11 23:58, já na main). O que restava é o cluster, que fica (D2). O C20 vinha de duas coisas: o selo da lista olha o exercício inteiro (um bloco preenchido não tira o selo se outro cluster segue vazio, correto) e o cartão "Resultado da validação" ficava com o resultado do servidor depois de editar (corrigido em `EditorDeTreino.tsx`) | F3, pelo código e git |

## Passos
- [x] 1. Reprodução em jest (texto fictício pelo `lerTreinoDeTexto`): `descansoDoTreinoImportado.test.ts` (série comum, drop-set e rest pause sem descanso não acusam; cluster acusa e some ao preencher) — commit/run: sem commit (F3 não commita)
- [x] 2. C19: descanso opcional nas séries comuns; o cluster mantém a regra de 27/11 (primeira entrega tinha tirado também o do cluster; desfeito pela decisão de 01/12) — commit/run: —
- [x] 3. C18: "Nenhum" no topo da lista do Descanso (nulo) — commit/run: —
- [x] 4. C16: texto novo do aviso na API e no app — commit/run: —
- [x] 5. C20: cartão do Validar só vale para o conteúdo validado (`EditorDeTreino.tsx`); selo do cluster some ao preencher, bloco a bloco — commit/run: —
- [x] 6. e2e `descanso-01-12.spec.ts` e capturas `capturas-descanso-01-12.spec.ts` — commit/run: —

## Fora do escopo
- `AssistenteDaPlanilha.tsx` diz "avisos para corrigir no editor" na prévia da planilha completa (não é desta frente).

## O que ficou para trás
- `AGENTS.md`: anotar o "Nenhum" (limpar = nulo) na série aberta, o texto novo do aviso do plano sem dia de descanso e o cartão do Validar que larga o resultado do servidor ao editar.
- `AssistenteDaPlanilha.tsx:667` diz "avisos para corrigir no editor".
