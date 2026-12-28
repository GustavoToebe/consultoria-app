# Overtraining • Plano único dos 18 vídeos

Situação: Em andamento · Onde: main · Atualizado: 23/12/2026

Publicação: **push, merge e publicação autorizados pelo Gustavo em 23/12**, por entrega pronta, só com a CI verde e, em migration, permissão ou dado sensível, depois de revisão independente.

## Objetivo

O aluno abre o treino, recupera a montagem certa e registra a série mesmo sem sinal. O treinador vê o que aconteceu, intervém quando precisa e consegue demonstrar a evolução. O interessado encontra o profissional, reserva um horário e começa com o plano certo.

**Primeiro corrigir a contagem das sessões e a continuidade entre dispositivos. Depois entregar o acompanhamento ao vivo e o relatório de evolução.** Uma conclusão de treino alimenta o histórico, o placar, as mensagens e o relatório. Se cada tela contar de um jeito, o aluno pode receber parabéns por um treino ausente do placar.

## Base e alcance

Revisão de 23/12/2026. A pasta encontrada foi “Vídeo para análise”. Numeração do índice ANALISE_VIDEOS_vs_CONSULTORIA_APP.md, preservada abaixo com o identificador do arquivo. Revisão local de dez quadros distribuídos por vídeo e conferência dos planos anteriores. Tempos aproximados. A nova transcrição local não retornou texto útil. A contagem de protocolos, os limites de fotos e medidas, as ideias diárias e os detalhes de saque vêm da análise anterior e são referências para validação, sem confirmação independente da fala. Os vídeos são demonstrações comerciais, sem comprovação de desempenho ou adesão.

Código analisado diretamente em origin/main, commit eb69ec9bf, confirmado contra a main remota. A árvore de trabalho 43eaf96c5 tem mudanças próprias e estava 1.985 commits atrás. Não aplicar este plano sobre ela sem conciliar o trabalho em andamento. Esta revisão substitui o diagnóstico antigo dos vídeos para fins de priorização. Preservar os demais planos e decisões que tratam de outras áreas.

**Implementado** significa localizado no código, com testes existentes quando indicados. **Parcial** significa que falta parte do percurso ou que sua equivalência não foi demonstrada. **Novo** indica que o fluxo completo não foi localizado. Não houve execução das suítes, homologação em aparelho ou verificação de produção. Os nomes de arquivos abaixo permitem encontrar as evidências na revisão examinada.

## Mapa dos vídeos

