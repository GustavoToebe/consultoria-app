# Rodapé do cartão "Acesso ao app" (ficha do aluno)

Situação: Concluída em 11/12/2026 (sem commit) · Onde: branch front/acesso-ao-app-rodape (base origin/main c638f59e, sem commit) · Atualizado: 11/12/2026

## Objetivo
Pedido do Gustavo de 11/12 (fim da tarde), só visual: no cartão "Acesso ao app" da aba Ficha do aluno, o rodapé passa a ser uma
linha só, com a dica sem telefone à esquerda e os dois botões à direita. "Copiar mensagem" confirma no próprio botão, as ações das
linhas ficam alinhadas e o horário do último login sai do mono. O texto da mensagem, a regra do WhatsApp (precisa de telefone) e o
comportamento dos botões não mudam.

Pedido, item a item:
1. Rodapé numa linha, centrado na vertical. À esquerda, só sem WhatsApp, a dica "Sem telefone cadastrado: copie a mensagem ou" com o
   link "cadastrar telefone", que leva à aba Ficha do aluno com o foco no telefone. À direita, "Copiar mensagem" (secundário) e
   "Enviar acesso no WhatsApp" (principal; desabilitado com a dica no tooltip), na mesma altura.
2. "Copiada ✓" por cerca de 2 s no próprio botão, sem mudar a largura.
3. As ações das linhas (Situação, E-mail de acesso, Último login, Senha) na mesma coluna e com a mesma altura.
4. A hora do último login na fonte do texto, com algarismos tabulares. Se o mono vier do estilo global, ele não muda: o relatório
   diz onde ele é usado.
5. Em tela estreita, duas linhas: a dica em cima e os dois botões embaixo, ocupando a largura.
6. Temas claro, escuro e areia, só com tokens.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Uma linha ou duas | Pela largura medida do rodapé, não pela janela. Uma linha cabendo os botões (460 × texto) e, sem telefone, mais 16 + 200 da dica; senão duas linhas. Na ficha, o cartão fica numa coluna estreita: em 1280, 1366, 1920 e 2560, sem telefone, são duas linhas; em 3440, uma. Com telefone, uma linha a partir de 1920. | executor (pedido, itens 1 e 5) |
| D2 | Layout local no cartão | O `RodapeDeAcoes` empilha em coluna, com o WhatsApp em cima. O pedido quer os botões lado a lado embaixo da dica, então o arranjo fica no `CartaoAcesso`, sem mexer nas peças de `ui/`. | executor |
| D3 | Tooltip do WhatsApp desabilitado | O motivo (`MOTIVO_SEM_TELEFONE_PARA_ENVIAR`) vai no `title` do botão, que é a dica do navegador, nos dois arranjos. Ele deixa de ser escrito embaixo do botão. O `ui/DicaDoBotao` foi testado e descartado: ele abre embaixo do botão e o `Cartao` com cabeçalho (`overflow: hidden`) o corta na base do cartão. A captura em 3440 mostrou só uma tira da dica. Teclado e leitor de tela têm a dica escrita ao lado ou acima. | executor |
| D4 | "cadastrar telefone" | Usa a navegação que já existe (`?editar=1`, a mesma do "Cadastrar e-mail"), mais `?campo=telefone`, que o `FormAluno` lê para focar o telefone (na abertura ou com o formulário já aberto) e depois tira do endereço. Sem `ALUNO_ALTERAR`, a dica fica sem link: "Sem telefone cadastrado: copie a mensagem." | executor |
| D5 | "Copiada ✓" | A largura medida antes de copiar segura o botão durante os 2 s. O nome acessível continua "Copiar mensagem de acesso" e o aviso "Mensagem copiado." continua. | executor |
| D6 | Hora do último login | Só esta linha deixa o `numerico` e passa a usar `Texto` com `fontVariant: tabular-nums`, como a exceção da hora da Agenda de 01/12. O global não mudou. O mono vem de `ui/Texto.tsx` (`numerico` e as variantes `numero` e `destaque`) com `ui/numerosNoTexto.ts`, de `NUMERICO` em `ui/tipografia.ts` (12 arquivos) e de `ListaDeDados.ValorEmTexto`, isto é, de toda `LinhaDeDado numerico` (45 usos). A regra está em `docs/design-e-front.md` (linha 133) e no `AGENTS.md` (linha 360). A linha Convite ("Válido até …") segue em mono, porque o pedido não a cita. | executor (pedido, item 4) |
| D8 | "principal quando habilitado" | O WhatsApp continua `tipo="acao"`, a ação em destaque da área. A regra de 24/11 do `Botao` diz que `acao` é o que cria ou manda algo; `primario` é o neutro escuro. Trocar para `primario` é decisão do Gustavo. | executor |
| D7 | Spec antigo | Em `acesso-aluno.spec.ts`, o motivo escrito embaixo do botão e os botões em coluna com o WhatsApp em cima em 390 foram trocados pela dica nova e pelos botões lado a lado (itens 1 e 5 do pedido). | executor |

