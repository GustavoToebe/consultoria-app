package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Alergeno;
import br.com.treinos.api.cuidados.CuidadoSaude.Lado;
import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Origem;
import br.com.treinos.api.cuidados.CuidadoSaude.Regiao;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;
import br.com.treinos.api.biblioteca.GrupoDoAlimento;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contratos HTTP dos cuidados de saúde. Os de entrada e saída nunca mostram o conteúdo no {@code toString}. */
public final class CuidadoDtos {

    private CuidadoDtos() { }

    /**
     * Cadastro e edição. {@code situacao} vazia = CONFIRMADO; a equipe só usa CONFIRMADO e RESOLVIDO. Campo que não é do tipo
     * (região em alergia, alérgeno em lesão) é ignorado. {@code versao} só na edição e {@code pedidoId} só no cadastro.
     * {@code nomeDoAlimento} só vale sem item escolhido (lista, biblioteca ou grupo); com item, o nome é o dele.
     */
    public record CuidadoRequest(
            @NotNull Tipo tipo,
            Alergeno codigo,
            UUID alimentoId,
            UUID catalogoAlimentoId,
            @Size(max = GrupoDoAlimento.MAXIMO) String grupoDoAlimento,
            @Size(max = 160) String nomeDoAlimento,
            @Size(max = 500) String oQue,
            Regiao regiao,
            @Size(max = 80) String regiaoTexto,
            Lado lado,
            @Size(max = 80) String gravidadeInformada,
            @Min(0) @Max(10) Integer intensidade,
            LocalDate inicio,
            LocalDate fim,
            Situacao situacao,
            Boolean emRecuperacao,
            Nivel nivel,
            @Size(max = 1000) String orientacao,
            @Size(max = 1000) String anotacaoInterna,
            Long versao,
            UUID pedidoId) {

        @Override
        public String toString() {
            return "CuidadoRequest[***]";
        }
    }

    /** {@code fim} é o que a pessoa deixou no campo: vazio deixa o cuidado sem fim. */
    public record ResolverRequest(LocalDate fim, @NotNull Long versao) { }

    public record CuidadoResponse(UUID id, Tipo tipo, Alergeno codigo, UUID alimentoId, UUID catalogoAlimentoId, String grupoDoAlimento,
                                  String nomeDoAlimento, String oQue, Regiao regiao, String regiaoTexto, Lado lado, String gravidadeInformada,
                                  Integer intensidade, LocalDate inicio, LocalDate fim, Situacao situacao, boolean emRecuperacao,
                                  Nivel nivel, String orientacao, String anotacaoInterna, Origem origem, String informadoPor,
                                  Instant informadoEm, Instant confirmadoEm, int revisao, long versao, boolean anotacaoARevisar,
                                  List<Relato> relatos, String correcaoPedida) {

        static CuidadoResponse de(CuidadoSaude c, String informadoPor) {
            return de(c, informadoPor, List.of(), null);
        }

        static CuidadoResponse de(CuidadoSaude c, String informadoPor, List<Relato> relatos, String correcaoPedida) {
            DadosDoCuidado d = c.getDados();
            return new CuidadoResponse(c.getId(), d.tipo(), d.codigo(), d.alimentoId(), d.catalogoAlimentoId(), d.grupoDoAlimento(),
                    d.nomeDoAlimento(), d.oQue(), d.regiao(), d.regiaoTexto(), d.lado(), d.gravidadeInformada(), d.intensidade(), d.inicio(), d.fim(),
                    d.situacao(), d.emRecuperacao(), d.nivel(), d.orientacao(), d.anotacaoInterna(), c.getOrigem(), informadoPor,
                    c.getInformadoEm(), c.getConfirmadoEm(), c.getRevisao(), c.getVersao(), c.isAnotacaoARevisar(), relatos, correcaoPedida);
        }

        @Override
        public String toString() {
            return "CuidadoResponse[***]";
        }
    }

    /** {@code texto} só o que o aluno escreveu (pedido de correção): o motivo do descarte é interno. */
    public record EventoExportado(CuidadoEvento.Tipo tipo, Instant criadoEm, LocalDate em, Integer intensidade, String texto) {

        @Override
        public String toString() {
            return "EventoExportado[***]";
        }
    }

    /** Um "Senti dor" do aluno; {@code exercicio} é nulo se ele não veio ou saiu da biblioteca. */
    public record Relato(LocalDate em, Integer intensidade, String exercicio) { }

    /** Confirmar ou descartar; o {@code motivo} é interno e só vale no descarte. */
    public record RevisaoRequest(@NotNull Long versao, @Size(max = 500) String motivo) {

        @Override
        public String toString() {
            return "RevisaoRequest[***]";
        }
    }