| Nº e arquivo | Trecho útil | O que o vídeo mostra | Estado no Overtraining e destino |
|---|---|---|---|
| 01 SaveClip.App | 00:06–00:38 | Cidade, modalidade, perfil, registro profissional, planos e WhatsApp | Parcial. Vitrine e ofertas existem. Criar busca por profissional e verificação em E6 |
| 02 3aari7poeet3 | 00:06–00:33 | Treinando agora, exercício, séries chegando, resumo e contato | Parcial. Resumo ao vivo do aluno existe. Construir a visão do treinador em E2 |
| 03 bgooj3y682e3 | 00:12–00:43 | Duas fotos, título, métricas, três formatos e autorização | Parcial. Comparador e exportação em dois formatos. Refazer o fluxo de saída em E4 |
| 04 DdcMcrbMIDY | 00:05–00:48 | Migração por imagem, automações e desafios | Automações e desafios implementados. Importação parcial. Corrigir apuração em E1 e completar E3 |
| 05 duxfc933rq2n | 00:12–01:12 | Período, previsto × realizado, evolução, lacunas e PDF | Parcial. Há dados e PDFs separados. Consolidar em E2 |
| 06 gqizthm6ll8d | 00:03–00:21 | Foto da ficha, vários treinos, conferência e lista de alunos | Parcial. Leitura de arquivos existe. Validar agrupamento e criação em E3 |
| 07 l11ygtdgcr2f | 00:15–01:39 | Avaliações, protocolos, comparação, pedido ao aluno e recorrência | Parcial. Dez perímetros e histórico. Ampliar coleta em E4, respeitar limites de saúde |
| 08 lcgcj60bz8i7 | 00:05–01:44 | Planos, teste, faturas, acesso, extrato e saque | Parcial. Separar acesso, cobrança e repasse em E5 |
| 09 u1eiep0hais0 | 00:02–00:44 | Execução, descanso, intervalos e sincronização no relógio | Fora do escopo por decisão definitiva do Gustavo (23/12) |
| 10 vao7z1y1ly2i | 00:05–01:27 | Recorrência, conflitos, camadas de agenda e reserva pública | Parcial. Agenda interna existe. Completar em E6 |
| 11 wd66uwwyczl3 | 00:11–01:05 | Ideia, configuração visual, texto, prévia e carrossel | Novo. Editor de conteúdo em E7 |
| 12 x683pa0yxdbb | 00:10–00:42 | Link por plano, categoria, teste, treino e anamnese | Parcial. Seleção pública e fila existem. Completar em E5 |
| 13 134518_158 | 00:05–00:29 | Ideias diárias, marca, foto, legenda e exportação | Mesmo editor do 11, E7 |
| 14 134657_165 | 00:02–00:26 | Busca de profissionais, contato e acompanhamento de interessados | Parcial. Ligar captação ao CRM em E6 |
| 15 091614_101 | 00:02–00:13 | Unidade independente por componente | Implementado em máquinas. Preservar cálculo e ampliar cobertura em E1 |
| 16 091621_004 | 00:02–00:11 | Adicional além do último pino | Implementado. Simplificar edição e repetição em E1 |
| 17 091635_680 | 00:02–00:15 | Perfil diferente em cada série | Implementado. Conferir comparações por perfil em E1 |
| 18 091645_261 | 00:03–00:13 | Banco, encosto, suportes e peso por lado | Implementado. Resolver continuidade e clareza do total em E1 |

## Decisões

| # | Decisão | Valor | Quem decidiu |
|---|---|---|---|
| 1 | Qualidade | Melhorar ou refazer inclusive recursos presentes quando o fluxo justificar | Gustavo |
| 2 | Fora do escopo | Sem nenhuma integração com relógios (Apple Watch, Galaxy Watch, Garmin, Amazfit), Apple Health ou Health Connect: não implementar, não preparar e não deixar pendência. Cronômetros e temporizadores do app continuam. Chat geral segue adiado | Gustavo, 23/12 |
| 3 | Ordem | E1 antes de E2 e E3. E4 usa E2. E5 antes da inscrição integrada de E6. E7 reutiliza E4. E1 a E7 integralmente | Gustavo, 23/12 |
| 4 | Conteúdo e saúde | Preservar supervisão humana, privacidade das imagens e proibição de interpretar ou calcular indicadores de saúde | Regras do projeto |
| 5 | Reescrita | Manter regras comprovadas e refazer as telas que misturam conceitos ou exigem cadastro repetido. Substituir uma implementação por vez com testes de comportamento | Proposta deste plano |

## Passos

- [x] E1. Corrigir apuração e consolidar o registro de treino — commit/run: #539 (contagem de sessões, V260) e #540 (montagem sincronizada, V270), em produção em 24/12.
- [ ] E2. Entregar acompanhamento do treinador e PDF de evolução — commit/run: implementado e revisado (branches `videos-e2a-ao-vivo` e `videos-e2b-relatorio`, V300 provisória); retido até a decisão sobre o aviso de privacidade.
- [x] E3. Completar migração, automações e experiência dos desafios — commit/run: #540 (importação) e #541 (automações, V295), mesclados em 24/12.
- [ ] E4. Integrar avaliação, coleta e comparação de fotos — commit/run: antes e depois no #539, em produção; avaliações e coleta na branch `videos-e4a-avaliacoes` (V330 e V331 provisórias), retidas até a decisão sobre o aviso de privacidade.
- [x] E5. Unificar oferta, inscrição, acesso e financeiro — commit/run: #539 (V248), em produção em 24/12.
- [ ] E6. Conectar descoberta, CRM e agendamento — commit/run: perfil e busca de profissionais no #540 (V290 e V291), em produção; agenda pública com reserva na branch `videos-e6b-agenda-publica` (V350 a V352 provisórias), retida até a decisão sobre o aviso de privacidade.
- [x] E7. Construir o editor de conteúdo da consultoria — commit/run: #539 (V249 e V250), em produção em 24/12.

