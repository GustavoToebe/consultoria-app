package br.com.treinos.api.agenda;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agenda.RecorrenciaDeEvento.Regra;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Eventos pessoais que chegam de outra agenda (hoje, o Google). Vale o mesmo que em {@link EventoAgendaService}: só o dono,
 * dentro do {@code TenantContext}, com as mesmas faixas e limites; título e local nunca vão a log nem à auditoria. Não há
 * versão lida: a outra agenda não a conhece. Texto longo é cortado e título vazio vira "(sem título)".
 */
@Service
public class EventoDeForaService {

    /** Horário e repetição como o app os guarda. Sem {@code hora} = dia inteiro; {@code canceladas} = datas fora da série. */
    public record Quando(LocalDate data, LocalTime hora, Integer duracao, TipoDeRecorrencia tipo, Set<DayOfWeek> dias,
                         LocalDate ate, Integer vezes, Set<LocalDate> canceladas) {
        Regra regra() {
            return new Regra(tipo, tipo == TipoDeRecorrencia.SEMANAL ? dias : Set.of(), ate, vezes);
        }
    }

    /** O que a sincronização precisa saber do evento que já existe. */
    public record Atual(Instant atualizadoEm, boolean repete, LocalDate data, String titulo) {
        @Override
        public String toString() {
            return "Atual[" + data + "]";
        }
    }

    /** A ocorrência alterada: de qual evento e de qual dia da regra. */
    public record Ocorrencia(UUID eventoId, LocalDate dataOriginal) { }

    private static final String SEM_TITULO = "(sem título)";
    private static final String NOME_PESSOAL = "Pessoal";

    private final EventoAgendaRepository eventos;
    private final ExcecaoDeEventoRepository excecoes;
    private final AgendaPessoalRepository agendas;
    private final ConsultoriaRepository consultorias;

    public EventoDeForaService(EventoAgendaRepository eventos, ExcecaoDeEventoRepository excecoes,
                               AgendaPessoalRepository agendas, ConsultoriaRepository consultorias) {
        this.eventos = eventos;
        this.excecoes = excecoes;
        this.agendas = agendas;
        this.consultorias = consultorias;
    }

    @Transactional(readOnly = true)
    public Optional<Atual> atual(UUID dono, UUID id) {
        return eventos.findByIdAndDonoId(id, dono).map(e -> new Atual(e.atualizadoEm(), e.repete(), e.getDataInicio(), e.getTitulo()));
    }

    @Transactional(readOnly = true)
    public Optional<Ocorrencia> ocorrencia(UUID dono, UUID excecaoId) {
        return excecoes.findById(excecaoId).filter(x -> eventos.findByIdAndDonoId(x.getEventoId(), dono).isPresent())
                .map(x -> new Ocorrencia(x.getEventoId(), x.getDataOriginal()));
    }

    @Transactional(readOnly = true)
    public boolean temExcecao(UUID serie, LocalDate dia) {
        return excecoes.findByEventoIdAndDataOriginal(serie, dia).isPresent();
    }

    /** Evento novo na agenda "Pessoal" do dono. {@code somenteLeitura}: aqui só aparece, sem editar. */
    @Transactional
    public UUID criar(UUID dono, String titulo, String local, Quando q, boolean somenteLeitura) {
        travar();
        if (eventos.countByDonoId(dono) >= EventoAgendaService.EVENTOS_MAXIMO) {
            throw new ConflictException("Limite de eventos.", "LIMITE_DE_EVENTOS");
        }
        Regra regra = q.regra();
        RecorrenciaDeEvento.validar(q.data(), regra);
        EventoAgenda e = new EventoAgenda(dono);
        e.definirConteudo(agendaPessoal(dono), titulo(titulo), null, local(local),
                RecorrenciaDeEvento.primeira(q.data(), regra), q.hora(), q.duracao());
        e.definirRegra(regra);
        if (somenteLeitura) {
            e.travarNaOrigem();
        }
        e = eventos.saveAndFlush(e);
        acertarCanceladas(e, q.canceladas());
        return e.getId();
    }

    /** Só o que mudou lá: {@code titulo} e {@code q} nulos e {@code mudaLocal} falso mantêm o daqui (a descrição sempre). */
    @Transactional
    public void alterar(UUID dono, UUID id, String titulo, boolean mudaLocal, String local, Quando q) {
        travar();
        EventoAgenda e = eventos.findByIdAndDonoId(id, dono).orElseThrow();
        LocalDate inicio = e.getDataInicio();
        LocalTime hora = e.getHoraInicio();
        Integer duracao = e.getDuracaoMinutos();
        if (q != null) {
            Regra regra = q.regra();
            RecorrenciaDeEvento.validar(q.data(), regra);
            inicio = RecorrenciaDeEvento.primeira(q.data(), regra);
            hora = q.hora();
            duracao = q.duracao();
            e.definirRegra(regra);
        }
        e.definirConteudo(e.getAgendaId(), titulo == null ? e.getTitulo() : titulo(titulo), e.getDescricao(),
                mudaLocal ? local(local) : e.getLocal(), inicio, hora, duracao);
        if (q != null) {
            for (ExcecaoDeEvento x : excecoes.findByEventoId(id)) {
                if (!e.repete() || !RecorrenciaDeEvento.ocorre(e.getDataInicio(), e.regra(), x.getDataOriginal())) {
                    excecoes.delete(x);
                }
            }
            excecoes.flush();
            acertarCanceladas(e, q.canceladas());
        }
        eventos.saveAndFlush(e);
    }

