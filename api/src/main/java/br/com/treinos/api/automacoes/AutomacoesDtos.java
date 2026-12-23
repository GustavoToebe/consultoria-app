package br.com.treinos.api.automacoes;

import br.com.treinos.api.automacoes.EntregaDeAutomacao.Situacao;
import br.com.treinos.api.automacoes.RegraDeAutomacao.Modo;
import br.com.treinos.api.automacoes.RegraDeAutomacao.Publico;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Os {@code toString} deixam os textos de fora: podem levar nome e dado de saúde. */
public final class AutomacoesDtos {

    private AutomacoesDtos() {
    }

    public record RegraRequest(@NotBlank @Size(max = 80) String nome, @NotNull Evento evento, Integer dias, Integer diaDaSemana,
                               @NotNull Integer hora, @NotNull Modo modo, @NotNull Publico publico, UUID tagId,
                               @Size(max = 500) List<UUID> alunos, @NotNull String texto, Long versao) {
    }

    public record RegraResponse(UUID id, String nome, Evento evento, Integer dias, Integer diaDaSemana, int hora, Modo modo,
                                Publico publico, UUID tagId, List<UUID> alunos, String texto, boolean ativa, long versao) {
        static RegraResponse de(RegraDeAutomacao r) {
            return new RegraResponse(r.getId(), r.getNome(), r.getEvento(), r.getDias(), r.getDiaDaSemana(), r.getHora(), r.getModo(),
                    r.getPublico(), r.getTagId(), r.getAlunos(), r.getTexto(), r.isAtiva(), r.getVersao());
        }
    }

    public record Resposta(UUID id, boolean doAluno, String texto, Instant criadaEm) {
        @Override
        public String toString() {
            return "Resposta[id=" + id + "]";
        }
    }

    /** Uma linha da equipe: para revisar ou do histórico. {@code telefone} serve ao contato manual (a mesma permissão da ficha). */
    public record Entrega(UUID id, UUID alunoId, String aluno, String telefone, String regra, Evento evento, Situacao situacao,
                          String texto, Instant criadaEm, Instant enviadaEm, boolean aguardaEquipe, List<Resposta> respostas) {
        @Override
        public String toString() {
            return "Entrega[id=" + id + "]";
        }
    }

    public record Pagina(List<Entrega> itens, long total) {
    }

    /** O que o aluno vê: só o que foi enviado a ele, sem o nome da regra. */
    public record Mensagem(UUID id, String texto, Instant enviadaEm, boolean lida, List<Resposta> respostas) {
        @Override
        public String toString() {
            return "Mensagem[id=" + id + "]";
        }
    }

    public record EnviarRequest(@NotBlank @Size(max = 1000) String texto) {
        @Override
        public String toString() {
            return "EnviarRequest[]";
        }
    }

    /** {@code manual}: o treinador já falou por fora (WhatsApp, pessoalmente); senão o aviso é descartado. */
    public record ResolverRequest(boolean manual) {
    }

    /** O {@code id} nasce no app: reenviar não duplica. */
    public record ResponderRequest(@NotNull UUID id, @NotBlank @Size(max = 1000) String texto) {
        @Override
        public String toString() {
            return "ResponderRequest[id=" + id + "]";
        }
    }

    /** Exportação do aluno (LGPD). */
    public record MensagemExportada(String texto, Situacao situacao, Instant criadaEm, Instant enviadaEm, List<Resposta> respostas) {
        @Override
        public String toString() {
            return "MensagemExportada[]";
        }
    }
}
