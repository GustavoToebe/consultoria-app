package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.dto.AlunoDtos.ConviteResponse;
import br.com.treinos.api.consultoria.MarcaComRedes;
import br.com.treinos.api.inscricoes.Crm.AcaoDaMensagem;
import br.com.treinos.api.inscricoes.Crm.CanalDoContato;
import br.com.treinos.api.inscricoes.Crm.ResultadoDoContato;
import br.com.treinos.api.inscricoes.Crm.Interesse;
import br.com.treinos.api.inscricoes.Crm.Modalidade;
import br.com.treinos.api.inscricoes.Crm.ModalidadeDesejada;
import br.com.treinos.api.inscricoes.Crm.MotivoEncerramento;
import br.com.treinos.api.inscricoes.Crm.Origem;
import br.com.treinos.api.inscricoes.Crm.OrigemCadastro;
import br.com.treinos.api.inscricoes.Crm.OrigemInformada;
import br.com.treinos.api.inscricoes.Crm.Periodicidade;
import br.com.treinos.api.inscricoes.Crm.PrevisaoInicio;
import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import br.com.treinos.api.questionarios.ConteudoQuestionario;
import br.com.treinos.api.questionarios.TipoPergunta;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Contratos HTTP da inscrição por link (pública) e da fila de interessados (equipe). */
public final class InscricaoDtos {

    private InscricaoDtos() { }

    // ---- Público ----

    /**
     * O que a página pública mostra: a marca (com a URL pública da logo, se houver) e o texto da consultoria.
     * {@code textoVersao} identifica o texto mostrado (sha256): o envio devolve o mesmo valor, e o servidor recusa a
     * ciência de um texto que mudou enquanto a pessoa preenchia. Nulo sem texto. {@code campos}: os campos fixos que o
     * treinador não escondeu (nome, WhatsApp e ciência sempre aparecem e não estão na lista). {@code perguntas}: as do
     * padrão de inscrição publicado, nulo sem padrão. {@code planos}: os planos comerciais ativos (vazio = sem planos, a
     * página usa só o texto de "Outro"); {@code mostrarPrecoDosPlanos}: o preço só vem preenchido com ela ligada.
     * {@code perguntarPlano} (V139): falso esconde toda a seção do plano ({@code planos} sai vazio, a pergunta
     * {@code plano_combinado} sai das perguntas e o plano enviado é ignorado). {@code emailObrigatorio}: a ficha rápida pede o
     * e-mail (para o aluno já nascer com o acesso por e-mail); o envio sem ele é 422 no campo {@code email}.
     */
    public record InscricaoPublica(MarcaComRedes consultoria, String texto, String textoVersao, boolean aberta,
                                   List<CampoDaInscricao> campos, PerguntasDaInscricao perguntas,
                                   UUID questionarioId, String questionarioNome, String proximoQuestionarioCodigo,
                                   List<PlanoDaPagina> planos, boolean mostrarPrecoDosPlanos, boolean perguntarPlano,
                                   boolean emailObrigatorio,
                                   /** Nulo = inscrição comum, sem oferta. */
                                   OfertaPublica oferta) {
    }

    /**
     * A oferta como a pessoa interessada a vê (V248). {@code plano} nulo = ela escolhe (ou a inscrição não fala de plano).
     * O teste conta da aprovação; {@code validaAte} é o último dia para se inscrever. Nada é cobrado no envio.
     */
    public record OfertaPublica(String categoria, String descricao, Integer diasDeTeste, java.time.LocalDate validaAte,
                                PlanoDaPagina plano, boolean temTreino, boolean temAnamnese, int versao) {
    }

    /**
     * Salvar a oferta de um link ({@code PUT /questionarios/{id}/link/oferta}). {@code versao}: a última lida (nulo se o link
     * nunca teve oferta); outra = 409 {@code CONFLITO_EDICAO}. {@code atualizarModelo}: copia o modelo de novo, mesmo sendo
     * o mesmo.
     */
    public record OfertaRequest(Integer versao, boolean ativa, UUID planoComercialId, @Size(max = 60) String categoria,
                                @Size(max = 500) String descricao, @jakarta.validation.constraints.Min(1) @Max(90) Integer diasDeTeste,
                                UUID modeloReceitaId, boolean atualizarModelo, boolean publicarModelo,
                                UUID anamneseQuestionarioId, java.time.LocalDate validaAte,
                                @jakarta.validation.constraints.Min(1) @Max(10000) Integer limiteEntradas) {
    }

