# Lote de correções de 30/11 (antes das 10h)

Situação: Publicado (merge `260b3cc3`, run 46196356072, CI verde) · Onde: `main` · Atualizado: 30/11/2026

## Objetivo
Fechar, antes das 10h de 30/11, o bug de perda de dados do PUT da marca e as sobras do relatório de 28/11 que o Gustavo mandou entrar agora (Evolução em colunas equilibradas, Ajuda em Limitada, índice da mobilidade, corrida do e2e do treino do aluno), mais o limite do plano e o teste real da IA. Origem: pedido do Gustavo em 28/11 (revisão do relatório e respostas A a G).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | PUT de configuração: campo ausente = não muda nada; só valor enviado (inclusive vazio, de propósito) altera | ausente mantém | Gustavo (28/11) |
| D2 | Evolução do aluno: Peso começa a coluna da esquerda e Avaliação física a da direita; Progresso e Fotos, em ordem, vão cada um para a coluna mais baixa; recalcula só ao abrir a tela e ao mudar a largura (nunca ao expandir ou trocar Lista/Gráfico); DOM e teclado seguem a ordem visual; abaixo de 2 colunas: Peso, Avaliação, Progresso, Fotos | como descrito | Gustavo (28/11) |
| D3 | Ajuda: a coluna de Perguntas frequentes aparece com área ≥ 1760 (também em "Largura do conteúdo" Limitada, 1800); `useTopicoVisivel` recebe a correção do índice dos Termos | 1760 | Gustavo (28/11) |
| D4 | Índice da mobilidade fixo ao rolar e com a seção à vista destacada, como o do Questionário (são duas peças diferentes: corrigir na mobilidade) | como descrito | Gustavo (28/11) |
| D5 | Limite do plano abaixo do uso nunca desativa aluno; só bloqueia novos, com aviso. O `alunos_ativos = 1` do PAGO no seed da Central não é alterado (decisão de negócio) | ver `liberacao-01-12.md`, D12 | Gustavo (28/11) |
| D6 | Teste real da IA estendido (uso e cache, documento com RIR, RPE, AMRAP e % da carga, PDF escaneado e PNG fictícios); Gemini fora | só Claude | Gustavo (28/11) |
| D7 | Aviso de privacidade §5 corrigido; `Termos.VERSAO` não sobe agora (sobe com a revisão do advogado) | ver `liberacao-01-12.md`, D11 | Gustavo (28/11) |

## Passos
Onda 1 (exploração, somente leitura) feita. Onda 2 (execução em paralelo, arquivos disjuntos): API (PUT da marca e demais PUTs, limite do plano, teste real da IA), Evolução, Ajuda, mobilidade. Onda 3 (em série): corrida do e2e do treino do aluno, e2e e capturas das áreas, verificação completa e push.

