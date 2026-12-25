package br.com.treinos.api.agenda;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agenda.ReservaDtos.MinhaReserva;
import br.com.treinos.api.agenda.ReservaDtos.PaginaDaReserva;
import br.com.treinos.api.auth.CadastroTreinadorService;
import br.com.treinos.api.auth.CodigoDeSeisDigitos;
import br.com.treinos.api.auth.CodigoIndisponivelException;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.inscricoes.ContatoDaReserva;
import br.com.treinos.api.questionarios.Finalidade;
import br.com.treinos.api.questionarios.Questionario;
import br.com.treinos.api.questionarios.QuestionarioRepository;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.MuitasRequisicoesException;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * A reserva pelo link público, já dentro da consultoria dona do link (ou da credencial). Toda escrita trava a consultoria (a
 * mesma trava da agenda) e confere o horário na mesma transação: compromissos, eventos com recorrência e retenções. Quem
 * está de fora só vê inícios livres, nunca o motivo de um horário faltar. Os e-mails voltam prontos para quem chama enviar
 * depois do commit.
 */
@Service
public class ReservaPublicaService {

    /** Retenções ainda válidas por membro: pedidos sem confirmação não fecham a agenda inteira. */
    static final int RETENCOES_POR_MEMBRO = 10;
    /** E da mesma origem (IP) com o mesmo profissional: uma pessoa só não fecha a agenda. */
    static final int RETENCOES_POR_ORIGEM = 2;
    static final int RESERVAS_FUTURAS_POR_EMAIL = 3;
    static final int REMARCACOES = 3;
    static final String LINK_INVALIDO = "Link de agendamento inválido ou encerrado.";
    private static final String AGENDA_DE_RESERVAS = "Reservas online";
    private static final int LEMBRETE_MINUTOS = 30;
    private static final DateTimeFormatter QUANDO = DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");

    record Retida(UUID reserva, EnviadorDeEmail.Mensagem email) { }

    record Confirmada(String credencial, EnviadorDeEmail.Mensagem email) { }

    record Remarcada(MinhaReserva reserva, EnviadorDeEmail.Mensagem email) { }

    private final ReservaLinkRepository links;
    private final ReservaRepository reservas;
    private final ReservaConfigService config;
    private final CompromissoRepository compromissos;
    private final EventoAgendaService ocupacao;
    private final EventoAgendaRepository eventos;
    private final AgendaPessoalRepository agendas;
    private final ConsultoriaRepository consultorias;
    private final UsuarioRepository usuarios;
    private final MarcaService marcas;
    private final QuestionarioRepository questionarios;
    private final ContatoDaReserva contato;
    private final CadastroTreinadorService cadastro;
    private final ReservaEmail emails;
    private final LimiteTentativas limite;
    private final PermissoesDoUsuario permissoes;

    public ReservaPublicaService(ReservaLinkRepository links, ReservaRepository reservas, ReservaConfigService config,
                                 CompromissoRepository compromissos, EventoAgendaService ocupacao, EventoAgendaRepository eventos,
                                 AgendaPessoalRepository agendas, ConsultoriaRepository consultorias, UsuarioRepository usuarios,
                                 MarcaService marcas, QuestionarioRepository questionarios, ContatoDaReserva contato,
                                 CadastroTreinadorService cadastro, ReservaEmail emails, LimiteTentativas limite,
                                 PermissoesDoUsuario permissoes) {
        this.limite = limite;
        this.permissoes = permissoes;
        this.links = links;
        this.reservas = reservas;
        this.config = config;
        this.compromissos = compromissos;
        this.ocupacao = ocupacao;
        this.eventos = eventos;
        this.agendas = agendas;
        this.consultorias = consultorias;
        this.usuarios = usuarios;
        this.marcas = marcas;
        this.questionarios = questionarios;
        this.contato = contato;
        this.cadastro = cadastro;
        this.emails = emails;
    }