    /** {@code versao} nulo = o link nunca teve oferta. {@code entradas}: inscrições que já vieram por oferta neste link (nulo com a trava "só os próprios alunos"). */
    public record OfertaResponse(Integer versao, boolean ativa, UUID planoComercialId, String categoria, String descricao,
                                 Integer diasDeTeste, UUID modeloReceitaId, String modeloNome, boolean modeloDesatualizado,
                                 boolean publicarModelo, UUID anamneseQuestionarioId, java.time.LocalDate validaAte,
                                 Integer limiteEntradas, Long entradas) {
    }

    /** A oferta por onde a inscrição entrou, no detalhe da equipe. */
    public record OfertaDaEntrada(String categoria, Integer diasDeTeste, UUID planoComercialId, UUID anamneseQuestionarioId,
                                  String modeloNome, boolean publicarModelo) {
    }

    /**
     * Plano comercial ativo oferecido na página pública: só o necessário para escolher. {@code valorCentavos} é nulo quando
     * a consultoria não liga "Mostrar o preço dos planos" no link (nunca o valor). Nada interno do plano sai daqui.
     */
    public record PlanoDaPagina(UUID id, String nome, Periodicidade periodicidade, Long valorCentavos) {
    }

    /**
     * Perguntas do treinador na página pública: só o necessário para responder (sem nome do questionário, resumo do
     * treinador, imagem nem destino no cadastro). {@code versaoId} volta no envio: pergunta trocada no meio do
     * preenchimento é 409 {@code PERGUNTAS_ALTERADAS}.
     */
    public record PerguntasDaInscricao(UUID versaoId, ConteudoQuestionario conteudo) {
    }

    /**
     * Corpo da inscrição. A consultoria e o responsável saem do código do link, nunca daqui. {@code cienciaPrivacidade}
     * é obrigatória (true) quando a consultoria tem texto.
     */
    public record InscricaoPublicaRequest(
            @NotBlank @Size(max = 120) String nome,
            @NotBlank @Size(max = 30) String whatsapp,
            @Email @Size(max = 254) String email,
            @Size(max = 500) String objetivo,
            Boolean cienciaPrivacidade,
            /** {@code textoVersao} recebido na página: confere que a ciência é do texto atual. */
            @Size(max = 64) String textoVersao,
            /** Token do Turnstile (uso único); só é exigido com a verificação humana ligada. */
            @Size(max = 2048) String turnstileToken,
            @Size(max = 10) String sexo,
            /** Qualificação e "como conheceu", todas opcionais. */
            Interesse interesse,
            ModalidadeDesejada modalidade,
            PrevisaoInicio previsaoInicio,
            OrigemInformada origem,
            /** Parâmetro {@code ?origem=} do link; fora de {@code [a-z0-9_-]{1,40}} é ignorado (não recusa a inscrição). */
            @Size(max = 200) String origemLink,
            /** {@code perguntas.versaoId} recebido na página; nulo quando a página não tinha perguntas. */
            UUID questionarioVersaoId,
            /** Respostas às perguntas do treinador, por id da pergunta (as mesmas regras da atualização e da anamnese). */
            JsonNode respostas,
            @Size(max = 120) String indicadoPor,
            /**
             * Código do link de indicação de um aluno (vem do fragmento da URL, no corpo e nunca no caminho). String e não UUID,
             * para um valor malformado não virar um 400 diferente: a API confere em silêncio e, se não valer, grava sem indicador.
             */
            @Size(max = 64) String codigoIndicacao,
            /** Instagram (campo fixo, opcional): usuário, {@code @usuario} ou link do perfil; a API guarda só o usuário. Dado pessoal. */
            @Size(max = 200) String instagram,
            /**
             * Plano comercial escolhido na página (opcional). Tem de ser um plano ATIVO da consultoria do link, senão 422
             * {@code INSCRICAO_INVALIDA} no campo, com mensagem fixa. Vale mais que o texto de "Outro" ({@code plano_combinado} nas
             * respostas): com o id, o texto é descartado.
             */
            UUID planoComercialId,
            /**
             * Texto de "Outro" na escolha do plano da página completa (V116; a Ficha rápida usa a resposta {@code plano_combinado}).
             * Opcional para a API (o envio não diz se a pessoa marcou "Outro"; a página exige o texto): strip, vazio vira nulo,
             * acima de 120 depois do strip é 422 {@code INSCRICAO_INVALIDA} no campo, com mensagem fixa. Com
             * {@code planoComercialId} é descartado. Dado pessoal: nunca em log nem auditoria.
             */
            String planoOutroTexto,
            /** {@code oferta.versao} recebida na página (nulo = sem oferta): se mudou, 409 {@code OFERTA_ALTERADA}. */
            Integer ofertaVersao) {
        public InscricaoPublicaRequest(String nome, String whatsapp, String email, String objetivo,
                                       Boolean cienciaPrivacidade, String textoVersao, String turnstileToken,
                                       String sexo, Interesse interesse, ModalidadeDesejada modalidade,
                                       PrevisaoInicio previsaoInicio, OrigemInformada origem, String origemLink,
                                       UUID questionarioVersaoId, JsonNode respostas) {
            this(nome, whatsapp, email, objetivo, cienciaPrivacidade, textoVersao, turnstileToken, sexo, interesse,
                    modalidade, previsaoInicio, origem, origemLink, questionarioVersaoId, respostas, null, null, null, null, null, null);
        }

        /** Nada do pedido vai a log: nem o código de indicação (identifica um aluno) nem os dados da pessoa. */
        @Override
        public String toString() {
            return "InscricaoPublicaRequest[***]";
        }
    }

