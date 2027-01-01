package br.com.treinos.api.googleagenda;

import br.com.treinos.api.agenda.RecorrenciaDeEvento;
import br.com.treinos.api.agenda.TipoDeRecorrencia;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Conexao;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Excecao;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Item;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Vinculo;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * O job do Google Agenda. Cada rodada, só com {@code TREINOS_GOOGLE_AGENDA_HABILITADO}: encerra o que foi desconectado, o de
 * membro desativado ou sem {@code AGENDA_LER} e o de consultoria cancelada, envia a fila (de consultoria suspensa ela espera)
 * e, quando chega a hora de cada conexão, lê a agenda "Overtraining" ({@link GoogleAgendaVolta}). O envio lê o estado ATUAL
 * de cada item: ainda é do membro = grava o evento; apagado, cancelado, concluído ou de outra pessoa = apaga; igual ao que já
 * está lá = nem chama o Google (sem eco). Evento pessoal na fila é precedido de uma leitura, para a mudança mais recente
 * valer. Uma rodada por vez em cada conexão. O que vai é montado só em {@link EventosDoGoogle}. Toda chamada ao Google é fora
 * de transação e o log só leva o motivo curto.
 */
@Component
public class GoogleAgendaSincronizacao {

    private static final Logger LOG = LoggerFactory.getLogger(GoogleAgendaSincronizacao.class);

    static final int LOTE = 20;
    static final int RESERVA_EM_SEGUNDOS = 600;
    static final int TENTATIVAS = 20;
    /** "Sincronizar agora" e abrir a Agenda não leem de novo antes disso. */
    static final int LIMITE_DE_LEITURA_EM_SEGUNDOS = 30;

    private enum Leitura { FEITA, GOOGLE_FORA, FALHOU, ACABOU }

    private final GoogleAgendaRepositorio repositorio;
    private final GoogleAgendaService servico;
    private final GoogleAgendaVolta volta;
    private final GoogleCliente google;
    private final GoogleAgendaProperties propriedades;
    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final ContaLocalRepositorio contas;
    private final TransactionTemplate transacao;
    private final int intervaloDeLeitura;

    GoogleAgendaSincronizacao(GoogleAgendaRepositorio repositorio, GoogleAgendaService servico, GoogleAgendaVolta volta,
                              GoogleCliente google, GoogleAgendaProperties propriedades, UsuarioRepository usuarios,
                              PermissoesDoUsuario permissoes, ContaLocalRepositorio contas,
                              PlatformTransactionManager transacoes,
                              @Value("${treinos.google-agenda.intervalo-de-leitura-segundos:300}") int intervaloDeLeitura) {
        this.repositorio = repositorio;
        this.servico = servico;
        this.volta = volta;
        this.google = google;
        this.propriedades = propriedades;
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.contas = contas;
        this.transacao = new TransactionTemplate(transacoes);
        this.intervaloDeLeitura = Math.max(intervaloDeLeitura, LIMITE_DE_LEITURA_EM_SEGUNDOS);
    }

    // cron, e não fixedDelay: com threads virtuais só o cron roda fora da thread única do agendador, e a rodada espera o Google
    @Scheduled(cron = "*/30 * * * * *")
    void rodarAgendado() {
        if (!propriedades.envioAgendado()) {
            return;
        }
        try {
            rodar();
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda falhou ({}).", GoogleAgendaService.motivo(e));
        }
    }

    /** Uma rodada. Chave desligada = não faz nada. Os testes a chamam à mão. */
    public void rodar() {
        if (!propriedades.habilitado()) {
            return;
        }
        // shortcut: confere todas as ligadas a cada rodada; com milhares de conexões, virar SQL ou espaçar.
        repositorio.conectadas().forEach(this::marcarSeNaoPodeMais);
        repositorio.paraEncerrar(LOTE).forEach(servico::encerrar);
        List<Item> lote = transacao.execute(s -> repositorio.reservar(LOTE, RESERVA_EM_SEGUNDOS));
        Map<UUID, List<Item>> porConexao = lote.stream().collect(Collectors.groupingBy(Item::conexaoId));
        porConexao.values().forEach(itens -> repositorio.porId(itens.getFirst().consultoriaId(), itens.getFirst().conexaoId())
                .filter(Conexao::conectada).ifPresent(c -> semParar(c, itens, false)));
        repositorio.paraLer(LOTE).forEach(c -> semParar(c, List.of(), true));
        repositorio.apagarErrosAntigos();
    }

    /** A pedido da pessoa: envia o que está na fila dela e lê, se a última leitura já passou do limite. */
    void agora(Conexao c) {
        if (!repositorio.pedirLeitura(c, intervaloDeLeitura, LIMITE_DE_LEITURA_EM_SEGUNDOS)) {
            return;
        }
        rodarConexao(c, transacao.execute(s -> repositorio.reservar(LOTE, RESERVA_EM_SEGUNDOS, c.id())), true);
    }

