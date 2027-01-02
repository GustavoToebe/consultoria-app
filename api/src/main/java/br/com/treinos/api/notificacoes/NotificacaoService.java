package br.com.treinos.api.notificacoes;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.notificacoes.ComunicadoRepositorio.Visivel;
import br.com.treinos.api.novidades.NovidadesService;
import br.com.treinos.api.novidades.NovidadesService.Estado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * O sino de cada usuário (treinador ou aluno): os avisos que o sistema grava ({@code notificacao}, chamado pelo {@code PushService} e
 * pelo {@code ExameService} na transação do evento) e os comunicados da Central ({@code comunicado}, buscados por {@link ComunicadosDaCentral}), numa lista
 * só, mais novos primeiro. As novidades do treinador ficam no estado que já existe ({@link NovidadesService}); o conteúdo delas mora no
 * app, então a lista só devolve esse estado para o app somar e mostrar. Tudo é sempre do usuário da sessão: o id de outro usuário (ou de
 * outra consultoria) responde 404.
 */
@Service
public class NotificacaoService {

    public static final String ORIGEM_AVISO = "NOTIFICACAO";
    public static final String ORIGEM_COMUNICADO = "COMUNICADO";
    static final String TIPO_COMUNICADO = "COMUNICADO";
    static final int LIMITE_PADRAO = 30;
    static final int LIMITE_MAXIMO = 100;
    /** Um dia depois de qualquer data real: "sem cursor" é "antes disto". */
    static final Instant SEM_CURSOR = Instant.parse("9999-01-01T00:00:00Z");
    /** O menor id possível: sem {@code antesId}, {@code id < ID_MINIMO} nunca vale e o corte fica só por data (estrito). */
    static final UUID ID_MINIMO = new UUID(0L, 0L);
    /**
     * A ordem da lista: data e id decrescentes. O id vai pela forma textual (hexadecimal minúsculo de largura fixa), que ordena como o
     * {@code uuid} do Postgres (byte a byte sem sinal); {@code UUID.compareTo} do Java compara com sinal e discordaria do {@code id < :antesId}.
     */
    static final Comparator<Item> POR_DATA_E_ID = Comparator.comparing(Item::criadaEm).thenComparing(i -> i.id().toString()).reversed();

    /** Um item do sino: aviso do sistema ou comunicado. {@code corpo} (Markdown limitado) só no comunicado; {@code texto} é o resumo. */
    public record Item(UUID id, String origem, String tipo, String titulo, String texto, String corpo, String destino, boolean urgente,
                       Instant criadaEm, boolean lida) { }

    /** {@code novidades} só para o treinador (estado das vistas e do "Ver amanhã"); o aluno recebe nulo. */
    public record Lista(List<Item> itens, long naoLidas, Estado novidades) { }

    public record Contagem(long naoLidas) { }

    /** {@code GET|PUT /notificacoes/preferencias}: o que o membro quer ver no sino. No {@code PUT}, campo ausente mantém. */
    public record PreferenciasDoSino(Boolean atraso, Boolean mensagem, Boolean contrato, Boolean cobrancaPaga, Boolean interessado) { }

    /** Avisos do financeiro do aluno: quem perdeu {@code ALUNO_LER} ou {@code FINANCEIRO_LER} depois do aviso deixa de vê-los e de contá-los. */
    private static final List<String> TIPOS_DO_FINANCEIRO = List.of("COBRANCA_ATRASADA", "ACESSO_PAUSADO");
    /** Nenhum tipo se chama assim: o {@code not in} da consulta nunca recebe lista vazia. */
    private static final List<String> TIPOS_DA_ATENCAO = List.of("ATUALIZACAO_ATENCAO", "NOTA_NO_TREINO");
    private static final List<String> TIPOS_DA_INSCRICAO =
            List.of("INSCRICAO_NOVA", "INSCRICAO_PAGA", "RETORNOS_DO_DIA", "INSCRICAO_RECEBIDA");
    private static final List<String> NENHUM_OCULTO = List.of("-");

