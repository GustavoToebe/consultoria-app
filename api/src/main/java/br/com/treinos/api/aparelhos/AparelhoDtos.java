package br.com.treinos.api.aparelhos;

import br.com.treinos.api.execucao.dto.ExecucaoDtos.AjusteDoAparelho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.MontagemDoAparelho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.PerfilDeResistencia;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Espelhados no app em {@code api/tipos.ts} e {@code dominio/aparelhoSincronizado.ts}. */
public final class AparelhoDtos {

    private AparelhoDtos() {
    }

    /** Uma placa da pilha: o peso em kg e o número escrito nela, na unidade da máquina. */
    public record PlacaDaPilha(Double kg, Double escrito) {
    }

    /** As placas da máquina de pino, de cima para baixo. {@code unidade}: a escrita nelas ({@code kg} ou {@code lb}). */
    public record PesosDaMaquina(String unidade, List<PlacaDaPilha> placas) {
    }

    /**
     * O que se sincroniza e se compara: apelido, últimos ajustes, posições do seletor, arquivamento e os pesos da pilha
     * (nulos = a máquina não tem pesos informados). {@code semDivisao}: o aluno disse que ela não divide o peso entre pontos.
     */
    public record CadastroDoAparelho(String apelido, List<AjusteDoAparelho> ajustes, List<PerfilDeResistencia> perfis, boolean arquivado,
                                     PesosDaMaquina pesos, @JsonInclude(JsonInclude.Include.NON_NULL) Boolean semDivisao) {
    }

    /** A montagem da série mais recente (pela data do treino, depois pelo horário do celular) de um exercício neste aparelho. */
    public record UltimaMontagem(MontagemDoAparelho montagem, LocalDate data, Instant em) {
    }

    /** {@code ultimas}: por exercício da biblioteca; vêm só no {@code GET} (na resposta do envio, vazias). */
    public record Aparelho(String id, int versao, String apelido, List<AjusteDoAparelho> ajustes, List<PerfilDeResistencia> perfis,
                           boolean arquivado, PesosDaMaquina pesos,
                           @JsonInclude(JsonInclude.Include.NON_NULL) Boolean semDivisao, Map<UUID, UltimaMontagem> ultimas) {
    }

    /**
     * {@code versaoBase}: a versão do servidor sobre a qual o celular editou (0 = criado no celular). {@code pesos} e
     * {@code semDivisao} ausentes mantêm os gravados: o app anterior não os conhece.
     */
    public record EdicaoDoAparelho(String id, int versaoBase, String apelido, List<AjusteDoAparelho> ajustes,
                                   List<PerfilDeResistencia> perfis, boolean arquivado, PesosDaMaquina pesos,
                                   Boolean semDivisao) {
    }

    public record EdicoesDeAparelhos(@NotNull @Size(max = 100) List<@NotNull EdicaoDoAparelho> aparelhos) {
    }

    public enum Situacao { ACEITO, CONFLITO, RECUSADO }

    /** {@code aparelho}: como está no servidor depois do pedido (nulo se recusado). */
    public record ResultadoDoAparelho(String id, Situacao situacao, String motivo, Aparelho aparelho) {
    }

    public record RespostaDasEdicoes(List<ResultadoDoAparelho> resultados) {
    }
}