### E1 • Uma sessão, uma contagem e uma montagem reproduzível

**1A. Corrigir primeiro o placar.** ApuracaoDosDesafios.java documenta uma perda possível. O fechamento usa atualizado_em e uma alteração depois da tolerância de 48 h, antes do processamento, pode retirar uma conclusão válida. DesafiosService.java:132–219 e DesafiosIntegrationTest.java:137,174,327 já cobrem o ciclo, adesão, grupos, empate e privacidade.

1. Antes de alterar a consulta, escrever teste com relógio fixo. Concluir no último dia, receber dentro da tolerância, editar uma nota depois das 48 h e só então executar a apuração. O resultado deve continuar incluindo a sessão.
2. Separar horário de execução, primeira aceitação da conclusão pelo servidor e última edição. Persistir a transição de conclusão na mesma transação do registro e preservar o instante em reenvios. Registrar cancelamento e nova conclusão como transições distintas. Usar o estado válido no corte, adesão, datas e fuso do desafio. Não confiar só no relógio do celular.
3. Deduplicar por desafio e identidade estável da sessão. Congelar o resultado uma vez. Uma correção posterior precisa de revisão explícita com motivo. Não reabrir prêmios entregues. Para desafios abertos sem evidência temporal, listar os casos para conferência sem fabricar horários.
4. Reaproveitar a mesma definição de sessão em presença, relatório e automação, com filtros próprios de cada produto. A chegada tardia pode atualizar o histórico mesmo quando o placar já fechou.

**1B. Refazer a edição da montagem em um único lugar.** CargaExtraDaSerie.tsx:40–42, FolhaDoAparelho.tsx:213, LinhaDaSerie.tsx:388 e HistoricoDoExercicio.tsx:107 já contêm as peças. Manter o campo de carga simples. Ao tocar em “Montagem”, abrir uma folha com a última configuração, o aparelho selecionado e dois modos, pino com adicional ou anilhas. Mostrar os ajustes no topo e a soma junto do botão de salvar. Permitir repetir, corrigir e desfazer sem sair da série.

- Reutilizar minhaAcademia.ts e cargasPossiveis para selecionar o inventário. Oferecer cadastro de aparelho dentro do treino. Não pedir que o aluno recadastre as anilhas. Distinguir aparelho A e B mesmo com exercício igual.
- Preservar RegrasDeCargaExtra.java e unidadeDeCarga.ts. Em kg, duas casas. Em lb, uma. Converter com 0,45359237 e arredondar só no final. Não usar o valor de tela como nova base ao editar.
- O adicional hoje tem restrições em barra, placas, Cluster e Rest-pause. Para séries por etapas, guardar composição por etapa que admite carga, validar a soma no servidor e manter a referência congelada. Para barra e placas, oferecer componentes de anilha sem duplicar o adicional do pino. Não somar o peso do equipamento implicitamente.
- Exibir “57,5 kg por lado • 115 kg de anilhas” quando os dois lados foram confirmados iguais. Com apenas um, mostrar o lado informado e total ausente. Com assimetria, mostrar cada lado e o total real. Separar nos recordes e no histórico montagens incompatíveis ou perfis distintos. Não perder registros sem identificação.

**1C. Sincronizar a memória do aparelho.** Em dominio/aparelho.ts:1–10, a montagem é copiada na série, mas a lista de aparelhos e a última montagem ficam nas preferências locais. Criar cadastro sincronizado por aluno com identificador gerado offline, versão, apelido, ajustes, posições e arquivamento. Enfileirar edições no repositório local e reconciliar por versão. Em conflito de alterações divergentes, oferecer escolha com prévia. Recuperar a montagem confirmada pela ordem da execução, sem deixar um envio antigo substituir a atual. Preservar o rótulo e a posição históricos ao renomear.

