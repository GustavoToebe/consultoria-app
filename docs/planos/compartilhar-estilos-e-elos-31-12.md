# Compartilhar com estilo e estilo do elo

Situação: Em andamento · Onde: branch `compartilhar-estilos` · Atualizado: 31/12/2026

## Objetivo
A imagem de compartilhar ganha sete estilos (o de hoje e seis com arte própria), a foto do aluno dentro da moldura e as conquistas
do dia. Na segunda parte, o aluno escolhe como o próprio elo aparece.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Estilos | Padrão, Neon retrô, Fofo sombrio, Ácido, Cibersigilismo, Neo-tribal e Death metal; lista de dados, o último usado fica lembrado no aparelho e o desconhecido volta ao Padrão | Gustavo, 31/12 |
| D2 | Texto fixo dos estilos | Enfeite nunca afirma nada sobre o treino: no Ácido, "TREINO", "CONCLUÍDO" e "OVERTRAINING" no selo. Raridade, grau e descrição vêm do emblema mostrado; dado que não existe não aparece | Gustavo, 31/12 |
| D3 | Emblemas | Um vira o assunto; dois ou três em fileira; mais de três, os três mais raros e "+ N". A família Diário nunca entra, nem no texto, nem pelo endereço | Gustavo, 31/12 |
| D4 | Foto | O cartão nunca abre na foto. Nos seis novos só há "Do estilo" e "Minha foto"; no Padrão continuam os cinco fundos | Gustavo, 31/12 |
| D5 | Elo na imagem | Só no treino de hoje: o elo de um dia passado não é guardado. O XP do dia só aparece se o dia inteiro veio na página do extrato | Claude, a confirmar |
| D6 | Conferência no Android | Exportação conferida no Chrome com largura de celular; o app instalado fica para quando houver APK novo | Gustavo, 31/12 |
| D7 | Nome da segunda parte | "Estilo do elo", dentro de Conquistas | Gustavo, 31/12 |
| D8 | Arte que não carrega | A imagem sai no Padrão, com aviso e "Tentar de novo"; o estilo lembrado não é esquecido | Claude, a confirmar |

## Passos
- [x] 1. Dados e regras: `dominio/estilosDoCartao`, `conquistasDoCartao`, `conteudoDoCartao`, `letreiro`, com teste — commit/run: —
- [x] 2. Desenho dos seis estilos (`aluno/cartao/estilos`), Conquistas e Elo no Padrão, fontes dentro do PNG na web — commit/run: —
- [x] 3. Tela Conquistas: painel do emblema e "Imagem da conquista" com as mesmas opções — commit/run: —
- [x] 4. "Mandou bem!" (`app/aluno/sessao/[uid]/concluido.tsx`): trocar `CompartilharCartao` por `CompartilharComEstilo` com `useConquistasDoTreino`; "Copiar texto" e "Publicar na comunidade" no `e2e/compartilhar-estilos.spec.ts` — commit/run: —
- [x] 5. Ajuda, novidade, `docs/regras/app-aluno-e-dieta.md`, `docs/design-e-front.md` e as capturas para o Gustavo — commit/run: —
- [ ] 6. PR 2, servidor e regra (V614, rotas, `dominio/estilosDoElo`), na branch `estilos-do-elo` — commit/run: —
- [ ] 7. PR 2, telas: imagens de `elos/`, "Estilo do elo" em Conquistas, chaves em Configurações, ajuda e `gerar-ajuda-do-assistente.mjs` — commit/run: —

## Fora do escopo
- A imagem do cardio continua como está, sem os estilos.
- Os emblemas não foram redesenhados: `ui/Emblema` só passou a exportar a silhueta.

## O que ficou para trás
- Conferir no app instalado, quando houver APK de novo: exportação, fontes e foto (em "Pendências soltas" no README).
