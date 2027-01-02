package br.com.treinos.api.execucao;

import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.ConteudoTreino;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class IndicesDeVersaoTest {

    /** O "banco": versão → (consultoria da linha, aluno do plano). Só devolve a versão da consultoria do contexto, como o @TenantId. */
    private final Map<UUID, UUID[]> banco = new HashMap<>();
    private final Map<UUID, Integer> leituras = new HashMap<>();
    private Runnable duranteALeitura = () -> { };
    private final IndicesDeVersao indices = new IndicesDeVersao(ids -> {
        duranteALeitura.run();
        Map<UUID, IndicesDeVersao.Lido> lidos = new HashMap<>();
        for (UUID id : ids) {
            leituras.merge(id, 1, Integer::sum);
            UUID[] linha = banco.get(id);
            if (linha != null && linha[0].equals(TenantContext.get())) {
                lidos.put(id, new IndicesDeVersao.Lido(linha[0], new IndiceVersao(linha[1], ConteudoTreino.vazio())));
            }
        }
        return lidos;
    });

    @AfterEach
    void limpar() {
        TenantContext.clear();
    }

    @Test
    void versaoLidaUmaVezFicaGuardada() {
        UUID c = UUID.randomUUID();
        UUID v = versao(c, UUID.randomUUID());
        TenantContext.set(c);
        IndiceVersao primeiro = indices.carregar(List.of(v)).get(v);
        assertThat(indices.carregar(List.of(v)).get(v)).isSameAs(primeiro);
        assertThat(leituras.get(v)).isEqualTo(1);
    }

    @Test
    void outraConsultoriaNuncaAchaOIndiceGuardado() {
        UUID a = UUID.randomUUID();
        UUID v = versao(a, UUID.randomUUID());
        TenantContext.set(a);
        assertThat(indices.carregar(List.of(v))).containsKey(v);

        TenantContext.set(UUID.randomUUID());
        assertThat(indices.carregar(List.of(v))).isEmpty();
        assertThat(leituras.get(v)).isEqualTo(2); // foi ao banco (que filtra) em vez de usar o LRU da outra
    }

    @Test
    void semConsultoriaNoContextoNaoUsaNemGuarda() {
        UUID v = versao(UUID.randomUUID(), UUID.randomUUID());
        assertThat(indices.carregar(List.of(v))).isEmpty();
        assertThat(indices.tamanho()).isZero();
    }

    @Test
    void versaoInexistenteNaoFicaGuardada() {
        TenantContext.set(UUID.randomUUID());
        UUID v = UUID.randomUUID();
        indices.carregar(List.of(v));
        indices.carregar(List.of(v));
        assertThat(leituras.get(v)).isEqualTo(2);
        assertThat(indices.tamanho()).isZero();
    }

    @Test
    void lruGuardaNoMaximoDuasMilESaiOMenosUsado() {
        UUID c = UUID.randomUUID();
        TenantContext.set(c);
        UUID primeira = versao(c, UUID.randomUUID());
        UUID segunda = versao(c, UUID.randomUUID());
        indices.carregar(List.of(primeira));
        indices.carregar(List.of(segunda));
        for (int i = 2; i < IndicesDeVersao.MAXIMO; i++) {
            indices.carregar(List.of(versao(c, UUID.randomUUID())));
        }
        indices.carregar(List.of(primeira)); // usada de novo: a menos usada passa a ser a segunda
        indices.carregar(List.of(versao(c, UUID.randomUUID())));

        assertThat(indices.tamanho()).isEqualTo(IndicesDeVersao.MAXIMO);
        indices.carregar(List.of(primeira));
        assertThat(leituras.get(primeira)).isEqualTo(1);
        indices.carregar(List.of(segunda));
        assertThat(leituras.get(segunda)).isEqualTo(2);
    }

    @Test
    void esquecerDoAlunoTiraSoAsVersoesDeleNaConsultoriaDele() {
        UUID c = UUID.randomUUID();
        UUID aluno = UUID.randomUUID();
        UUID doAluno = versao(c, aluno);
        UUID deOutro = versao(c, UUID.randomUUID());
        TenantContext.set(c);
        indices.carregar(List.of(doAluno, deOutro));

        indices.esquecerDoAluno(UUID.randomUUID(), aluno); // mesmo aluno em outra consultoria: não existe, não tira nada
        assertThat(indices.tamanho()).isEqualTo(2);
        indices.esquecerDoAluno(c, aluno);
        assertThat(indices.tamanho()).isEqualTo(1);
        indices.carregar(List.of(doAluno, deOutro));
        assertThat(leituras.get(doAluno)).isEqualTo(2);
        assertThat(leituras.get(deOutro)).isEqualTo(1);
    }

    @Test
    void leituraQueCruzaUmEsquecimentoNaoGuardaOQueLeu() {
        UUID c = UUID.randomUUID();
        UUID aluno = UUID.randomUUID();
        UUID v = versao(c, aluno);
        TenantContext.set(c);
        duranteALeitura = () -> indices.esquecerDoAluno(c, aluno); // a anonimização terminou no meio da leitura
        assertThat(indices.carregar(List.of(v))).containsKey(v);
        assertThat(indices.tamanho()).isZero();
    }

    @Test
    void enquantoAMudancaNaoTerminaOIndiceDoAlunoNaoFicaGuardado() {
        UUID c = UUID.randomUUID();
        UUID aluno = UUID.randomUUID();
        UUID v = versao(c, aluno);
        TenantContext.set(c);
        TransactionSynchronizationManager.initSynchronization();
        try {
            indices.esquecerDoAluno(c, aluno);
            indices.carregar(List.of(v)); // outro pedido, antes do commit: leu o antigo
            assertThat(indices.tamanho()).isZero();
            TransactionSynchronizationManager.getSynchronizations()
                    .forEach(s -> s.afterCompletion(TransactionSynchronization.STATUS_COMMITTED));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
        indices.carregar(List.of(v));
        assertThat(indices.tamanho()).isEqualTo(1);
    }

    private UUID versao(UUID consultoriaId, UUID alunoId) {
        UUID id = UUID.randomUUID();
        banco.put(id, new UUID[] {consultoriaId, alunoId});
        return id;
    }
}
