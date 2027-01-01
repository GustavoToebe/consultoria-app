package br.com.treinos.api.googleagenda;

import java.time.Instant;
import java.time.temporal.Temporal;
import java.util.List;
import java.util.Optional;

/**
 * O que a API usa do Google (OAuth 2 e Calendar v3, escopo {@code calendar.app.created}). SEMPRE fora de transação. Nenhum
 * token, código ou resposta do Google vai a exceção ou log: a falha carrega só um motivo curto.
 */
interface GoogleCliente {

    String ESCOPO = "https://www.googleapis.com/auth/calendar.app.created";
    /** Só de "Mostrar minhas outras agendas", e só depois que a pessoa liga a opção. */
    String ESCOPO_LISTA = "https://www.googleapis.com/auth/calendar.calendarlist.readonly";
    String ESCOPO_EVENTOS_PROPRIOS = "https://www.googleapis.com/auth/calendar.events.owned.readonly";

    /**
     * Uma agenda que é da pessoa. O {@code id} da principal é o e-mail da conta: não vai ao banco nem à lista de agendas; o link
     * de cada evento o leva ao navegador da própria pessoa.
     */
    record Agenda(String id, String nome, String cor) {
        @Override
        public String toString() {
            return "Agenda[***]";
        }
    }

    /** Um evento de outra agenda: início e fim como em {@link Lido}; {@code titulo} e {@code link} podem ser nulos. */
    record DeOutraAgenda(String titulo, Temporal inicio, Temporal fim, String link) {
        @Override
        public String toString() {
            return "DeOutraAgenda[***]";
        }
    }

    /** {@code incompleto}: a agenda tem mais eventos no período do que o teto de páginas. */
    record Janela(List<DeOutraAgenda> eventos, boolean incompleto) { }

    /** O que o código de autorização deu; {@code tokenDeRenovacao} pode vir vazio. */
    record Concessao(String tokenDeRenovacao, String tokenDeAcesso, String escopos) {
        @Override
        public String toString() {
            return "Concessao[***]";
        }
    }

    /**
     * Um evento como vai ao Google: nunca nome de aluno nem observação (o título do compromisso é só o tipo). {@code inicio} e {@code fim} são os dois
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

    /**
     * Um evento da agenda "Overtraining" como o Google o tem. Só estes campos são pedidos: nunca descrição, convidado, anexo,
     * criador nem organizador. {@code cancelado}: os outros campos podem vir nulos. Numa ocorrência de série,
     * {@code serieId} é o evento pai e {@code original} o início que a regra previa.
     */
    record Lido(String id, boolean cancelado, Instant atualizado, String titulo, String local, Temporal inicio, Temporal fim,
                String fuso, List<String> recorrencia, String serieId, Temporal original) {
        @Override
        public String toString() {
            return "Lido[" + id + "]";
        }
    }

    /** Tudo o que mudou desde o {@code syncToken} (ou tudo, sem ele) e o token da próxima leitura. */
    record Leitura(List<Lido> eventos, String proximoSyncToken) { }

    /** O Google não aceita mais o {@code syncToken} (410): é preciso ler tudo de novo. */
    class SyncVencido extends Falha {
        private static final long serialVersionUID = 1L;

        SyncVencido() {
            super("SYNC_VENCIDO");
        }
    }

    /** O Google não deixa esta conta usar a agenda (conta de empresa ou escola restrita, ou sem Google Agenda). */
    class ContaRecusada extends Falha {
        private static final long serialVersionUID = 1L;

        ContaRecusada() {
            super("CONTA_RECUSADA");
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

    /**
     * Muda só título, local, horário e (fora de ocorrência) repetição de um evento que já existe lá, sem tocar no resto.
     */
    void alterarEvento(String tokenDeAcesso, String agendaId, Evento evento, boolean ocorrencia);

    /** Todas as páginas, com os cancelados. Falha no meio = exceção, nunca leitura pela metade. */
    Leitura listar(String tokenDeAcesso, String agendaId, String syncToken);

    /** As ocorrências (sem as canceladas) de uma série entre os dois instantes, no máximo {@code maximo}. */
    Optional<List<Lido>> instancias(String tokenDeAcesso, String agendaId, String eventoId, Instant de, Instant ate, int maximo);

    void revogar(String token);

    /** Só as agendas de que a pessoa é dona. */
    List<Agenda> agendasProprias(String tokenDeAcesso);

    /** Os eventos entre os dois instantes, com as séries já expandidas; só título, horário e link são pedidos. */
    Janela eventosDaAgenda(String tokenDeAcesso, String agendaId, Instant de, Instant ate);
}
