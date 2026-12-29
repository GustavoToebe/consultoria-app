package br.com.treinos.api.googleagenda;

import br.com.plataforma.comum.web.ApiException;
import br.com.treinos.api.agenda.EventoDeForaService;
import br.com.treinos.api.agenda.EventoDeForaService.Atual;
import br.com.treinos.api.agenda.EventoDeForaService.Quando;
import br.com.treinos.api.agenda.TipoDeRecorrencia;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Conexao;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Divergencia;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Vinculo;
import br.com.treinos.api.googleagenda.GoogleCliente.Lido;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionException;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * A volta: o que mudou na agenda "Overtraining" entra no app. Só essa agenda é lida. Evento pessoal criado, mudado ou apagado
 * lá vale aqui (se os dois lados mudaram, vale o mais recente); compromisso e retorno nunca mudam sozinhos, só viram uma
 * pendência; o que o app não representa é copiado só para leitura. Só o que o Google marca como cancelado é apagado, e o
 * token de leitura só avança depois de tudo aplicado. Nada de título ou local em log.
 */
@Component
class GoogleAgendaVolta {

    private static final Logger LOG = LoggerFactory.getLogger(GoogleAgendaVolta.class);

    /** Cópias só de leitura de um mesmo evento do Google. */
    private static final int COPIAS_MAXIMO = 100;
    private static final int DIAS_MAXIMO = 31;
    /** O id que o app usa ao criar no Google; o Google gera os dele em outro formato. */
    private static final Pattern ID_DO_APP = Pattern.compile("[0-9a-f]{32}");

