package br.com.treinos.api.academia;

import jakarta.validation.constraints.NotNull;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Espelhados no app em {@code dominio/academiaSincronizada.ts}. Pesos em kg. */
public final class AcademiaDtos {

    private AcademiaDtos() {
    }

    public enum TipoDeEquipamento { BARRA, PLACAS_POR_LADO, PILHA, PILHA_COM_AUXILIARES, HALTER }

    /** Os pesos soltos que vão em cima da pilha das máquinas. */
    public record PesosSoltos(List<Double> auxiliaresKg) {
    }

    public record AcademiaInformada(List<Double> anilhasKg, PesosSoltos pilha, List<Double> halteresKg) {
    }

    /** O que se grava e se compara. {@code academia} nula = o aluno não informou (ou tirou). */
    public record Cadastro(AcademiaInformada academia, Map<UUID, TipoDeEquipamento> equipamentos) {
    }

    /** {@code versao} 0 = nada na conta ainda. */
    public record Academia(int versao, AcademiaInformada academia, Map<UUID, TipoDeEquipamento> equipamentos) {
    }

    /** {@code versaoBase}: a versão do servidor sobre a qual o celular juntou a mudança. */
    public record Envio(int versaoBase, AcademiaInformada academia, @NotNull Map<UUID, TipoDeEquipamento> equipamentos) {
    }

    public enum Situacao { ACEITO, CONFLITO }

    /** {@code academia}: como está no servidor depois do pedido. */
    public record Resposta(Situacao situacao, Academia academia) {
    }
}