    @Transactional
    public void excluir(UUID dono, UUID id) {
        eventos.findByIdAndDonoId(id, dono).ifPresent(eventos::delete);
        eventos.flush();
    }

    /**
     * Uma ocorrência mudada lá. {@code titulo} nulo mantém o da ocorrência; {@code mudaLocal} falso idem. Devolve o id da
     * alteração, vazio se ela ficou igual à série (deixa de existir) ou se o dia não é da regra.
     */
    @Transactional
    public Optional<UUID> alterarOcorrencia(UUID dono, UUID serie, LocalDate original, String titulo, boolean mudaLocal,
                                            String local, LocalDate data, LocalTime hora, Integer duracao) {
        travar();
        EventoAgenda e = eventos.findByIdAndDonoId(serie, dono).orElse(null);
        if (e == null || !e.repete() || !RecorrenciaDeEvento.ocorre(e.getDataInicio(), e.regra(), original)) {
            return Optional.empty();
        }
        RecorrenciaDeEvento.validar(data, Regra.NENHUMA);
        ExcecaoDeEvento x = excecoes.findByEventoIdAndDataOriginal(serie, original)
                .orElseGet(() -> new ExcecaoDeEvento(serie, original));
        boolean diaInteiro = hora == null;
        String novoTitulo = x.getTitulo();
        if (titulo != null) {
            novoTitulo = titulo(titulo).equals(e.getTitulo()) ? null : titulo(titulo);
        }
        String novoLocal = x.getLocal();
        if (mudaLocal) {
            String limpo = local(local);
            novoLocal = java.util.Objects.equals(limpo, e.getLocal()) ? null : limpo == null ? "" : limpo;
        }
        x.alterar(novoTitulo, x.getDescricao(), novoLocal,
                diaInteiro == e.isDiaInteiro() ? null : Boolean.valueOf(diaInteiro),
                diaInteiro || hora.equals(e.getHoraInicio()) ? null : hora,
                diaInteiro || duracao.equals(e.getDuracaoMinutos()) ? null : duracao,
                data.equals(original) ? null : data);
        e.tocar();
        eventos.saveAndFlush(e);
        if (x.vazia()) {
            if (x.getId() != null) {
                excecoes.delete(x);
                excecoes.flush();
            }
            return Optional.empty();
        }
        return Optional.of(excecoes.saveAndFlush(x).getId());
    }

    @Transactional
    public void cancelarOcorrencia(UUID dono, UUID serie, LocalDate original) {
        travar();
        eventos.findByIdAndDonoId(serie, dono)
                .filter(e -> e.repete() && RecorrenciaDeEvento.ocorre(e.getDataInicio(), e.regra(), original))
                .ifPresent(e -> {
                    ExcecaoDeEvento x = excecoes.findByEventoIdAndDataOriginal(serie, original)
                            .orElseGet(() -> new ExcecaoDeEvento(serie, original));
                    x.cancelar();
                    excecoes.saveAndFlush(x);
                    e.tocar();
                    eventos.saveAndFlush(e);
                });
    }

    /** Data que a série perdeu lá: cancela, mas nunca por cima de uma ocorrência que o app já alterou (ela foi à parte). */
    private void acertarCanceladas(EventoAgenda e, Set<LocalDate> datas) {
        for (LocalDate d : datas) {
            if (e.repete() && RecorrenciaDeEvento.ocorre(e.getDataInicio(), e.regra(), d)
                    && excecoes.findByEventoIdAndDataOriginal(e.getId(), d).isEmpty()) {
                ExcecaoDeEvento x = new ExcecaoDeEvento(e.getId(), d);
                x.cancelar();
                excecoes.saveAndFlush(x);
            }
        }
    }

    /** A agenda chamada "Pessoal"; sem ela, a mais antiga; sem nenhuma, cria. */
    private UUID agendaPessoal(UUID dono) {
        List<AgendaPessoal> minhas = new ArrayList<>(agendas.findByDonoId(dono));
        minhas.sort(Comparator.comparing(AgendaPessoal::getCriadoEm).thenComparing(AgendaPessoal::getId));
        return minhas.stream().filter(a -> a.getNome().equalsIgnoreCase(NOME_PESSOAL)).findFirst()
                .or(() -> minhas.stream().findFirst())
                .orElseGet(() -> agendas.saveAndFlush(new AgendaPessoal(dono, NOME_PESSOAL, "AZUL"))).getId();
    }

    private void travar() {
        consultorias.travar(TenantContext.get());
    }

    private static String titulo(String t) {
        String limpo = cortar(t, AgendaCalendarioDtos.TITULO_MAXIMO);
        return limpo == null ? SEM_TITULO : limpo;
    }

    private static String local(String l) {
        return cortar(l, AgendaCalendarioDtos.LOCAL_MAXIMO);
    }

    private static String cortar(String texto, int maximo) {
        if (texto == null || texto.isBlank()) {
            return null;
        }
        String limpo = texto.strip();
        return limpo.length() <= maximo ? limpo : limpo.substring(0, maximo).strip();
    }
}
