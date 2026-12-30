package br.com.treinos.api.googleagenda;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Compromisso;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Conexao;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Divergencia;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Vinculo;
import br.com.treinos.api.googleagenda.GoogleAgendaService.Situacao;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * O que a tela do Google Agenda mostra e faz, sempre do membro da sessão. Separado de {@link GoogleAgendaService} para a
 * sincronização poder usar aquele sem ciclo.
 */
@Service
public class GoogleAgendaTelaService {

    /** A última falha, para a tela: o que houve, o que fazer e o código curto do registro. */
    public record Falha(String codigo, String tipo, String mensagem, String oQueFazer) { }

    /** "Mostrar minhas outras agendas". */
    public record OutrasAgendas(boolean ligadas) { }

    /**
     * {@code sincronizaDeVolta} falso = sem {@code AGENDA_ALTERAR}: o que mudar no Google não entra no app.
     * {@code outrasAgendas} nulo = a opção não existe para esta consultoria (a tela não a mostra).
     */
    public record ConexaoNaTela(Situacao situacao, Instant conectadoEm, Instant sincronizadoEm, boolean mostrarTitulo,
                           boolean sincronizaDeVolta, int mudancas, Falha falha, OutrasAgendas outrasAgendas) { }

    /** Só data e horário (e o local do compromisso): o nome do aluno a tela busca pela rota do compromisso. */
    public record Horario(LocalDate data, LocalTime hora, Integer duracaoMinutos, String local) { }

    /** {@code depois} nulo = apagado no Google. */
    public record Mudanca(UUID id, String origem, String tipo, boolean apagado, Horario antes, Horario depois) { }

    /** Ids dos itens do app que estão no Google e, dentre os eventos, os que só se editam lá. */
    public record Itens(List<UUID> sincronizados, List<UUID> somenteNoGoogle) { }

    public record Recusa(String codigo, String mensagem, String oQueFazer) { }

