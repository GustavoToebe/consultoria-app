package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.assistida.ia.ResultadoInterpretacao;
import br.com.treinos.api.treino.ConteudoTreino;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * DTOs para a importação assistida por IA e resolução interativa de pendências.
 * Nenhum dado pessoal é exposto no toString() para resguardar a LGPD em logs.
 */
public final class ImportacaoAssistidaDtos {

    private ImportacaoAssistidaDtos() {
    }

    public record AdicionarTextoRequisicao(String titulo, String conteudo) {
        @Override
        public String toString() {
            return "AdicionarTextoRequisicao[titulo=" + titulo + "]";
        }
    }

    public record ResponderDuvidaRequisicao(String duvidaId, String respostaEscolhida, boolean salvarNoDicionario,
                                            String tipo, String termoOriginal, UUID referenciaId,
                                            List<String> ocorrenciaIds) {
        public ResponderDuvidaRequisicao(String duvidaId, String respostaEscolhida, boolean salvarNoDicionario,
                                         String tipo, String termoOriginal, UUID referenciaId) {
            this(duvidaId, respostaEscolhida, salvarNoDicionario, tipo, termoOriginal, referenciaId, null);
        }

        @Override
        public String toString() {
            return "ResponderDuvidaRequisicao[duvidaId=" + duvidaId + ", salvarNoDicionario=" + salvarNoDicionario + "]";
        }
    }

    /** Alias retrocompatível para testes internos que ainda importem o nome antigo. */
    public record RespostaDuvidaRequisicao(String duvidaId, String respostaEscolhida, boolean salvarNoDicionario,
                                           String tipo, String termoOriginal, UUID referenciaId,
                                           List<String> ocorrenciaIds) {
        public RespostaDuvidaRequisicao(String duvidaId, String respostaEscolhida, boolean salvarNoDicionario,
                                        String tipo, String termoOriginal, UUID referenciaId) {
            this(duvidaId, respostaEscolhida, salvarNoDicionario, tipo, termoOriginal, referenciaId, null);
        }

        public ResponderDuvidaRequisicao paraRequisicao() {
            return new ResponderDuvidaRequisicao(duvidaId, respostaEscolhida, salvarNoDicionario, tipo, termoOriginal,
                    referenciaId, ocorrenciaIds);
        }
    }

    public record RevogarDecisaoRequisicao(long revisaoEsperada) {
    }

    /**
     * Campos nulos não mudam. {@code email} e {@code telefone} em branco apagam; preenchidos passam pelas regras do aceite
     * ({@code EMAIL_INVALIDO}, {@code TELEFONE_INVALIDO}). Nunca no {@code toString} (log).
     */
    public record AtualizarGrupoRequisicao(String destino, UUID alunoExistenteId, String nome, String email,
                                           String telefone) {
        @Override
        public String toString() {
            return "AtualizarGrupoRequisicao[destino=" + destino + "]";
        }
    }

    /**
     * Junta ao grupo do caminho, que fica (prevalece no que diverge), o {@code comGrupoId} ou, de uma vez, os
     * {@code comGruposIds} ("Juntar as N partes"); com a lista, {@code comGrupoId} é ignorado. {@code mesmaFicha} = as
     * partes são páginas da mesma ficha ("Reunir páginas"): os planos se somam em vez de recusar.
     */
    public record JuntarGruposRequisicao(String comGrupoId, List<String> comGruposIds, Boolean mesmaFicha) {
        public JuntarGruposRequisicao(String comGrupoId) {
            this(comGrupoId, null, null);
        }

        public JuntarGruposRequisicao(String comGrupoId, List<String> comGruposIds) {
            this(comGrupoId, comGruposIds, null);
        }

        public List<String> outros() {
            return comGruposIds != null && !comGruposIds.isEmpty() ? comGruposIds
                    : comGrupoId == null ? List.of() : List.of(comGrupoId);
        }
    }