    /** Resposta neutra: não diz nada sobre a fila nem sobre outras inscrições. */
    public record InscricaoRecebida(String mensagem, String proximoQuestionarioCodigo) {
        public InscricaoRecebida(String mensagem) {
            this(mensagem, null);
        }
    }

    // ---- Configuração do link ----

    /**
     * {@code codigo} e {@code link} nulos até o link ser gerado pela primeira vez. {@code camposOcultos}: os campos fixos
     * escondidos da página.
     */
    public record ConfiguracaoResponse(boolean aberta, String codigo, String link, UUID responsavelId, String texto,
                                       List<CampoDaInscricao> camposOcultos, Long versao, boolean mostrarPrecoDosPlanos,
                                       boolean perguntarPlano) {
    }

    /** Campos fixos escondidos da página, sempre a lista inteira; {@code versao} nula só quando ainda não há configuração. */
    public record CamposOcultosRequest(@NotNull @Size(max = 8) List<@NotNull CampoDaInscricao> camposOcultos, Long versao) {
    }

    /**
     * {@code versao} nula só quando ainda não há configuração. {@code responsavelId} ausente mantém o gravado, {@code null}
     * explícito tira o responsável e um UUID o troca ({@code JsonNode} separa o ausente do nulo; conferido no serviço).
     * {@code mostrarPrecoDosPlanos} ausente = mantém o valor gravado (um cliente que não conhece a opção não a desliga sem querer).
     * {@code perguntarPlano} (V139) ausente = mantém; falso esconde a seção do plano na página (e vale mais que
     * {@code mostrarPrecoDosPlanos}, que só tem efeito com ela ligada).
     * {@code texto} (até 2000) ausente mantém o gravado; {@code null} explícito ou em branco apaga (é como o app o limpa).
     * {@code JsonNode} para separar os dois (componente nulo = a chave não veio); conferido no serviço.
     */
    public record ConfiguracaoRequest(@NotNull Boolean aberta, JsonNode responsavelId, JsonNode texto,
                                      Long versao, Boolean mostrarPrecoDosPlanos, Boolean perguntarPlano) {
    }

    public record NovoLinkRequest(Long versao) {
    }

    /** Link público de um formulário de inscrição da consultoria (padrão ou secundário, ex.: ficha rápida). */
    public record LinkDeInscricaoResponse(UUID id, String nome, boolean padrao, boolean aberta, String codigo,
                                          String link, UUID responsavelId, UUID proximoQuestionarioId, String texto,
                                          List<CampoDaInscricao> camposOcultos, Long versao,
                                          boolean mostrarPrecoDosPlanos, boolean perguntarPlano) {
    }

    public record CriarFichaRapidaRequest(@Size(max = 120) String nome) {
    }

    // ---- Fila ----

    /**
     * Cadastro à mão pela equipe: só nome e WhatsApp são obrigatórios; vazio vale como ausente. A consultoria sai da
     * sessão. {@code responsavelId} ausente = quem cadastra; {@code situacaoInicial} só {@code NOVA} (padrão) ou
     * {@code EM_CONTATO}.
     */
    public record CriarInscricaoManualRequest(@NotNull UUID pedidoId,
                                              @NotBlank @Size(max = 120) String nome,
                                              @NotBlank @Size(max = 30) String whatsapp,
                                              @Email @Size(max = 254) String email,
                                              @Size(max = 200) String instagram,
                                              Origem origem, UUID responsavelId, SituacaoInscricao situacaoInicial,
                                              @Size(max = 500) String objetivo,
                                              @Size(max = 1000) String notaInicial) {
        /** Dado pessoal: fora de log. */
        @Override
        public String toString() {
            return "CriarInscricaoManualRequest[***]";
        }
    }

