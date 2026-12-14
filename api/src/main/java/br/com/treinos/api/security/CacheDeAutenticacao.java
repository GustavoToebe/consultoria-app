package br.com.treinos.api.security;

import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.Perfil;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.tenant.TenantContext;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.engine.spi.SessionFactoryImplementor;
import org.hibernate.event.spi.EventType;
import org.hibernate.event.spi.PostCommitDeleteEventListener;
import org.hibernate.event.spi.PostCommitUpdateEventListener;
import org.hibernate.event.spi.PostDeleteEvent;
import org.hibernate.event.spi.PostUpdateEvent;
import org.hibernate.persister.entity.EntityPersister;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.function.LongSupplier;

/**
 * O que o filtro do Bearer e o módulo de autenticação leem do banco a cada requisição (usuário ativo, versão das credenciais,
 * papel e as autoridades {@code PERM_...} do perfil), guardado por {@link #TTL}. As permissões continuam vindo do banco, nunca
 * do JWT: o cache só evita reler o mesmo usuário e o mesmo perfil duas ou três vezes por requisição.
 * <ul>
 *   <li>Só guarda usuário que existe e está ativo: inexistente ou inativo nunca fica guardado (cache negativo proibido).</li>
 *   <li>A entrada leva a consultoria lida do banco junto com o usuário (o id do usuário é global e pertence a uma consultoria
 *       só); quem preenche o tenant usa a consultoria da entrada, nunca a do token.</li>
 *   <li>Invalidação em 0 ms: depois do commit de qualquer UPDATE ou DELETE de {@link Usuario} (cv, ativo, perfil, senha,
 *       e-mail, MFA, anonimização) a entrada do usuário sai, e de {@link Perfil} saem todas as da consultoria. É o Hibernate
 *       que avisa ({@code POST_COMMIT_UPDATE}/{@code POST_COMMIT_DELETE}), então todo caminho que grava pela JPA invalida sem
 *       chamada explícita. Leitura que começou antes da invalidação não grava o que leu ({@code geracao}).</li>
 *   <li>Dentro de uma transação não usa o cache: lê do banco (vê o que a própria transação já gravou e o tenant da sessão
 *       aberta não interfere nas permissões).</li>
 * </ul>
 * shortcut: a invalidação vale só na instância que gravou; com as duas instâncias do Blue-Green (a/b) servindo juntas no deploy,
 * a outra fica até 10 s com o valor antigo (permissão retirada ainda vale; quem acabou de trocar a senha ou ligar/desligar o
 * MFA recebe a sessão nova com o {@code cv} novo e pode levar 401 na outra instância durante essa defasagem de 10 s).
 * Gravar {@code usuario}/{@code perfil} por JPQL em massa ou JDBC fora da JPA também não invalida (o Hibernate não avisa):
 * vale só o TTL. Trocar por invalidação entre instâncias (LISTEN/NOTIFY do Postgres) se as duas passarem a servir juntas fora
 * do deploy.
 */
@Component
public class CacheDeAutenticacao {

    /** Padrão de {@code treinos.autenticacao.cache-ttl}; o perfil {@code test} usa 0 (sem cache: os testes gravam por SQL direto). */
    static final Duration TTL = Duration.ofSeconds(10);
    /** Acima disso, cada gravação varre as vencidas (usuário que parou de usar não fica para sempre). */
    static final int VARRER_ACIMA_DE = 5_000;

    /** O que o filtro precisa do usuário, lido do banco. */
    public record Entrada(UUID usuarioId, UUID consultoriaId, String papel, UUID alunoId, long credenciaisVersao,
                          boolean tecnico, List<GrantedAuthority> autoridades) {
    }

    private record Guardada(Entrada entrada, long lidaEm) {
    }

    private final Map<UUID, Guardada> entradas = new ConcurrentHashMap<>();
    private final Function<UUID, Optional<Entrada>> leitor;
    private final LongSupplier relogio;
    private final long ttl;
    /** Sobe a cada invalidação. Guardado por {@code this}. */
    private long geracao;

    @Autowired
    public CacheDeAutenticacao(UsuarioRepository usuarios, PermissoesDoUsuario permissoes, EntityManagerFactory fabrica,
                               @Value("${treinos.autenticacao.cache-ttl:10s}") Duration ttl) {
        this(id -> ler(usuarios, permissoes, id), System::nanoTime, ttl);
        var registro = fabrica.unwrap(SessionFactoryImplementor.class).getEventListenerRegistry();
        var ouvinte = new OuvinteDoCommit(this);
        registro.appendListeners(EventType.POST_COMMIT_UPDATE, ouvinte);
        registro.appendListeners(EventType.POST_COMMIT_DELETE, ouvinte);
    }

