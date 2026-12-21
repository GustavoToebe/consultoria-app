package br.com.treinos.api.agua;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Água do dia. A resposta do lote reaproveita {@code ExecucaoDtos.LoteResponse} (mesma fila do app). O que o aluno bebeu e o
 * nome que deu ao recipiente são dado dele: o {@code toString} dos registros nunca mostra o conteúdo (nada disso vai a log).
 */
public final class AguaDoDiaDtos {

    private AguaDoDiaDtos() {
    }

    /** Uma marcação do dia: id do aparelho, o instante e os mililitros. */
    public record ItemDeAgua(String id, Instant hora, Integer ml) {
        @Override
        public String toString() {
            return "ItemDeAgua[***]";
        }
    }

    /**
     * A água de um dia como está no aparelho. Sem Bean Validation por campo de propósito: registro ruim vira
     * {@code RECUSADO} com motivo, sem derrubar o lote inteiro. {@code registros} nulo = aparelho que só envia o total
     * (os registros já guardados ficam como estão); com registros, o total do dia é a soma deles ({@code aguaMl} pode
     * vir omitido, mas, vindo, tem de bater).
     */
    public record RegistroAgua(UUID id, LocalDate data, Integer aguaMl, List<ItemDeAgua> registros, Instant alteradoNoAparelhoEm) {
        @Override
        public String toString() {
            return "RegistroAgua[***]";
        }
    }

    public record LoteAguaRequest(@NotNull @Size(max = 300) List<@NotNull RegistroAgua> registros) {
        @Override
        public String toString() {
            return "LoteAguaRequest[***]";
        }
    }

    /** O que o aluno e a equipe leem: o dia, o total em mililitros e as marcações (vazia para dia só com total), sem id do dia. */
    public record AguaRegistrada(LocalDate data, int aguaMl, List<ItemDeAgua> registros) {
        @Override
        public String toString() {
            return "AguaRegistrada[***]";
        }
    }

    /** Um recipiente do aluno (ex.: "Copo", 250 ml). */
    public record Recipiente(String id, String nome, Integer ml) {
        @Override
        public String toString() {
            return "Recipiente[***]";
        }
    }

    /** Preferência gravada pelo aparelho: a lista inteira (até 3, na ordem da tela) e a meta própria (nula = sem meta do aluno). */
    public record PreferenciaRequest(@NotNull List<Recipiente> recipientes, Integer metaMl, @NotNull Instant alteradoNoAparelhoEm) {
        @Override
        public String toString() {
            return "PreferenciaRequest[***]";
        }
    }

    /**
     * O que o aluno lê da preferência; sem linha gravada vêm os dois recipientes de fábrica e meta nula. {@code metaDoTreinadorMl} é
     * só leitura (a meta que o treinador definiu no cadastro, nula = nenhuma): nunca entra no {@link PreferenciaRequest}.
     */
    public record PreferenciaResposta(List<Recipiente> recipientes, Integer metaMl, Integer metaDoTreinadorMl) {
        @Override
        public String toString() {
            return "PreferenciaResposta[***]";
        }
    }

    /** Corpo do {@code PUT /alunos/{alunoId}/agua/meta}: a meta em mililitros (100 a 20.000). */
    public record MetaDoTreinadorRequest(Integer metaMl) {
        @Override
        public String toString() {
            return "MetaDoTreinadorRequest[***]";
        }
    }

    /** A meta do treinador para o aluno; sem meta, os dois campos vêm nulos. */
    public record MetaDoTreinador(Integer metaMl, Instant atualizadaEm) {
        static final MetaDoTreinador SEM_META = new MetaDoTreinador(null, null);

        static MetaDoTreinador de(MetaDeAguaDoAluno m) {
            return new MetaDoTreinador(m.getMetaMl(), m.getAtualizadaEm());
        }

        @Override
        public String toString() {
            return "MetaDoTreinador[***]";
        }
    }
}