    private static final Set<String> PAPEIS = Set.of(Papel.TREINADOR.name(), Papel.ALUNO.name());

    private final NotificacaoJpaRepository avisos;
    private final NotificacaoRepositorio gravacao;
    private final ComunicadoRepositorio comunicados;
    private final NovidadesService novidades;
    private final UsuarioRepository usuarios;
    private final Auditoria auditoria;

    NotificacaoService(NotificacaoJpaRepository avisos, NotificacaoRepositorio gravacao, ComunicadoRepositorio comunicados,
                       NovidadesService novidades, UsuarioRepository usuarios, Auditoria auditoria) {
        this.usuarios = usuarios;
        this.auditoria = auditoria;
        this.avisos = avisos;
        this.gravacao = gravacao;
        this.comunicados = comunicados;
        this.novidades = novidades;
    }

    /**
     * Grava o aviso do aluno na MESMA transação do evento. Idempotente pela {@code chave} de origem: o mesmo evento reenviado não duplica.
     * Sem destinatário (aluno inativo, anonimizado ou sem acesso) não grava nada. Devolve se a linha entrou.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean registrarParaAluno(UUID consultoriaId, UUID alunoId, String tipo, String titulo, String texto, String destino, String chave) {
        return gravacao.registrarParaAluno(consultoriaId, alunoId, tipo, titulo, texto, destino, chave);
    }

    /** Como {@link #registrarParaAluno}, para um membro ATIVO da equipe (quem chama já conferiu permissões e papel). */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean registrarParaMembro(UUID consultoriaId, UUID usuarioId, String tipo, String titulo, String texto, String destino, String chave) {
        return gravacao.registrarParaMembro(consultoriaId, usuarioId, tipo, titulo, texto, destino, chave);
    }

    /** Algum usuário da consultoria já tem este aviso no sino (a {@code chave} é a da origem). */
    @Transactional(readOnly = true)
    public boolean jaAvisou(UUID consultoriaId, String tipo, String chave) {
        return gravacao.existe(consultoriaId, tipo, chave);
    }

    /**
     * A lista unificada: avisos e comunicados do usuário, mais novos primeiro (data e, no empate, id decrescentes), até {@code limite}
     * itens depois do cursor. O cursor é a data e o id do último item da página anterior ({@code antes}, {@code antesId}): vale
     * {@code data < antes OR (data = antes AND id < antesId)}, então itens de mesma data não se perdem entre páginas. {@code antes} sem
     * {@code antesId} corta estrito ({@code data < antes}); {@code antesId} sem {@code antes} é ignorado. Cada origem devolve os seus
     * {@code limite} primeiros depois do cursor, na mesma ordem total (o id é comparado como no Postgres, byte a byte sem sinal: ver
     * {@link #POR_DATA_E_ID}); a mescla pega os {@code limite} primeiros, o que basta porque nenhuma origem pode ter mais de
     * {@code limite} itens entre os {@code limite} primeiros da lista unificada. Sessão de suporte não tem sino: lista vazia, e marcar não
     * grava nada.
     */
    @Transactional(readOnly = true)
    public Lista listar(UUID usuarioId, String papel, boolean suporte, Integer limite, Instant antes, UUID antesId) {
        if (suporte) {
            return new Lista(List.of(), 0, null);
        }
        String publico = publicoDe(papel);
        UUID consultoriaId = TenantContext.get();
        int quantos = limite == null ? LIMITE_PADRAO : Math.max(1, Math.min(limite, LIMITE_MAXIMO));
        Instant corte = antes == null ? SEM_CURSOR : antes;
        UUID corteId = antes == null || antesId == null ? ID_MINIMO : antesId;
        Instant agora = Instant.now();
        List<Item> itens = new ArrayList<>();
        avisos.recentes(usuarioId, tiposOcultos(usuarioId), corte, corteId, PageRequest.of(0, quantos)).forEach(n -> itens.add(new Item(n.getId(), ORIGEM_AVISO, n.getTipo(),
                n.getTitulo(), n.getTexto(), null, n.getDestino(), false, n.getCriadaEm(), n.getLidaEm() != null)));
        for (Visivel c : comunicados.visiveis(consultoriaId, usuarioId, publico, agora, corte, corteId, quantos)) {
            itens.add(new Item(c.id(), ORIGEM_COMUNICADO, TIPO_COMUNICADO, c.titulo(), c.resumo(), c.corpo(), c.destino(), c.urgente(),
                    c.publicarEm(), c.lido()));
        }
        itens.sort(POR_DATA_E_ID);
        List<Item> pagina = itens.size() > quantos ? itens.subList(0, quantos) : itens;
        Estado estado = Papel.TREINADOR.name().equals(papel) ? novidades.estado(usuarioId) : null;
        return new Lista(List.copyOf(pagina), naoLidas(consultoriaId, usuarioId, publico, agora), estado);
    }