    @Transactional(readOnly = true)
    public PaginaDaReserva pagina(String codigo) {
        ReservaLink link = linkAberto(codigo);
        Instant agora = Instant.now();
        // Sem envio de e-mail ninguém consegue confirmar: não se oferece horário.
        List<Instant> horarios = cadastro.emailDisponivel() ? livres(link, agora, agora, null, null) : List.of();
        return new PaginaDaReserva(marcas.marcaComRedes(TenantContext.get()), profissional(link), link.getNome(),
                link.getDuracaoMinutos(), link.getLocal(), config.disponibilidadeDe(link.getMembroId()).fuso(), horarios,
                ciencia());
    }

    /** O aviso de privacidade mostrado na página e gravado com a reserva. Texto do servidor, nunca o que o cliente mandar. */
    private String ciencia() {
        return "Seu nome, WhatsApp e e-mail vão para " + marcas.marcaComRedes(TenantContext.get()).nome()
                + ", para esta reserva e para o contato sobre ela.";
    }

    /** Separa o horário e manda o código. Só a retenção {@code anterior}, de quem a recebeu, é trocada. */
    @Transactional
    public Retida reter(String codigo, Instant inicio, String nome, String whatsapp, String email, UUID anterior, String ip) {
        Consultoria consultoria = travar();
        ReservaLink link = linkAberto(codigo);
        if (!cadastro.emailDisponivel()) {
            throw new CodigoIndisponivelException();
        }
        limite.reservaCodigoCabe(consultoria.getId(), email);
        Instant agora = Instant.now();
        if (anterior != null) {
            reservas.findById(anterior)
                    .filter(r -> r.getLinkId().equals(link.getId()) && r.getSituacao() == Reserva.Situacao.PENDENTE)
                    .ifPresent(reservas::delete);
            reservas.flush();
        }
        String origem = limite.reservaOrigem(link.getMembroId(), ip);
        List<Reserva> retidas = reservas.retidas(link.getMembroId(), agora);
        if (retidas.size() >= RETENCOES_POR_MEMBRO
                || retidas.stream().filter(r -> r.getOrigemHash().equals(origem)).count() >= RETENCOES_POR_ORIGEM) {
            throw new MuitasRequisicoesException(CodigoDeSeisDigitos.VALIDADE.toSeconds());
        }
        if (!livres(link, agora, agora, null, null).contains(inicio)) {
            throw ocupado();
        }
        Reserva reserva = reservas.saveAndFlush(new Reserva(link, inicio, nome, whatsapp, email,
                agora.plus(CodigoDeSeisDigitos.VALIDADE), origem, ciencia()));
        limite.reservaCodigoContou(consultoria.getId(), email);
        String numero = CodigoDeSeisDigitos.gerar();
        reserva.definirCodigo(hashDoCodigo(reserva, numero));
        return new Retida(reserva.getId(), emails.codigo(consultoria, email, numero, atendimento(link), inicio, fuso(link)));
    }