**Aceite E1.** Estender carga-extra-e-academia.spec.ts, aparelho-na-serie.spec.ts e CargaExtraNaExecucaoIntegrationTest. Reproduzir 230 lb + 2,5 kg → 106,83 kg e 100 + 1,25 → 101,25 kg. Repetir banco 4/8, encosto 2/3 e suportes 20 + 20 + 17,5. Alternar perfil 5 e 3 a 65 kg, mudar de aparelho, fechar offline, sincronizar duas vezes e abrir em outro dispositivo. Cada série mantém o detalhe correto. Registrar uma série simples continua com o mesmo número de toques.

### E2 • Da sessão em andamento ao relatório de evolução

**2A. Acompanhamento no Início do treinador (02).** treino-ao-vivo.spec.ts:8–10,51,122 cobre o aluno. Não confundir com acompanhamento remoto. Adicionar um cartão “Treinando agora” ao painel existente, com quantidade, nome, divisão, exercício, séries concluídas e última atualização. Ao abrir, mostrar duração, progresso, volume registrado e sequência das séries. Reusar o contato autorizado da ficha. A ação abre o canal escolhido pelo treinador sem enviar mensagem automaticamente.

1. Reusar início, gravação da série e conclusão. Criar projeção temporária por sessão e consultoria com estado, sequência e horário de recebimento. Enviar sinal ao iniciar e ao retomar, renovar enquanto ativo e encerrar ao concluir ou descartar. Evitar uma segunda gravação das cargas.
2. Consultar a cada 30 s só com painel visível, pausando em segundo plano. Proposta inicial de indicar atraso após 90 s e retirar do grupo ativo após cinco minutos sem atualização. Conservar na ficha o último horário recebido. Medir consumo antes de considerar conexão contínua.
3. Respeitar equipe, acesso ao aluno e permissão para detalhes sensíveis. Não transportar fotos ou observações no resumo. Retomar pelo último evento confirmado. Um lote offline de ontem não deve abrir presença agora.
4. O aluno desliga quando quiser (Conta › Privacidade, V301 provisória; decisão do Gustavo de 24/12): o servidor apaga o sinal e descarta os seguintes. Pronto na árvore, sem commit.

**Aceite.** Dois alunos simultâneos, rede interrompida, retomada, troca de exercício, conclusão e descarte. A ordem das séries se mantém, o treinador identifica informação atrasada e nenhuma consulta continua ao fechar o painel. Remover permissão invalida o acesso na próxima requisição.

**2B. Relatório único na ficha (05).** Partir de dominio/relatorio.ts:10–12,61–63, ProgressoDoExercicio, CompararAvaliacoes.tsx e cabecalhoDoPdf. Oferecer desde o início, últimos 30 dias, três ou seis meses e intervalo livre. A mesma consulta alimenta prévia e PDF. Incluir marca da consultoria, período, data de geração e seleção de blocos.

- Reconstruir a programação pelas versões publicadas válidas em cada data, considerando trocas e pausas. Mostrar sessões previstas, realizadas, extras e frequência semanal. Distinguir frequência semanal de calendário com dias definidos. Se não houver base para o previsto, exibir “—” com explicação. Exibir a conta de adesão e não dividir por zero.
- Mostrar evolução por exercício e por mês com unidade, séries válidas, recordes comparáveis e volume conhecido. Explicar o que ficou de fora, inclusive montagem incompleta. Separar registro ausente de valor zero. Medidas e fotos entram apenas quando disponíveis, autorizadas e selecionadas. Decisão do Gustavo, 24/12: no relatório as fotos não pedem a autorização de divulgação (é do próprio aluno); "autorizadas" aqui é a permissão de quem vê as fotos, e o PDF avisa que as contém.
- Mostrar “O que não foi registrado” e permitir omitir seções vazias. Prévia paginada, exportação privada e ação explícita de compartilhamento. Revalidar permissões ao gerar. Nunca publicar um endereço permanente.

**Aceite.** Um período com 7 de 9 sessões previstas mostra 77,8% com a conta visível. Testar plano trocado no mês, datas sem prescrição, comparação entre kg e lb, execução extra e intervalo vazio. Conferir que PDF e tela coincidem e abrir o PDF em celular e computador com nomes longos e tabelas de várias páginas.

### E3 • Trazer uma turma e acompanhá-la sem trabalho duplicado