    /** Avisos e comunicados ainda não lidos; as novidades não vistas o app soma do que já tem. */
    @Transactional(readOnly = true)
    public Contagem contar(UUID usuarioId, String papel, boolean suporte) {
        if (suporte) {
            return new Contagem(0);
        }
        return new Contagem(naoLidas(TenantContext.get(), usuarioId, publicoDe(papel), Instant.now()));
    }

    /** Marca um item (aviso ou comunicado) como lido. Idempotente; item de outro usuário, de outra consultoria ou inexistente é 404. */
    @Transactional
    public void marcarLida(UUID usuarioId, String papel, boolean suporte, UUID id) {
        if (suporte) {
            throw new NaoEncontradoException("Notificação não encontrada.");
        }
        Instant agora = Instant.now();
        if (ehAviso(usuarioId, papel, id, agora)) {
            avisos.marcarLida(id, usuarioId, agora);
        } else {
            comunicados.marcarLido(TenantContext.get(), usuarioId, id);
        }
    }

    /** "Marcar como não lida": desfaz {@link #marcarLida}, com as mesmas regras (idempotente; o que não é do usuário é 404). */
    @Transactional
    public void desmarcarLida(UUID usuarioId, String papel, boolean suporte, UUID id) {
        if (suporte) {
            throw new NaoEncontradoException("Notificação não encontrada.");
        }
        if (ehAviso(usuarioId, papel, id, Instant.now())) {
            avisos.desmarcarLida(id, usuarioId);
        } else {
            comunicados.desmarcarLido(TenantContext.get(), usuarioId, id);
        }
    }

    /** Verdadeiro = aviso do usuário que a sessão vê; falso = comunicado visível; nenhum dos dois é 404. */
    private boolean ehAviso(UUID usuarioId, String papel, UUID id, Instant agora) {
        List<String> ocultos = tiposOcultos(usuarioId);
        if (avisos.findByIdAndUsuarioId(id, usuarioId).filter(n -> !ocultos.contains(n.getTipo())).isPresent()) {
            return true;
        }
        if (!comunicados.visivel(id, publicoDe(papel), agora)) {
            throw new NaoEncontradoException("Notificação não encontrada.");
        }
        return false;
    }

    /** "Marcar todas como lidas": os avisos e os comunicados visíveis do usuário. As novidades têm a rota delas ({@code /novidades/vistas}). */
    @Transactional
    public void marcarTodas(UUID usuarioId, String papel, boolean suporte) {
        if (suporte) {
            return;
        }
        Instant agora = Instant.now();
        avisos.marcarTodas(usuarioId, tiposOcultos(usuarioId), agora);
        comunicados.marcarTodosLidos(TenantContext.get(), usuarioId, publicoDe(papel), agora);
    }