    /**
     * Vazio = código errado, vencido ou de outro link: volta sem exceção para o erro contado ficar gravado. Certo, o horário é
     * conferido de novo e vira evento na agenda do membro, contato no CRM e credencial de gerenciar.
     */
    @Transactional
    public Optional<Confirmada> confirmar(String codigoDoLink, UUID reservaId, String numero, String ip) {
        Consultoria consultoria = travar();
        ReservaLink link = linkAberto(codigoDoLink);
        Instant agora = Instant.now();
        Reserva reserva = reservas.findById(reservaId)
                .filter(r -> r.getLinkId().equals(link.getId()) && r.getSituacao() == Reserva.Situacao.PENDENTE
                        && r.getExpiraEm().isAfter(agora))
                .orElse(null);
        if (reserva == null) {
            return Optional.empty();
        }
        if (!CodigoDeSeisDigitos.confere(hashDoCodigo(reserva, CodigoDeSeisDigitos.limpar(numero)), reserva.getCodigoHash())) {
            if (reserva.errar() >= CodigoDeSeisDigitos.TENTATIVAS_POR_CODIGO) {
                reservas.delete(reserva);
            }
            return Optional.empty();
        }
        if (reservas.futurasDoEmail(reserva.getEmail(), agora) >= RESERVAS_FUTURAS_POR_EMAIL) {
            throw new ConflictException("Você já tem " + RESERVAS_FUTURAS_POR_EMAIL
                    + " reservas marcadas. Cancele uma para marcar outra.", "RESERVA_LIMITE");
        }
        String origem = limite.reservaOrigem(link.getMembroId(), ip);
        limite.reservaConfirmacaoCabe(origem);
        // A antecedência vale a partir do pedido, não de quando o código chegou.
        Instant pedidoEm = reserva.getExpiraEm().minus(CodigoDeSeisDigitos.VALIDADE);
        if (!reserva.getInicio().isAfter(agora)
                || !livres(link, pedidoEm, agora, reserva.getId(), null).contains(reserva.getInicio())) {
            throw ocupado();
        }
        EventoAgenda evento = new EventoAgenda(link.getMembroId());
        ZonedDateTime local = reserva.getInicio().atZone(Fuso.BRASILIA);
        evento.definirConteudo(agendaDeReservas(link.getMembroId()), titulo(reserva.getNome()),
                "Reservado pelo link: " + link.getNome(), link.getLocal(), local.toLocalDate(), local.toLocalTime(),
                (int) Duration.between(reserva.getInicio(), reserva.getFim()).toMinutes());
        evento.definirLembretes(List.of(LEMBRETE_MINUTOS));
        evento = eventos.saveAndFlush(evento);
        UUID inscricao = contato.registrar(reserva.getNome(), reserva.getWhatsapp(), reserva.getEmail(), link.getMembroId(),
                "Reservou " + link.getNome() + " para " + quando(reserva.getInicio()) + ".", reserva.getCienciaTexto());
        limite.reservaConfirmou(origem);
        String credencial = OpaqueTokenGenerator.gerar();
        reserva.confirmar(evento.getId(), inscricao, OpaqueTokenGenerator.hash(credencial));
        return Optional.of(new Confirmada(credencial,
                emails.confirmacao(consultoria, reserva.getEmail(), credencial, atendimento(link), reserva.getInicio(),
                        fuso(link))));
    }

    @Transactional(readOnly = true)
    public MinhaReserva minha(String credencial) {
        return resposta(porCredencial(credencial));
    }

    @Transactional
    public Remarcada remarcar(String credencial, Instant inicio) {
        Consultoria consultoria = travar();
        Atual atual = porCredencial(credencial);
        Reserva reserva = atual.reserva();
        exigirMarcadaEFutura(atual);
        if (reserva.getAlteracoes() >= REMARCACOES) {
            throw new ConflictException("Esta reserva já foi remarcada " + REMARCACOES + " vezes. Fale com o profissional.",
                    "LIMITE_DE_ALTERACOES");
        }
        ReservaLink link = atual.link();
        if (!aberto(link)) {
            throw new ConflictException("Este atendimento não aceita mais remarcação. Fale com o profissional.", "LINK_ENCERRADO");
        }
        EventoAgenda evento = atual.evento();
        Instant agora = Instant.now();
        if (!livres(link, agora, agora, null, evento.getId()).contains(inicio)) {
            throw ocupado();
        }
        ZonedDateTime local = inicio.atZone(Fuso.BRASILIA);
        evento.definirConteudo(evento.getAgendaId(), evento.getTitulo(), evento.getDescricao(), evento.getLocal(),
                local.toLocalDate(), local.toLocalTime(), link.getDuracaoMinutos());
        reserva.remarcar(inicio, Compromisso.fimDe(inicio, link.getDuracaoMinutos()));
        contato.anotar(reserva.getInscricaoId(), "Remarcou " + link.getNome() + " para " + quando(inicio) + ".");
        return new Remarcada(resposta(atual),
                emails.confirmacao(consultoria, reserva.getEmail(), credencial, atendimento(link), inicio, fuso(link)));
    }

    /** Repetível: cancelar o já cancelado só devolve a situação. */
    @Transactional
    public MinhaReserva cancelar(String credencial) {
        travar();
        Atual atual = porCredencial(credencial);
        if (atual.cancelada()) {
            return resposta(atual);
        }
        exigirMarcadaEFutura(atual);
        Reserva reserva = atual.reserva();
        Instant inicio = atual.inicio();
        reserva.cancelar();
        eventos.delete(atual.evento());
        contato.anotar(reserva.getInscricaoId(), "Cancelou " + atual.link().getNome() + " de " + quando(inicio) + ".");
        return resposta(new Atual(reserva, atual.link(), null));
    }