    private void marcarSeNaoPodeMais(Conexao c) {
        try {
            boolean cancelada = contas.direitos(c.consultoriaId()).map(d -> "CANCELADA".equals(d.situacao())).orElse(false);
            if (cancelada || !permissoesDe(c).contains("AGENDA_LER")) {
                transacao.executeWithoutResult(s -> repositorio.pedirEncerramento(c.consultoriaId(), c.id()));
                servico.esquecerDasOutras(c.id());
            } else if (c.outrasToken() != null && !servico.outrasLiberadas(c.consultoriaId())) {
                // Saiu da lista (ou a chave geral foi desligada): o token de leitura e as escolhas saem junto.
                repositorio.desligarOutras(c.consultoriaId(), c.id());
                servico.esquecerDasOutras(c.id());
            }
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda não conferido ({}).", GoogleAgendaService.motivo(e));
        }
    }

    /** O erro de uma conexão não para as outras. */
    private void semParar(Conexao c, List<Item> itens, boolean ler) {
        try {
            rodarConexao(c, itens, ler);
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda não sincronizado ({}).", GoogleAgendaService.motivo(e));
        }
    }

    private void rodarConexao(Conexao c, List<Item> itens, boolean ler) {
        if (!repositorio.ocupar(c, RESERVA_EM_SEGUNDOS)) {
            repositorio.devolver(itens);
            return;
        }
        try {
            // Relida já ocupada: a da lista pode ser de antes da rodada anterior.
            Conexao atual = repositorio.porId(c.consultoriaId(), c.id()).filter(Conexao::conectada).orElse(null);
            if (atual != null) {
                sincronizar(atual, itens, ler);
            }
        } finally {
            repositorio.liberar(c);
        }
    }

    private void sincronizar(Conexao c, List<Item> itens, boolean ler) {
        String acesso;
        try {
            acesso = google.renovar(servico.decifrar(c));
        } catch (GoogleCliente.Revogado e) {
            repositorio.interromper(c, e.getMessage(), true);
            servico.esquecerDasOutras(c.id());
            repositorio.marcarFalha(c, FalhaDoGoogle.REVOGADO);
            return;
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda não sincronizado ({}).", GoogleAgendaService.motivo(e));
            itens.forEach(this::falhou);
            if (ler) {
                repositorio.adiarLeitura(c, intervaloDeLeitura);
                repositorio.marcarFalha(c, FalhaDoGoogle.GOOGLE_FORA);
            }
            return;
        }
        List<Item> enviar = itens;
        if (ler || itens.stream().anyMatch(GoogleAgendaSincronizacao::pessoal)) {
            // Criar evento pede AGENDA_ALTERAR: sem ela a sincronização é só de ida.
            Leitura leitura = podeTrazer(c) ? ler(c, acesso) : null;
            if (leitura == null) {
                repositorio.adiarLeitura(c, intervaloDeLeitura);
            } else if (leitura == Leitura.ACABOU) {
                return;
            } else if (leitura != Leitura.FEITA) {
                // Sem saber o que mudou lá, o evento pessoal não é enviado por cima; com o Google fora, nada é.
                Map<Boolean, List<Item>> partes = itens.stream().collect(Collectors.partitioningBy(
                        i -> leitura == Leitura.GOOGLE_FORA || pessoal(i)));
                partes.get(true).forEach(this::falhou);
                enviar = partes.get(false);
            }
        }
        enviar(c, acesso, enviar);
    }

    private static boolean pessoal(Item item) {
        return "EVENTO".equals(item.origem()) || "OCORRENCIA".equals(item.origem());
    }

    private Leitura ler(Conexao c, String acesso) {
        repositorio.adiarLeitura(c, intervaloDeLeitura);
        try {
            volta.ler(c, acesso);
            repositorio.limparFalha(c,
                    List.of(FalhaDoGoogle.GOOGLE_FORA, FalhaDoGoogle.LEITURA, FalhaDoGoogle.CONTA_RECUSADA));
            return Leitura.FEITA;
        } catch (GoogleCliente.AgendaNaoEncontrada e) {
            agendaApagada(c);
            return Leitura.ACABOU;
        } catch (GoogleCliente.Indisponivel e) {
            LOG.warn("Google Agenda não lido ({}).", e.getMessage());
            repositorio.marcarFalha(c, FalhaDoGoogle.GOOGLE_FORA);
            return Leitura.GOOGLE_FORA;
        } catch (GoogleCliente.ContaRecusada e) {
            repositorio.marcarFalha(c, FalhaDoGoogle.CONTA_RECUSADA);
            return Leitura.FALHOU;
        } catch (RuntimeException e) {
            // Só a classe ou o motivo curto: a mensagem de um erro de banco poderia trazer título ou local.
            LOG.warn("Google Agenda não lido ({}).", GoogleAgendaService.motivo(e));
            repositorio.marcarFalha(c, FalhaDoGoogle.LEITURA);
            return Leitura.FALHOU;
        }
    }

