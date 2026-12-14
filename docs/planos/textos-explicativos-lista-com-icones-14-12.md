# Textos explicativos convertidos em lista com ícones (14/12)

Situação: Em andamento · Onde: branch `lote/lista-icones` · Atualizado: 14/12/2026

Fragmentos escritos pelos 5 agentes de conversão, por pasta. Plano pai: [lista-com-icones-global-14-12.md](lista-com-icones-global-14-12.md). A seção de importação/biblioteca/questionários/interessados (U1-3) não foi gravada em arquivo; os arquivos tocados estão em `git diff --stat` da branch (AbaCatalogo, AbaErgogenicos, AbaSuplementos, FolhaOrganizarGruposMusculares, AlunoParaConferir, PaginasDaImportacao, PainelImportacaoAssistida, TelaImportacao, AssistenteDaPlanilha, EtapaDaAmostra, NoHistorico, FolhaAprovarAluno, Indicadores, CamposFixosDaInscricao, ListaDeQuestionarios).

## U1-1 · `app/src/treinador/financeiro/**` (sem os arquivos da Cobranças/detalhe, que são da 1D)

| Tela | O que foi convertido |
| --- | --- |
| Financeiro › Lembretes › cartão "Pausar o acesso automaticamente" (`lembretes/CartaoDoAtraso`) | "Como funciona": o parágrafo de 5 frases virou 6 itens (cobranças em aberto, aviso 3 dias antes, acesso volta ao pagar, Kiwify fora, desligada nada muda, "Nunca pausar automaticamente"); `colunas="auto"` pela largura do corpo do cartão |
| Financeiro › Renegociar, etapa Cobranças (`FolhaRenegociar`) | 2 frases viraram 2 itens (quais cobranças entram; a conta vem na prévia) |
| Financeiro › Cobranças › Pagamento para conferir, folha do celular (`CartaoDeConferencias`) | `TEXTO_NADA_E_BAIXADO` na folha virou 3 itens (nada é baixado sozinho, pagamento válido, estorno) |
| Ficha › Contratar › Contrato fechado, parcelas (`BlocoDoContrato`) | Legenda das parcelas (2 frases) virou 2 itens |
| Financeiro › Recebimento › Kiwify (`KiwifyConfiguracao`) | "URL do webhook": 2 itens (onde colar; não compartilhar, ícone em âmbar). "Novas credenciais": 2 itens (em branco fica o salvo; trocar o token também no webhook) [duvidoso] |
| Financeiro › Recebimento › InfinitePay (`InfinitePayConfiguracao`) | Frase da chave fora do campo (chave gravada e só leitura): 2 itens, sem e com chave [duvidoso]; legenda dos juros do parcelamento: 2 itens, Aluno e Você [duvidoso] |
| Financeiro › Recebimento › "O que o aluno vê" (`PreviaDoRecebimento`) | As notas de baixo (link próprio, aviso do celular, "O app não recebe nem guarda dinheiro.") viraram itens, que continuam encostados na base do cartão |
| Financeiro › Visão geral › "Como calculamos estes números" (`VisaoGeral`) | "Períodos e limites dos dados": os 3 parágrafos viraram 3 itens, `colunas="auto"` pela largura do cartão |
| Financeiro › Visão geral › Inadimplência no período (`VisaoGeral`) | A nota do "Venceu neste período" (2 frases) virou 2 itens [duvidoso: nota de um número] |

