package br.com.treinos.api.googleagenda;

import java.time.temporal.Temporal;
import java.util.List;

/**
 * O que a API usa do Google (OAuth 2 e Calendar v3, escopo {@code calendar.app.created}). SEMPRE fora de transação. Nenhum
 * token, código ou resposta do Google vai a exceção ou log: a falha carrega só um motivo curto.
 */
interface GoogleCliente {

    String ESCOPO = "https://www.googleapis.com/auth/calendar.app.created";

    /** O que o código de autorização deu; {@code tokenDeRenovacao} pode vir vazio. */
    record Concessao(String tokenDeRenovacao, String tokenDeAcesso, String escopos) {
        @Override
        public String toString() {
            return "Concessao[***]";
        }
    }

    /**
     * Um evento como vai ao Google: título só com o tipo, sem nome nem observação. {@code inicio} e {@code fim} são os dois
     * {@code Instant} ou, no dia inteiro, os dois {@code LocalDate} (o fim é o dia seguinte); {@code recorrencia} são as
     * linhas RRULE e EXDATE (vazia = evento avulso).
     */
    record Evento(String id, String titulo, String local, String descricao, Temporal inicio, Temporal fim,
                  List<String> recorrencia) {
        @Override
        public String toString() {
            return "Evento[" + id + "]";
        }
    }

    /** A chamada falhou; pode passar tentando de novo. */
    class Falha extends RuntimeException {
        private static final long serialVersionUID = 1L;

        Falha(String motivo) {
            super(motivo, null, false, false);
        }
    }

    /** Sem resposta, erro do servidor do Google ou limite de chamadas: insistir agora só segura o job. */
    class Indisponivel extends Falha {
        private static final long serialVersionUID = 1L;

        Indisponivel(String motivo) {
            super(motivo);
        }
    }

    /** O Google não aceita mais o token de renovação (a pessoa tirou o acesso): só conectando de novo. */
    class Revogado extends Falha {
        private static final long serialVersionUID = 1L;

        Revogado() {
            super("REVOGADO");
        }
    }

    /** A agenda "Overtraining" não existe mais (a pessoa apagou no Google). */
    class AgendaNaoEncontrada extends Falha {
        private static final long serialVersionUID = 1L;

        AgendaNaoEncontrada() {
            super("AGENDA_APAGADA");
        }
    }

    Concessao trocarCodigo(String codigo, String enderecoDeRetorno);

    /** Token de acesso novo a partir do de renovação; {@link Revogado} se o Google o recusa. */
    String renovar(String tokenDeRenovacao);

    /** Cria a agenda separada e devolve o id. */
    String criarAgenda(String tokenDeAcesso, String nome);

    /** {@code false} quando o Google responde que a agenda não existe (404). */
    boolean agendaExiste(String tokenDeAcesso, String agendaId);

    /** Cria ou substitui o evento (o id é nosso, então repetir não duplica); {@link AgendaNaoEncontrada}. */
    void gravarEvento(String tokenDeAcesso, String agendaId, Evento evento);

    /** Apagar o que não existe é sucesso. */
    void apagarEvento(String tokenDeAcesso, String agendaId, String eventoId);

    void apagarAgenda(String tokenDeAcesso, String agendaId);

    void revogar(String token);
}