    private void agendaApagada(Conexao c) {
        servico.revogarSemFalhar(servico.decifrar(c));
        servico.revogarDasOutras(c);
        repositorio.interromper(c, "AGENDA_APAGADA", false);
        servico.esquecerDasOutras(c.id());
        repositorio.marcarFalha(c, FalhaDoGoogle.AGENDA_APAGADA);
    }

    private void falhou(Item item) {
        if (repositorio.falhou(item, TENTATIVAS)) {
            repositorio.porId(item.consultoriaId(), item.conexaoId())
                    .ifPresent(c -> repositorio.marcarFalha(c, FalhaDoGoogle.FALHA_NO_ENVIO));
        }
    }

    private void enviar(Conexao c, String acesso, List<Item> itens) {
        for (int i = 0; i < itens.size(); i++) {
            Item item = itens.get(i);
            try {
                // A leitura de agora pode ter resolvido o item (o do Google era o mais recente): aí ele já saiu da fila.
                if (repositorio.naFila(c, item.compromissoId())) {
                    enviar(c, acesso, item);
                    repositorio.concluir(item);
                }
            } catch (GoogleCliente.AgendaNaoEncontrada e) {
                agendaApagada(c);
                return;
            } catch (GoogleCliente.Indisponivel e) {
                // Google fora ou lento: não gasta o tempo máximo em cada item restante desta conexão.
                LOG.warn("Google Agenda não sincronizado ({}).", e.getMessage());
                itens.subList(i, itens.size()).forEach(this::falhou);
                return;
            } catch (RuntimeException e) {
                LOG.warn("Google Agenda não sincronizado ({}).", GoogleAgendaService.motivo(e));
                falhou(item);
            }
        }
    }

    private void enviar(Conexao c, String acesso, Item item) {
        UUID id = item.compromissoId();
        Vinculo v = repositorio.vinculoDoItem(c, id).orElse(null);
        if (v != null && "FORA".equals(v.origem())) {
            // Cópia só de leitura: nada volta ao Google. Apagada aqui, só o vínculo sai.
            if (repositorio.origemDoItem(c, id).isEmpty()) {
                repositorio.removerVinculo(c, v.eventoId());
            }
            return;
        }
        String eventoId = v != null ? v.eventoId() : id.toString().replace("-", "");
        GoogleCliente.Evento evento = evento(c, item, eventoId, v).orElse(null);
        if (evento == null) {
            // O id pode já ser de outro item (um evento que virou cópia só de leitura): aí não é nosso para apagar.
            if (v != null || repositorio.vinculo(c, eventoId).isEmpty()) {
                if (v != null) {
                    repositorio.gravarVinculo(c, v.com(null));
                }
                google.apagarEvento(acesso, c.agendaId(), eventoId);
                repositorio.removerVinculo(c, eventoId);
                repositorio.removerDivergencia(c, id);
            }
            return;
        }
        RetratoDoGoogle retrato = RetratoDoGoogle.de(evento);
        // Com o título desligado ou mascarado ("Reserva"), o que nasceu lá mantém o título de lá: nada o substitui.
        if (pessoal(item) && v != null && v.nasceuNoGoogle()
                && (!c.mostrarTitulo() || "Reserva".equals(evento.titulo()))) {
            evento = new GoogleCliente.Evento(evento.id(), null, evento.local(), evento.descricao(), evento.inicio(),
                    evento.fim(), evento.recorrencia());
            retrato = new RetratoDoGoogle(v.retrato() == null ? retrato.titulo() : v.retrato().titulo(), retrato.local(),
                    retrato.quando());
        }
        if (v != null && retrato.equals(v.retrato())) {
            return;
        }
        // Se o Google aplicar e a resposta se perder, sem retrato a próxima leitura não toma o nosso envio por mudança de lá.
        if (v != null && !v.nasceuNoGoogle() && v.serieId() == null) {
            repositorio.gravarVinculo(c, v.com(null));
        }
        // O que nasceu lá (ou é uma ocorrência de lá) só é retocado: a descrição e os convidados de lá ficam.
        if (v != null && (v.nasceuNoGoogle() || v.serieId() != null)) {
            google.alterarEvento(acesso, c.agendaId(), evento, v.serieId() != null);
        } else {
            google.gravarEvento(acesso, c.agendaId(), evento);
        }
        repositorio.gravarVinculo(c, new Vinculo(eventoId, item.origem(), id, v != null && v.nasceuNoGoogle(),
                v == null ? null : v.serieId(), retrato));
        repositorio.removerDivergencia(c, id);
    }