    /** O que o aluno informa. Sem nível, orientação nem anotação: isso é da equipe. */
    public record CuidadoDoAlunoRequest(
            @NotNull Tipo tipo, Alergeno codigo, @Size(max = 160) String nomeDoAlimento, @Size(max = 500) String oQue, Regiao regiao,
            @Size(max = 80) String regiaoTexto, Lado lado, @Size(max = 80) String gravidadeInformada, LocalDate inicio, Long versao,
            UUID pedidoId) {

        @Override
        public String toString() {
            return "CuidadoDoAlunoRequest[***]";
        }
    }

    /** A resposta do aluno tem DTO próprio: nunca a anotação interna, o nível nem o motivo do descarte. */
    public record CuidadoDoAluno(UUID id, Tipo tipo, Alergeno codigo, String nomeDoAlimento, String oQue, Regiao regiao,
                                 String regiaoTexto, Lado lado, String gravidadeInformada, Integer intensidade, LocalDate inicio,
                                 Situacao situacao, String orientacao, Origem origem, String informadoPor, Instant informadoEm,
                                 long versao, boolean correcaoPedida, String grupoDoAlimento) {

        @Override
        public String toString() {
            return "CuidadoDoAluno[***]";
        }
    }

    public record CorrecaoRequest(@jakarta.validation.constraints.NotBlank @Size(max = 500) String texto) {

        @Override
        public String toString() {
            return "CorrecaoRequest[***]";
        }
    }

    /** "Senti dor": {@code data} é o dia do aparelho e {@code pedidoId} impede o reenvio de duplicar. */
    public record DorRequest(@NotNull UUID pedidoId, @NotNull Regiao regiao, @Size(max = 80) String regiaoTexto, Lado lado,
                             @NotNull @Min(0) @Max(10) Integer intensidade, @NotNull LocalDate data, UUID exercicioId) {

        @Override
        public String toString() {
            return "DorRequest[***]";
        }
    }

    /** Uma orientação da consultoria; {@code versao} nula só no primeiro salvamento. */
    public record OrientacaoRequest(
            @NotNull OrientacaoDeCuidado.Alvo alvoTipo, @NotNull @Size(max = 30) String alvoCodigo, @Size(max = 1000) String texto,
            Nivel nivelPadrao, @Size(max = 500) String evitar, @Size(max = 500) String preferir,
            @Size(max = 3) List<String> evitarMarcas, @Size(max = 20) List<@NotNull UUID> evitarExercicios,
            @Size(max = 20) List<@NotNull UUID> preferirExercicios, Long versao) { }

    public record OrientacaoResponse(OrientacaoDeCuidado.Alvo alvoTipo, String alvoCodigo, String texto, Nivel nivelPadrao,
                                     String evitar, String preferir, List<String> evitarMarcas, List<UUID> evitarExercicios,
                                     List<UUID> preferirExercicios, long versao) { }

    /** Um cuidado citado nos avisos do treino; {@code nivel} já é o que vale (o do aluno ou o padrão da consultoria). */
    public record CuidadoNoAviso(UUID id, String titulo, Nivel nivel, String informadoPor, Origem origem, Instant informadoEm,
                                 String orientacao, String orientacaoDaConsultoria, List<ItemPreferido> preferidos) {

        @Override
        public String toString() {
            return "CuidadoNoAviso[***]";
        }
    }

    /** Exercício que a orientação da consultoria prefere para este cuidado. */
    public record ItemPreferido(UUID exercicioId, String nome) { }

    /** {@code como}: PRINCIPAL, APOIO, MARCA ou ITEM; {@code detalhe} é a região, a marca ou a lista de evitar. */
    public record MotivoNoAviso(UUID cuidadoId, String como, String detalhe) {

        @Override
        public String toString() {
            return "MotivoNoAviso[***]";
        }
    }

    public record ExercicioComAviso(UUID exercicioId, boolean naoUsar, List<MotivoNoAviso> motivos) {

        @Override
        public String toString() {
            return "ExercicioComAviso[***]";
        }
    }

    /** Movimento da mobilidade, pelo nome em minúsculas e sem espaços nas pontas. */
    public record MovimentoComAviso(String nome, boolean naoUsar, List<MotivoNoAviso> motivos) {

        @Override
        public String toString() {
            return "MovimentoComAviso[***]";
        }
    }

    /** {@code restrito}: quem não vê dados sensíveis recebe só os ids e nomes. {@code semRegioes}: exercícios sem classificação. */
    public record AlertasDoTreino(boolean restrito, List<CuidadoNoAviso> cuidados, List<String> semAlerta,
                                  List<ExercicioComAviso> exercicios, List<UUID> semRegioes, List<MovimentoComAviso> movimentos) {

        @Override
        public String toString() {
            return "AlertasDoTreino[***]";
        }
    }