**3A. Migração (04 e 06).** AreaDeSoltarArquivos.tsx:17,32,62, InterpretadorClaudeArquivoTest.java:82,107 e ImportacaoAssistidaIntegrationTest.java:252 dão base para múltiplos arquivos, imagens e vários alunos. Isso não comprova a leitura correta de uma lista fotografada. Criar primeiro uma coleção fictícia de prints sobrepostos, foto inclinada, PDF escaneado, arquivo ilegível, dois alunos homônimos e ficha dividida em três páginas. Registrar onde a importação atual falha.

1. Unificar em TelaImportacao a escolha do destino, entrada por câmera, galeria, arquivo e texto. Oferecer alunos, treinos e avaliações. Mapear respostas de anamnese somente após confirmar questionário e perguntas. Preservar os caminhos de planilha e dicionário existentes.
2. Permitir ordenar, girar, excluir e reenviar só a página problemática. Mostrar limites reais do servidor e o aviso de processamento antes do envio. Tratar o lote de dez imagens do vídeo como teste. Se necessário dividir o transporte, manter uma sessão de conferência. Validar tipo e tamanho, converter formatos adicionais localmente quando possível. Sem provedor configurado, manter texto e planilha.
3. Propor agrupamento por aluno, treino e página. Mostrar recorte de origem ao revisar uma dúvida. Não fundir homônimos. Sinalizar exercício sem correspondência e série sem informação. Permitir separar e reunir páginas. Não completar carga ou repetição ausente.
4. Confirmar por item com chave de reenvio e resultado individual. Criar rascunhos, manter convites separados e impedir efeitos de boas-vindas ou desafios por histórico importado. Repetir somente recusados. Aplicar retenção e exclusão dos arquivos temporários.

**Aceite.** Uma lista e três fichas geram exatamente os cadastros e rascunhos selecionados. Interromper e retomar no celular não perde a revisão. Reenviar a confirmação não duplica dados nem dispara convites. Comparar quantidade de correções e tempo por ficha com o fluxo atual.

**3A, onde a importação falhava (24/12).** Homônimos sem conflito se fundiam; ficha em 3 páginas com treino era recusada ao juntar; não havia excluir, girar nem trocar uma página; retomar perdia a conferência; as regras inventavam 8 a 12 repetições e 60 s; avaliação e anamnese não eram importadas; a dúvida não mostrava a origem; não havia câmera. Ainda sem prova: prints sobrepostos e foto inclinada (só com o provedor de IA real) e a comparação de correções e tempo por ficha (precisa de uso real). No modo sem IA, uma lista num arquivo só vira um grupo (listas vão pela planilha).

**3B. Automações (04).** CandidatosDaAutomacao.java:80–106 e AutomacoesIntegrationTest.java:116,179 já tratam ausência, entrada, conclusão, semana, aniversário, horário e revisão. Reorganizar a tela pela pergunta “Quem recebe o quê e quando?”. Permitir partir de modelo, personalizar público, horário, canal e texto, testar com dados fictícios e visualizar os próximos destinatários antes de ativar. Mostrar a diferença entre aviso privado, rascunho para revisão e envio automático previamente aprovado.

- Reunir histórico, respostas semanais, falhas e pendências de revisão no painel. Exibir motivo de não envio e próxima tentativa. Revalidar pausa, acesso, frequência, horário e preferência ao disparar. Evitar repetir a mesma ocorrência em dois canais sem escolha explícita.
- No retorno de uma ausência, encerrar o episódio. Se o treino chegar antes do envio, cancelar o lembrete pendente. Não enviar mensagens pessoais geradas por IA sem revisão. Preservar lembretes financeiros separados.
- Aceite com agenda concorrente, primeiro acesso repetido, fuso, regra pausada, destinatário removido e treino offline. Conferir uma única entrega e resposta privada. Se o canal externo não estiver configurado, não prometer entrega.

**3C. Desafios (04).** Após E1, melhorar o cartão já existente. Exibir regulamento e prêmio antes da adesão, participação voluntária, progresso, posição, término e contagem provisória pelas 48 h. Mostrar ao treinador a explicação da soma e permitir registrar entrega do prêmio. No mural, publicar só o que o participante permitiu. Preservar o ranking geral de XP separado.