    /**
     * Possível duplicidade, só como aviso: aluno da consultoria com o mesmo e-mail ({@code alunoId} só para quem pode ver
     * alunos) e outras inscrições ainda em atendimento com o mesmo e-mail ou WhatsApp. Nada é fundido sozinho.
     */
    public record Duplicidade(boolean alunoExistente, UUID alunoId, int outrasInscricoesAbertas,
                              int outrasInscricoesAnteriores) {
        public static final Duplicidade NENHUMA = new Duplicidade(false, null, 0, 0);
    }

    /** Próximo retorno pendente; {@code atrasado} = data antes de hoje (Brasília). */
    public record ProximoRetorno(UUID id, LocalDate data, String descricao, boolean atrasado) {
    }

    public record InscricaoResumo(UUID id, String nome, String objetivo, String whatsapp, String email,
                                  SituacaoInscricao situacao, PagamentoInscricao pagamento, UUID responsavelId,
                                  String responsavelNome, UUID alunoId, Instant criadaEm, Instant ultimaAtividadeEm,
                                  int ciclo, Origem origem, String propostaPlanoNome, ProximoRetorno proximoRetorno,
                                  Long versao, Duplicidade duplicidade,
                                  UUID questionarioId, String questionarioNome, String indicadoPor,
                                  boolean aceitaSemCobranca,
                                  /** Plano comercial que a pessoa escolheu na página; o nome é resolvido na hora (nulo se o plano foi apagado). */
                                  UUID planoComercialId, String planoComercialNome,
                                  /** Texto de "Outro" que a pessoa escreveu na página completa (V116); nulo sem ele. */
                                  String planoOutroTexto,
                                  OrigemCadastro origemCadastro,
                                  /** Há retorno pendente de hoje em diante (com ele a inscrição não está esfriando). */
                                  boolean temRetornoEmDia,
                                  /** Quando foi aceita; nulo nas demais. */
                                  Instant aceitaEm,
                                  /** Ver {@code ProfissaoDaInscricao}; nulo = não informada. */
                                  String profissao,
                                  /** "Não respondeu" seguidos desde a última resposta, no ciclo atual. */
                                  int tentativasSemResposta,
                                  /** Respostas às perguntas em destaque; vazio = não respondeu (ou não pode ver). */
                                  List<RespostaDestaque> destaques,
                                  /** Só na aceita; nulo sem {@code ALUNO_LER}. */
                                  PrimeirosPassosDoAluno primeirosPassos,
                                  /** Só na desistência com data marcada. */
                                  LocalDate chamarDeNovoEm) {
    }

    /**
     * Contagens no escopo dos filtros (sem a situação); {@code encerradas} = recusadas e desistentes. O valor é a soma
     * das propostas, em centavos (nula com a trava "só os próprios alunos").
     */
    public record Contagens(Map<SituacaoInscricao, Long> porSituacao, long abertas, long encerradas, long todas,
                            long retornosAtrasados, long retornosHoje,
                            Map<SituacaoInscricao, Long> valorPropostasPorSituacao) {
    }

    /** Ações em lote: de 1 a 100 inscrições, sem repetir. */
    public record LoteResponsavelRequest(@NotEmpty @Size(max = 100) List<@NotNull UUID> ids, UUID responsavelId) {
    }

    public record LoteEncerrarRequest(@NotEmpty @Size(max = 100) List<@NotNull UUID> ids, @NotNull SituacaoInscricao situacao,
                                      @NotNull MotivoEncerramento motivo, @Size(max = 300) String detalhe) {
    }

    public record LoteResultado(int alteradas) {
    }

    public record PaginaInscricoes(List<InscricaoResumo> itens, long total) {
    }

    public record Nota(UUID id, String texto, UUID autorId, String autorNome, Instant criadaEm) {
    }

    public record Retorno(UUID id, String descricao, LocalDate data, UUID responsavelId, String responsavelNome,
                          Instant concluidoEm, String concluidoPorNome, Instant criadoEm, Long versao) {
    }

    /** Retorno pendente de uma inscrição em atendimento (lista "Retornos"). */
    public record RetornoPendente(UUID id, String descricao, LocalDate data, UUID responsavelId, String responsavelNome,
                                  Instant concluidoEm, String concluidoPorNome, Instant criadoEm, Long versao,
                                  UUID inscricaoId, String inscricaoNome, SituacaoInscricao situacao, boolean atrasado) {
    }

