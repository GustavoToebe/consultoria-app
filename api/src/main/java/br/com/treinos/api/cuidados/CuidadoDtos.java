package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Alergeno;
import br.com.treinos.api.cuidados.CuidadoSaude.Lado;
import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Origem;
import br.com.treinos.api.cuidados.CuidadoSaude.Regiao;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;
import br.com.treinos.api.biblioteca.GrupoDoAlimento;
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
                                  Instant informadoEm, Instant confirmadoEm, int revisao, long versao, boolean anotacaoARevisar) {

        static CuidadoResponse de(CuidadoSaude c, String informadoPor) {
            DadosDoCuidado d = c.getDados();
            return new CuidadoResponse(c.getId(), d.tipo(), d.codigo(), d.alimentoId(), d.catalogoAlimentoId(), d.grupoDoAlimento(),
                    d.nomeDoAlimento(), d.oQue(), d.regiao(), d.regiaoTexto(), d.lado(), d.gravidadeInformada(), d.intensidade(), d.inicio(), d.fim(),
                    d.situacao(), d.emRecuperacao(), d.nivel(), d.orientacao(), d.anotacaoInterna(), c.getOrigem(), informadoPor,
                    c.getInformadoEm(), c.getConfirmadoEm(), c.getRevisao(), c.getVersao(), c.isAnotacaoARevisar());
        }

        @Override
        public String toString() {
            return "CuidadoResponse[***]";
        }
    }

    public record EventoExportado(CuidadoEvento.Tipo tipo, Instant criadoEm) { }

    /** Sem a anotação interna: o arquivo da exportação é o que se entrega ao aluno; ela sai à parte, só para a equipe (decisão 7). */
    public record CuidadoExportado(UUID id, Tipo tipo, Alergeno codigo, String grupoDoAlimento, String nomeDoAlimento, String oQue, Regiao regiao,
                                   String regiaoTexto, Lado lado, String gravidadeInformada, Integer intensidade, LocalDate inicio,
                                   LocalDate fim, Situacao situacao, boolean emRecuperacao, Nivel nivel, String orientacao,
                                   Origem origem, Instant informadoEm, Instant confirmadoEm, List<EventoExportado> eventos) {

        @Override
        public String toString() {
            return "CuidadoExportado[***]";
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