**Aceite.** Sete participantes e 19 treinos válidos, empate, saída, entrada tardia, perfil reservado e sessão recebida após o corte. O placar individual deve explicar a diferença para o total geral sem revelar o treino de outro aluno.

### E4 • Avaliações, fotos e material para compartilhar

**4A. Avaliações (07).** AvaliacaoFisicaDtos.java:20–22,50,56 contempla dez perímetros e consulta pelo aluno. AvaliacaoFisicaIntegrationTest.java:72,163,175,194 dá base aos testes. Refazer o formulário em blocos configuráveis com unidade, lateralidade, data, responsável e origem. Oferecer seleção de até vinte perímetros e seis vistas fotográficas como alvo de experiência. Comparar de duas a cinco avaliações em datas selecionadas. Alinhar pela mesma medida e unidade e mostrar lacunas sem imputação.

Reutilizar questionários e agenda para pedir nova coleta, anexar instrução em vídeo fornecida pelo treinador e programar reavaliação. Primeiro acesso autenticado. Se houver coleta externa, usar convite individual de uso limitado, confirmação de identidade e formulário que não expõe o histórico. Revisão antes de incorporar respostas. Manter separado o que foi medido pelo profissional e informado pelo aluno. O anúncio apresenta protocolos e cálculos de composição corporal. O escopo atual permite organizar os registros informados, sem implementar cálculo clínico, diagnóstico ou prescrição.

**4B. Antes e depois (03).** CompararFotos.tsx:21,37,60 e ComparacaoDeFotosIntegrationTest.java:238,278 já cobrem parte do fluxo. Preservar zoom, giro e enquadramento. Separar “Comparar na ficha” de “Criar imagem”. Oferecer seleção por data e pose, inversão, título editável pelo intervalo real, identidade visual e prévia de quadrado, vertical de feed e stories. Reaproveitar o renderizador da arte em E7.

Manter nome, medidas e peso fora da imagem conforme as regras vigentes. A possibilidade do vídeo de inserir até três métricas fica condicionada a decisão explícita de privacidade. Mostrar autorização e finalidade antes da saída, remover metadados da imagem final e limpar temporários. Autorização para acompanhar o aluno não deve liberar publicidade automaticamente.

**Aceite.** Conferir uma e cinco avaliações, medida ausente, foto antiga, pose incompatível, permissão retirada, convite vencido e os três recortes. O PDF privado de E2 e a arte social têm campos separados. Nenhum dado da ficha aparece por engano na exportação.

### E5 • Um link que leva da inscrição ao primeiro treino

**5A. Organizar acesso e cobrança (08).** KiwifyCobrancaAutomaticaIntegrationTest.java:60,95,149 e VigenciaDoPlanoIntegrationTest.java:91,191 mostram geração mensal e vigência. A pausa por atraso e a ativação do Overtraining Pay já têm fluxos próprios. Mapear a precedência atual antes de mexer. Separar na ficha “Como paga”, “Até quando acessa” e “Quando renovar”. Exibir motivo do bloqueio e prévia do que muda ao salvar.

1. Criar uma política de acesso central na API para teste, vigência paga, liberação externa até uma data, pausa e encerramento. Definir data final inclusiva no fuso da consultoria. Bloqueio administrativo prevalece. Renovar acesso externo não gera cobrança. Expiração do teste sem contratação não gera dívida. Aplicar a mesma regra no login, sincronização e acesso aos recursos protegidos. Preservar a tela de regularização.
2. Separar cobrança única, mensal recorrente e parcelamento de um valor fechado. Levantar por provedor os meios disponíveis, número de parcelas, taxas, prazo e confirmação. Usar os parâmetros contratados da Central. Não exibir opção sem suporte. Uma fatura por competência e origem, com processamento idempotente de retorno e webhook. O aluno vê vencimento, situação, comprovante quando disponível e ação correta.
3. Aproveitar a subconta do Overtraining Pay para consultar extrato e conciliar cobranças com repasses. Distinguir previsto, pendente e disponível. Antes de oferecer saque Pix, verificar capacidades contratadas, autorização, titularidade e confirmação do provedor. Se viável, exigir permissão específica, resumo do destino, confirmação reforçada e chave única da solicitação. Consultar resultado incerto antes de repetir. Nunca simular saldo, concluir no clique ou criar custódia paralela.

