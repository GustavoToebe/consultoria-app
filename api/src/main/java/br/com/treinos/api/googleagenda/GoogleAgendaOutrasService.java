package br.com.treinos.api.googleagenda;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Conexao;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * As outras agendas do Google, só leitura e só para quem conectou (sempre o membro da sessão). Nada é gravado além do hash das
 * escolhidas: nome, cor e eventos vêm do Google na hora, com {@link CacheDasOutrasAgendas} por um minuto. Nada deles vai a log,
 * auditoria, erro ou ao assistente. Sem transação: toda chamada ao Google é fora dela.
 */
@Service
public class GoogleAgendaOutrasService {

    private static final Logger LOG = LoggerFactory.getLogger(GoogleAgendaOutrasService.class);

    static final int ESCOLHIDAS_MAXIMO = 20;
    static final int DIAS_MAXIMO = 62;

    /** {@code id} é opaco: o do Google (na principal, o e-mail) não vai nesta lista. {@code cor} em {@code #RRGGBB} ou nula. */
    public record AgendaDaPessoa(String id, String nome, String cor, boolean escolhida) {
        @Override
        public String toString() {
            return "AgendaDaPessoa[***]";
        }
    }

    /**
     * {@code inicio} e {@code fim}: instante ISO ou, no dia inteiro, data ISO com o fim exclusivo (como no Google).
     * {@code titulo} e {@code link} ("Abrir no Google") podem ser nulos. O link carrega o id do calendário (na principal, o
     * e-mail da conta) até o navegador da própria pessoa.
     */
    public record Evento(String titulo, String inicio, String fim, boolean diaInteiro, String agenda, String cor, String link) {
        @Override
        public String toString() {
            return "Evento[***]";
        }
    }

    /** {@code incompleto}: alguma agenda não respondeu ou tem eventos demais no período. */
    public record Eventos(List<Evento> eventos, boolean incompleto) { }

    private record Lista(List<GoogleCliente.Agenda> agendas) {
        @Override
        public String toString() {
            return "Lista[***]";
        }
    }

    private final GoogleAgendaRepositorio repositorio;
    private final GoogleAgendaService servico;
    private final GoogleCliente google;
    private final CacheDasOutrasAgendas cache;

    GoogleAgendaOutrasService(GoogleAgendaRepositorio repositorio, GoogleAgendaService servico, GoogleCliente google,
                              CacheDasOutrasAgendas cache) {
        this.repositorio = repositorio;
        this.servico = servico;
        this.google = google;
        this.cache = cache;
    }

    public List<AgendaDaPessoa> agendas(UUID consultoriaId, UUID usuarioId) {
        Conexao c = ligada(consultoriaId, usuarioId);
        Set<String> escolhidas = c.escolhidas();
        return lista(c).stream().map(a -> {
            String id = opaco(c, a);
            return new AgendaDaPessoa(id, a.nome(), a.cor(), escolhidas.contains(id));
        }).toList();
    }

    public List<AgendaDaPessoa> escolher(UUID consultoriaId, UUID usuarioId, List<String> ids) {
        Conexao c = ligada(consultoriaId, usuarioId);
        Set<String> minhas = lista(c).stream().map(a -> opaco(c, a)).collect(Collectors.toSet());
        if (!minhas.containsAll(ids)) {
            throw new BadRequestException("Agenda não encontrada. Recarregue a lista.", "GOOGLE_AGENDA_OUTRAS_DESCONHECIDA");
        }
        repositorio.escolherOutras(consultoriaId, c.id(), String.join(",", ids.stream().distinct().toList()));
        cache.esquecer(c.id());
        return agendas(consultoriaId, usuarioId);
    }