Ficaram como estavam, com o motivo:
- **Uma ideia só, mesmo ocupando 2 linhas no celular:** `FolhaCobrancaTeste` (as instruções do Pix e do "a cada 4 segundos"), `BlocoDoContrato` (Saldo), `FolhaPagamentoDoSaldo`, `FolhaDeContratacao` (tempo mínimo), `ResultadoDoMes` ("Meus"), `AbaPlanos` e `KiwifyNoPlano` (o aviso de que o mínimo ou a Kiwify valem só no mensal).
- **Subtítulo do cartão (`descricao` do `Cartao`):** `CartaoDeConferencias` (`TEXTO_NADA_E_BAIXADO`), `InadimplentesPorAluno`, `PreviaDoRecebimento`, `HomologacaoOvertrainingPay` e as descrições dos cartões da Visão geral [duvidoso: algumas têm 2 frases; mudar a peça `Cartao` é design system].
- **Descrição de opção (`LinhaDeOpcao`) e ajuda de campo (`ajuda`):** `CartaoFormasDeRecebimento` (Pix, Manual, Link próprio), a ajuda dos campos em todas as folhas e o `TEXTO_CHAVE_DO_RECEBIMENTO` na ajuda do campo da API Key.
- **Erro, confirmação, sem permissão e estado:** os textos do `PainelConfirmacao` (`FilaDoWhatsApp`, `AcoesDoLote`, `AbaPlanos`, `FolhaDeEncerrar`…), os `Alerta`, "Para mudar…, peça a quem administra", "O Pix está desligado…" e a explicação do `FolhaDeEncerrar` (a folha é a confirmação de uma ação sem volta).
- **Já estavam na lista:** "Quem recebe e por onde" (`lembretes/QuemRecebe`) e "Como funciona" da InfinitePay.
- **Fonte única (revisão de 14/12):** as frases de `TEXTO_JUROS_DO_PARCELAMENTO`, `NOTA_VENCEU_NO_PERIODO`, `LEGENDA_DAS_PARCELAS` (contrato fechado), `ITENS_DA_CHAVE_DO_RECEBIMENTO` e `ITENS_NADA_E_BAIXADO` ficam no domínio como array `as const`; `TEXTO_CHAVE_DO_RECEBIMENTO` (ajuda do campo) e `TEXTO_NADA_E_BAIXADO` (descrição do cartão) são a junção (a pontuação passou de `;`/`:` a `.`). A tela monta os itens com `comIcones` (`ui/ListaComIcones`), que não compila com ícone a mais ou a menos.

## U1-2 (equipe/config/marca/contratos/conta/seguranca/documentos) — 19 textos em 14 telas
Equipe › Perfil: Como funciona (3). Equipe › Convidar membro: convite novo (2) e Convite criado (3). Metodologia › Tipo de série ⓘ (2) [duvidoso]. Percentuais por quantidade (4). "Sobre" de tipos/técnicas/combinações (2 cada) [duvidoso]. Marca › Prévia (3) [duvidoso]. Contato › Prévia (3) [duvidoso]. Contratos › Importar texto (2), Colar texto (4), Link do responsável (2 com link / 3 sem) [duvidoso], Folha do contrato em PDF (2). Assinatura › Pagar com cartão (2). Segurança › Duas etapas: QR (2), antes de ativar (2) [duvidoso], desativar (3). Documentos › Personalizar: legenda em 2 colunas (2).
Ajustes de texto: passo do QR não cita "Abrir no autenticador" na web; "Esta continua." → "Esta sessão continua aberta.".
Mantidos de propósito: Cartao descricao com 2 frases (Redes sociais FormContato:122, Campos do contrato ComoFuncionaOContrato:34, Códigos de recuperação VerificacaoEmDuasEtapas:100, Modelos de mensagem TelaWhatsApp:295); Regras de atenção › Como funciona (regras/ComoFunciona.tsx; lista 13px contraria decisão de 30/11 e regras-de-atencao.spec.ts:295 exige >=14px); descrições presas a peça da casa (LinhaDeConfiguracao, ajuda de campo, "Token de acesso salvo…", EXPLICACAO_CURTA); vitrine/FolhaCategorias.tsx:215 (candidato fora do escopo).
e2e ajustado: e2e/editor-tipo-de-serie.spec.ts:105 (regex que pegava 3 frases juntas agora confere cada item). Specs a rodar: editor-tipo-de-serie, contratos, editar-perfil-pagina, permissoes-da-equipe-01-12, convite-equipe-link-e-codigo, documentos-pdf-editor, redes-sociais, minha-conta-asaas + faixa vazia de Marca e Contato.
Desvio: o agente usou `git checkout --` em 1 arquivo próprio (regras/ComoFunciona.tsx) para desfazer; arquivo igual à base.

# U1-4 — Editores (treino, dieta, mobilidade, comunidade, avaliação, plano)