    /**
     * {@code partes} = o que gravar junto do cadastro ({@link #PARTES}; nulo = tudo que veio). {@code anamnese} = o
     * questionário e as perguntas confirmados pelo treinador; nulo = as respostas não são gravadas.
     */
    public record ConfirmarSessaoRequisicao(List<String> gruposIds, long revisaoEsperada, String hashPrevia,
                                            String chaveIdempotencia, List<String> partes,
                                            MapeamentoDaAnamnese anamnese) {
        /** {@code AVALIACOES} inclui o histórico de peso. */
        public static final List<String> PARTES = List.of("TREINO", "DIETA", "AVALIACOES");

        public ConfirmarSessaoRequisicao(List<String> gruposIds, long revisaoEsperada, String hashPrevia,
                                         String chaveIdempotencia) {
            this(gruposIds, revisaoEsperada, hashPrevia, chaveIdempotencia, null, null);
        }

        @Override
        public String toString() {
            return "ConfirmarSessaoRequisicao";
        }
    }

    /** {@code perguntas}: a pergunta como veio do documento para o id da pergunta do questionário escolhido. */
    public record MapeamentoDaAnamnese(UUID questionarioId, Map<String, String> perguntas) {
        @Override
        public String toString() {
            return "MapeamentoDaAnamnese";
        }
    }

    /** Pergunta da anamnese publicada que pode receber uma resposta lida de um documento. */
    public record PerguntaDaAnamnese(String id, String rotulo, String tipo) {
    }

    /** Onde o treinador parou na revisão, para continuar depois (ou em outro aparelho). Não muda o que foi lido. */
    public record RevisaoSalva(List<String> conferidos, List<String> selecionados, List<String> partes,
                               MapeamentoDaAnamnese anamnese) {
        @Override
        public String toString() {
            return "RevisaoSalva";
        }
    }

    public record SessaoListaItem(UUID id, String estado, int revisao, int totalArquivos, int totalGrupos,
                                  int duvidasAbertas, Instant criadoEm, Instant expiraEm) {
    }

    public record SessaoDetalhe(UUID id, String estado, int revisao,
                                List<ArquivoResumo> arquivos, List<GrupoImportavel> grupos,
                                List<DuvidaImportacao> duvidas, Instant criadoEm, Instant expiraEm,
                                ModoProcessamentoResumo modoProcessamento,
                                List<DecisaoImportacao> decisoes, String hashPrevia,
                                @JsonInclude(JsonInclude.Include.NON_NULL) LeituraEmAndamento leitura,
                                @JsonInclude(JsonInclude.Include.NON_NULL) RevisaoSalva revisaoSalva) {
        @Override
        public String toString() {
            return "SessaoDetalhe[id=" + id + ", estado=" + estado + ", revisao=" + revisao + "]";
        }
    }

    /** Só com a sessão em {@code PROCESSANDO}: quantos dos {@code total} arquivos desta leitura já terminaram. */
    /** {@code aguardando}: a leitura está na fila da consultoria e ainda não começou (o corte só conta depois). */
    public record LeituraEmAndamento(int lidos, int total, boolean aguardando) {
    }

    /** Só pede a resposta de todas as dúvidas com uma sugestão única da biblioteca; {@code revisaoEsperada} como no revogar. */
    public record AceitarSugestoesRequisicao(long revisaoEsperada) {
    }

    public record ModoProcessamentoResumo(String modoEfetivo, String provedorConfigurado,
                                          boolean fallbackParaRegras, String motivoFallback) {
    }

    public record CoberturaArquivo(String status, Integer paginasTotal, Integer paginasLidas,
                                   Integer paginasSemTexto, Integer blocos, Boolean truncado) {
    }

    /**
     * {@code modo} ({@code IA} ou {@code REGRAS}) e {@code motivoFallback} da leitura; nulos antes dela ou se falhou.
     * {@code enviadoComoArquivo}: lido pela IA com o PDF ou a imagem inteiros (a tela diz "Lido pela imagem do documento").
     */
    public record ArquivoResumo(UUID id, String nomeOriginal, String formato, long tamanhoBytes,
                                String estado, String erroCodigo, Instant criadoEm,
                                CoberturaArquivo cobertura, String modo, String motivoFallback,
                                boolean enviadoComoArquivo) {
        @Override
        public String toString() {
            return "ArquivoResumo[id=" + id + ", formato=" + formato + ", estado=" + estado + "]";
        }
    }

