package br.com.treinos.api.security;

import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.equipe.Perfil;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CacheDeAutenticacaoTest {

    private static final long SEGUNDO = 1_000_000_000L;

    private final AtomicLong relogio = new AtomicLong(1_000 * SEGUNDO);
    /** O "banco": usuário ativo por id; ausente = inexistente ou inativo. */
    private final Map<UUID, CacheDeAutenticacao.Entrada> banco = new HashMap<>();
    private final Map<UUID, Integer> leituras = new HashMap<>();
    private Runnable duranteALeitura = () -> { };
    private final CacheDeAutenticacao cache = new CacheDeAutenticacao(id -> {
        leituras.merge(id, 1, Integer::sum);
        duranteALeitura.run();
        return Optional.ofNullable(banco.get(id));
    }, relogio::get, CacheDeAutenticacao.TTL);

    @AfterEach
    void limparTransacao() {
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    @Test
    void guardaPorDezSegundosEReleDepois() {
        UUID u = ativo(UUID.randomUUID(), 1);
        cache.buscar(u);
        relogio.addAndGet(9 * SEGUNDO);
        assertThat(cache.buscar(u)).isPresent();
        assertThat(leituras.get(u)).isEqualTo(1);
        relogio.addAndGet(SEGUNDO);
        assertThat(cache.buscar(u)).isPresent();
        assertThat(leituras.get(u)).isEqualTo(2);
    }

    @Test
    void invalidarOUsuarioValeNaHora() {
        UUID u = ativo(UUID.randomUUID(), 1);
        cache.buscar(u);
        ativo(u, banco.get(u).consultoriaId(), 2); // cv subiu no banco
        cache.invalidarUsuario(u);
        assertThat(cache.buscar(u)).get().extracting(CacheDeAutenticacao.Entrada::credenciaisVersao).isEqualTo(2L);
    }

    @Test
    void desativadoNaoFicaGuardadoNemComoNegativo() {
        UUID u = ativo(UUID.randomUUID(), 1);
        cache.buscar(u);
        banco.remove(u);
        cache.invalidarUsuario(u);
        assertThat(cache.buscar(u)).isEmpty();
        assertThat(cache.buscar(u)).isEmpty();
        assertThat(leituras.get(u)).isEqualTo(3); // cada busca do inexistente vai ao banco
        assertThat(cache.tamanho()).isZero();
    }

    @Test
    void entradaVencidaQueSumiuDoBancoSaiDoCache() {
        UUID u = ativo(UUID.randomUUID(), 1);
        cache.buscar(u);
        banco.remove(u);
        relogio.addAndGet(10 * SEGUNDO);
        assertThat(cache.buscar(u)).isEmpty();
        assertThat(cache.tamanho()).isZero();
    }

    @Test
    void invalidarUmaConsultoriaNaoMexeNaOutraECadaEntradaLevaASuaConsultoria() {
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        UUID daA = ativo(UUID.randomUUID(), a, 1);
        UUID daB = ativo(UUID.randomUUID(), b, 1);
        assertThat(cache.buscar(daA)).get().extracting(CacheDeAutenticacao.Entrada::consultoriaId).isEqualTo(a);
        assertThat(cache.buscar(daB)).get().extracting(CacheDeAutenticacao.Entrada::consultoriaId).isEqualTo(b);

        cache.invalidarConsultoria(a);
        cache.buscar(daA);
        cache.buscar(daB);
        assertThat(leituras.get(daA)).isEqualTo(2);
        assertThat(leituras.get(daB)).isEqualTo(1);
    }

    @Test
    void leituraQueCruzaUmaInvalidacaoNaoGuardaOQueLeu() {
        UUID u = ativo(UUID.randomUUID(), 1);
        duranteALeitura = () -> cache.invalidarUsuario(u); // o commit da mudança chegou no meio da leitura
        cache.buscar(u);
        duranteALeitura = () -> { };
        cache.buscar(u);
        assertThat(leituras.get(u)).isEqualTo(2);
    }

    @Test
    void ttlZeroNuncaGuarda() {
        var semCache = new CacheDeAutenticacao(id -> Optional.ofNullable(banco.get(id)), relogio::get, java.time.Duration.ZERO);
        UUID u = ativo(UUID.randomUUID(), 1);
        assertThat(semCache.buscar(u)).isPresent();
        assertThat(semCache.tamanho()).isZero();
    }

    @Test
    void dentroDeTransacaoLeDoBancoSemGuardar() {
        UUID u = ativo(UUID.randomUUID(), 1);
        TransactionSynchronizationManager.setActualTransactionActive(true);
        cache.buscar(u);
        cache.buscar(u);
        assertThat(leituras.get(u)).isEqualTo(2);
        assertThat(cache.tamanho()).isZero();
    }

    @Test
    void commitDeUsuarioOuPerfilInvalida() {
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        UUID daA = ativo(UUID.randomUUID(), a, 1);
        UUID outroDaA = ativo(UUID.randomUUID(), a, 1);
        UUID daB = ativo(UUID.randomUUID(), b, 1);
        List.of(daA, outroDaA, daB).forEach(cache::buscar);
        var ouvinte = new CacheDeAutenticacao.OuvinteDoCommit(cache);

        Usuario usuario = mock(Usuario.class);
        when(usuario.getId()).thenReturn(daA);
        ouvinte.esquecer(usuario);
        assertThat(cache.tamanho()).isEqualTo(2);

        Perfil perfil = mock(Perfil.class);
        when(perfil.getConsultoriaId()).thenReturn(a);
        ouvinte.esquecer(perfil);
        assertThat(cache.tamanho()).isEqualTo(1);
        cache.buscar(daB);
        assertThat(leituras.get(daB)).isEqualTo(1);
    }

    private UUID ativo(UUID usuarioId, long cv) {
        return ativo(usuarioId, UUID.randomUUID(), cv);
    }

    private UUID ativo(UUID usuarioId, UUID consultoriaId, long cv) {
        banco.put(usuarioId, new CacheDeAutenticacao.Entrada(usuarioId, consultoriaId, "TREINADOR", null, cv, false,
                List.of(new SimpleGrantedAuthority("PERM_ALUNO_LER"))));
        return usuarioId;
    }
}