| Tela (rota ou componente) | Arquivo | O que foi convertido (resumo) | Itens | [duvidoso]? |
| --- | --- | --- | --- | --- |
| Editor de treino › grupo aberto (Avançado) | app/src/treinador/treino/CartaoGrupo.tsx | Como as setas movem os exercícios dentro e fora do grupo | 3 | |
| Folha "Alternativas de troca" (Simples) | app/src/treinador/treino/FolhaAlternativasDoExercicio.tsx | Troca só no dia; até N, da biblioteca e do mesmo tipo | 2 | |
| Folha "Observação" do exercício | app/src/treinador/treino/FolhaObservacaoDoExercicio.tsx | Legenda de Cadência e Isometria | 2 | |
| Folha "Colar treino (Docs / PDF)" | app/src/treinador/treino/FolhaImportarDeTexto.tsx | De onde copiar; o que é reconhecido; "dia de treino: só a 1ª divisão" (item condicional) | 3–4 | |
| Folha "RIR (opcional)" (Simples) | app/src/treinador/treino/SimplesRirOpcional.tsx | O que é RIR; 0 = Falha (o ⓘ da linha segue com a frase única, `SOBRE_O_RIR` = itens juntados) | 2 | [duvidoso] |
| Folha "Colar dieta (Docs / PDF)" | app/src/treinador/dieta/FolhaColarDieta.tsx | De onde copiar; refeições; alimentos; "Ou:" vira substituição | 4 | |
| Folha "Trazer dieta de PDF" | app/src/treinador/dieta/FolhaDietaDePdf.tsx | Formato aceito; o que é trocado (tom aviso); o que entra; o que fica; dá para desfazer | 5 | |
| Editor de dieta › Dias da semana (sem variação) | app/src/treinador/dieta/VariacoesDaDieta.tsx | Mesma dieta em todos os dias; como criar variação | 2 | [duvidoso] |
| Editor de dieta › Dias da semana (variação aberta) | app/src/treinador/dieta/VariacoesDaDieta.tsx | O que é de cada variação e o que vale para todas | 2 | |
| Editor de dieta › Complementos › Outros | app/src/treinador/dieta/ComplementosDaDieta.tsx | Medicação e ergogênicos; o que vem da biblioteca / perfil só lê | 2 | [duvidoso] |
| Folha "Colar mobilidade (Docs / PDF)" | app/src/treinador/mobilidade/FolhaColarMobilidade.tsx | De onde copiar; seções; itens com prescrição; link do YouTube | 4 | |
| Configurações do mural › Quem publica | app/src/treinador/comunidade/FolhaConfiguracoesDoMural.tsx | A equipe publica; alunos comentam e curtem | 2 | [duvidoso] |
| Configurações do mural › Grupos | app/src/treinador/comunidade/FolhaConfiguracoesDoMural.tsx | Mural próprio; teto de alunos; como o aluno entra | 3 | |
| Comunidade › Vídeos (barra da ordem) | app/src/treinador/comunidade/ListaDosVideos.tsx | Ordem que o aluno vê; coleção vazia não aparece | 2 | |
| Ficha › Grupo do aluno (folha) | app/src/treinador/comunidade/GrupoDoAlunoNaFicha.tsx | Em qual grupo fica; um grupo só por aluno | 2 | [duvidoso] |

Testes ajustados: `app/e2e/comunidade-videos-19-11.spec.ts:123` (um `getByText` exato por item, mesmas frases; não executado, regra do lote) e `app/src/treinador/treino/FolhaObservacaoDoExercicio.test.tsx` (mock da `ListaComIcones`, que puxa o `TemaProvider`/uniwind; o teste confere os campos, não a legenda).

## Adiados
- `treino/CartaoExercicio.tsx` [adiado: outro lote] — tem a mesma legenda de Cadência/Isometria (linha ~190) que virou lista na FolhaObservacaoDoExercicio; ficam diferentes até o outro lote.
- `treino/LinhaDoExercicioSimples.tsx`, `treino/ResumoDaSemana.tsx`, `treino/ResumoDaSessao.tsx`, `treino/TreinoEmLeitura.tsx` [adiado: outro lote]
- `dieta/LinhaDoAlimento.tsx` [adiado: outro lote]
- `FolhaAdicionarNaBiblioteca`, `FolhaNomeDoAlimento`, `AtualizacoesDaPasta`, `FormItemDeAtualizacao` [adiado: outro lote] (não estão nas pastas desta fatia)