    // ---- Apoio ----

    /**
     * A reserva como está agora. O evento na agenda do membro manda no horário (o treinador pode movê-lo); sem evento, está
     * cancelada.
     */
    private record Atual(Reserva reserva, ReservaLink link, EventoAgenda evento) {
        boolean cancelada() {
            return evento == null;
        }

        /** O treinador fez o evento repetir: daí em diante só ele mexe. */
        boolean serie() {
            return evento != null && evento.repete();
        }

        Instant inicio() {
            return evento == null || evento.isDiaInteiro() ? reserva.getInicio()
                    : evento.getDataInicio().atTime(evento.getHoraInicio()).atZone(Fuso.BRASILIA).toInstant();
        }

        Instant fim() {
            return evento == null || evento.isDiaInteiro() ? reserva.getFim()
                    : inicio().plus(Duration.ofMinutes(evento.getDuracaoMinutos()));
        }
    }

    /** A credencial vale até o fim do atendimento; vencida ou desconhecida, o mesmo 404. */
    private Atual porCredencial(String credencial) {
        Reserva reserva = reservas.findByTokenHash(OpaqueTokenGenerator.hash(credencial))
                .orElseThrow(() -> new NaoEncontradoException(LINK_INVALIDO));
        ReservaLink link = links.findById(reserva.getLinkId()).orElseThrow(() -> new NaoEncontradoException(LINK_INVALIDO));
        EventoAgenda evento = reserva.getEventoId() == null ? null : eventos.findById(reserva.getEventoId()).orElse(null);
        Atual atual = new Atual(reserva, link, evento);
        if (!atual.fim().isAfter(Instant.now())) {
            throw new NaoEncontradoException(LINK_INVALIDO);
        }
        return atual;
    }

    private static void exigirMarcadaEFutura(Atual atual) {
        if (atual.cancelada()) {
            throw new ConflictException("Esta reserva está cancelada.", "RESERVA_CANCELADA");
        }
        if (atual.serie()) {
            throw new ConflictException("Este horário agora se repete na agenda. Fale com o profissional.", "FALE_COM_O_PROFISSIONAL");
        }
        if (!atual.inicio().isAfter(Instant.now())) {
            throw new ConflictException("O atendimento já começou.", "RESERVA_PASSADA");
        }
    }

    private MinhaReserva resposta(Atual a) {
        Instant agora = Instant.now();
        boolean podeCancelar = !a.cancelada() && !a.serie() && a.inicio().isAfter(agora);
        int restantes = podeCancelar && aberto(a.link()) ? Math.max(0, REMARCACOES - a.reserva().getAlteracoes()) : 0;
        List<Instant> horarios = restantes > 0 ? livres(a.link(), agora, agora, null, a.evento().getId()) : List.of();
        return new MinhaReserva(marcas.marcaComRedes(TenantContext.get()), profissional(a.link()), a.link().getNome(),
                a.evento() == null ? a.link().getLocal() : a.evento().getLocal(),
                config.disponibilidadeDe(a.link().getMembroId()).fuso(), a.inicio(), a.fim(), a.cancelada(), podeCancelar,
                restantes, horarios, codigoDaInscricao());
    }