    private final GoogleAgendaRepositorio repositorio;
    private final GoogleCliente google;
    private final EventoDeForaService fora;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    GoogleAgendaVolta(GoogleAgendaRepositorio repositorio, GoogleCliente google, EventoDeForaService fora,
                      Auditoria auditoria, PlatformTransactionManager transacoes) {
        this.repositorio = repositorio;
        this.google = google;
        this.fora = fora;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Lança o que o cliente do Google lançar; aí o token fica onde estava e a próxima leitura refaz. */
    void ler(Conexao c, String acesso) {
        GoogleCliente.Leitura leitura;
        try {
            leitura = google.listar(acesso, c.agendaId(), c.syncToken());
        } catch (GoogleCliente.SyncVencido e) {
            leitura = google.listar(acesso, c.agendaId(), null);
        }
        // O aviso de item ignorado só sai quando chega novidade de lá (o que falhar de novo volta a marcar).
        if (leitura.eventos().stream().anyMatch(g -> novidade(c, g))) {
            repositorio.limparFalha(c, List.of(FalhaDoGoogle.ITEM_IGNORADO, FalhaDoGoogle.LIMITE_DE_EVENTOS));
        }
        Map<String, Lido> copiar = new LinkedHashMap<>();
        repositorio.seriesParaRecopiar(c).forEach(id -> copiar.put(id, null));
        int mudancas = 0;
        // Os "pais" antes das ocorrências deles.
        for (Lido g : leitura.eventos().stream().sorted(Comparator.comparing((Lido g) -> g.serieId() != null)).toList()) {
            if (isolado(c, () -> aplicar(c, g, copiar))) {
                mudancas++;
            }
        }
        for (Map.Entry<String, Lido> serie : copiar.entrySet()) {
            semDerrubar(c, () -> {
                copiar(c, acesso, serie.getKey(), serie.getValue());
                return true;
            });
        }
        if (mudancas > 0 || !copiar.isEmpty()) {
            transacao.executeWithoutResult(s -> auditoria.registrarDoSistema(c.consultoriaId(), "GOOGLE_AGENDA_TRAZIDA",
                    "GOOGLE_AGENDA", c.id(), "Trouxe mudanças do Google Agenda para a agenda pessoal."));
        }
        repositorio.concluirLeitura(c, leitura.proximoSyncToken());
    }

    /** Algo além do eco do que já está ligado. */
    private boolean novidade(Conexao c, Lido g) {
        return repositorio.vinculo(c, g.id())
                .map(v -> g.cancelado() || !RetratoDoGoogle.de(g).equals(v.retrato()))
                .orElse(!g.cancelado());
    }

    /** Cada evento na própria transação. */
    private boolean isolado(Conexao c, Supplier<Boolean> mudanca) {
        return semDerrubar(c, () -> TenantContext.executarComo(c.consultoriaId(),
                () -> transacao.execute(s -> mudanca.get())));
    }

    /**
     * Um evento ou série que dá erro (data fora da faixa, limite) fica de fora e é avisado, sem travar o resto. Google fora,
     * conta recusada, resposta pela metade ou falha do banco derrubam a leitura, para refazer depois.
     */
    private boolean semDerrubar(Conexao c, Supplier<Boolean> acao) {
        try {
            return acao.get();
        } catch (GoogleCliente.Indisponivel | GoogleCliente.ContaRecusada | TransientDataAccessException
                 | DataAccessResourceFailureException | TransactionException e) {
            throw e;
        } catch (ApiException e) {
            repositorio.marcarFalha(c, "LIMITE_DE_EVENTOS".equals(e.getCodigo()) ? FalhaDoGoogle.LIMITE_DE_EVENTOS
                    : FalhaDoGoogle.ITEM_IGNORADO);
        } catch (RuntimeException e) {
            if (e instanceof GoogleCliente.Falha && "RESPOSTA_INVALIDA".equals(e.getMessage())) {
                throw e;
            }
            // Só a classe: a mensagem poderia trazer título ou local.
            LOG.warn("Evento do Google Agenda ignorado ({}).", e.getClass().getSimpleName());
            repositorio.marcarFalha(c, FalhaDoGoogle.ITEM_IGNORADO);
        }
        return false;
    }

    /** {@code true} = a agenda do app mudou. */
    private boolean aplicar(Conexao c, Lido g, Map<String, Lido> copiar) {
        Vinculo v = repositorio.vinculo(c, g.id()).orElse(null);
        if (g.serieId() != null) {
            return instancia(c, g, v, copiar);
        }
        if (v == null) {
            return semVinculo(c, g, copiar);
        }
        return switch (v.origem()) {
            case "COMPROMISSO", "RETORNO" -> pendencia(c, g, v);
            case "EVENTO" -> evento(c, g, v, copiar);
            case "OCORRENCIA" -> ocorrenciaAParte(c, g, v);
            case "FORA_SERIE" -> serieSoDeLeitura(c, g, v, copiar);
            default -> false;
        };
    }

    private boolean semVinculo(Conexao c, Lido g, Map<String, Lido> copiar) {
        if (g.cancelado()) {
            return false;
        }
        if (!ID_DO_APP.matcher(g.id()).matches()) {
            return importar(c, g, copiar);
        }
        // Mandado antes de haver vínculo: o app manda. Id que não é de um item deste membro fica quieto.
        UUID item = UUID.fromString(g.id().replaceFirst("(.{8})(.{4})(.{4})(.{4})(.{12})", "$1-$2-$3-$4-$5"));
        repositorio.origemDoItem(c, item).ifPresent(origem -> {
            repositorio.gravarVinculo(c, new Vinculo(g.id(), origem, item, false, null, null));
            repositorio.enfileirar(c, item, origem);
        });
        return false;
    }

    private boolean importar(Conexao c, Lido g, Map<String, Lido> copiar) {
        Optional<Quando> quando = RetratoDoGoogle.representavel(g);
        if (quando.isEmpty()) {
            copiar.put(g.id(), g);
            return true;
        }
        UUID id = fora.criar(c.usuarioId(), g.titulo(), g.local(), quando.get(), false);
        repositorio.gravarVinculo(c, new Vinculo(g.id(), "EVENTO", id, true, null, RetratoDoGoogle.de(g)));
        repositorio.descartarDaFila(c, id);
        return true;
    }

    private boolean evento(Conexao c, Lido g, Vinculo v, Map<String, Lido> copiar) {
        Atual atual = fora.atual(c.usuarioId(), v.itemId()).orElse(null);
        // Apagado aqui (o envio tira de lá), esperando o envio do app ou o eco dele.
        if (atual == null || v.retrato() == null || (!g.cancelado() && RetratoDoGoogle.de(g).equals(v.retrato()))) {
            return false;
        }
        if (repositorio.deReserva(c, v.itemId())) {
            oAppManda(c, v);
            return false;
        }
        boolean pendente = repositorio.naFila(c, v.itemId());
        boolean appMaisNovo = pendente && !maisNovo(g, atual);
        if (g.cancelado()) {
            if (appMaisNovo) {
                repositorio.gravarVinculo(c, v.com(null));
                return false;
            }
            fora.excluir(c.usuarioId(), v.itemId());
            repositorio.removerVinculo(c, g.id());
            repositorio.descartarDaFila(c, v.itemId());
            return true;
        }
        if (appMaisNovo) {
            return false;
        }
        RetratoDoGoogle la = RetratoDoGoogle.de(g);
        boolean mudouQuando = !la.quando().equals(v.retrato().quando());
        Optional<Quando> quando = RetratoDoGoogle.representavel(g);
        if (mudouQuando && quando.isEmpty() && !v.nasceuNoGoogle()) {
            // O que nasceu aqui nunca vira cópia: fica como está (descrição, lembretes e remarcadas) e a pessoa é avisada.
            repositorio.gravarVinculo(c, v.com(la));
            repositorio.descartarDaFila(c, v.itemId());
            repositorio.marcarFalha(c, FalhaDoGoogle.ITEM_IGNORADO);
            return false;
        }
        if (mudouQuando && quando.isEmpty()) {
            // Nada é apagado aqui: a troca pelas cópias é uma transação só, depois de o Google responder as datas.
            copiar.put(g.id(), g);
            return false;
        }
        fora.alterar(c.usuarioId(), v.itemId(), tituloSeMudou(g, la, v.retrato(), v.nasceuNoGoogle()),
                !la.local().equals(v.retrato().local()),
                g.local(), mudouQuando ? quando.orElseThrow() : null);
        repositorio.gravarVinculo(c, v.com(la));
        // Série fica na fila: o envio devolve as datas de exceção se o Google as perdeu. Sem equivalente no app (quando vazio),
        // nunca: o envio desfaria a repetição de lá.
        if (quando.isEmpty() || (!pendente && !atual.repete())) {
            repositorio.descartarDaFila(c, v.itemId());
        }
        return true;
    }

    /** Uma ocorrência que o app mandou como evento à parte. */
    private boolean ocorrenciaAParte(Conexao c, Lido g, Vinculo v) {
        var o = fora.ocorrencia(c.usuarioId(), v.itemId()).orElse(null);
        if (o == null || v.retrato() == null || (!g.cancelado() && RetratoDoGoogle.de(g).equals(v.retrato()))) {
            return false;
        }
        if (repositorio.deReserva(c, o.eventoId())) {
            oAppManda(c, v);
            return false;
        }
        boolean pendente = repositorio.naFila(c, v.itemId());
        boolean appMaisNovo = pendente && !fora.atual(c.usuarioId(), o.eventoId()).map(a -> maisNovo(g, a)).orElse(false);
        if (g.cancelado()) {
            if (appMaisNovo) {
                repositorio.gravarVinculo(c, v.com(null));
                return false;
            }
            fora.cancelarOcorrencia(c.usuarioId(), o.eventoId(), o.dataOriginal());
            repositorio.removerVinculo(c, g.id());
            repositorio.descartarDaFila(c, v.itemId());
            naoRegravar(c, o.eventoId());
            return true;
        }
        if (appMaisNovo) {
            return false;
        }
        RetratoDoGoogle la = RetratoDoGoogle.de(g);
        Quando q = RetratoDoGoogle.representavel(g).orElse(null);
        if (q == null) {
            repositorio.marcarFalha(c, FalhaDoGoogle.ITEM_IGNORADO);
            return false;
        }
        Optional<UUID> alterada = fora.alterarOcorrencia(c.usuarioId(), o.eventoId(), o.dataOriginal(),
                tituloSeMudou(g, la, v.retrato(), v.nasceuNoGoogle()), !la.local().equals(v.retrato().local()), g.local(),
                q.data(), q.hora(),
                q.duracao());
        naoRegravar(c, o.eventoId());
        // Vazia = voltou a ser igual à série: o envio tira o evento à parte.
        if (alterada.isPresent()) {
            repositorio.gravarVinculo(c, v.com(la));
            if (!pendente) {
                repositorio.descartarDaFila(c, v.itemId());
            }
        }
        return true;
    }

    /** Ocorrência mudada ou excluída dentro da própria série, lá. */
    private boolean instancia(Conexao c, Lido g, Vinculo v, Map<String, Lido> copiar) {
        Vinculo pai = repositorio.vinculo(c, g.serieId()).orElse(null);
        if (pai == null) {
            return false;
        }
        if ("FORA_SERIE".equals(pai.origem())) {
            copiar.putIfAbsent(g.serieId(), null);
            return false;
        }
        if (!"EVENTO".equals(pai.origem()) || g.original() == null) {
            return false;
        }
        // A repetição de lá não existe no app: ocorrência mudada lá não entra, senão o envio regravaria a regra.
        if (!pai.nasceuNoGoogle() && pai.retrato() != null && pai.retrato().regraSemEquivalente()) {
            repositorio.marcarFalha(c, FalhaDoGoogle.ITEM_IGNORADO);
            return false;
        }
        UUID serie = pai.itemId();
        LocalDate dia = RetratoDoGoogle.dia(g.original());
        Atual atual = fora.atual(c.usuarioId(), serie).orElse(null);
        // Sem vínculo e o app já tem alteração nesse dia: é a data de exceção que o próprio app mandou, voltando.
        if (atual == null || (v == null && fora.temExcecao(serie, dia)) || (v != null && v.retrato() == null)) {
            return false;
        }
        if (repositorio.deReserva(c, serie)) {
            oAppManda(c, pai);
            return false;
        }
        boolean appMaisNovo = v != null && repositorio.naFila(c, v.itemId()) && !maisNovo(g, atual);
        if (g.cancelado()) {
            if (appMaisNovo) {
                return false;
            }
            fora.cancelarOcorrencia(c.usuarioId(), serie, dia);
            if (v != null) {
                repositorio.removerVinculo(c, g.id());
                repositorio.descartarDaFila(c, v.itemId());
            }
            return true;
        }
        RetratoDoGoogle la = RetratoDoGoogle.de(g);
        if (appMaisNovo || (v != null && la.equals(v.retrato()))) {
            return false;
        }
        Quando q = RetratoDoGoogle.representavel(g).orElse(null);
        if (q == null) {
            repositorio.marcarFalha(c, FalhaDoGoogle.ITEM_IGNORADO);
            return false;
        }
        RetratoDoGoogle base = v != null ? v.retrato() : pai.retrato();
        Optional<UUID> alterada = fora.alterarOcorrencia(c.usuarioId(), serie, dia,
                base == null ? null : tituloSeMudou(g, la, base, pai.nasceuNoGoogle()), base != null && !la.local().equals(base.local()), g.local(),
                q.data(), q.hora(), q.duracao());
        if (alterada.isPresent()) {
            repositorio.gravarVinculo(c, new Vinculo(g.id(), "OCORRENCIA", alterada.get(), true, g.serieId(), la));
            repositorio.descartarDaFila(c, alterada.get());
        } else if (v != null) {
            repositorio.removerVinculo(c, g.id());
            repositorio.descartarDaFila(c, v.itemId());
        }
        return alterada.isPresent() || v != null;
    }

    /** Compromisso e retorno: nada muda aqui nem avisa o aluno; só a pendência, até a pessoa decidir. */
    private boolean pendencia(Conexao c, Lido g, Vinculo v) {
        boolean retorno = "RETORNO".equals(v.origem());
        Optional<GoogleCliente.Evento> daqui = retorno
                ? repositorio.retorno(c.consultoriaId(), c.usuarioId(), v.itemId())
                        .map(d -> EventosDoGoogle.retorno(v.eventoId(), d))
                : repositorio.compromisso(c.consultoriaId(), c.usuarioId(), v.itemId())
                        .map(k -> EventosDoGoogle.compromisso(v.eventoId(), k));
        if (daqui.isEmpty()) {
            repositorio.removerDivergencia(c, v.itemId());
            return false;
        }
        if (v.retrato() == null) {
            return false;
        }
        if (g.cancelado()) {
            repositorio.gravarDivergencia(c, new Divergencia(v.itemId(), v.origem(), true, null, null, null, null));
            return false;
        }
        RetratoDoGoogle la = RetratoDoGoogle.de(g);
        RetratoDoGoogle app = RetratoDoGoogle.de(daqui.get());
        if (mesmo(la, app, retorno)) {
            repositorio.removerDivergencia(c, v.itemId());
            repositorio.gravarVinculo(c, v.com(app));
        } else if (mesmo(la, v.retrato(), retorno)) {
            repositorio.removerDivergencia(c, v.itemId());
        } else {
            LocalTime hora = null;
            Integer duracao = null;
            if (!retorno && g.inicio() instanceof Instant inicio) {
                hora = inicio.atZone(Fuso.BRASILIA).toLocalTime().truncatedTo(ChronoUnit.MINUTES);
                duracao = (int) ChronoUnit.MINUTES.between(inicio, (Instant) g.fim());
            }
            String local = retorno || g.local() == null ? null
                    : g.local().substring(0, Math.min(g.local().length(), 120));
            repositorio.gravarDivergencia(c, new Divergencia(v.itemId(), v.origem(), false,
                    RetratoDoGoogle.dia(g.inicio()), hora, duracao, local));
        }
        return false;
    }

    private boolean serieSoDeLeitura(Conexao c, Lido g, Vinculo v, Map<String, Lido> copiar) {
        if (g.cancelado()) {
            removerCopias(c, g.id());
            return true;
        }
        if (RetratoDoGoogle.de(g).equals(v.retrato())) {
            return false;
        }
        if (RetratoDoGoogle.representavel(g).isPresent()) {
            removerCopias(c, g.id());
            return importar(c, g, copiar);
        }
        copiar.put(g.id(), g);
        return true;
    }

    /**
     * Refaz as cópias de um evento (ou série) que o app não representa; {@code pai} nulo = só completar o futuro. Sem as datas
     * (o Google não achou a série), nada é tocado: só some o que ele marcar como cancelado.
     */
    private void copiar(Conexao c, String acesso, String serieId, Lido pai) {
        LocalDate desde = LocalDate.now(Fuso.BRASILIA).minusDays(31);
        boolean serie = pai == null || !pai.recorrencia().isEmpty();
        List<Lido> ocorrencias = serie ? google.instancias(acesso, c.agendaId(), serieId,
                desde.atStartOfDay(Fuso.BRASILIA).toInstant(),
                desde.plusDays(397).atStartOfDay(Fuso.BRASILIA).toInstant(), COPIAS_MAXIMO).orElse(null) : List.of(pai);
        if (ocorrencias == null) {
            return;
        }
        isolado(c, () -> {
            Vinculo anterior = repositorio.vinculo(c, serieId).orElse(null);
            if (pai == null && anterior == null) {
                return false;
            }
            RetratoDoGoogle retrato = pai != null ? RetratoDoGoogle.de(pai) : anterior.retrato();
            // O título que já está no app fica, se lá ele não mudou (com a opção desligada, o do Google é "Compromisso").
            boolean mesmoTitulo = anterior != null && anterior.retrato() != null
                    && anterior.retrato().titulo().equals(retrato.titulo());
            String tituloDaqui = null;
            if (anterior != null && "EVENTO".equals(anterior.origem())) {
                tituloDaqui = mesmoTitulo ? titulo(c, anterior.itemId()) : null;
                fora.excluir(c.usuarioId(), anterior.itemId());
                repositorio.descartarDaFila(c, anterior.itemId());
            }
            for (Vinculo copia : repositorio.copias(c, serieId)) {
                Atual a = fora.atual(c.usuarioId(), copia.itemId()).orElse(null);
                if (mesmoTitulo && tituloDaqui == null && a != null) {
                    tituloDaqui = a.titulo();
                }
                // O passado que já não vem na janela fica.
                if (!serie || a == null || !a.data().isBefore(desde)) {
                    remover(c, copia);
                }
            }
            repositorio.removerVinculo(c, serieId);
            int n = 0;
            for (Lido o : ocorrencias) {
                String nome = tituloDaqui != null && RetratoDoGoogle.de(o).titulo().equals(retrato.titulo()) ? tituloDaqui
                        : o.titulo();
                for (Quando q : pedacos(o)) {
                    if (n < COPIAS_MAXIMO) {
                        UUID id = fora.criar(c.usuarioId(), nome, o.local(), q, true);
                        repositorio.gravarVinculo(c, new Vinculo(o.id() + "#" + n++, "FORA", id, true, serieId, null));
                        repositorio.descartarDaFila(c, id);
                    }
                }
            }
            repositorio.gravarVinculo(c, new Vinculo(serieId, "FORA_SERIE", null, true, null, retrato));
            return true;
        });
    }

    private String titulo(Conexao c, UUID id) {
        return fora.atual(c.usuarioId(), id).map(Atual::titulo).orElse(null);
    }

    /** O que aparece no app: um item por dia no dia inteiro; com hora, um só, com a duração nos limites do app. */
    private static List<Quando> pedacos(Lido o) {
        List<Quando> lista = new ArrayList<>();
        if (o.inicio() instanceof LocalDate dia) {
            for (LocalDate d = dia; d.isBefore((LocalDate) o.fim()) && lista.size() < DIAS_MAXIMO; d = d.plusDays(1)) {
                lista.add(umDia(d, null, null));
            }
        } else {
            ZonedDateTime inicio = ((Instant) o.inicio()).atZone(Fuso.BRASILIA);
            long minutos = ChronoUnit.MINUTES.between((Instant) o.inicio(), (Instant) o.fim());
            lista.add(umDia(inicio.toLocalDate(), inicio.toLocalTime().truncatedTo(ChronoUnit.MINUTES),
                    (int) Math.clamp(minutos, RetratoDoGoogle.DURACAO_MINIMA, RetratoDoGoogle.DURACAO_MAXIMA)));
        }
        return lista;
    }

    private static Quando umDia(LocalDate data, LocalTime hora, Integer duracao) {
        return new Quando(data, hora, duracao, TipoDeRecorrencia.NENHUMA, Set.of(), null, null, Set.of());
    }

    /** Tudo: o Google cancelou o evento, ou ele voltou a ser um que o app representa. */
    private void removerCopias(Conexao c, String serieId) {
        repositorio.copias(c, serieId).forEach(copia -> remover(c, copia));
        repositorio.removerVinculo(c, serieId);
    }

    private void remover(Conexao c, Vinculo copia) {
        fora.excluir(c.usuarioId(), copia.itemId());
        repositorio.removerVinculo(c, copia.eventoId());
        repositorio.descartarDaFila(c, copia.itemId());
    }

    private static boolean maisNovo(Lido g, Atual atual) {
        return g.atualizado() != null && g.atualizado().isAfter(atual.atualizadoEm());
    }

    /** Mexer numa alteração põe a série na fila; se lá ela repete de um jeito que o app não tem, ela não é reenviada. */
    private void naoRegravar(Conexao c, UUID serie) {
        if (repositorio.vinculoDoItem(c, serie).map(s -> s.retrato() != null && s.retrato().regraSemEquivalente())
                .orElse(false)) {
            repositorio.descartarDaFila(c, serie);
        }
    }

    /** O app manda: o que está aqui volta para o Google e a mudança de lá não vale. */
    private void oAppManda(Conexao c, Vinculo v) {
        repositorio.gravarVinculo(c, v.com(null));
        repositorio.enfileirar(c, v.itemId(), v.origem());
    }

    /**
     * Nulo = o título não mudou lá (o do app fica). No que nasceu no app, "Compromisso" é o que o próprio app manda com a opção
     * desligada: nunca troca o título escrito aqui.
     */
    private static String tituloSeMudou(Lido g, RetratoDoGoogle la, RetratoDoGoogle antes, boolean nasceuNoGoogle) {
        if (la.titulo().equals(antes.titulo()) || (!nasceuNoGoogle && "Compromisso".equals(g.titulo()))) {
            return null;
        }
        return g.titulo() == null ? "" : g.titulo();
    }

    private static boolean mesmo(RetratoDoGoogle a, RetratoDoGoogle b, boolean soQuando) {
        return a.quando().equals(b.quando()) && (soQuando || a.local().equals(b.local()));
    }
}
