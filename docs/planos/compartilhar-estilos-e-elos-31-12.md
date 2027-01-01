# Compartilhar com estilo e estilo do elo

Situação: Em andamento · Onde: branch `estilos-do-elo` · Atualizado: 31/12/2026

## Objetivo
A imagem de compartilhar ganha sete estilos (o de hoje e seis com arte própria), a foto do aluno dentro da moldura e as conquistas
do dia. Na segunda parte, o aluno escolhe como o próprio elo aparece.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Estilos | Padrão, Neon retrô, Fofo sombrio, Ácido, Cibersigilismo, Neo-tribal e Death metal; lista de dados, o último usado fica lembrado no aparelho e o desconhecido volta ao Padrão | Gustavo, 31/12 |
| D2 | Texto fixo dos estilos | Enfeite nunca afirma nada sobre o treino: no Ácido, "TREINO", "CONCLUÍDO" e "OVERTRAINING" no selo. Raridade, grau e descrição vêm do emblema mostrado; dado que não existe não aparece | Gustavo, 31/12 |
| D3 | Emblemas | Um vira o assunto; dois ou três em fileira; mais de três, os três mais raros e "+ N". A família Diário nunca entra, nem no texto, nem pelo endereço | Gustavo, 31/12 |
| D4 | Foto | O cartão nunca abre na foto. Nos seis novos só há "Do estilo" e "Minha foto", que abre a escolha quando ainda não há foto; "Usar minha foto" fica só no Padrão, que continua com os cinco fundos | Gustavo, 31/12 |
| D5 | Elo na imagem | Só no treino de hoje: o elo de um dia passado não é guardado. O XP do dia só aparece se o dia inteiro veio na página do extrato | Claude, a confirmar |
| D6 | Conferência no Android | Exportação conferida no Chrome com largura de celular; o app instalado fica para quando houver APK novo | Gustavo, 31/12 |
| D7 | Nome da segunda parte | "Estilo do elo", dentro de Conquistas | Gustavo, 31/12 |
| D8 | Arte que não carrega | A imagem sai no Padrão, com aviso e "Tentar de novo"; o estilo lembrado não é esquecido | Claude, a confirmar |
| D9 | Death metal com foto | Título 25% menor e mais embaixo, para o rosto ficar livre em retrato fechado; no Feed, uma linha só ("38º TREINO"), também em Conquistas e Elo. A moldura foi reexportada do vetor do pacote com as garras e o escurecido no lugar novo | Gustavo, 31/12 |
| D10 | Imagem que não pode ser gerada | A tela avisa com uma frase clara; nunca baixa, compartilha ou publica imagem vazia ou em branco | Gustavo, 31/12 |
| D11 | Onde o estilo aparece | Em todo elo de um aluno: Conquistas, Início, "Mandou bem!", subida de elo e de divisão, fim da temporada, ranking, perfil do colega, moldura da foto e imagens; e a lista dos oito elos do próprio aluno. O catálogo do treinador (regras, exemplos e "alunos do elo") fica no Lapidado | Claude, a confirmar |
| D12 | Escolha do aluno | Vale ao tocar em "Salvar estilo", não ao tocar no desenho; com um estilo só liberado, o botão não aparece | Claude, a confirmar |
| D13 | Animação nos quatro estilos novos | A arte chega e flutua inteira, sem as rachaduras e o brilho do Lapidado, que seguem o recorte da pedra | Claude, a confirmar |
| D14 | Arte do elo que não abre | Na tela e na imagem o elo sai no Lapidado; na tela de compartilhar, com aviso e "Tentar de novo" | Claude, a confirmar |

## Passos
- [x] 1. Dados e regras: `dominio/estilosDoCartao`, `conquistasDoCartao`, `conteudoDoCartao`, `letreiro`, com teste — commit/run: —
- [x] 2. Desenho dos seis estilos (`aluno/cartao/estilos`), Conquistas e Elo no Padrão, fontes dentro do PNG na web — commit/run: —
- [x] 3. Tela Conquistas: painel do emblema e "Imagem da conquista" com as mesmas opções — commit/run: —
- [x] 4. "Mandou bem!" (`app/aluno/sessao/[uid]/concluido.tsx`): trocar `CompartilharCartao` por `CompartilharComEstilo` com `useConquistasDoTreino`; "Copiar texto" e "Publicar na comunidade" no `e2e/compartilhar-estilos.spec.ts` — commit/run: —
- [x] 5. Ajuda, novidade, `docs/regras/app-aluno-e-dieta.md`, `docs/design-e-front.md` e as capturas para o Gustavo — commit/run: —
- [x] 5b. Ajustes do Gustavo na PR #638 (31/12): D4, D9, D10 e os botões de baixo um embaixo do outro no celular pequeno (menos de 360 px) — commit/run: —
- [ ] 6. PR 2, servidor e regra (V614, rotas, `dominio/estilosDoElo`), na branch `estilos-do-elo` — commit/run: —
- [x] 7. PR 2, telas: imagens de `elos/`, "Estilo do elo" em Conquistas, chaves em Configurações, ajuda e `gerar-ajuda-do-assistente.mjs`; `e2e/estilo-do-elo.spec.ts` — commit/run: —
- [ ] 8. PR 2: o Gustavo vê as telas e as imagens exportadas de cada estilo antes de mesclar — commit/run: —

## Fora do escopo
- A imagem do cardio continua como está, sem os estilos.
- Os emblemas não foram redesenhados: `ui/Emblema` só passou a exportar a silhueta.

## O que ficou para trás
- **Não testado em iPhone.** O Gustavo testa depois de publicar: Baixar, Stories e "Publicar na comunidade", com e sem foto, nos seis estilos (em "Pendências soltas" no README).
- Conferir no app instalado, quando houver APK de novo: exportação, fontes e foto (em "Pendências soltas" no README).
