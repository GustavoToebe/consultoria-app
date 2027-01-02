package br.com.treinos.api.ciclo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contratos do ciclo. Datas e observação nunca entram em log nem em mensagem de erro. */
public final class CicloDtos {

    private CicloDtos() { }

    public record RegistroCiclo(UUID id, LocalDate inicio, LocalDate fim, Instant criadoEm, Instant alteradoEm) { }

    public record DiaCiclo(UUID id, LocalDate data, String fluxo, String colica, List<String> sintomas,
                           String observacao, String energia, String sono, String humor, Instant criadoEm, Instant alteradoEm) { }

    public record TextosDasFases(
            @Size(max = 1000) String menstrual,
            @Size(max = 1000) String folicular,
            @Size(max = 1000) String ovulatoria,
            @Size(max = 1000) String lutea) { }

    public record MomentoDoCiclo(UUID id, TipoDeMomento tipo, LocalDate inicio) { }

    /**
     * O que a própria aluna lê. {@code momentos}: do mais novo ao mais antigo, o primeiro é o atual. {@code consentimentoVersao}: a
     * que ela aceitou; {@code revisaoPendente}: ligada com uma versão antiga do texto. {@code avisoDeRevisaoNoInicio}: o aviso de revisar
     * aparece uma vez no Início e sai por {@code POST /aluno/ciclo/convite/dispensar}, como o convite. {@code compartilhamentoEm}:
     * quando ela escolheu o nível; não existe na resposta da equipe.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CicloDaAluna(boolean disponivel, Boolean ativo, Integer consentimentoVersaoAtual,
                               Integer duracaoHabitual, Boolean mostrarFases,
                               List<RegistroCiclo> registros, List<DiaCiclo> dias, TextosDasFases textosDasFases,
                               List<MomentoDoCiclo> momentos, CompartilhamentoDoCiclo compartilhamento,
                               Integer consentimentoVersao, Boolean revisaoPendente, Boolean mostrarConvite,
                               Boolean avisoDeRevisaoNoInicio, Instant compartilhamentoEm) {

        public static CicloDaAluna indisponivel() {
            return new CicloDaAluna(false, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
        }
    }

    public enum SituacaoParaAEquipe { INDISPONIVEL, NAO_COMPARTILHA, COMPARTILHA }

    /**
     * O que a equipe lê, na ficha e na exportação: um tipo por nível, para o campo não liberado não existir no JSON (nem nulo).
     * Montado só em {@code CicloMenstrualService.paraAEquipe}.
     */
    public sealed interface CicloDoTreinador {
        SituacaoParaAEquipe situacao();
    }

    /** Sexo diferente de Feminino, ou nada compartilhado. "Nada" e "não usa" são o mesmo objeto. */
    public record CicloFechado(SituacaoParaAEquipe situacao) implements CicloDoTreinador { }

    /** "Só o momento e a fase": as datas saem só do período de ciclo natural em curso, e sem quando foram gravadas. */
    public record CicloComMomentoEFase(SituacaoParaAEquipe situacao, MomentoAtual momento, Integer duracaoHabitual, boolean mostrarFases,
                                       List<PeriodoDeMenstruacao> registros) implements CicloDoTreinador { }

    public record CicloCompleto(SituacaoParaAEquipe situacao, MomentoAtual momento, Integer duracaoHabitual, boolean mostrarFases,
                                List<RegistroCiclo> registros, List<DiaCiclo> dias,
                                List<MomentoDoCiclo> momentos) implements CicloDoTreinador { }

    /** Nulo no DTO = ela ainda não informou. */
    public record MomentoAtual(TipoDeMomento tipo, LocalDate inicio) { }

    public record PeriodoDeMenstruacao(LocalDate inicio, LocalDate fim) { }

    /** {@code compartilhamento} e {@code momento} são exigidos no serviço, depois do sexo e da versão do texto. */
    public record AtivarCiclo(@NotNull Integer consentimentoVersao, @Min(21) @Max(45) Integer duracaoHabitual,
                              String compartilhamento, @Valid MomentoRequest momento) { }

    public record CompartilhamentoRequest(String compartilhamento) { }

    /** No PUT vale o id da rota. */
    public record MomentoRequest(@NotNull UUID id, String tipo, LocalDate inicio) { }

    /**
     * {@code duracaoHabitual} (21 a 45): ausente mantém a gravada, {@code null} explícito a tira. {@code JsonNode} para separar os
     * dois (componente nulo = a chave não veio); conferido no serviço (400 {@code DADOS_INVALIDOS}).
     */
    public record ConfiguracaoCiclo(tools.jackson.databind.JsonNode duracaoHabitual, @NotNull Boolean mostrarFases) { }

    public record RegistroRequest(@NotNull UUID id, @NotNull LocalDate inicio, LocalDate fim) { }

    /** Substitui o dia inteiro: o que não vier sai. Energia, sono e humor só depois do aceite do texto atual. */
    public record DiaRequest(@NotNull LocalDate data, @NotNull UUID id, String fluxo, String colica, List<String> sintomas,
                             @Size(max = 300) String observacao, String energia, String sono, String humor) { }

    public record DiaApagarRequest(@NotNull LocalDate data) { }

    /** "Baixar meus registros": tudo o que está guardado da titular, inclusive desligado ou com outro sexo no cadastro. */
    public record CicloExportado(boolean ativo, CompartilhamentoDoCiclo compartilhamento, Instant compartilhamentoEm,
                                 Integer consentimentoVersao, Instant consentimentoEm, Instant ativadoEm, Integer duracaoHabitual, boolean mostrarFases, List<MomentoDoCiclo> momentos,
                                 List<RegistroCiclo> registros, List<DiaCiclo> dias) { }
}