    public record Evento(UUID id, TipoEvento tipo, int ciclo, String de, String para, MotivoEncerramento motivo,
                         String detalhe, String autorNome, Instant criadoEm) {
    }

    /** Proposta negociada (cópia dos termos; valores em centavos). Tudo nulo = sem proposta. */
    public record Proposta(UUID planoId, String planoNome, Modalidade modalidade, Periodicidade periodicidade,
                           Long valorReferenciaCentavos, Long valorCentavos, String condicoes, Instant atualizadaEm,
                           String atualizadaPorNome) {
    }

    public record Relacionada(UUID id, String nome, SituacaoInscricao situacao, Instant criadaEm) {
    }

    public record InscricaoDetalhe(UUID id, String nome, String whatsapp, String email, String objetivo,
                                   String observacao, String sexo, Interesse interesse,
                                   ModalidadeDesejada modalidadeDesejada, PrevisaoInicio previsaoInicio,
                                   OrigemInformada origemInformada, String origemLink, Origem origem,
                                   Instant cienciaEm, String cienciaTexto, SituacaoInscricao situacao, int ciclo,
                                   MotivoEncerramento motivoEncerramento, String motivoDetalhe, Instant encerradaEm,
                                   String encerradaPorNome, PagamentoInscricao pagamento,
                                   String pagamentoConfirmadoPorNome, Instant pagamentoConfirmadoEm,
                                   UUID responsavelId, String responsavelNome, UUID alunoId, Instant aceitaEm,
                                   Relacionada relacionadaA, Proposta proposta, Instant criadaEm, Instant atualizadaEm,
                                   Instant ultimaAtividadeEm, Long versao, Duplicidade duplicidade, List<Nota> notas,
                                   List<Retorno> retornos, List<Evento> eventos, RespostasDaInscricao respostas,
                                   UUID questionarioId, String questionarioNome, String indicadoPor,
                                   /** Aluno que indicou, conferido: o nome com {@code ALUNO_LER}, senão "Um aluno" (sem nome nem id); nulo sem indicação. */
                                   String indicadoPorAluno,
                                   /** Só o usuário (sem @), nulo sem Instagram. */
                                   String instagram,
                                   boolean aceitaSemCobranca,
                                   /** Plano comercial que a pessoa escolheu na página; o nome é resolvido na hora (nulo se o plano foi apagado). */
                                   UUID planoComercialId, String planoComercialNome,
                                   /** Texto de "Outro" que a pessoa escreveu na página completa (V116); nulo sem ele. */
                                   String planoOutroTexto,
                                   /**
                                    * Campos fixos que o formulário desta inscrição não perguntava (a ficha rápida esconde seis), para a ficha do
                                    * treinador não mostrar o que ninguém foi chamado a responder. Lido do formulário na hora (não é gravado na
                                    * inscrição): se o treinador mudar os campos escondidos depois, a ficha antiga segue o formulário atual. Vazio
                                    * sem formulário (inscrição de antes dos formulários) ou com o formulário apagado.
                                    */
                                   List<CampoDaInscricao> camposOcultos,
                                   OrigemCadastro origemCadastro,
                                   /** Quem cadastrou à mão; nulo nas do link (ou se a pessoa saiu da equipe). */
                                   String criadaPorNome,
                                   /** Link de pagamento mais recente (V212); nulo se nunca houve. */
                                   br.com.treinos.api.pagamentos.LinkPreAceiteService.CobrancaOnline cobrancaOnline,
                                   /**
                                    * Por onde dá para gerar um link agora, o preferido primeiro. Vazio sem recebimento online, sem as
                                    * permissões ou com a inscrição paga, encerrada ou aceita.
                                    */
                                   List<String> provedoresDoLink,
                                   /** A oferta do link por onde entrou (V248); nulo sem oferta. */
                                   OfertaDaEntrada oferta,
                                   /** Ver {@code ProfissaoDaInscricao}; nulo = não informada. */
                                   String profissao,
                                   int tentativasSemResposta,
                                   List<RespostaDestaque> destaques,
                                   LocalDate chamarDeNovoEm) {
    }

    /**
     * Respostas às perguntas do treinador com a versão respondida (o modelo, para mostrar o rótulo de cada pergunta).
     * Nulo sem respostas; na inscrição aceita, só para quem tem {@code ALUNO_SENSIVEL_LER} (como o objetivo).
     */
    public record RespostasDaInscricao(UUID questionarioVersaoId, int questionarioVersaoNumero, JsonNode modelo,
                                       JsonNode respostas) {
    }