    public enum MotivoDeRevisao { FALTA_CONFIRMAR, SENTI_DOR, CORRECAO_PEDIDA, LIBERACAO_VENCIDA }

    /** Uma linha do bloco "Cuidados para revisar" do Início. */
    public record ParaRevisar(UUID alunoId, String alunoNome, MotivoDeRevisao motivo, String titulo, LocalDate em) {

        @Override
        public String toString() {
            return "ParaRevisar[***]";
        }
    }

    /** Sem a anotação interna: o arquivo da exportação é o que se entrega ao aluno; ela sai à parte, só para a equipe (decisão 7). */
    public record CuidadoExportado(UUID id, Tipo tipo, Alergeno codigo, String grupoDoAlimento, String nomeDoAlimento, String oQue, Regiao regiao,
                                   String regiaoTexto, Lado lado, String gravidadeInformada, Integer intensidade, LocalDate inicio,
                                   LocalDate fim, Situacao situacao, boolean emRecuperacao, Nivel nivel, String orientacao,
                                   Origem origem, Instant informadoEm, Instant confirmadoEm, List<EventoExportado> eventos,
                                   List<MantidoExportado> mantidos, List<ItemMantidoExportado> exerciciosMantidos) {

        @Override
        public String toString() {
            return "CuidadoExportado[***]";
        }
    }

    /** O treinador publicou a dieta mantendo este alimento, com o alerta deste cuidado. */
    public record MantidoExportado(UUID planoId, UUID alimentoId, String nomeDoAlimento, Instant criadoEm) { }

    /** O treinador publicou o treino ou a mobilidade mantendo este item, com o alerta deste cuidado. */
    public record ItemMantidoExportado(UUID planoId, String item, Instant criadoEm) { }

    /**
     * Um alimento que o aluno não pode. {@code contem} vem da classificação e só vale se o nome mostrado ainda for {@code nome}
     * (renomeado = não conferido); {@code sempre} é alergia ao próprio alimento ou grupo. Os dois vazios: há restrição, sem o
     * motivo nem o {@code nome} (quem não vê dados sensíveis). {@code naoUsar}: algum dos cuidados é "Não usar" (a cor do aviso).
     */
    public record AlimentoComAlergeno(UUID alimentoId, @JsonInclude(JsonInclude.Include.NON_NULL) String nome, List<String> contem,
                                      List<String> sempre, boolean naoUsar) {

        @Override
        public String toString() {
            return "AlimentoComAlergeno[***]";
        }
    }

    /** Cuidado com um grupo de alimentos: marca o item escrito à mão desse grupo, que não tem alimento para cruzar. */
    public record GrupoComCuidado(String grupo, boolean naoUsar) {

        @Override
        public String toString() {
            return "GrupoComCuidado[***]";
        }
    }

    /**
     * O que o app precisa para avisar na dieta, inclusive sem internet. {@code alergias}: o que vira "Não conferido" no
     * alimento que não contém. {@code semAlerta}: cuidados só escritos, que não geram alerta automático. Não existe "não
     * contém": o que não está aqui é não conferido.
     */
    public record AlergenosDaDieta(boolean restrito, List<String> alergias, List<String> semAlerta,
                                   List<AlimentoComAlergeno> alimentos, List<GrupoComCuidado> grupos) {

        static final AlergenosDaDieta NADA = new AlergenosDaDieta(false, List.of(), List.of(), List.of(), List.of());

        /** Sem ALUNO_SENSIVEL_LER: o alerta aparece, o motivo não sai do servidor (nem o nome do alimento, que o diria). */
        AlergenosDaDieta semMotivo() {
            return new AlergenosDaDieta(true, List.of(), List.of(), alimentos.stream()
                    .map(a -> new AlimentoComAlergeno(a.alimentoId(), null, List.of(), List.of(), false)).toList(), List.of());
        }

        @Override
        public String toString() {
            return "AlergenosDaDieta[***]";
        }
    }

    /** Uma linha do arquivo das anotações internas, que é só da equipe (decisão 7). */
    public record AnotacaoInterna(UUID cuidadoId, Tipo tipo, String titulo, Situacao situacao, String anotacaoInterna) {

        @Override
        public String toString() {
            return "AnotacaoInterna[***]";
        }
    }

    /** {@code arquivoTipo} (PDF ou JPEG) só quando há anexo, que se baixa pela rota do arquivo. */
    public record LiberacaoResponse(UUID id, LocalDate data, LocalDate validade, String arquivoTipo, String registradoPor,
                                    Instant criadoEm) { }

    /** {@code arquivoHabilitado} falso (sem o bucket): só dá para registrar com a data. */
    public record LiberacoesResponse(boolean arquivoHabilitado, List<LiberacaoResponse> liberacoes) { }
}
