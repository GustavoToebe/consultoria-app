package br.com.treinos.api.execucao;

import br.com.treinos.api.ligacoes.LigacoesDosPlanos;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoVersao;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.json.JsonMapper;

import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Carrega os {@link IndiceVersao} de várias versões de uma vez (já filtradas pela consultoria). Versão que não existe
 * nesta consultoria simplesmente não aparece no mapa. Chamar dentro de uma transação.
 * <p>
 * A versão publicada é imutável, então o índice fica num LRU de {@value #MAXIMO} entradas por (consultoria, versão). A
 * consultoria da chave é a da linha lida (nunca só a do contexto) e a busca usa a do contexto: uma consultoria nunca acha
 * o índice de outra. A única escrita numa versão publicada é a anonimização do aluno (texto livre e título), que chama
 * {@link #esquecerDoAluno} na mesma transação; mover o plano de pasta chama o mesmo, porque o índice guarda a pasta, e ligar ou
 * desfazer a ligação de um exercício (item 52) também, porque o índice já sai com ela aplicada.
 * Versão inexistente não entra no LRU.
 * <p>
 * Invariantes de quem mexer aqui (também no AGENTS.md):
 * <ul>
 *   <li>O índice guarda os nomes de sessão e de exercício, que a anonimização hoje não apaga ({@code TextoLivreDosPlanos.CAMPOS}
 *       não tem {@code nome}). Se {@code CAMPOS} passar a incluir {@code nome}, o LRU vira furo de anonimização em todo caminho
 *       que grave a versão sem chamar {@link #esquecerDoAluno}.</li>
 *   <li>O {@code pastaId} vem de {@code plano_treino.pasta_id}, coluna mutável ({@code PastaService.moverPlano}): quem a mudar
 *       depois da publicação chama {@link #esquecerDoAluno}, ou o LRU devolve a pasta antiga. É por instância (uma só).</li>
 *   <li>shortcut: a memória do LRU cheio ({@value #MAXIMO} conteúdos de treino) NÃO foi medida (estimativa 40 a 100 MB), medir
 *       com o heap da produção e baixar o teto se passar do previsto.</li>
 * </ul>
 */
@Component
public class IndicesDeVersao {

    static final int MAXIMO = 2_000;

    record Chave(UUID consultoriaId, UUID versaoId) {
    }

    /** Lido do banco: a consultoria da linha vai na chave. */
    record Lido(UUID consultoriaId, IndiceVersao indice) {
    }

    private final Function<Set<UUID>, Map<UUID, Lido>> leitor;
    /** Ordem de acesso (o mais antigo sai primeiro). Guardado por {@code this}. */
    private final LinkedHashMap<Chave, IndiceVersao> lru = new LinkedHashMap<>(256, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Chave, IndiceVersao> mais) {
            return size() > MAXIMO;
        }
    };
    /** Sobe a cada esquecimento: leitura que começou antes não grava o que leu. Guardado por {@code this}. */
    private long geracao;
    /**
     * Alunos com mudança em transação aberta: o índice deles não é guardado, para quem esperava a trava não achar o antigo
     * entre o commit e o {@code afterCompletion}. Guardado por {@code this}.
     * shortcut: só nesta instância; com mais de uma, o esquecimento precisa avisar as outras.
     */
    private final Map<Dono, Integer> emMudanca = new HashMap<>();

    private record Dono(UUID consultoriaId, UUID alunoId) {
    }

    @Autowired
    public IndicesDeVersao(PlanoTreinoVersaoRepository versoes, PlanoTreinoRepository planos, JsonMapper json,
                           LigacoesDosPlanos ligacoes) {
        this(ids -> ler(versoes, planos, json, ligacoes, ids));
    }

    IndicesDeVersao(Function<Set<UUID>, Map<UUID, Lido>> leitor) {
        this.leitor = leitor;
    }

    /**
     * Como {@link #carregar(Collection)}, mas só lê as versões que ainda não estão em {@code cache} e completa o próprio
     * {@code cache}: quem monta uma resposta com várias leituras (o pacote do aluno) lê cada versão uma vez só.
     */
    public Map<UUID, IndiceVersao> carregar(Map<UUID, IndiceVersao> cache, Collection<UUID> versaoIds) {
        cache.putAll(carregar(versaoIds.stream().filter(id -> !cache.containsKey(id)).toList()));
        return cache;
    }

    public Map<UUID, IndiceVersao> carregar(Collection<UUID> versaoIds) {
        Map<UUID, IndiceVersao> indices = new HashMap<>();
        if (versaoIds.isEmpty()) {
            return indices;
        }
        UUID consultoriaId = TenantContext.get();
        Set<UUID> faltam = new HashSet<>();
        long lidaNa;
        synchronized (this) {
            lidaNa = geracao;
            for (UUID id : new HashSet<>(versaoIds)) {
                IndiceVersao guardado = consultoriaId == null ? null : lru.get(new Chave(consultoriaId, id));
                if (guardado != null) {
                    indices.put(id, guardado);
                } else {
                    faltam.add(id);
                }
            }
        }
        if (faltam.isEmpty()) {
            return indices;
        }
        Map<UUID, Lido> lidos = leitor.apply(faltam);
        lidos.forEach((id, l) -> indices.put(id, l.indice()));
        synchronized (this) {
            if (geracao == lidaNa) {
                lidos.forEach((id, l) -> {
                    if (!emMudanca.containsKey(new Dono(l.consultoriaId(), l.indice().alunoId()))) {
                        lru.put(new Chave(l.consultoriaId(), id), l.indice());
                    }
                });
            }
        }
        return indices;
    }

    /**
     * Esquece os índices das versões do aluno (anonimização: o texto livre e o título mudam; mover plano: a pasta muda).
     * Esquece agora e de novo ao fim da transação; entre os dois, o índice do aluno é lido do banco a cada vez.
     */
    public void esquecerDoAluno(UUID consultoriaId, UUID alunoId) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            esquecerAgora(consultoriaId, alunoId);
            return;
        }
        Dono dono = new Dono(consultoriaId, alunoId);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                encerrar(dono);
            }
        });
        synchronized (this) {
            emMudanca.merge(dono, 1, Integer::sum);
            esquecerAgora(consultoriaId, alunoId);
        }
    }

    private synchronized void encerrar(Dono dono) {
        emMudanca.computeIfPresent(dono, (d, abertas) -> abertas == 1 ? null : abertas - 1);
        esquecerAgora(dono.consultoriaId(), dono.alunoId());
    }

    private synchronized void esquecerAgora(UUID consultoriaId, UUID alunoId) {
        geracao++;
        lru.entrySet().removeIf(e -> e.getKey().consultoriaId().equals(consultoriaId) && alunoId.equals(e.getValue().alunoId()));
    }

    synchronized int tamanho() {
        return lru.size();
    }

    private static Map<UUID, Lido> ler(PlanoTreinoVersaoRepository versoes, PlanoTreinoRepository planos, JsonMapper json,
                                       LigacoesDosPlanos ligacoes, Set<UUID> versaoIds) {
        Map<UUID, Lido> indices = new HashMap<>();
        var lista = versoes.findByIdIn(versaoIds);
        Set<UUID> planoIds = lista.stream().map(PlanoTreinoVersao::getPlanoId).collect(Collectors.toSet());
        Map<UUID, PlanoTreino> planoDaVersao = new HashMap<>();
        for (PlanoTreino p : planos.findAllById(planoIds)) {
            planoDaVersao.put(p.getId(), p);
        }
        var porPlano = ligacoes.dos(planoIds);
        for (PlanoTreinoVersao v : lista) {
            PlanoTreino plano = planoDaVersao.get(v.getPlanoId());
            indices.put(v.getId(), new Lido(v.getConsultoriaId(), new IndiceVersao(plano == null ? null : plano.getAlunoId(),
                    plano == null ? null : plano.getPastaId(), json.readValue(v.getConteudo(), ConteudoTreino.class),
                    porPlano.getOrDefault(v.getPlanoId(), java.util.List.of()))));
        }
        return indices;
    }
}
