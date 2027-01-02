package br.com.treinos.api.notas;

import br.com.treinos.api.ligacoes.LigacoesDosPlanos;
import br.com.treinos.api.ligacoes.RegrasDeLigacao;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoVersao;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Os exercícios de cada versão publicada de treino (já filtrada pela consultoria pelo {@code @TenantId}): de quem é a versão, em
 * que sessão está cada exercício, o exercício da biblioteca e o nome (do principal e das alternativas). Versão que não existe
 * nesta consultoria não aparece no mapa. Chamar dentro de uma transação.
 */
@Component
class ExerciciosDaVersao {

    /**
     * Um exercício do plano; {@code nomeDaAlternativa} é pelo id da biblioteca de cada alternativa. {@code exercicioId} já vem
     * com a ligação ativa (item 52), de id {@code ligacaoId}; {@code jaLigados} são os ids ligados e desfeitos.
     */
    record Exercicio(UUID sessaoUid, UUID exercicioId, String nome, Map<UUID, String> nomeDaAlternativa, boolean cardio,
                     UUID ligacaoId, Set<UUID> jaLigados) {

        /** {@code null} (exercício livre) vale; senão o do plano, o de uma alternativa ou o de uma ligação (fora disso, só a troca livre). */
        boolean aceita(UUID idDaBiblioteca) {
            return idDaBiblioteca == null || idDaBiblioteca.equals(exercicioId) || nomeDaAlternativa.containsKey(idDaBiblioteca)
                    || jaLigados.contains(idDaBiblioteca);
        }

        /** O exercício a gravar: o recebido; o de uma ligação atrasada vale o do item agora; sem nenhum, o da ligação ativa. */
        UUID doRegistro(UUID recebido) {
            if (recebido == null) {
                return ligacaoId == null ? null : exercicioId;
            }
            return !nomeDaAlternativa.containsKey(recebido) && jaLigados.contains(recebido) ? exercicioId : recebido;
        }

        UUID ligacaoDoRegistro(UUID gravado) {
            return ligacaoId != null && exercicioId.equals(gravado) ? ligacaoId : null;
        }

        /** O nome do que o aluno fez: o da alternativa quando trocou, senão o do plano; pode ser nulo. */
        String nomeDo(UUID idDaBiblioteca) {
            String alternativa = idDaBiblioteca == null ? null : nomeDaAlternativa.get(idDaBiblioteca);
            return alternativa != null && !alternativa.isBlank() ? alternativa : nome;
        }
    }

    record Versao(UUID alunoId, Map<UUID, Exercicio> exercicios) {
    }

    private final PlanoTreinoVersaoRepository versoes;
    private final PlanoTreinoRepository planos;
    private final JsonMapper json;

    private final LigacoesDosPlanos ligacoes;

    ExerciciosDaVersao(PlanoTreinoVersaoRepository versoes, PlanoTreinoRepository planos, JsonMapper json,
                       LigacoesDosPlanos ligacoes) {
        this.ligacoes = ligacoes;
        this.versoes = versoes;
        this.planos = planos;
        this.json = json;
    }

    Map<UUID, Versao> carregar(Collection<UUID> versaoIds) {
        Map<UUID, Versao> mapa = new HashMap<>();
        if (versaoIds.isEmpty()) {
            return mapa;
        }
        var lista = versoes.findByIdIn(new HashSet<>(versaoIds));
        Map<UUID, UUID> alunoDoPlano = new HashMap<>();
        for (PlanoTreino p : planos.findAllById(lista.stream().map(PlanoTreinoVersao::getPlanoId).collect(Collectors.toSet()))) {
            alunoDoPlano.put(p.getId(), p.getAlunoId());
        }
        var porPlano = ligacoes.dos(alunoDoPlano.keySet());
        for (PlanoTreinoVersao v : lista) {
            List<RegrasDeLigacao.Ligacao> doPlano = porPlano.getOrDefault(v.getPlanoId(), List.of());
            Map<UUID, Exercicio> exercicios = new HashMap<>();
            for (ConteudoTreino.Sessao s : json.readValue(v.getConteudo(), ConteudoTreino.class).todasAsSessoes()) {
                for (ConteudoTreino.ExercicioPlano e : s.exerciciosOuVazio()) {
                    if (e.uid() == null) {
                        continue;
                    }
                    Map<UUID, String> alternativas = new HashMap<>();
                    for (ConteudoTreino.Alternativa a : e.alternativas()) {
                        if (a.exercicioId() != null) {
                            alternativas.putIfAbsent(a.exercicioId(), a.nome());
                        }
                    }
                    RegrasDeLigacao.Nome nome = RegrasDeLigacao.nomeSemLigacao(e);
                    List<RegrasDeLigacao.Ligacao> doNome = nome == null ? List.of()
                            : doPlano.stream().filter(l -> l.nome().equals(nome)).toList();
                    RegrasDeLigacao.Ligacao ativa = doNome.stream().filter(RegrasDeLigacao.Ligacao::ativa).findFirst().orElse(null);
                    exercicios.put(e.uid(), new Exercicio(s.uid(), ativa == null ? e.exercicioId() : ativa.exercicioId(), e.nome(),
                            alternativas, e.deCardio(), ativa == null ? null : ativa.id(),
                            doNome.stream().map(RegrasDeLigacao.Ligacao::exercicioId).collect(Collectors.toSet())));
                }
            }
            mapa.put(v.getId(), new Versao(alunoDoPlano.get(v.getPlanoId()), exercicios));
        }
        return mapa;
    }
}