    private final GoogleAgendaRepositorio repositorio;
    private final GoogleAgendaService servico;
    private final GoogleAgendaSincronizacao sincronizacao;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    GoogleAgendaTelaService(GoogleAgendaRepositorio repositorio, GoogleAgendaService servico,
                            GoogleAgendaSincronizacao sincronizacao, Auditoria auditoria,
                            PlatformTransactionManager transacoes) {
        this.repositorio = repositorio;
        this.servico = servico;
        this.sincronizacao = sincronizacao;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    public ConexaoNaTela conexao(UUID consultoriaId, UUID usuarioId) {
        Situacao situacao = servico.situacao(consultoriaId, usuarioId);
        Conexao c = repositorio.doUsuario(consultoriaId, usuarioId).orElse(null);
        boolean liberadas = servico.outrasLiberadas(consultoriaId);
        if (c == null) {
            return new ConexaoNaTela(situacao, null, null, true, false, 0, null,
                    liberadas ? new OutrasAgendas(false) : null);
        }
        Falha falha = c.falha() == null ? null : falha(c);
        boolean ligada = c.conectada();
        return new ConexaoNaTela(situacao, ligada ? c.conectadoEm() : null, c.sincronizadoEm(), c.mostrarTitulo(),
                ligada && sincronizacao.podeTrazer(c), ligada ? pendentes(c).size() : 0, falha,
                liberadas ? new OutrasAgendas(ligada && c.outrasToken() != null) : null);
    }

    public ConexaoNaTela preferir(UUID consultoriaId, UUID usuarioId, boolean mostrarTitulo) {
        repositorio.doUsuario(consultoriaId, usuarioId).filter(c -> c.mostrarTitulo() != mostrarTitulo)
                .ifPresent(c -> transacao.executeWithoutResult(s -> {
                    repositorio.preferirTitulo(c, mostrarTitulo);
                    auditoria.registrarEvento("GOOGLE_AGENDA_ALTERADA", "GOOGLE_AGENDA", c.id(), mostrarTitulo
                            ? "Passou a mostrar no Google o título dos eventos pessoais."
                            : "Deixou de mostrar no Google o título dos eventos pessoais.");
                }));
        return conexao(consultoriaId, usuarioId);
    }

    /** "Sincronizar agora" e abrir a Agenda: repetido em menos de 30 s não chama o Google. */
    public ConexaoNaTela sincronizar(UUID consultoriaId, UUID usuarioId) {
        repositorio.doUsuario(consultoriaId, usuarioId).filter(Conexao::conectada).ifPresent(sincronizacao::agora);
        return conexao(consultoriaId, usuarioId);
    }

    public List<Mudanca> mudancas(UUID consultoriaId, UUID usuarioId) {
        return repositorio.doUsuario(consultoriaId, usuarioId).filter(Conexao::conectada).map(this::pendentes)
                .orElseGet(List::of);
    }

    /** "Manter": o app volta a mandar o dele para o Google. */
    public void manter(UUID consultoriaId, UUID usuarioId, UUID itemId) {
        Conexao c = repositorio.doUsuario(consultoriaId, usuarioId).filter(Conexao::conectada)
                .orElseThrow(GoogleAgendaTelaService::semMudanca);
        Vinculo v = repositorio.vinculoDoItem(c, itemId)
                .filter(x -> repositorio.divergencias(c).stream().anyMatch(d -> d.itemId().equals(itemId)))
                .orElseThrow(GoogleAgendaTelaService::semMudanca);
        transacao.executeWithoutResult(s -> {
            repositorio.gravarVinculo(c, v.com(null));
            repositorio.enfileirar(c, itemId, v.origem());
            repositorio.removerDivergencia(c, itemId);
            auditoria.registrarEvento("GOOGLE_AGENDA_ALTERADA", "GOOGLE_AGENDA", c.id(),
                    "Manteve o horário do app no lugar do que mudou no Google.");
        });
    }

    public Itens itens(UUID consultoriaId, UUID usuarioId) {
        List<UUID> sincronizados = new ArrayList<>();
        List<UUID> somenteNoGoogle = new ArrayList<>();
        repositorio.doUsuario(consultoriaId, usuarioId).filter(Conexao::conectada).ifPresent(c -> repositorio
                .vinculosComItem(c)
                .forEach(v -> ("FORA".equals(v.origem()) ? somenteNoGoogle : sincronizados).add(v.itemId())));
        return new Itens(sincronizados, somenteNoGoogle);
    }

    /** O Google devolveu a pessoa com erro em vez do código: explica e registra com o código curto. */
    public Recusa recusa(UUID consultoriaId, UUID usuarioId, String motivo) {
        String mensagem = "O Google não concluiu a conexão.";
        String oQueFazer = "Toque em Conectar de novo. Se continuar, mande este código ao suporte.";
        if ("access_denied".equals(motivo)) {
            mensagem = "A permissão não foi dada no Google.";
            oQueFazer = "Toque em Conectar de novo e autorize o acesso.";
        } else if ("admin_policy_enforced".equals(motivo) || "org_internal".equals(motivo)) {
            mensagem = "Esta conta do Google, de empresa ou escola, não permite este app.";
            oQueFazer = "Conecte uma conta pessoal do Google ou peça ao administrador da sua conta para liberar.";
        }
        repositorio.abandonarEstado(consultoriaId, usuarioId);
        return new Recusa(repositorio.registrarErro(consultoriaId, usuarioId, "RECUSA_" + motivo), mensagem, oQueFazer);
    }

    private Falha falha(Conexao c) {
        FalhaDoGoogle f = FalhaDoGoogle.valueOf(c.falha());
        return new Falha(c.falhaCodigo(), f.name(), f.mensagem, f.oQueFazer);
    }

    /** Só o que ainda difere do app: quem aplicou a mudança (ou mudou o item) deixa de ver a pendência. */
    private List<Mudanca> pendentes(Conexao c) {
        List<Mudanca> lista = new ArrayList<>();
        for (Divergencia d : repositorio.divergencias(c)) {
            boolean retorno = "RETORNO".equals(d.origem());
            String tipo = "RETORNO";
            Optional<Horario> antes;
            if (retorno) {
                antes = repositorio.retorno(c.consultoriaId(), c.usuarioId(), d.itemId())
                        .map(data -> new Horario(data, null, null, null));
            } else {
                Optional<Compromisso> k = repositorio.compromisso(c.consultoriaId(), c.usuarioId(), d.itemId());
                tipo = k.map(Compromisso::tipo).orElse(null);
                antes = k.map(GoogleAgendaTelaService::horario);
            }
            if (antes.isEmpty()) {
                continue;
            }
            Horario depois = d.apagado() ? null : new Horario(d.data(), d.hora(), d.duracao(), d.local());
            if (!Objects.equals(antes.get(), depois)) {
                lista.add(new Mudanca(d.itemId(), d.origem(), tipo, d.apagado(), antes.get(), depois));
            }
        }
        return lista;
    }

    private static Horario horario(Compromisso k) {
        ZonedDateTime inicio = k.inicio().atZone(Fuso.BRASILIA);
        String local = k.local() == null || k.local().isBlank() ? null
                : k.local().substring(0, Math.min(k.local().length(), 120));
        return new Horario(inicio.toLocalDate(), inicio.toLocalTime().truncatedTo(ChronoUnit.MINUTES),
                (int) ChronoUnit.MINUTES.between(k.inicio(), k.fim()), local);
    }

    private static NaoEncontradoException semMudanca() {
        return new NaoEncontradoException("Mudança não encontrada.");
    }
}