**5B. Link por oferta (12).** PlanoNaInscricaoIntegrationTest.java:119,164,363 já cobre escolha pública de plano e fila. Estender a inscrição existente com configuração versionada de plano fixo ou escolha, categoria, dias de teste, modelo de treino, anamnese, validade e limite de entradas. Mostrar ao treinador a prévia da oferta e ao interessado o valor, primeira cobrança, data de término e o que recebe.

Resolver o vínculo no servidor pelo link. Confirmar identidade e reaproveitar a fila de interessados. Ao aceitar, criar uma única matrícula e uma cópia individual do modelo. Permitir entrega imediata apenas de uma versão previamente aprovada pelo treinador para essa oferta. Caso contrário, deixar rascunho e pendência visível. Uma mudança futura do modelo não altera plano publicado. Enviar boas-vindas no primeiro acesso por E3.

**Aceite.** Testar cinco trajetos com dados fictícios. Cadastro sem cobrança, teste que vence sem conversão, conversão paga, pagamento externo com renovação e inscrição com link revogado. Repetir clique e webhook fora de ordem. Conferir uma matrícula, uma versão aplicável e no máximo uma cobrança devida. Tentar trocar plano pela URL e cruzar consultorias. Nenhuma operação financeira real nos testes.

### E6 • Descoberta, contato e reserva no mesmo percurso

**6A. Perfil profissional (01 e 14).** MarketplaceController.java:36–37 e MarketplaceIntegrationTest.java:151,274,291,425 tratam ofertas digitais. Manter o catálogo existente e criar uma busca própria de profissionais, ligada à vitrine. Filtrar atendimento online ou presencial, cidade/UF sem acento, especialidade e preço publicado. Exibir foto, formação, apresentação, planos disponíveis, avaliação inicial e contato quando cadastrados. Não confundir o perfil do profissional com a identidade da consultoria.

Publicação voluntária, prévia pública, retirada imediata e revisão do registro profissional quando aplicável. Mostrar selo somente com verificação documentada e vigente. Registrar fonte, responsável e data da verificação. Não presumir que o serviço de validação está disponível. Os vídeos 01 e 14 divergem sobre gratuidade e assinatura. Aplicar os direitos do Overtraining e decidir o pacote comercial antes de divulgar. Não usar os números de público do anúncio.

Ao tocar em “Quero conversar”, confirmar o envio dos dados de contato à consultoria escolhida, registrar origem no CRM e abrir WhatsApp externo sem credenciais do app. Usar o CRM existente para acompanhar contato, reserva, inscrição e conversão. Deduplicar por consultoria e contato confirmado. Não considerar um clique como matrícula.

**6B. Agenda pública (10).** Preservar recorrência, conflito e alteração de série em AgendaService.java:205,267,825 e AgendaSerieIntegrationTest.java:161,256,310. agendaCalendario.ts já combina compromissos, eventos, atualizações e retornos. Completar camadas opcionais de cobranças, aniversários e feriados onde faltarem, cada uma com permissão e opção de ocultar. Apenas bloqueios definidos pelo treinador reduzem disponibilidade.

Cadastrar janelas por profissional, duração, intervalo, antecedência, fuso e exceções. Gerar link revogável por tipo de atendimento. Exibir só horários livres e nunca motivo de indisponibilidade. Permitir reserva sem conta com confirmação de contato, limite de tentativas e expiração da retenção temporária. Na confirmação, travar a agenda do profissional e conferir sobreposição com eventos internos e recorrências dentro da mesma transação. Oferecer cancelamento e remarcação por credencial de uso limitado. Usar os lembretes existentes.

**Aceite.** Buscar uma cidade com e sem acento, encontrar o profissional, entrar no CRM, reservar, remarcar e seguir para a inscrição de E5. Duas pessoas disputando o mesmo horário geram uma única reserva. A outra recebe opções atualizadas. Perfil retirado, credencial vencida e evento privado não vazam informações.

### E7 • Um editor de posts para os vídeos 11 e 13

