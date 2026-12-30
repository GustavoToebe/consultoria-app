# Posts: materiais, estilos, em alta, força do Over e aprender com os posts

Situação: Em andamento · Onde: branch `posts-temas-de-hoje` (parte 1) · Atualizado: 29/12/2026

## Objetivo
Os Posts deixam de ficar sem assunto de madrugada e ganham materiais prontos com a marca, mais um estilo e um Over que escreve do
jeito do treinador. Oito partes, um pull request por parte, nesta ordem.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Temas antigos | Valem os últimos guardados, com a data deles, até os novos chegarem; "Sugestões" só sem nenhum | Gustavo (29/12) |
| 2 | Limpeza de 14 dias | O último dia com tema nunca é apagado | Claude (parte 1) |
| 3 | Data mais antiga que ontem | "Atualizado em DD/MM/AAAA", sem a hora | Claude (parte 1) |

## Passos
- [x] 1. Temas de hoje não podem sumir (API, tela, Ajuda, testes; sem migration) — commit/run: —
- [ ] 2. Força do Over: Rápido, Equilibrado e Forte, com custo por modelo — commit/run: —
- [ ] 3. Cinco estilos (entra o Neon) e "Usar este estilo em tudo" — commit/run: —
- [ ] 4. Aba Materiais e "Novo material" na Central (contrato proposto aqui antes de codar) — commit/run: —
- [ ] 5. Logo para quem não tem, pelo motor dos posts — commit/run: —
- [ ] 6. Vídeo e papel de parede com a marca (medir o ffmpeg antes) — commit/run: —
- [ ] 7. "Em alta" e "Trazer um link ou print" — commit/run: —
- [ ] 8. O Over aprende com os posts do treinador — commit/run: —

**Aviso de privacidade (30/12/2026):** os textos das partes 7 ("Print e link de referência") e 8 ("Seus posts") só publicam juntos,
quando o Gustavo aprovar o da parte 7. Os dois estão no aviso da branch `vitrines-publicas`, na versão 2026-12-30.

## Fora do escopo
- "Conectar o Instagram" (parte 8): depende da liberação da Meta e não aparece na tela.

## O que ficou para trás
- Parte 1: conferir em produção se a busca do dia rodou (tabela `tema_do_dia` e o log "Temas do dia").
