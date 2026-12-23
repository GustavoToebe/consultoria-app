# Over sabe o sistema

Situação: Em andamento · Onde: branches `over-sabe-o-sistema-23-12` e `over-ve-modulos-23-12` · Atualizado: 23/12/2026

## Objetivo
O assistente responde qualquer dúvida de uso do Overtraining (treinador e o que o aluno vê) com o passo a passo da Ajuda,
em vez de dizer que não sabe, e lê os módulos da consultoria para ajudar com os dados dela.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Fonte | A Ajuda (`app/src/ajuda/conteudo.ts`), gerada para `api/src/main/resources/ajuda/ajuda-do-assistente.json` | Gustavo, 23/12 |
| 2 | Escopo | Toda pergunta sobre o app; as travas seguem valendo para ações e dados | Gustavo, 23/12 |
| 3 | Busca | Por palavras (sem acento, plural, sinônimos curtos), até 5 tópicos e cerca de 6.000 caracteres; sem IA própria | `executor` |
| 4 | Recurso desligado | Tópico com `requer` não sai; o resultado nomeia o que está desligado | `executor` |
| 5 | O Over ajuda em tudo | Ferramentas de leitura de gamificação, desafios, retornos, automações, satisfação, agenda, atualizações e treinos concluídos | Gustavo, 23/12 |
| 6 | O que vai ao provedor | Permissão e chave da rota equivalente; sem contato, valor nem texto livre; emblemas do Diário ficam de fora | `executor` |
| 7 | Financeiro, anamnese, exames e fotos | O Over lê, com a permissão da tela; financeiro sem documento nem dado de pagamento; saúde só com o aviso atual aceito; arquivo e foto só quando pedidos | Gustavo, 23/12 |
| 8 | Modelo | Conversa no Haiku; montar ou revisar treino e dieta no Sonnet, cobrado pelo preço dele | Gustavo, 23/12 |
| 9 | Como trocar de modelo | Ao pedir ferramenta de plano, a rodada é refeita no Sonnet até o fim da mensagem (ler um plano também troca) | `executor` |
| 10 | Aviso de privacidade | Versão 2026-12-23 (novo aceite), com o que o Over consulta e o parágrafo da Google Agenda; marcas para o advogado | Gustavo, 23/12 |

## Passos
- [x] 1. Gerador, espelho com teste, ferramenta `buscar_ajuda`, prompt e textos da Ajuda (gamificação, automações, Google Agenda, domínio de e-mail, nomes dos grupos do menu) — commit/run: —
- [ ] 2. PR com a CI verde — commit/run: —
- [x] 3. `FerramentasDeModulos` (nove leituras), frase no prompt e regra em `api-integracoes-e-plataforma.md` — commit/run: — (teste local)
- [x] 4. Financeiro, anamnese, exames e fotos (`FerramentasDeDadosSensiveis`), modelo de plano, aviso de privacidade 2026-12-23 e Ajuda — commit/run: — (teste local)

## Fora do escopo
- Ainda não lidos pelo Over: avaliação física, lesões, ciclo, água, mobilidade, contratos, mural/aulões/enquetes/playlists, fila de interessados (além dos retornos), eventos pessoais da agenda, recordes e Números.

## O que ficou para trás
- Conferir com o provedor de verdade, em produção, se o modelo busca antes de responder e escolhe a ferramenta certa.
- Medir com o provedor de verdade o tempo de uma mensagem de plano no Sonnet (prazo de 90 s) e o custo de exame e foto.
- Revisão do advogado das marcas do aviso de privacidade.
