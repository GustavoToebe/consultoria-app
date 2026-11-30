# Revisão do relatório de 30/11 e correções

Situação: Em andamento · Onde: branch `correcoes-30-11`, um PR e um push no fim · Atualizado: 30/11/2026

## Objetivo
Depois do lote de 30/11 ir à produção com 8 e2e intermitentes e 164 capturas só olhadas por amostra, deixar tudo verde (e2e completa 3 vezes seguidas), conferir os itens prometidos com commit e teste, corrigir os defeitos das capturas e entregar a observação por alimento da dieta. Origem: mensagem do Gustavo em 30/11 ("Revisão do relatório de 30/11 + correções", itens 1 a 10).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Chip da tag: `MISTURA_DO_CHIP = 0.15` aprovado, desde que o texto passe de 4,5:1 para qualquer cor nos dois temas | passa (4,58:1 ou mais; 4 cores extremas e varredura medidas em `corDaTag.test.ts`) | Gustavo (30/11) |
| D2 | Observação por alimento da dieta: até 300 caracteres, igual à da mobilidade; aparece na prévia, na dieta do aluno e no PDF; PDF da mobilidade também mostra a observação | no JSON do conteúdo, sem migration (como a mobilidade) | Gustavo (30/11); sem migration: Claude, a confirmar |
| D3 | "Nesta página" (`ui/IndiceDeSecoes`) também na Mobilidade, nos Termos e na Ajuda | feito; o arrastar de seções do índice da Mobilidade saiu (mover pelo ⋯) | Gustavo (30/11); remoção do arrastar: Claude, a confirmar |
| D4 | PUT de configuração: ausente mantém, `null` limpa, valor altera, para os PUTs que já eram parciais por natureza; os documentados "por inteiro" ficam | `responsavelId` (2 PUTs), `repasseAutomatico`, `duracaoHabitual` corrigidos | Gustavo (28/11, D1 de `lote-30-11-correcoes.md`); lista: Claude |
| D5 | Log: nenhum valor recusado nem texto livre vai ao log, só nome do campo e motivo | roteador de IA e push do Expo endurecidos; teste `LogsSemDadosDoClienteIntegrationTest` | Gustavo (30/11) |
| D6 | Planilha completa com largura útil de 1280 centralizada (exceção à regra "Automática = sem teto") | feito | Claude, a confirmar |

