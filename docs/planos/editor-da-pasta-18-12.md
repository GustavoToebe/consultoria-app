# Editor da pasta: Treino, Dieta e Mobilidade trocam sem perguntar (18/12/2026)

Situação: Em PR · Onde: branch `feat/editor-da-pasta` · Atualizado: 19/12/2026

## Objetivo
Trocar entre Treino, Dieta e Mobilidade da mesma pasta SEM perguntar nada; perguntar só ao SAIR da pasta, numa janela única. Os rascunhos ficam só em memória (nunca localStorage) enquanto o treinador está na pasta.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde mora o rascunho | `sessaoDaPasta.ts`: Map em memória por plano aberto na pasta (estado do `usePlanoEditor` com desfazer/refazer, versão, rolagem, item aberto). Abrir plano de OUTRA pasta apaga tudo; sair dos editores apaga | Claude |
| D2 | Troca de aba | Sem janela; a aba volta como estava (rolagem restaurada por tempo, até 3 s) | Gustavo, 18/12 |
| D3 | Pendência | Bolinha âmbar na aba + dica/nome acessível "Alterações não salvas" | Gustavo, 18/12 |
| D4 | Salvar rascunho | Só o editor aberto | Gustavo, 18/12 |
| D5 | Publicar | Botão dividido: "Publicar alterações (N)" publica tudo; a seta abre Treino/Dieta/Mobilidade com caixas e "Salvar rascunho de todos"; resultado item a item (falha parcial) | Gustavo, 18/12 |
| D6 | Sair da pasta | Janela única "Sair sem salvar?" com [Salvar rascunho] [Descartar] por pendente e rodapé [Descartar tudo] · [Cancelar] · [Salvar tudo]; `beforeunload` ao fechar/recarregar | Gustavo, 18/12 |
| D7 | "Trocar de plano sem salvar?" | Continua só ao trocar de plano do MESMO tipo, no formato único | Gustavo, 18/12 |
| D8 | Conflito | Usa o 409 `CONFLITO_EDICAO` que já existe. O texto "Fulano alterou a dieta às 17:40" exigiria autor e hora no backend (a entidade só tem `@Version`); NÃO foi feito, o aviso é genérico ("Outro membro da equipe alterou este plano…") | Claude (Gustavo ausente; a confirmar) |

## Passos
- [x] 1. Regra pura `dominio/editorDaPasta.ts` (pendentes, contagem, janela, resultado por item) + jest
- [x] 2. `sessaoDaPasta.ts`, `usePlanoEditor`, `MolduraDoEditor`, bolinhas no `SeletorDePlanosDaPasta`
- [x] 3. `PublicarAlteracoesDaPasta` (botão dividido com seleção), janela única em `GuardaDeSaida`, `beforeunload`
- [x] 4. e2e `editor-da-pasta-abas.spec.ts`
- [ ] 5. PR com a CI verde, merge

## Fora do escopo
Autor e hora no aviso de conflito (precisa de campo novo no backend); rascunho que sobrevive a recarregar a página (de propósito: nunca localStorage).

## Evidências
- tsc 0; eslint 0; jest `src/treinador src/dominio src/ui`: 12.894 verdes.
- e2e: `editor-da-pasta-abas` (18, inclusive 1280/1366/1920/2560/3440 e 360/390/430 sem rolagem horizontal), `sair-sem-salvar-unico`, `seletor-de-planos-da-pasta`, `liberacao-de-plano`, `pasta-e-atualizacao`, `pasta-periodo`: 129+ verdes. A falha intermitente da rolagem a 1280 aparece só com specs em paralelo (carga da máquina); o arquivo passa com 1 worker e a restauração agora espera por tempo.
- Testes alterados de propósito (trocar de aba não pergunta mais; a saída da pasta é a janela por item): `sair-sem-salvar-unico.spec.ts` (treino de pasta), `seletor-de-planos-da-pasta.spec.ts`, `liberacao-de-plano.spec.ts` e `pasta-e-atualizacao.spec.ts` (botão "Descartar tudo" no lugar de "Sair sem salvar"); `guarda.test.ts`, `LinkTexto.test.tsx`.
- Não verificado: nada visto renderizado; nativo; o aviso de conflito com autor e hora.