Não foi localizado um editor editorial completo. CarrosselDoCartao.tsx é do cartão do aluno. Extrair somente a renderização reaproveitável de E4 e do cartão. Oferecer entrada por tema próprio ou três sugestões diárias editáveis. Se usar tendências, registrar fonte e data. Sem fonte atualizada, chamar de sugestões. Não fabricar dados de popularidade.

1. Criar rascunho com objetivo, público, título, páginas, texto alternativo e legenda. Permitir reordenar, duplicar e apagar páginas. Ajustar fundo, imagem própria, fonte, contraste, logo, cores e formato. Usar marca da consultoria editável por peça.
2. Permitir escrever e exportar sem IA. Se o Over estiver habilitado, gerar apenas rascunho editorial revisável, sem dados de aluno, prescrição ou recomendações de saúde. Mostrar consumo aplicável antes da geração e evitar cobrança duplicada em falha.
3. Prévia de todas as páginas, alertas de texto cortado, exportação numerada e cópia da legenda. Manter publicação sob controle do treinador. Não publicar automaticamente em redes sociais.

**Aceite.** Criar do zero e a partir de uma sugestão, trocar foto e paleta, salvar, reabrir em outro dispositivo e exportar nos três formatos. Testar texto longo, IA indisponível e duas consultorias. A arte final deve reproduzir a prévia e respeitar a ordem escolhida.

## Como executar e verificar cada entrega

1. **Antes do código.** Confirmar novamente a revisão principal, ler AGENTS.md, app/AGENTS.md e os arquivos completos de docs/regras dos módulos afetados. E1–E2 envolvem execução, aluno, editor, ficha e PDF. E3 envolve importação, integrações e comunidade. E4 envolve ficha, privacidade e fotos. E5 envolve pagamentos, inscrição e o contrato da Central se alterado. E6 envolve CRM, vitrine e agenda. E7 envolve marca e exportação. Em toda migration, seguir api-migrations.md e conferir numeração livre.
2. **Reproduzir o atual.** Usar dois treinadores de consultorias distintas, membro com permissão reduzida e alunos fictícios. Capturar caminho, erros, tempo, toques e resultado atual. Se o fluxo parcial já passar integralmente, registrar a evidência e implementar só as melhorias restantes. Se houver duas telas competindo pelo mesmo trabalho, consolidar em um fluxo e retirar a redundância após conferir os testes.
3. **Desenvolver por percurso.** Escrever primeiro o teste do problema, depois contrato, persistência, serviço, sincronização e interface. Autorizar no servidor, aplicar isolamento também em SQL nativo e chaves de cache, responder 404 entre consultorias e limpar dados no logout. Cobrir anonimização e exportação. Auditoria sem valores sensíveis. Não enviar material real a provedores para testar.
4. **Validar.** Em app/, npm run typecheck, npm run lint e npm test. Em api/, mvn verify com o ambiente do projeto quando alterada. Suíte e2e completa nos casos previstos em AGENTS.md, incluindo alterações de contrato, migrations e permissões. Nos demais casos rodar as specs afetadas. Validar web estreita e larga, Android e iOS, tema claro e escuro, teclado, leitor de tela e funcionamento offline quando aplicável. Uma verificação pesada de cada vez.
5. **Fechar.** Anexar evidências por cenário, registrar o que não foi executado, revisar regras e guias, marcar o passo com commit e mover sobras para o índice. Medir divergência de contagens, duplicidades, tempo de registro, correções por lote e conclusão do cadastro sem armazenar conteúdo sensível. Preparar reversão preservando dados já gravados. Publicação depende de autorização própria.

## Fora do escopo

Relógios, Apple Health e Health Connect (decisão definitiva). Chat geral, publicação automática em redes sociais, cálculos clínicos, alteração de preços do Overtraining e movimentação financeira real durante testes. O contato de E2 e as respostas de E3 atendem aos fluxos específicos dos vídeos.

## O que ficou para trás

Nenhuma entrega de código realizada nesta revisão. Permanecem condicionados a decisão ou comprovação a inclusão de métricas nas artes públicas, o pacote comercial da busca profissional, e os meios de parcelamento e saque efetivamente disponíveis. As demais entregas podem seguir na ordem indicada.