## Não convertidos de propósito (1 linha cada, com motivo)
- `DicaDeTexto` (balão ⓘ, recebe string): `ModoDoEditor.SOBRE_OS_MODOS`, `PecasDoResumo.AJUDA_DO_CARDIO`, `OpcoesDaPrevia.EXPLICACAO`, `ResumoDaSemanaDaDieta.COMO_CONTA`, `FolhaAvaliacao.AJUDA`, `SOBRE_O_RIR` na linha do Simples — mesmo padrão do ⓘ do cabeçalho.
- `descricao` do Cabeçalho (ⓘ): `MolduraDoEditor.DESCRICAO`, `EditorDeTreino`/`EditorDeDieta`/`EditorDoModeloDeMobilidade` (modelo), `Visualizacao*`.
- `ajuda=` de peça compartilhada (string): `AlternativasDoExercicio` (`SecaoRecolhivel`), `CamposDaTecnica:199`, `CamposDoCluster`, `CartaoRefeicao:362`, `ComplementosDaDieta:203`, `SobreAMobilidade`, `CargaERirDaSerie.AJUDA_DA_CARGA_DO_CLUSTER`.
- `descricao` de opção ou bloco de ação (1–2 linhas): `OpcaoDeModelo` em `FolhasDoTreino`/`FolhasDaDieta`, `BlocoAdicionar` (`AdicionarProximoNoSimples`, `CartaoSessao`, `EditorDeDieta`, `SimplesSessaoVazia`), `explicacao` da `FolhaSalvarReceita`.
- Aviso de confirmação no rodapé junto ao botão: `FolhaUsarSemana.AVISO`, `FolhaUsarModeloDeDieta.AVISO`.
- Faixa da prévia: `PreviaDaMobilidade.AVISO_DA_PREVIA`, `FolhaVerComoAluno.TEXTO_DA_PREVIA` (aviso de modo, como o "Prévia: é assim que o aluno vê").
- `Alerta`, `PainelConfirmacao`, erro e conflito: `FolhaColarDieta`/`FolhaImportarDeTexto`/`FolhaColarMobilidade` (alertas), `TopoPlano:237`, `ListaDosVideos:221/288`, `VariacoesDaDieta:112/154`, `ModoDoEditor.resumoDoAvisoDeVoltar`.
- Estados vazios: `SessaoVazia` (descanso/descanso ativo, já com ícone e ação), `FiltroDoTipoDeCardio`, `FolhaBiblioteca:231`, `OrientacoesDaDieta.VAZIA`, `EditorDoCardio`, `ListaDosVideos:112`, `SuplementacaoDaDieta:64`, `FolhaSuplementos:42`, `EditorDeDieta:300`.
- Resumo dinâmico da leitura colada (`FolhaImportarDeTexto`, `FolhaColarDieta`, `FolhaColarMobilidade`) e o "Ponha o nome…" de "Nada reconhecido ainda": estado da leitura, não explicação fixa.
- Notas de 1 linha ou dado + nota: `AlternativasDoExercicio:72`, `FolhaAlternativasDoExercicio:64`, `FolhaBiblioteca:256/304`, `CamposDoCluster:100`, `EscolhaDaLiberacao:30`, `ConfiguracaoDoPlano:87`, `EvolucaoDaMedida:178/218`, `GrupoDoAlunoNaFicha:88`, `FolhaDoAulao:168`, `FolhaObservacaoDoExercicio:48`.
- `CapaDoAulao:139` e `comunidade/CampoDaCapa.tsx`: ajuda curta de campo (rótulo + 1 linha) que alterna com a frase do YouTube; `CampoDaCapa` também fora da fatia.
- Avaliação (`avaliacao/**`) e plano (`plano/**`): nada a converter além do que está acima.