- [x] 1. PUT da marca: `textosFasesCiclo` e `diasAtualizacaoPadrao` ausentes mantêm (`MarcaPutParcialIntegrationTest`, 4 casos); mesmo defeito corrigido no `texto` do `PUT /inscricoes/configuracao`; auditoria dos demais PUTs feita (os outros já mantêm ou são "por inteiro" de propósito, documentados) — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 2. Limite do plano: `PlanoAplicadoIntegrationTest.limiteAbaixoDoUsoPelaSincronizacaoNaoDesativaNinguemESoBarraONovo` (149 ativos, limite 1: nada desativado; criar e reativar dão 409; consumo EXCEDIDO). Na importação o novo não dá 409: a linha fica de fora com o motivo "Limite de alunos do plano" (200) — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 3. `AvaliacaoDaIaRealTest` estendido (uso e cache impressos, RIR/RPE/AMRAP/% do 1RM, PDF escaneado e PNG fictícios); sem a variável ele é pulado. **A chamada real ainda não rodou** (precisa da chave de teste, a rodar pelo Gustavo) — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 4. Aviso de privacidade §5 (texto) e correção dos textos defasados dos planos — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 5. Aluno › Evolução em colunas equilibradas (item 12): `dominio/pilhasEquilibradas.ts`, `ui/PilhasEquilibradas.tsx`, `e2e/evolucao-colunas.spec.ts` (3 alunos × 1920/2560/3440 + redimensionar; capturas conferidas) — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 6. Ajuda: coluna de Perguntas com área ≥ 1760 e `useTopicoVisivel` com a correção dos Termos (`useSecaoVisivel`) — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 7. Índice da mobilidade fixo ao rolar; "seção à vista" = a seção escolhida (em 2 colunas só ela está montada; já levava `aria-current`/"Editando") — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 8. Corrida do `aluno-layout-treino.spec.ts`: `caixa()` espera duas leituras iguais seguidas (250 ms); 120/120 em 12 repetições — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 9. Docs no mesmo push: exceção "Sem acesso ao app" em `docs/design-e-front.md` (já registrada, linhas 624 a 628), Ajuda em 1760 e Evolução equilibrada no mesmo arquivo, P4e marcado com `e520736e` e o run 46174541030 — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072
- [x] 10. Verificação completa: `tsc` ok, lint 0 erros (10 avisos antigos), jest 577 suítes e 15.958 testes, `mvn verify` 4.012 testes, 0 falhas, 4 pulados (o teste real da IA, sem chave), JaCoCo ok (o 1º `verify` falhou em 2 testes dos Termos por causa da 2ª nota do advogado no aviso; testes ajustados e `verify` refeito inteiro); e2e completa 4.271 passaram, 435 puladas (capturas condicionais) e 4 falhas: 1 era defeito do spec novo da Ajuda (roda do mouse dada durante a rolagem suave do clique; corrigido, 10/10) e 3 do `filtros-laterais-fase-b.spec.ts` (testes diferentes a cada rodada, 40/40 isolado: intermitência por carga com 8 workers, fora do escopo do lote; regra do `AGENTS.md`: relatar, não trava o push). Duas tentativas do `expo export` do servidor do Playwright caíram com 0xC0000005 sem rodar teste; numa porta limpa (`E2E_PORTA`) funcionou — commit/run: `1d047f3a` (merge `260b3cc3`), run 46196356072

## Fora do escopo
- Depois de 01/12: "Sobre" de treino e dieta com Descrição e Orientações (precisa de campo na API), `ui/focoAcimaDoRodape.ts`, código sem uso (`FaixaDoModelo`, `AVISO_DO_MODELO`, `maisUsadas`), sugestões de design system, Desfazer da importação assistida, 1.4b, 1.8 completa, 3.10 e o `responseSchema` do Gemini.
- Mudar o valor `alunos_ativos = 1` do plano PAGO no seed da Central (decisão de negócio) e mover o Saraiva de plano.
- Ligar `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO` e `TREINOS_CADASTRO_ABERTO` (o Gustavo decide e liga).

## O que ficou para trás
- ~~`responsavelId` ausente ainda limpa o responsável padrão~~ · resolvido em 30/11 ([revisao-30-11-correcoes.md](revisao-30-11-correcoes.md)): ausente mantém, `null` limpa, UUID troca; o app sempre manda o campo.
- Aviso de privacidade §5 corrigido sem subir `Termos.VERSAO` (decisão do Gustavo; sobe com o advogado).
- Teste real da IA nunca rodou com a chave (a rodar pelo Gustavo); na importação com limite estourado o novo não dá 409, fica de fora com motivo (200).
- `filtros-laterais-fase-b.spec.ts` intermitente sob carga (passa isolado).
- Fora do lote e do Gustavo: PAGO com `alunos_ativos = 1` no seed da Central (não alterado), `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO` e `TREINOS_CADASTRO_ABERTO` (ele decide e liga), revisão do revisor do passo 4.1 da importação sem registro, decisões D5 a D9 da importação sem confirmação formal.
- Cada sobra também está em "Pendências soltas" no README.