    private long naoLidas(UUID consultoriaId, UUID usuarioId, String publico, Instant agora) {
        return avisos.naoLidas(usuarioId, tiposOcultos(usuarioId)) + comunicados.naoLidos(consultoriaId, usuarioId, publico, agora);
    }

    @Transactional(readOnly = true)
    public PreferenciasDoSino preferencias(UUID usuarioId) {
        return preferenciasDe(daSessao(usuarios.findById(usuarioId)));
    }

    /** Campo ausente mantém; sem mudança não grava nem audita. */
    @Transactional
    public PreferenciasDoSino alterarPreferencias(UUID usuarioId, PreferenciasDoSino novas) {
        Usuario u = daSessao(usuarios.buscarParaAlterar(usuarioId));
        PreferenciasDoSino antes = preferenciasDe(u);
        u.alterarSino(ou(novas.atraso(), antes.atraso()), ou(novas.mensagem(), antes.mensagem()), ou(novas.contrato(), antes.contrato()),
                ou(novas.cobrancaPaga(), antes.cobrancaPaga()), ou(novas.interessado(), antes.interessado()));
        PreferenciasDoSino depois = preferenciasDe(u);
        if (!depois.equals(antes)) {
            auditoria.registrarEvento("SINO_ALTERADO", "USUARIO", u.getId(), "Alterou o que aparece no sino.");
        }
        return depois;
    }

    private static boolean ou(Boolean novo, boolean atual) {
        return novo == null ? atual : novo;
    }

    private static PreferenciasDoSino preferenciasDe(Usuario u) {
        return new PreferenciasDoSino(u.isSinoAtraso(), u.isSinoMensagem(), u.isSinoContrato(), u.isSinoCobrancaPaga(), u.isSinoInteressado());
    }

    private static Usuario daSessao(Optional<Usuario> u) {
        return u.filter(x -> x.getConsultoriaId().equals(TenantContext.get()))
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
    }

    /** As permissões da sessão são relidas do banco a cada pedido. O aluno nunca recebe estes tipos, então para ele tanto faz. */
    private List<String> tiposOcultos(UUID usuarioId) {
        List<String> ocultos = new ArrayList<>(NENHUM_OCULTO);
        if (!AcessoAtual.pode("ALUNO_LER") || !AcessoAtual.pode("FINANCEIRO_LER")) {
            ocultos.addAll(TIPOS_DO_FINANCEIRO);
        }
        // Dizem qual aluno escreveu nota ou enviou atualização: só com as permissões de quem os recebe.
        if (!AcessoAtual.pode("ATUALIZACAO_LER") || !AcessoAtual.pode("ALUNO_SENSIVEL_LER")) {
            ocultos.addAll(TIPOS_DA_ATENCAO);
        }
        if (!AcessoAtual.pode("INSCRICAO_LER")) {
            ocultos.addAll(TIPOS_DA_INSCRICAO);
        }
        if (!AcessoAtual.pode("ALUNO_LER")) {
            ocultos.add("ALUNO_RECEBIDO");
        }
        Optional<Usuario> dono = usuarios.findById(usuarioId);
        for (AvisoDoSino aviso : AvisoDoSino.values()) {
            boolean podeVer = aviso.permissoes().stream().allMatch(AcessoAtual::pode);
            if (!podeVer || !dono.map(aviso::ligado).orElse(true)) {
                ocultos.addAll(aviso.tipos());
            }
        }
        // Quem não lê a conversa também não vê o pedido de revisão (que não tem interruptor).
        if (!AvisoDoSino.MENSAGEM.permissoes().stream().allMatch(AcessoAtual::pode)) {
            ocultos.add("AUTOMACAO_REVISAR");
        }
        return ocultos;
    }

    /** O público do comunicado que o papel enxerga (além de TODOS). Papel desconhecido é erro de programação, não dado do cliente. */
    private static String publicoDe(String papel) {
        if (!PAPEIS.contains(papel)) {
            throw new IllegalArgumentException("Papel sem sino.");
        }
        return papel;
    }
}