## Passos
- [x] 1. Rodapé, "Copiada ✓", hora tabular — `app/src/treinador/CartaoAcesso.tsx`
- [x] 2. Foco no telefone por `?campo=telefone` — `app/src/treinador/FormAluno.tsx`, com o mock do `FormAluno.test.tsx`
- [x] 3. e2e novo `app/e2e/acesso-ao-app-rodape.spec.ts` (390, 1280, 1920, 3440) e ajuste em `app/e2e/acesso-aluno.spec.ts`
- [x] 4. Verificações (evidência abaixo) — commit/run: — (sem commit; o commit fica com a sessão principal)

## Evidência
Rodada local de 11/12, sem commit, com `expo export --clear` (`EXPO_PUBLIC_NOVIDADES_FICTICIAS=1`), porta 8771 e workers=2. A última exportação já tem a dica em `title`.
- `npx tsc --noEmit -p .`: 0 erro. `eslint` nos 5 arquivos tocados: limpo.
- `jest src/treinador/FormAluno.test.tsx src/dominio/acessoAoApp*`: 53/53. O primeiro teste do `FormAluno` estourou o tempo uma vez com a máquina carregada; sozinho e na segunda rodada do arquivo, 11/11.
- `e2e/acesso-ao-app-rodape.spec.ts`: 12/12. São 390 e 1280 nos três casos, 1920 e 3440, mais escuro e areia em 1280 e 3440.
- `acesso-aluno`, `ficha-dados` e o spec novo na exportação final: 59 de 61 passaram. As duas falhas (`acesso-aluno` 108 e 147) foram na primeira carga e passaram sozinhas.
- Na exportação anterior (dica com `DicaDoBotao`), os 14 specs que citam "Acesso ao app", "Copiar mensagem" ou "Enviar acesso" tiveram 285 de 286. A falha foi em `convites-em-lote`, com JSON vazio sob carga, e passou sozinha.
- `sem-faixa-vazia.spec.ts -g "Ficha ·"` (8 rotas × 1280, 1366, 1920, 2560 e 3440): 40/40.
- Capturas conferidas nos temas claro, escuro e areia, em 390, 1280, 1920 e 3440, com e sem telefone, e de "Copiada ✓".

## Fora do escopo
- Item 3: medido antes de mexer, a borda direita do desenho do copiar e-mail e do "Definir nova senha" já coincidia, e os desenhos têm 32 px. Não houve mudança, só uma asserção no spec novo.
- O estilo global de número: decisão do Gustavo (D6).

## O que ficou para trás
- Item 1, tooltip: é o do navegador (`title`), não a dica desenhada da casa, porque o `DicaDoBotao` é cortado pelo `overflow: hidden` do `Cartao` na base do cartão. Para ter a dica da casa ali, uma das duas peças compartilhadas (`ui/DicaDoBotao`, abrindo para cima, ou `ui/Cartao`) teria de mudar, e isso fica fora desta unidade. Próximo responsável: coordenador ou Gustavo.
- Item 3, já alinhado antes da mudança: a borda direita dos desenhos de 32 px coincidia ("Alterar e-mail" + copiar e "Definir nova senha"). Foi medido e ficou só a asserção.