    private List<Instant> livres(ReservaLink link, Instant referencia, Instant agora, UUID ignorarReserva, UUID ignorarEvento) {
        var d = config.disponibilidadeDe(link.getMembroId());
        if (d.janelas().isEmpty()) {
            return List.of();
        }
        LocalDate hoje = referencia.atZone(Fuso.BRASILIA).toLocalDate();
        LocalDate de = hoje.minusDays(1);
        LocalDate ate = hoje.plusDays(link.getDiasAFrente() + 2L);
        List<HorariosLivres.Ocupado> ocupados = new ArrayList<>(ocupacao.ocupados(link.getMembroId(), de, ate, ignorarEvento));
        compromissos.horariosNaoCanceladosDoResponsavel(link.getMembroId(), de.atStartOfDay(Fuso.BRASILIA).toInstant(),
                        ate.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant(), Pageable.unpaged())
                .forEach(h -> ocupados.add(new HorariosLivres.Ocupado((Instant) h[0], (Instant) h[1])));
        reservas.retidas(link.getMembroId(), agora).stream().filter(r -> !r.getId().equals(ignorarReserva))
                .forEach(r -> ocupados.add(new HorariosLivres.Ocupado(r.getInicio(), r.getFim())));
        return HorariosLivres.calcular(ZoneId.of(d.fuso()), d.janelas(), d.excecoes(), link.getDuracaoMinutos(),
                link.getIntervaloMinutos(), link.getAntecedenciaHoras(), link.getDiasAFrente(), referencia, ocupados);
    }

    private Consultoria travar() {
        return consultorias.travar(TenantContext.get()).orElseThrow(() -> new NaoEncontradoException(LINK_INVALIDO));
    }

    private ReservaLink linkAberto(String codigo) {
        return links.findByCodigo(codigo).filter(this::aberto).orElseThrow(() -> new NaoEncontradoException(LINK_INVALIDO));
    }

    /** Link não revogado de quem ainda é da equipe ativa e mexe na agenda. */
    private boolean aberto(ReservaLink link) {
        return !link.isRevogado() && membro(link.getMembroId())
                .filter(u -> u.isAtivo() && u.getPapel() == Papel.TREINADOR && !u.isTecnico()
                        && permissoes.codigos(u).contains("AGENDA_ALTERAR")).isPresent();
    }

    private Optional<Usuario> membro(UUID id) {
        return usuarios.findById(id).filter(u -> TenantContext.get().equals(u.getConsultoriaId()));
    }

    private String profissional(ReservaLink link) {
        return membro(link.getMembroId()).map(Usuario::getNome).orElse("");
    }

    /** O fuso dos e-mails é o mesmo da página: o da disponibilidade. */
    private ZoneId fuso(ReservaLink link) {
        return ZoneId.of(config.disponibilidadeDe(link.getMembroId()).fuso());
    }

    private String atendimento(ReservaLink link) {
        return link.getNome() + " com " + profissional(link);
    }

    private UUID agendaDeReservas(UUID membro) {
        List<AgendaPessoal> doMembro = agendas.findByDonoId(membro);
        return doMembro.stream().filter(a -> a.getNome().equals(AGENDA_DE_RESERVAS)).findFirst()
                // Com o teto de agendas cheio, o evento entra na primeira: a reserva não pode falhar por isso.
                .or(() -> doMembro.size() >= AgendaPessoalService.AGENDAS_MAXIMO ? doMembro.stream().findFirst() : Optional.empty())
                .orElseGet(() -> agendas.saveAndFlush(new AgendaPessoal(membro, AGENDA_DE_RESERVAS, "TURQUESA"))).getId();
    }

    /** O único link de inscrição aberto; com nenhum ou vários, não se adivinha. */
    private String codigoDaInscricao() {
        List<Questionario> abertos = questionarios.findByArquivadoAndFinalidadeOrderByNomeAsc(false, Finalidade.INSCRICAO)
                .stream().filter(Questionario::isLinkPublicoAberto).toList();
        return abertos.size() == 1 ? abertos.getFirst().getCodigoPublico() : null;
    }

    static String titulo(String nome) {
        String titulo = "Reserva: " + nome;
        return titulo.length() <= AgendaCalendarioDtos.TITULO_MAXIMO ? titulo
                : titulo.substring(0, AgendaCalendarioDtos.TITULO_MAXIMO);
    }

    private static String quando(Instant inicio) {
        return QUANDO.format(inicio.atZone(Fuso.BRASILIA));
    }

    private static String hashDoCodigo(Reserva reserva, String numero) {
        return OpaqueTokenGenerator.hash(reserva.getId() + ":" + numero);
    }

    private static ConflictException ocupado() {
        return new ConflictException("Este horário acabou de ser ocupado. Escolha outro.", "HORARIO_INDISPONIVEL");
    }
}