    CacheDeAutenticacao(Function<UUID, Optional<Entrada>> leitor, LongSupplier relogioEmNanos, Duration ttl) {
        if (ttl.isNegative() || ttl.compareTo(TTL) > 0) {
            throw new IllegalArgumentException("treinos.autenticacao.cache-ttl vai de 0 a 10 s");
        }
        this.leitor = leitor;
        this.relogio = relogioEmNanos;
        this.ttl = ttl.toNanos();
    }

    /** O usuário ativo (técnico inclusive: quem chama decide), do cache se lido há menos do TTL; vazio = não autentica. */
    public Optional<Entrada> buscar(UUID usuarioId) {
        if (ttl == 0 || TransactionSynchronizationManager.isActualTransactionActive()) {
            return leitor.apply(usuarioId);
        }
        long agora = relogio.getAsLong();
        Guardada g = entradas.get(usuarioId);
        if (g != null && agora - g.lidaEm() < ttl) {
            return Optional.of(g.entrada());
        }
        long lidaNa = geracaoAtual();
        Optional<Entrada> lida = leitor.apply(usuarioId);
        if (lida.isPresent()) {
            guardar(lida.get(), agora, lidaNa);
        } else {
            entradas.remove(usuarioId);
        }
        return lida;
    }

    public synchronized void invalidarUsuario(UUID usuarioId) {
        geracao++;
        entradas.remove(usuarioId);
    }

    public synchronized void invalidarConsultoria(UUID consultoriaId) {
        geracao++;
        entradas.values().removeIf(g -> g.entrada().consultoriaId().equals(consultoriaId));
    }

    int tamanho() {
        return entradas.size();
    }

    private synchronized long geracaoAtual() {
        return geracao;
    }

    private synchronized void guardar(Entrada entrada, long lidaEm, long lidaNa) {
        if (geracao != lidaNa) {
            return; // invalidada enquanto lia: o que foi lido pode ser anterior ao commit
        }
        entradas.put(entrada.usuarioId(), new Guardada(entrada, lidaEm));
        if (entradas.size() > VARRER_ACIMA_DE) {
            long agora = relogio.getAsLong();
            entradas.values().removeIf(g -> agora - g.lidaEm() >= ttl);
        }
    }

    private static Optional<Entrada> ler(UsuarioRepository usuarios, PermissoesDoUsuario permissoes, UUID usuarioId) {
        return usuarios.findById(usuarioId).filter(Usuario::isAtivo).map(u -> new Entrada(u.getId(), u.getConsultoriaId(),
                u.getPapel().name(), u.getAlunoId(), u.getCredenciaisVersao(), u.isTecnico(),
                // O perfil é lido pelo tenant: a transação das permissões abre dentro do bloco.
                TenantContext.executarComo(u.getConsultoriaId(), () -> permissoes.autoridades(u))));
    }

    /** Avisa depois do commit (na thread que fez o commit, antes de a resposta sair). */
    static final class OuvinteDoCommit implements PostCommitUpdateEventListener, PostCommitDeleteEventListener {

        private final CacheDeAutenticacao cache;

        OuvinteDoCommit(CacheDeAutenticacao cache) {
            this.cache = cache;
        }

        @Override
        public boolean requiresPostCommitHandling(EntityPersister persister) {
            Class<?> classe = persister.getMappedClass();
            return Usuario.class.isAssignableFrom(classe) || Perfil.class.isAssignableFrom(classe);
        }

        @Override
        public void onPostUpdate(PostUpdateEvent evento) {
            esquecer(evento.getEntity());
        }

        @Override
        public void onPostUpdateCommitFailed(PostUpdateEvent evento) {
            // rollback: o banco não mudou
        }

        @Override
        public void onPostDelete(PostDeleteEvent evento) {
            esquecer(evento.getEntity());
        }

        @Override
        public void onPostDeleteCommitFailed(PostDeleteEvent evento) {
            // rollback: o banco não mudou
        }

        void esquecer(Object entidade) {
            if (entidade instanceof Usuario u) {
                cache.invalidarUsuario(u.getId());
            } else if (entidade instanceof Perfil p) {
                cache.invalidarConsultoria(p.getConsultoriaId());
            }
        }
    }
}