    public record OcorrenciaOrigem(UUID ocorrenciaId, String origem, String valorExtraido) {
        @Override
        public String toString() {
            return "OcorrenciaOrigem[ocorrenciaId=" + ocorrenciaId + "]";
        }
    }

    public record DecisaoImportacao(String decisaoId, String duvidaId, List<String> ocorrenciaIds, String tipo,
                                    String valorExtraido, String valorAplicado, UUID referenciaId, boolean ativa) {
        public DecisaoImportacao desativada() {
            return new DecisaoImportacao(decisaoId, duvidaId, ocorrenciaIds, tipo, valorExtraido, valorAplicado,
                    referenciaId, false);
        }

        @Override
        public String toString() {
            return "DecisaoImportacao[decisaoId=" + decisaoId + ", duvidaId=" + duvidaId + ", ativa=" + ativa + "]";
        }
    }

    /**
     * {@code possivelMesmoAluno} e {@code possiveisParceiros} (outros grupos pendentes com o mesmo nome, sem acento nem
     * caixa) são calculados na leitura da sessão; o que ficou gravado no JSON não vale. {@code origemDoNome} é de onde
     * veio o nome (só {@code CONTEUDO} junta sozinho, D6; {@code DIGITADO} = escrito pelo treinador na revisão): sai na
     * resposta (não é dado pessoal) para a tela avisar "Nome não encontrado no documento"; nulo conta como não lido do
     * conteúdo. Todo {@code com*} o leva adiante.
     */
    public record GrupoImportavel(String id, String identificadorOrigem, String nomeDetectado, String destino,
                                  UUID alunoExistenteId, List<String> arquivosOrigem, CadastroImportavel cadastro,
                                  List<PesoImportavel> pesos, ConteudoTreino treino, ConteudoDieta dieta,
                                  List<String> pendenciasIds, String estado, String erroCodigo,
                                  List<CandidatoAluno> candidatos,
                                  @JsonInclude(JsonInclude.Include.NON_EMPTY) Map<UUID, OcorrenciaOrigem> ocorrencias,
                                  @JsonInclude(JsonInclude.Include.NON_EMPTY) List<String> avisos,
                                  Boolean possivelMesmoAluno, List<ParceiroDeGrupo> possiveisParceiros,
                                  @JsonInclude(JsonInclude.Include.NON_NULL) ResultadoInterpretacao.OrigemDoNome origemDoNome,
                                  @JsonInclude(JsonInclude.Include.NON_EMPTY) List<PaginaImportada> paginas,
                                  @JsonInclude(JsonInclude.Include.NON_EMPTY)
                                  List<ResultadoInterpretacao.PropostaAvaliacao> avaliacoes,
                                  @JsonInclude(JsonInclude.Include.NON_EMPTY)
                                  List<ResultadoInterpretacao.PropostaResposta> anamnese) {
        public GrupoImportavel {
            paginas = paginas == null ? List.of() : paginas;
            avaliacoes = avaliacoes == null ? List.of() : avaliacoes;
            anamnese = anamnese == null ? List.of() : anamnese;
            ocorrencias = ocorrencias == null ? Map.of() : ocorrencias;
            avisos = avisos == null ? List.of() : avisos;
            possiveisParceiros = possiveisParceiros == null ? List.of() : possiveisParceiros;
            possivelMesmoAluno = !possiveisParceiros.isEmpty();
        }

        public GrupoImportavel(String id, String identificadorOrigem, String nomeDetectado, String destino,
                               UUID alunoExistenteId, List<String> arquivosOrigem, CadastroImportavel cadastro,
                               List<PesoImportavel> pesos, ConteudoTreino treino, ConteudoDieta dieta,
                               List<String> pendenciasIds, String estado, String erroCodigo,
                               List<CandidatoAluno> candidatos, Map<UUID, OcorrenciaOrigem> ocorrencias,
                               List<String> avisos, ResultadoInterpretacao.OrigemDoNome origemDoNome) {
            this(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem, cadastro, pesos,
                    treino, dieta, pendenciasIds, estado, erroCodigo, candidatos, ocorrencias, avisos, false, List.of(),
                    origemDoNome, List.of(), List.of(), List.of());
        }

        /** Sem a origem do nome (testes): não junta sozinho. */
        public GrupoImportavel(String id, String identificadorOrigem, String nomeDetectado, String destino,
                               UUID alunoExistenteId, List<String> arquivosOrigem, CadastroImportavel cadastro,
                               List<PesoImportavel> pesos, ConteudoTreino treino, ConteudoDieta dieta,
                               List<String> pendenciasIds, String estado, String erroCodigo,
                               List<CandidatoAluno> candidatos) {
            this(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem, cadastro, pesos,
                    treino, dieta, pendenciasIds, estado, erroCodigo, candidatos, Map.of(), List.of(), null);
        }

        /** O nome foi lido do documento: o único que junta sozinho com outro grupo de mesmo nome. */
        @com.fasterxml.jackson.annotation.JsonIgnore
        public boolean nomeLidoDoConteudo() {
            return origemDoNome == ResultadoInterpretacao.OrigemDoNome.CONTEUDO;
        }

        /**
         * O nome ainda é o substituto (nome do arquivo, título do texto, "Aluno N"): nem lido do documento nem escrito
         * pelo treinador. Criar aluno com ele fica travado ({@code NOME_DO_ALUNO_PENDENTE}).
         */
        @com.fasterxml.jackson.annotation.JsonIgnore
        public boolean nomeSubstituto() {
            return origemDoNome != ResultadoInterpretacao.OrigemDoNome.CONTEUDO
                    && origemDoNome != ResultadoInterpretacao.OrigemDoNome.DIGITADO;
        }

        public GrupoImportavel comOrigemDoNome(ResultadoInterpretacao.OrigemDoNome nova) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem,
                    cadastro, pesos, treino, dieta, pendenciasIds, estado, erroCodigo, candidatos, ocorrencias, avisos,
                    possivelMesmoAluno, possiveisParceiros, nova, paginas, avaliacoes, anamnese);
        }

        public GrupoImportavel comId(String novoId) {
            return new GrupoImportavel(novoId, identificadorOrigem, nomeDetectado, destino, alunoExistenteId,
                    arquivosOrigem, cadastro, pesos, treino, dieta, pendenciasIds, estado, erroCodigo, candidatos,
                    ocorrencias, avisos, possivelMesmoAluno, possiveisParceiros, origemDoNome, paginas, avaliacoes,
                    anamnese);
        }

        public GrupoImportavel comPesos(List<PesoImportavel> novos) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId,
                    arquivosOrigem, cadastro, novos, treino, dieta, pendenciasIds, estado, erroCodigo, candidatos,
                    ocorrencias, avisos, possivelMesmoAluno, possiveisParceiros, origemDoNome, paginas, avaliacoes,
                    anamnese);
        }

        public GrupoImportavel comPaginas(List<PaginaImportada> novas) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId,
                    arquivosOrigem, cadastro, pesos, treino, dieta, pendenciasIds, estado, erroCodigo, candidatos,
                    ocorrencias, avisos, possivelMesmoAluno, possiveisParceiros, origemDoNome, novas, avaliacoes,
                    anamnese);
        }

        public GrupoImportavel comFicha(List<ResultadoInterpretacao.PropostaAvaliacao> novasAvaliacoes,
                                        List<ResultadoInterpretacao.PropostaResposta> novaAnamnese) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId,
                    arquivosOrigem, cadastro, pesos, treino, dieta, pendenciasIds, estado, erroCodigo, candidatos,
                    ocorrencias, avisos, possivelMesmoAluno, possiveisParceiros, origemDoNome, paginas, novasAvaliacoes,
                    novaAnamnese);
        }

        /** O que só esta página leu: sem candidatos nem as páginas dentro dela. */
        public GrupoImportavel comoPagina() {
            return comCandidatos(List.of()).comPaginas(List.of());
        }

        @Override
        public String toString() {
            return "GrupoImportavel[id=" + id + ", destino=" + destino + ", estado=" + estado + "]";
        }

        public GrupoImportavel comDestino(String novoDestino, UUID novoAluno, String novoNome, String novoEmail,
                                          String novoTelefone) {
            CadastroImportavel cad = cadastro == null
                    ? new CadastroImportavel(novoNome, novoEmail, novoTelefone, null, null, true)
                    : new CadastroImportavel(novoNome, novoEmail, novoTelefone, cadastro.objetivo(),
                            cadastro.observacoes(), cadastro.ativo(), cadastro.situacao());
            return new GrupoImportavel(id, identificadorOrigem, novoNome, novoDestino, novoAluno, arquivosOrigem, cad,
                    pesos, treino, dieta, pendenciasIds, estado, erroCodigo, candidatos, ocorrencias, avisos, false,
                    List.of(), origemDoNome, paginas, avaliacoes, anamnese);
        }

        public GrupoImportavel comCadastro(CadastroImportavel novo) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem,
                    novo, pesos, treino, dieta, pendenciasIds, estado, erroCodigo, candidatos, ocorrencias, avisos,
                    false, List.of(), origemDoNome, paginas,
                    avaliacoes, anamnese);
        }

        public GrupoImportavel comEstado(String novoEstado) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem,
                    cadastro, pesos, treino, dieta, pendenciasIds, novoEstado, erroCodigo, candidatos, ocorrencias, avisos,
                    false, List.of(), origemDoNome, paginas,
                    avaliacoes, anamnese);
        }

        public GrupoImportavel comParceiros(List<ParceiroDeGrupo> parceiros) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem,
                    cadastro, pesos, treino, dieta, pendenciasIds, estado, erroCodigo, candidatos, ocorrencias, avisos,
                    !parceiros.isEmpty(), parceiros, origemDoNome, paginas, avaliacoes, anamnese);
        }

        public GrupoImportavel comErro(String codigo) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem,
                    cadastro, pesos, treino, dieta, pendenciasIds, "ERRO", codigo, candidatos, ocorrencias, avisos,
                    false, List.of(), origemDoNome, paginas,
                    avaliacoes, anamnese);
        }

        public GrupoImportavel comCandidatos(List<CandidatoAluno> novos) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem,
                    cadastro, pesos, treino, dieta, pendenciasIds, estado, erroCodigo, novos, ocorrencias, avisos,
                    false, List.of(), origemDoNome, paginas,
                    avaliacoes, anamnese);
        }

        public GrupoImportavel comTreinoEDieta(ConteudoTreino novoTreino, ConteudoDieta novaDieta) {
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem,
                    cadastro, pesos, novoTreino, novaDieta, pendenciasIds, estado, erroCodigo, candidatos, ocorrencias, avisos,
                    false, List.of(), origemDoNome, paginas,
                    avaliacoes, anamnese);
        }

        /**
         * Grupo já gravado (ou descartado): fica só o esqueleto, sem nome, arquivo, cadastro, peso, treino, dieta nem
         * candidatos. O dado pessoal não precisa mais da sessão depois de gravado (LGPD).
         */
        public GrupoImportavel limpo(String novoEstado, String novoDestino) {
            return new GrupoImportavel(id, "", "Importado", novoDestino, null, List.of(), null, List.of(), null, null,
                    List.of(), novoEstado, null, List.of(), Map.of(), List.of(), null);
        }

        /**
         * Sem objetivo, observações e peso (dado sensível sem {@code ALUNO_SENSIVEL_LER}), treino e dieta sem as permissões
         * de ler; a medicação e os ergogênicos da dieta só com {@code ERGOGENICO_LER}. A origem do nome sai sempre.
         */
        public GrupoImportavel paraLeitura(boolean sensivel, boolean treinoLer, boolean dietaLer, boolean ergogenicoLer) {
            return paraLeitura(sensivel, treinoLer, dietaLer, ergogenicoLer, false);
        }

        /** Das páginas sai só o arquivo de cada uma; o que cada uma leu fica no servidor, para separar ou refazer. */
        public GrupoImportavel paraLeitura(boolean sensivel, boolean treinoLer, boolean dietaLer, boolean ergogenicoLer,
                                           boolean anamneseLer) {
            CadastroImportavel cad = cadastro == null || sensivel ? cadastro : new CadastroImportavel(cadastro.nome(),
                    cadastro.email(), cadastro.telefone(), null, null, cadastro.ativo(), cadastro.situacao());
            ConteudoDieta dietaVisivel = !dietaLer ? null : (ergogenicoLer || dieta == null ? dieta : dieta.semErgogenicos());
            return new GrupoImportavel(id, identificadorOrigem, nomeDetectado, destino, alunoExistenteId, arquivosOrigem,
                    cad, sensivel ? pesos : List.of(), treinoLer ? treino : null, dietaVisivel,
                    pendenciasIds, estado, erroCodigo, candidatos,
                    (treinoLer && dietaLer) ? ocorrencias : Map.of(), (treinoLer && dietaLer) ? avisos : List.of(),
                    possivelMesmoAluno, possiveisParceiros, origemDoNome,
                    paginas.stream().map(p -> new PaginaImportada(p.arquivoId(), null)).toList(),
                    sensivel ? avaliacoes : List.of(), sensivel && anamneseLer ? anamnese : List.of());
        }
    }

    /** Um arquivo que compôs o grupo e o que só ele trouxe. {@code lido} nunca sai da API. */
    public record PaginaImportada(UUID arquivoId,
                                  @JsonInclude(JsonInclude.Include.NON_NULL) GrupoImportavel lido) {
        @Override
        public String toString() {
            return "PaginaImportada[arquivoId=" + arquivoId + "]";
        }
    }

    /** Outro grupo da sessão que pode ser o mesmo aluno (o nome é o detectado, já visível na sessão). */
    public record ParceiroDeGrupo(String grupoId, String nome) {
        @Override
        public String toString() {
            return "ParceiroDeGrupo[grupoId=" + grupoId + "]";
        }
    }

    /**
     * Aluno que já existe e pode ser o mesmo da planilha ou do texto. O treinador escolhe: o servidor nunca vincula
     * sozinho por nome (só por e-mail, quando um único aluno ativo o tem).
     */
    public record CandidatoAluno(UUID alunoId, String nome, String motivo) {
        @Override
        public String toString() {
            return "CandidatoAluno[alunoId=" + alunoId + "]";
        }
    }

    /**
     * {@code situacao} = a palavra da situação lida do documento ("Pausado"), nula se não diz; {@code ativo} = a decidida
     * (pela regra de sim/não ou pela resposta do treinador), <b>nula = falta definir</b>: o aluno novo não entra.
     */
    public record CadastroImportavel(String nome, String email, String telefone, String objetivo,
                                    String observacoes, Boolean ativo, String situacao) {
        public CadastroImportavel(String nome, String email, String telefone, String objetivo, String observacoes,
                                  Boolean ativo) {
            this(nome, email, telefone, objetivo, observacoes, ativo, null);
        }

        public CadastroImportavel comAtivo(Boolean novo) {
            return new CadastroImportavel(nome, email, telefone, objetivo, observacoes, novo, situacao);
        }

        @Override
        public String toString() {
            return "CadastroImportavel";
        }
    }

    public record PesoImportavel(LocalDate data, BigDecimal kg, String observacao) {
        @Override
        public String toString() {
            return "PesoImportavel";
        }
    }

    public record DuvidaImportacao(String id, String tipo, String termoOriginal, String trechoOriginal,
                                   String arquivoOrigem, int ocorrencias, List<SugestaoDuvida> sugestoes,
                                   boolean resolvida, String respostaEscolhida,
                                   @JsonInclude(JsonInclude.Include.NON_EMPTY) List<String> ocorrenciaIds) {
        public DuvidaImportacao {
            ocorrenciaIds = ocorrenciaIds == null ? List.of() : ocorrenciaIds;
            if (!ocorrenciaIds.isEmpty()) {
                ocorrencias = ocorrenciaIds.size();
            }
        }

        public DuvidaImportacao(String id, String tipo, String termoOriginal, String trechoOriginal,
                                String arquivoOrigem, int ocorrencias, List<SugestaoDuvida> sugestoes,
                                boolean resolvida, String respostaEscolhida) {
            this(id, tipo, termoOriginal, trechoOriginal, arquivoOrigem, ocorrencias, sugestoes, resolvida,
                    respostaEscolhida, List.of());
        }

        @Override
        public String toString() {
            return "DuvidaImportacao[id=" + id + ", tipo=" + tipo + ", resolvida=" + resolvida + "]";
        }
    }

    public record SugestaoDuvida(String termo, UUID referenciaId, String origem, Double nota) {
    }

    /**
     * {@code situacao}: {@code CONCLUIDA}, {@code CONCLUIDA_COM_ERROS} (algum grupo ficou com {@code erroCodigo} e pode
     * ser tentado de novo) ou {@code FALHOU}. Peso sem data legível ou repetido na data não é gravado e entra em
     * {@code pesosIgnorados}.
     */
    public record ConfirmacaoResultado(UUID id, String situacao, int gruposImportados, int alunosCriados,
                                       int alunosVinculados, int treinosCriados, int dietasCriadas,
                                       int modelosCriados, int gruposComErro, int pesosGravados,
                                       int pesosIgnorados, int avaliacoesGravadas, int avaliacoesIgnoradas,
                                       int anamnesesCriadas, int respostasIgnoradas, List<AlunoGravado> alunos) {
        public ConfirmacaoResultado {
            alunos = alunos == null ? List.of() : List.copyOf(alunos);
        }

        public ConfirmacaoResultado comAlunos(List<AlunoGravado> novos) {
            return new ConfirmacaoResultado(id, situacao, gruposImportados, alunosCriados, alunosVinculados,
                    treinosCriados, dietasCriadas, modelosCriados, gruposComErro, pesosGravados, pesosIgnorados,
                    avaliacoesGravadas, avaliacoesIgnoradas, anamnesesCriadas, respostasIgnoradas, novos);
        }
    }

    /**
     * Aluno criado ({@code criado}) ou vinculado na confirmação, com a pasta e os rascunhos criados (nulos se não houve).
     * Só sai com {@code ALUNO_LER}; o {@code nome} nunca é guardado na sessão (só os ids, para a repetição idempotente).
     */
    public record AlunoGravado(UUID alunoId, String nome, boolean criado, UUID pastaId, UUID treinoId, UUID dietaId) {
        public AlunoGravado comNome(String novoNome) {
            return new AlunoGravado(alunoId, novoNome, criado, pastaId, treinoId, dietaId);
        }

        @Override
        public String toString() {
            return "AlunoGravado[alunoId=" + alunoId + ", criado=" + criado + "]";
        }
    }

    public record ApelidoDto(UUID id, String tipo, String termoOriginal, String valorMapeado,
                             UUID referenciaId, Instant criadoEm) {
    }

    /** `tipo`: um de {@link ChaveDoTermo}; `valorMapeado` é o nome na biblioteca (ou o nome padrão); `referenciaId`, o item. */
    public record CriarApelidoRequisicao(String tipo, String termoOriginal, String valorMapeado, UUID referenciaId) {
        @Override
        public String toString() {
            return "CriarApelidoRequisicao[tipo=" + tipo + "]";
        }
    }
}
