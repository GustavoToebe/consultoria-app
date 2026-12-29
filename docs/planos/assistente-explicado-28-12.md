# Assistente de IA explicado (Configurações › Assistente de IA)

Situação: Em andamento · Onde: branch `tela-assistente-explicada` · Atualizado: 28/12/2026

## Objetivo
A tela vazia só dizia "Nenhuma fonte ainda". O treinador passa a ver para que serve cada aba, o que enviar, o que acontece com o
arquivo e a diferença entre fonte e combinado. Cada informação aparece uma vez só.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Cartão do topo nas três abas | "Como o Over aprende com você", três blocos com a situação real; "Entendi" recolhe por pessoa, neste aparelho (`paineisRecolhidos`) | Gustavo, 28/12 |
| D2 | Explicação na página só com a aba vazia | Com conteúdo, a mesma explicação abre em "Como funciona", numa folha | Gustavo, 28/12 |
| D3 | Janela "Adicionar fontes" | Só o necessário para enviar; "O que acontece com o arquivo" abre a explicação por cima | Gustavo, 28/12 |
| D4 | "Posts" nas fontes | Some do envio e do detalhe até o criador de posts ler as fontes; o campo continua na API e no banco. O envio manda `usarEmPosts: false`; o detalhe conserva o valor guardado | Gustavo, 28/12 (o valor do envio, desenvolvimento). Superada no mesmo dia: o criador de posts passou a ler as fontes e "Posts" voltou à tela |
| D5 | Onde moram os textos | `app/src/ajuda/conteudo.ts`, como os outros textos do Over: os geradores da Ajuda leem o arquivo direto pelo Node e ele não pode ter import | Desenvolvimento |
| D6 | Um "Como funciona" só por tela | Vazia e recolhida: reabre o cartão. Com conteúdo: abre a folha, que traz os três blocos e "Mostrar na página" quando o cartão está recolhido | Desenvolvimento |

## Passos
- [x] 1. Conferir que nada no servidor lê `usarEmPosts` (só grava e devolve; quem consulta fonte olha Treinos e Dietas, `FerramentasDeFontes`) — commit/run: —
- [x] 2. Textos, regras puras e Ajuda — commit/run: —
- [x] 3. Tela nas três abas, folha e janela de envio — commit/run: —
- [x] 4. e2e nas quatro larguras, claro e escuro — commit/run: —
- Capturas vistas: 390, 1280, 1920 e 3440 px, claro e escuro. Claro areia e contraste alto não foram conferidos (só cores do tema).

## Fora do escopo
- O jeito como o Over responde, a leitura das fontes, créditos e migrations.

## O que ficou para trás
- Número do PR em `app/novidades/2026-12-28-assistente-explicado.md` (`prs`) e `node scripts/novidades/gerar.mjs` depois.
- Criador de posts consultar as fontes: feito depois, no lote `itens-aprovados-28-12`.