    /** Os eventos das agendas escolhidas nos dias [{@code de}, {@code ate}] de Brasília. */
    public Eventos eventos(UUID consultoriaId, UUID usuarioId, LocalDate de, LocalDate ate) {
        Conexao c = ligada(consultoriaId, usuarioId);
        if (ate.isBefore(de) || ChronoUnit.DAYS.between(de, ate) >= DIAS_MAXIMO) {
            throw new BadRequestException("Escolha um período de até " + DIAS_MAXIMO + " dias.", "PERIODO_INVALIDO");
        }
        Set<String> escolhidas = c.escolhidas();
        if (escolhidas.isEmpty()) {
            return new Eventos(List.of(), false);
        }
        String pedido = chave(c, "eventos " + c.outrasAgendas() + " " + de + " " + ate);
        Eventos guardado = cache.ler(c.id(), pedido, Eventos.class);
        if (guardado != null) {
            return guardado;
        }
        List<GoogleCliente.Agenda> agendas = lista(c).stream().filter(a -> escolhidas.contains(opaco(c, a))).toList();
        String acesso = acesso(c);
        Instant inicio = de.atStartOfDay(Fuso.BRASILIA).toInstant();
        Instant fim = ate.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        List<Evento> eventos = new ArrayList<>();
        boolean incompleto = false;
        for (GoogleCliente.Agenda agenda : agendas) {
            try {
                GoogleCliente.Janela janela = google.eventosDaAgenda(acesso, agenda.id(), inicio, fim);
                incompleto |= janela.incompleto();
                janela.eventos().forEach(e -> eventos.add(new Evento(e.titulo(), e.inicio().toString(), e.fim().toString(),
                        e.inicio() instanceof LocalDate, agenda.nome(), agenda.cor(), e.link())));
            } catch (GoogleCliente.Falha e) {
                LOG.warn("Google Agenda não leu outra agenda ({}).", e.getMessage());
                incompleto = true;
                // Google fora: não gasta o tempo máximo em cada agenda restante.
                if (e instanceof GoogleCliente.Indisponivel) {
                    break;
                }
            }
        }
        Eventos resposta = new Eventos(List.copyOf(eventos), incompleto);
        if (incompleto) {
            exigirAindaLigada(c);
        } else {
            guardar(c, pedido, resposta);
        }
        return resposta;
    }

    /** Lê do banco antes de olhar o cache: desligou ou desconectou, nada é entregue. */
    private Conexao ligada(UUID consultoriaId, UUID usuarioId) {
        servico.exigirOutras(consultoriaId);
        Conexao c = servico.exigirConectada(consultoriaId, usuarioId);
        if (c.outrasToken() == null) {
            throw desligada();
        }
        return c;
    }

    /**
     * Guarda e só então confere: quem desliga grava no banco e depois limpa a memória, então um dos dois lados apaga o que uma
     * leitura em andamento trouxe.
     */
    private void guardar(Conexao c, String pedido, Object valor) {
        cache.guardar(c.id(), pedido, valor);
        exigirAindaLigada(c);
    }

    /** Depois da busca: se desligou no meio, nada fica em memória nem é devolvido. */
    private void exigirAindaLigada(Conexao c) {
        if (repositorio.porId(c.consultoriaId(), c.id()).filter(Conexao::conectada)
                .filter(a -> Objects.equals(a.outrasToken(), c.outrasToken())).isEmpty()) {
            cache.esquecer(c.id());
            throw desligada();
        }
    }

    private List<GoogleCliente.Agenda> lista(Conexao c) {
        String pedido = chave(c, "lista");
        Lista guardada = cache.ler(c.id(), pedido, Lista.class);
        if (guardada != null) {
            return guardada.agendas();
        }
        List<GoogleCliente.Agenda> agendas;
        try {
            // A "Overtraining" já está na Agenda pela ida e volta.
            agendas = google.agendasProprias(acesso(c)).stream().filter(a -> !a.id().equals(c.agendaId())).toList();
        } catch (GoogleCliente.Falha e) {
            LOG.warn("Google Agenda não listou as agendas ({}).", e.getMessage());
            throw semResposta();
        }
        guardar(c, pedido, new Lista(agendas));
        return agendas;
    }

    private String acesso(Conexao c) {
        try {
            return google.renovar(servico.decifrarDasOutras(c));
        } catch (GoogleCliente.Revogado e) {
            if (!repositorio.apagarOutrasRecusadas(c.consultoriaId(), c.id(), c.outrasToken())) {
                throw semResposta();
            }
            cache.esquecer(c.id());
            throw new GoogleAgendaException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "O acesso foi retirado no Google. Ligue a opção de novo.", "GOOGLE_AGENDA_OUTRAS_REVOGADO");
        } catch (GoogleCliente.Falha e) {
            LOG.warn("Google Agenda não leu as outras agendas ({}).", e.getMessage());
            throw semResposta();
        }
    }

    /** Ligar de novo troca o token e com ele a chave: o que era da autorização anterior não volta. */
    private static String chave(Conexao c, String pedido) {
        return c.outrasToken() + " " + pedido;
    }

    private static String opaco(Conexao c, GoogleCliente.Agenda a) {
        return OpaqueTokenGenerator.hash(c.id() + ":" + a.id());
    }

    private static GoogleAgendaException desligada() {
        return new GoogleAgendaException(HttpStatus.CONFLICT, "A opção de mostrar as outras agendas está desligada.",
                "GOOGLE_AGENDA_OUTRAS_DESLIGADAS");
    }

    private static GoogleAgendaException semResposta() {
        return new GoogleAgendaException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Não conseguimos ler suas agendas no Google agora. Tente de novo em alguns minutos.",
                "GOOGLE_AGENDA_OUTRAS_SEM_RESPOSTA");
    }
}