    /**
     * Andamento: situação, pagamento e responsável ({@code null} = sem responsável), sempre os três, com a
     * {@code versao} lida. Em atendimento, a situação só vai para outra etapa aberta (encerrar, aceitar e reabrir têm
     * rota própria); encerrada ou aceita, a situação vem igual à atual.
     */
    public record AlterarInscricaoRequest(@NotNull SituacaoInscricao situacao, @NotNull PagamentoInscricao pagamento,
                                          UUID responsavelId, @NotNull Long versao) {
    }

    public record NotaRequest(@NotBlank @Size(max = 2000) String texto) {
    }

    public record VersaoRequest(@NotNull Long versao) {
    }

    /** Só entre etapas abertas (Kanban). */
    public record EtapaRequest(@NotNull SituacaoInscricao situacao, @NotNull Long versao) {
    }

    /**
     * Recusar ou "desistiu", sempre com motivo; detalhe opcional. {@code cienteDoPagamento}: obrigatório (true) se já pagou
     * online. {@code chamarDeNovoEm}: opcional, só em {@code DESISTIU}, de amanhã até 179 dias.
     */
    public record EncerrarRequest(@NotNull SituacaoInscricao situacao, @NotNull MotivoEncerramento motivo,
                                  @Size(max = 300) String detalhe, @NotNull Long versao, Boolean cienteDoPagamento,
                                  LocalDate chamarDeNovoEm) {
    }

    // ---- Contato, destaques e primeiros passos ----

    /** "Como foi?". {@code pedidoId}: um por pergunta feita na tela; o mesmo não grava outra tentativa. */
    public record ContatoRequest(@NotNull UUID pedidoId, @NotNull CanalDoContato canal,
                                 @NotNull ResultadoDoContato resultado) {
    }

    /** {@code taxa} = respondidos / registrados; nula sem contato registrado. */
    public record Contatos(long registrados, long respondidos, Double taxa) {
    }

    /** {@code valor}: id da opção, ou {@code sim}/{@code nao}; {@code texto}: o rótulo da versão respondida. */
    public record RespostaDestaque(String perguntaId, String pergunta, String valor, String texto) {
    }

    public record OpcaoDeDestaque(String valor, String rotulo) {
    }

    /**
     * {@code noFormulario} falso = saiu dos formulários publicados (as opções vêm das versões respondidas; sem nenhuma
     * resposta, {@code rotulo} e {@code tipo} nulos).
     */
    public record PerguntaDeDestaque(String perguntaId, String rotulo, TipoPergunta tipo, List<OpcaoDeDestaque> opcoes,
                                     boolean noFormulario) {
    }

    public record Destaques(List<PerguntaDeDestaque> escolhidas, List<PerguntaDeDestaque> disponiveis) {
    }

    /** A lista inteira, na ordem do cartão; vazia tira todos. */
    public record DestaquesRequest(@NotNull @Size(max = DestaquesDaInscricao.MAXIMO) List<@NotBlank @Size(max = 40) String> perguntaIds) {
    }

    /** {@code valor} como no filtro ({@code SEM_RESPOSTA} = não respondeu). */
    public record ConversaoPorOpcao(String valor, String rotulo, long entradas, long aceites, Double conversao) {
    }

    public record ConversaoPorResposta(String perguntaId, String pergunta, List<ConversaoPorOpcao> opcoes) {
    }

    public enum Passo { ENTROU_NO_APP, ANAMNESE_RESPONDIDA, TREINO_PUBLICADO, PRIMEIRO_TREINO }

    public record PassoDoAluno(Passo passo, boolean feito) {
    }

    /** {@code proximo} nulo = tudo pronto. Só os passos que se aplicam e que quem pede pode ver. */
    public record PrimeirosPassosDoAluno(List<PassoDoAluno> passos, Passo proximo) {
    }

    public record ReabrirRequest(@NotBlank @Size(max = 200) String motivo, @NotNull Long versao) {
    }

    public record OrigemRequest(Origem origem, @NotNull Long versao) {
    }

    /**
     * Proposta. Com {@code planoId} (plano do Financeiro, só com ele ligado) a API copia nome, periodicidade e valor de
     * referência do plano e ignora os do corpo. Tudo nulo apaga a proposta.
     */
    public record PropostaRequest(UUID planoId, @Size(max = 120) String planoNome, Modalidade modalidade,
                                  Periodicidade periodicidade,
                                  @Min(0) @Max(100_000_000) Long valorReferenciaCentavos,
                                  @Min(0) @Max(100_000_000) Long valorCentavos,
                                  @Size(max = 500) String condicoes, @NotNull Long versao) {
    }

