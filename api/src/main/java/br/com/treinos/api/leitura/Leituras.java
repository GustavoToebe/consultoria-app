package br.com.treinos.api.leitura;

import br.com.plataforma.comum.web.ApiException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * O motor da leitura única: grava a linha, lê em segundo plano (fila por consultoria, permissão conferida de novo) e
 * guarda só a proposta. Cada linha é de uma leitura, então uma velha nunca grava por cima de outra. Cancelar apaga a
 * linha e interrompe a tarefa; só quem pediu enxerga a dele (404 para os demais).
 */
@Component
public class Leituras {

    private static final Logger LOG = LoggerFactory.getLogger(Leituras.class);
    static final int POR_CONSULTORIA = 2;
    /** Cada leitura em andamento segura o arquivo na memória: este é o teto por pessoa. */
    static final int EM_ANDAMENTO_POR_USUARIO = 3;
    // shortcut: servidor reiniciado no meio só aparece como falha depois deste tempo (15 min da IA + fila), trocar por lease.
    static final Duration TEMPO_MAXIMO = Duration.ofMinutes(45);

    private final LeituraRepository repositorio;
    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final ConsultoriaRepository consultorias;
    private final JsonMapper json;
    private final TransactionTemplate transacao;
    private final FilaPorConsultoria fila = new FilaPorConsultoria(POR_CONSULTORIA);
    private final Map<UUID, Thread> emCurso = new ConcurrentHashMap<>();