## Passos
- [x] 1. Fechar o PR #115 e apagar as branches já mescladas na main (12 apagadas; as não mescladas ficam) — feito em 30/11 (remoto), sem commit
- [x] 2. e2e: 7 specs instáveis estabilizadas (esperas de layout e de estado; 2.080 execuções sem falha; causa teste ou app de cada uma no relatório) — commit/run: `6d91b53f`
- [x] 3. API: PUTs parciais, log sem valor recusado, observação por alimento da dieta (`ConteudoDieta`, `ValidadorDieta`, `DietasPadrao`, importação assistida) — commit/run: `34594254` (`mvn verify` 4.068 testes, 0 falhas)
- [x] 4. App: observação por alimento (editor, prévia, aluno, PDFs), `normalizarRefeicoes` levando a observação — commit/run: `350f83bf`
- [x] 5. Telas: Recebimento, Lembretes, Contratos, Aparência, Padrões, Regras, Dieta, Tags, Mobilidade, Questionário, Termos, Ajuda, Planilha completa — commit/run: `350f83bf` e, para o total fixo da dieta e o bloco "Adicionar próxima seção" da mobilidade (achados da e2e completa), `644e15e2`
- [x] 6. Aviso de privacidade §5 sem subir `Termos.VERSAO` (teste `AvisoDePrivacidadeDaIaTest`) e docs defasados do item G — commit/run: `34594254` (teste), `b3367ee6`, `354eceb5` e `150f63fa` (docs)
- [ ] 7. Verificação completa: tsc, lint, jest, `mvn verify`, e2e completa 3 vezes seguidas — evidência: —
- [ ] 8. Capturas novas das telas corrigidas em `Documents\capturas\30-11-correcoes\` com o índice — evidência: —
- [ ] 9. Push na `main` com tudo verde — commit/run: —

## Causas das 7 specs instáveis (teste ou app)
Bateria final: 2.080 execuções (80 repetições, 8 workers, `CI=1`, porta e TEMP próprios, build limpo), 0 falhas; só os 7 arquivos de `app/e2e/` mudaram e nenhuma asserção foi afrouxada (esperas de layout e de estado em volta das mesmas conferências).

| Spec | Causa | Evidência | Correção |
| --- | --- | --- | --- |
| `aluno-cardio-timer` :64 | **Teste.** O relógio falso corre em tempo real: captura e carga gastam segundos entre os `expect` e o timer mostra "0:19" onde se espera "0:20". O "10/10 falham" com `page.clock.pauseAt` era sem o `page.clock.resume()` antes do envio (o envio espera um timer de 2 s do app, `ESPERA_APOS_GRAVAR_MS`) | sob CPU 5x: antes 35/80, depois 0/80 | `pauseAt` antes do Iniciar e `resume()` depois do `fastForward` |
| `aluno-barra-ao-rolar` :181 | **Teste**, com salto de layout do app: a folga do fim vem do `onLayout` do bloco de baixo e chega depois da rolagem | sob CPU 5x: antes 35/40, depois 0/40 | `toPass` em volta de rolar e das duas conferências |
| `aluno-layout-exercicio` :240 | **App** (remonte na primeira medida: `area` nasce `null`, séries empilhadas remontam em colunas); o teste só espera | antes 3/60, depois 0/80 | espera a coluna de apoio |
| `cores-execucao` :39 | **App**, mesma causa (leitura de estilo num nó solto do DOM devolve `""`) | antes 9/240, depois 0/320 | espera a coluna de apoio e `toHaveCSS` |
| `financeiro-encerraram-sem-renovar` :37 | **Teste** (a Grade começa em 1 coluna; duas `boundingBox` em momentos diferentes) | sob CPU 5x: antes 3/160, depois 0/160 | `toPass` em volta das duas leituras |
| `painel` :382 | **Teste, causa provável e não provada:** o reload logo após o Salvar cai no `history.go(-1)` assíncrono da guarda de saída (`ui/historicoDasFolhas.ts`) | antes 2/60 (`ERR_ABORTED`), depois 0/80 | espera o Salvar sumir e `history.state.folhaNivel === 0` |
| `ficha-folha-de-lesao` :137 | **App, causa provável e não confirmada:** a ficha desenha em 1 coluna e passa para 2 na medida da `Tela`; o `CartaoLesoes` remonta e a folha aberta some | antes 1/60 e 1/80 (outros testes do arquivo), depois 0/880 | espera o título na coluna da direita no 1280 |

Defeitos de app que ficam como pendência (README, "Pendências soltas"): remonte do exercício do aluno em tela larga, remonte do `CartaoLesoes` e folga do fim da rolagem do aluno.

## Fora do escopo
- Tela de montagem do treino (regra de ouro: nenhum arquivo dela muda; `BarraDoPlano` translúcida em 1366 é compartilhada com o treino e só foi reportada).
- Mesclar o PR #39 da Central (o Gustavo manda).
- Pílulas Sim/Não e 0 a 10 da prévia do questionário no tema escuro (fundo vem de `ui/Escolha` e `ui/SeletorDeNota`, usados em 98 arquivos).
- Contorno da pílula da tag a 2,4–3,0:1 na linha selecionada e na Prévia (pede opção de superfície em `ChipDeTag`).

## O que ficou para trás
- `ui/OpcaoCartao` sem `preencher`; `RodapeDeSalvar` sem `marginLeft: 'auto'`; `ui/LinhaDeConfiguracao` sem largura útil própria; `ui/Cartao.descricao` sem teto de largura (3440).
- Título e Início/Fim da Configuração do plano esticados em 2560/3440 (`treinador/plano/ConfiguracaoDoPlano.tsx`, compartilhado com treino e mobilidade).
- `TelaImportacao` (uma aba) com o mesmo rodapé da `TelaDoEditor` e os mesmos defeitos da planilha completa.
- Índice da Mobilidade: nome acessível fixo "pendente para publicar", ponto âmbar onde o problema trava o salvar (vermelho no app).
- Vazios no fim dos cartões de colunas com a mesma altura (regra de 30/11 mantida): Recebimento, Lembretes, Padrões ("Como a aluna vê").
- Cada sobra também vai para "Pendências soltas" no README.