    /**
     * Gera o link de pagamento do interessado. Sem {@code provedor}, o preferido. {@code cpfPagador} só no Overtraining Pay (que o
     * exige): vai ao provedor e não é guardado. O valor não vem do corpo: é o da proposta ou o do plano.
     */
    public record GerarCobrancaOnlineRequest(@NotNull Long versao, @Size(max = 20) String provedor,
                                             @Size(max = 20) String cpfPagador) {

        @Override
        public String toString() {
            return "GerarCobrancaOnlineRequest[***]";
        }
    }

    public record PlanoDeReferencia(UUID id, String nome, long valorCentavos, String periodicidade) {
    }

    /** {@code versao} só ao reagendar (PUT). */
    public record RetornoRequest(@NotBlank @Size(max = 200) String descricao, @NotNull LocalDate data,
                                 UUID responsavelId, Long versao) {
    }

    public record RelacaoRequest(@NotNull UUID outraId, @NotNull Long versao) {
    }

    public record MensagemRequest(UUID modeloId, @NotNull AcaoDaMensagem acao) {
    }

    public record Semelhante(UUID id, String nome, SituacaoInscricao situacao, Instant criadaEm, List<String> coincide,
                             boolean relacionada) {
    }

    /** {@code aluno}: aluno com o mesmo e-mail ({@code id} só para quem vê alunos); nulo sem nenhum. */
    public record Semelhantes(List<Semelhante> inscricoes, AlunoSemelhante aluno) {
    }

    public record AlunoSemelhante(UUID id, String nome) {
    }

    public record MedianaEMedia(Double mediana, Double media) {
    }

    public record PorMotivo(MotivoEncerramento motivo, long quantidade) {
    }

    public record PorOrigem(Origem origem, long entradas, long aceites) {
    }

    /** Situação atual das entradas do período. */
    public record Funil(long novas, long emContato, long emNegociacao, long aceitas, long recusadas, long desistencias) {
    }

    public record PorOrigemCadastro(Crm.OrigemCadastro origemCadastro, long entradas, long aceites) {
    }

    /** {@code responsavelId} e nome nulos = sem responsável. */
    public record PorResponsavel(UUID responsavelId, String responsavelNome, long entradas, long aceites, double conversao) {
    }

    /** Valor proposto: em aberto hoje e aceito no período. Centavos nulos sem proposta com valor. */
    public record Propostas(Long abertasCentavos, long abertasQuantidade, Long aceitasCentavos, long aceitasQuantidade) {
    }

    /** Indicadores do período (Brasília). {@code conversao} nula sem entradas; tempos nulos sem base. */
    public record Indicadores(LocalDate de, LocalDate ate, long entradas, long pessoas, long aceites, long recusadas,
                              long desistencias, long reaberturas, long aceitesDasEntradas, Double conversao,
                              MedianaEMedia diasAteAceite, List<PorMotivo> porMotivo, List<PorOrigem> porOrigem,
                              long aguardandoPagamento, long pagaram, long cortesias,
                              MedianaEMedia horasAtePrimeiroContato, Funil funil, List<PorOrigemCadastro> porOrigemCadastro,
                              List<PorResponsavel> porResponsavel, Propostas propostas, Contatos contatos,
                              /** Vazio sem destaque ou sem {@code ALUNO_SENSIVEL_LER}. */
                              List<ConversaoPorResposta> porResposta) {
    }

    /**
     * {@code convidar}: gera o convite de acesso ao app do aluno criado (o link sai só nesta resposta).
     * {@code anamneseQuestionarioId}: opcional; com ele, o aluno criado já recebe a anamnese desse questionário
     * (publicado, de anamnese e não arquivado), na versão publicada daquele momento. Nulo = não envia anamnese.
     * {@code semCobranca}: true para aceitar como cortesia (sem pagamento confirmado); padrão false (exige pagamento confirmado).
     */
    public record AceitarRequest(@NotNull Boolean convidar, @NotNull Long versao, UUID anamneseQuestionarioId,
                                 Boolean semCobranca) {
        public AceitarRequest(Boolean convidar, Long versao, UUID anamneseQuestionarioId) {
            this(convidar, versao, anamneseQuestionarioId, false);
        }
    }

    /** Como o "Aprovar aluno" trata o dinheiro: pago agora (contratação com a 1ª cobrança paga), cobrar depois ou cortesia. */
    public enum ModoFinanceiro { PAGO_AGORA, COBRAR_DEPOIS, CORTESIA, TESTE }