    public Leituras(LeituraRepository repositorio, UsuarioRepository usuarios, PermissoesDoUsuario permissoes,
                    ConsultoriaRepository consultorias, JsonMapper json, PlatformTransactionManager transacoes) {
        this.repositorio = repositorio;
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.consultorias = consultorias;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /**
     * Cria a leitura e a põe na fila. {@code trabalho} recebe quem anuncia a etapa e devolve a proposta; {@code pode} confere
     * de novo, na hora de ler, as permissões atuais de quem pediu. Chamar fora de transação.
     */
    public LeituraDto iniciar(Alvo alvo, UUID usuarioId, UUID alunoId, Predicate<Set<String>> pode,
                              Function<Consumer<String>, Object> trabalho) {
        UUID consultoriaId = TenantContext.get();
        Leitura nova = transacao.execute(status -> {
            if (repositorio.countByUsuarioIdAndEstadoInAndCriadaEmAfter(usuarioId,
                    List.of(Leitura.Estado.NA_FILA, Leitura.Estado.LENDO), Instant.now().minus(TEMPO_MAXIMO))
                    >= EM_ANDAMENTO_POR_USUARIO) {
                throw new ConflictException("Espere as leituras em andamento terminarem.", "LEITURAS_EM_ANDAMENTO");
            }
            return repositorio.saveAndFlush(new Leitura(usuarioId, alunoId, alvo, Instant.now()));
        });
        LeituraDto dto = dto(nova);
        UUID id = nova.getId();
        emCurso.put(id, fila.entrar(consultoriaId, () -> executar(consultoriaId, id, usuarioId, pode, trabalho)));
        return dto;
    }

    private void executar(UUID consultoriaId, UUID id, UUID usuarioId, Predicate<Set<String>> pode,
                          Function<Consumer<String>, Object> trabalho) {
        try {
            TenantContext.executarComo(consultoriaId, () -> {
                try {
                    Boolean autorizado = transacao.execute(status -> autorizado(consultoriaId, usuarioId, pode));
                    if (!Boolean.TRUE.equals(autorizado)) {
                        mudar(id, l -> l.falhou("SEM_PERMISSAO", "Você não tem mais permissão para esta leitura."));
                        return null;
                    }
                    Object proposta = trabalho.apply(etapa -> mudar(id, l -> l.etapa(etapa)));
                    String gravada = semNulo(json.writeValueAsString(proposta));
                    mudar(id, l -> l.pronta(gravada));
                } catch (ApiException e) {
                    mudar(id, l -> l.falhou(e.getCodigo(), e.getMessage()));
                } catch (RuntimeException e) {
                    LOG.warn("Leitura {} falhou ({}).", id, e.getClass().getSimpleName());
                    mudar(id, l -> l.falhou("ERRO_PROCESSAMENTO", "Não foi possível ler agora. Tente de novo."));
                }
                return null;
            });
        } finally {
            emCurso.remove(id);
            TenantContext.clear();
        }
    }

    /** O jsonb do PostgreSQL recusa o caractere nulo, que o texto extraído de um arquivo pode trazer. */
    private static String semNulo(String json) {
        // Só o escape de verdade: "\\u0000" digitado no texto chega com a barra dobrada e fica.
        return json.replaceAll("(?<!\\\\)((?:\\\\\\\\)*)\\\\u0000", "$1");
    }

    /** Só a linha que ainda existe e está em andamento muda: a cancelada some e o resultado é descartado. */
    private void mudar(UUID id, Consumer<Leitura> mudanca) {
        transacao.executeWithoutResult(status -> repositorio.findById(id).filter(Leitura::emAndamento).ifPresent(mudanca));
    }

    private boolean autorizado(UUID consultoriaId, UUID usuarioId, Predicate<Set<String>> pode) {
        Usuario u = usuarios.findById(usuarioId).orElse(null);
        return u != null && u.isAtivo() && consultoriaId.equals(u.getConsultoriaId()) && pode.test(permissoes.codigos(u));
    }

    /** A leitura de quem pediu; {@code visivel} fecha a rota ao seu assunto (o exame não sai por {@code /leituras}). */
    public LeituraDto buscar(UUID id, UUID usuarioId, Predicate<Leitura> visivel) {
        return transacao.execute(status -> {
            Leitura l = propria(id, usuarioId, visivel);
            if (l.emAndamento() && l.getCriadaEm().isBefore(Instant.now().minus(TEMPO_MAXIMO))) {
                l.falhou("LEITURA_INTERROMPIDA", "A leitura foi interrompida. Tente de novo.");
            }
            return dto(l);
        });
    }

    public void cancelar(UUID id, UUID usuarioId, Predicate<Leitura> visivel) {
        transacao.executeWithoutResult(status -> repositorio.delete(propria(id, usuarioId, visivel)));
        Thread tarefa = emCurso.remove(id);
        if (tarefa != null) {
            tarefa.interrupt();
        }
    }

    private Leitura propria(UUID id, UUID usuarioId, Predicate<Leitura> visivel) {
        return repositorio.findById(id)
                .filter(l -> l.getUsuarioId().equals(usuarioId) && l.getExpiraEm().isAfter(Instant.now()) && visivel.test(l))
                .orElseThrow(() -> new NaoEncontradoException("Leitura não encontrada."));
    }

    /** Anonimização: as leituras do aluno saem na hora, na transação de quem chama. */
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        repositorio.apagarDoAluno(consultoriaId, alunoId);
    }

    @Scheduled(cron = "0 40 * * * *", zone = "America/Sao_Paulo")
    public void limparVencidas() {
        limpar(Instant.now());
    }

    public int limpar(Instant agora) {
        int total = 0;
        for (var c : consultorias.findAll()) {
            Integer apagadas = TenantContext.executarComo(c.getId(),
                    () -> transacao.execute(status -> repositorio.apagarVencidas(agora)));
            total += apagadas == null ? 0 : apagadas;
        }
        return total;
    }

    private LeituraDto dto(Leitura l) {
        return new LeituraDto(l.getId(), l.getAlvo(), l.getEstado(), l.getEtapa(), l.getErroCodigo(), l.getErroMensagem(),
                l.getResultado() == null ? null : json.readTree(l.getResultado()), l.getCriadaEm());
    }
}