    /** O que deve estar no Google deste membro, pelo estado atual; vazio = não deve estar. */
    private Optional<GoogleCliente.Evento> evento(Conexao c, Item item, String eventoId, Vinculo v) {
        UUID consultoria = c.consultoriaId();
        UUID id = item.compromissoId();
        return switch (item.origem()) {
            case "EVENTO" -> repositorio.serie(consultoria, c.usuarioId(), id).flatMap(s -> {
                boolean mostrar = c.mostrarTitulo();
                Set<LocalDate> instancias = repositorio.diasQueSaoInstancia(c, id);
                List<Excecao> excecoes = repositorio.excecoes(consultoria, id).stream()
                        .filter(x -> !instancias.contains(x.dataOriginal())).map(x -> mostrar ? x : x.semTitulo()).toList();
                return EventosDoGoogle.temOcorrencia(s, excecoes)
                        ? Optional.of(EventosDoGoogle.serie(eventoId, mostrar ? s : s.semTitulo(), excecoes))
                        : Optional.empty();
            });
            case "OCORRENCIA" -> ocorrencia(c, id, eventoId, v);
            case "RETORNO" -> repositorio.retorno(consultoria, c.usuarioId(), id)
                    .map(data -> EventosDoGoogle.retorno(eventoId, data));
            default -> repositorio.compromisso(consultoria, c.usuarioId(), id)
                    .map(k -> EventosDoGoogle.compromisso(eventoId, k));
        };
    }

    private Optional<GoogleCliente.Evento> ocorrencia(Conexao c, UUID id, String eventoId, Vinculo v) {
        boolean instancia = v != null && v.serieId() != null;
        var o = repositorio.ocorrencia(c.consultoriaId(), c.usuarioId(), id).orElse(null);
        if (o == null) {
            return instancia ? instanciaDeVolta(c, v) : Optional.empty();
        }
        boolean mostrar = c.mostrarTitulo();
        Excecao x = mostrar ? o.excecao() : o.excecao().semTitulo();
        if (x.cancelada() || !(instancia || EventosDoGoogle.muda(x))) {
            return Optional.empty();
        }
        return Optional.of(EventosDoGoogle.ocorrencia(eventoId, mostrar ? o.serie() : o.serie().semTitulo(), x));
    }

    /** A alteração de uma instância foi desfeita no app: ela volta aos valores da série, em vez de sumir do Google. */
    private Optional<GoogleCliente.Evento> instanciaDeVolta(Conexao c, Vinculo v) {
        Vinculo pai = repositorio.vinculo(c, v.serieId()).orElse(null);
        if (pai == null || pai.itemId() == null) {
            return Optional.empty();
        }
        // O id de uma instância é {pai}_AAAAMMDD ou {pai}_AAAAMMDDTHHMMSSZ (o início que a regra previa).
        String inicio = v.eventoId().substring(v.eventoId().lastIndexOf('_') + 1);
        LocalDate dia = inicio.length() == 8 ? LocalDate.parse(inicio, DateTimeFormatter.BASIC_ISO_DATE)
                : LocalDateTime.parse(inicio, DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'")).toInstant(ZoneOffset.UTC)
                        .atZone(Fuso.BRASILIA).toLocalDate();
        return repositorio.serie(c.consultoriaId(), c.usuarioId(), pai.itemId())
                .filter(s -> !"NENHUMA".equals(s.recorrencia()) && RecorrenciaDeEvento.temNoDia(s.data(),
                        TipoDeRecorrencia.valueOf(s.recorrencia()), s.dias(), s.ate(), s.vezes(), dia))
                .map(s -> EventosDoGoogle.ocorrencia(v.eventoId(), c.mostrarTitulo() ? s : s.semTitulo(),
                        new Excecao(dia, false, null, null, null, null, null, null)));
    }

    boolean podeTrazer(Conexao c) {
        return permissoesDe(c).contains("AGENDA_ALTERAR");
    }

    /** Permissão vem do banco: quem perdeu a Agenda deixa de recebê-la no Google. Desativado = nenhuma. */
    private Set<String> permissoesDe(Conexao c) {
        return TenantContext.executarComo(c.consultoriaId(), () -> transacao.execute(s -> usuarios.findById(c.usuarioId())
                .filter(u -> c.consultoriaId().equals(u.getConsultoriaId()) && u.isAtivo())
                .map(u -> Set.copyOf(permissoes.codigos(u))).orElse(Set.of())));
    }
}