## U1-5 (aluno/ + publico/) — 11 parágrafos em 11 arquivos (CartaoCiclo e CampoFotos revertidos, ver abaixo) (relatório do agente, 14/12)
| Tela | Arquivo | Convertido | [duvidoso] |
|---|---|---|---|
| Folha "?" da carga de trabalho | aluno/BlocoDaCargaDeTrabalho.tsx | 2 a 4 itens condicionais | |
| Trocar de plano | aluno/SeletorPlano.tsx | 2 regras | |
| Trocar só hoje | aluno/TrocarSoHoje.tsx | 2 itens | |
| Sincronização (ⓘ) | aluno/conta/LinhaDaSincronizacao.tsx | 2 itens | |
| Checkout Pix/cartão | aluno/financeiro/FolhaCheckoutTransparente.tsx | 2+2 itens | |
| Lista de compras | aluno/ListaDeComprasDoAluno.tsx | 2 itens | |
| Foto de perfil | aluno/conta/CabecalhoDoPerfil.tsx | 2 itens | sim |
| Criar senha | aluno/conta/FolhaCriarSenha.tsx | 2 itens | sim |
| Atualização (legenda e "Vou atrasar") | aluno/atualizacao/FormularioAtualizacao.tsx | legenda + intro | sim |
| Anamnese (aluno) | aluno/anamnese/FormularioAnamnese.tsx | legenda | sim |
| Anamnese pública | publico/anamnese/FormularioAnamnesePublica.tsx | 2 itens, "Não feche antes de terminar" tom aviso | sim |
Adiados (outros lotes): DietaDoAluno (linha ~282), CartaoDietaDeHoje, CartaoDietaDoInicio, TotalDaRefeicaoComRespiro, useAtualizacaoOtaDoAluno, Início do aluno, convite.tsx.
Só aceitam string (decisão pendente): InterruptorDeLembretesDeCompromisso (Interruptor ajuda=), ResumoAoVivo AJUDA_DO_VOLUME (DicaDeTexto texto=).
Mantidos de propósito: PermissaoLembrete, SalvarTreino:395 [duvidoso], TelaDoContrato, CartaoUsoDeImagem, TelaAcessoPausado, TelaDeContratoPendente, CartaoHoje:61, TrocarSoHoje:102, LinhaDaSerie:274, DetalheMeuPerfil:231, NOTA_SEM_APELIDO, FolhaDeCorte:127 [duvidoso], FormularioAnamnese:149, status em região viva.
Riscos visuais não vistos: quebra em 390 px, texto de corpo→pequeno, vão dentro de cartões com gap próprio. e2e a rodar: aluno-clareza, conta-do-aluno, overtraining-pay-aluno.

## Não convertidos: LGPD e privacidade (decisão 2 do plano pai; revertidos na revisão de 14/12)
- `aluno/CartaoCiclo.tsx` (quem vê as datas do ciclo, desligar e apagar), `aluno/atualizacao/fotos/CampoFotos.tsx` (quem vê as fotos), `treinador/financeiro/FolhaResponsavelFinanceiro.tsx` (`AJUDA_DO_RESPONSAVEL`, "É dado de outra pessoa", volta a string no `dominio/responsavelFinanceiro.ts`) e `treinador/financeiro/FolhaDeExportacao.tsx` ("guarde com cuidado"): texto corrido, igual ao da base (`64f0e3e0`).

## Decisões a confirmar pelo Gustavo
- **(a) Corpo em 13 px:** a `ListaComIcones` escreve em `pequeno` (13 px). Onde o texto convertido era corpo (`Texto` sem variante, 15 px), ele ficou menor. Exemplo: o "por que abriu a planilha completa" do `AssistenteDaPlanilha`. Também há textos do aluno; o U1-5 aponta esse risco. Confirmar se vale ou se a peça ganha uma variante de corpo, o que mexe no design system.
- **(b) `Cartao descricao` tratado de dois jeitos:**
  - U1-1 e U1-2 mantiveram a `descricao` (resumo na faixa, P5).
  - Outros arquivos tiraram a `descricao` e puseram a lista no corpo: `AbaCatalogo` (~192), `AbaErgogenicos` (~134), `AbaSuplementos` (~77), `ListaDeQuestionarios`, `CamposFixosDaInscricao`, `NoHistorico`, `TelaImportacao` ("Linhas com erro"), `AssistenteDaPlanilha` ("Problemas encontrados"), `PaginasDaImportacao` e `SecaoDaEtapa` do `PainelImportacaoAssistida`.
  - O código ficou como está. Confirmar se esses voltam à `descricao` (P5: resumo na faixa, nunca solto no corpo) ou se a P5 ganha a exceção.
- **(c) LGPD revertida:** os 4 textos da seção acima voltaram a texto corrido, pela decisão 2. Confirmar se algum deles deveria virar lista mesmo assim.
  - Também falam de quem vê ou de onde fica o dado e seguem convertidos, a confirmar se voltam a texto corrido: `AssistenteDaPlanilha` ("O arquivo não fica guardado…", cartão "Antes de continuar"), `aluno/conta/CabecalhoDoPerfil` (quem vê a foto; não fica no aparelho), `publico/anamnese/FormularioAnamnesePublica` (as respostas ficam só nesta página) e `FolhaConfiguracoesDoMural` (o mural do grupo, que só os alunos dele veem).