    /**
     * Aprovar aluno em 1 passo. {@code email} (opcional) vale no lugar do da inscrição e é o e-mail de acesso do aluno.
     * {@code planoComercialId} cria a contratação (obrigatório em {@code PAGO_AGORA}, opcional em {@code COBRAR_DEPOIS},
     * ignorado em {@code CORTESIA} e {@code TESTE}); sem {@code valorCentavos} vale o do plano, e valor diferente exige {@code motivoValor} (a
     * mesma regra do contratar). {@code anamneseQuestionarioId} envia a anamnese já com o link.
     */
    public record AprovarRequest(@NotNull Long versao, @Email @Size(max = 254) String email,
                                 @NotNull ModoFinanceiro modoFinanceiro, UUID planoComercialId,
                                 @Size(max = 200) String motivoValor,
                                 @Positive @Max(br.com.treinos.api.pagamentos.PagamentosDtos.VALOR_MAXIMO) Long valorCentavos,
                                 UUID anamneseQuestionarioId,
                                 @jakarta.validation.constraints.Min(1) @Max(90) Integer diasDeTeste, Boolean entregarTreino) {

        /** E-mail e motivo são dados pessoais ou texto do treinador: fora de log. */
        @Override
        public String toString() {
            return "AprovarRequest[***]";
        }
    }

    /**
     * {@code acessoLiberado}: o aluno já entra pelo e-mail; {@code emailEmUso}: o e-mail informado é de outra conta e o aluno ficou
     * sem acesso; {@code conviteContingencia}: o acesso não foi liberado, o treinador usa o convite ou a senha provisória.
     * {@code contratacaoId}, {@code anamneseId} e {@code anamneseLink} nulos quando não se pediu. O link da anamnese só sai
     * nesta resposta ({@code no-store}) e é dado de acesso: nunca em log nem auditoria.
     */
    public record AprovacaoResponse(UUID inscricaoId, UUID alunoId, String whatsapp, String emailDeAcesso, boolean acessoLiberado,
                                    boolean emailEmUso, UUID contratacaoId, UUID anamneseId, String anamneseLink,
                                    boolean conviteContingencia,
                                    /** Treino da oferta: {@code PUBLICADO}, {@code RASCUNHO} ou {@code PENDENTE} (não entregue); nulo sem modelo. */
                                    String treino,
                                    /** Último dia do teste (inclusivo); nulo nos outros modos. */
                                    java.time.LocalDate acessoAte) {

        @Override
        public String toString() {
            return "AprovacaoResponse[inscricaoId=" + inscricaoId + "]";
        }
    }

    // ---- Privacidade ----

    /**
     * Exportação do titular (LGPD): a inscrição pelo link que virou o aluno, com o que a pessoa escreveu, a ciência e as
     * notas da equipe sobre ela (sem o autor, que é dado da equipe).
     */
    public record InscricaoExportada(Instant criadaEm, String nome, String whatsapp, String email, String objetivo,
                                     String observacao, Instant cienciaEm, String cienciaTexto,
                                     List<NotaExportada> notas, String sexo, Interesse interesse,
                                     ModalidadeDesejada modalidadeDesejada, PrevisaoInicio previsaoInicio,
                                     OrigemInformada origemInformada, PropostaExportada proposta,
                                     UUID questionarioVersaoId, JsonNode respostas, String instagram,
                                     /** Texto de "Outro" na escolha do plano (V116): o que a pessoa escreveu é dela. */
                                     String planoOutroTexto,
                                     OrigemCadastro origemCadastro,
                                     List<ContatoExportado> contatos) {
    }

    /** Tentativas de contato registradas pela equipe (sem o autor, que é dado da equipe). */
    public record ContatoExportado(Instant criadaEm, CanalDoContato canal, ResultadoDoContato resultado) {
    }

    /** Os termos que a consultoria propôs à pessoa (nulo sem proposta). */
    public record PropostaExportada(String planoNome, Modalidade modalidade, Periodicidade periodicidade,
                                    Long valorCentavos, String condicoes) {
    }

    public record NotaExportada(Instant criadaEm, String texto) {
    }

    /**
     * {@code id} = a inscrição (a auditoria lê o id daqui); {@code convite} nulo sem convite; {@code anamneseId} = a
     * anamnese pendente enviada ao aluno, nulo quando o aceite não pediu anamnese.
     */
    public record AceiteResponse(UUID id, UUID alunoId, ConviteResponse convite, UUID anamneseId,
                                 boolean aceitaSemCobranca,
                                 /** Plano comercial que a pessoa escolheu na página (para a equipe preencher "Gerar cobrança"); o nome é resolvido na hora. */
                                 UUID planoComercialId, String planoComercialNome) {
    }
}
