package br.com.treinos.api.ligacoes;

import br.com.treinos.api.receitas.ConteudoPastaModelo;
import br.com.treinos.api.receitas.Receita;
import br.com.treinos.api.receitas.ReceitaRepository;
import br.com.treinos.api.treino.ConteudoTreino;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.function.UnaryOperator;

/** Os treinos dos modelos (treino, sessão e o treino de dentro do modelo de pasta). O modelo é editável: grava nele. */
@Component
class ModelosDeTreino {

    private static final List<Receita.Tipo> TIPOS =
            List.of(Receita.Tipo.PLANO_TREINO, Receita.Tipo.SESSAO_TREINO, Receita.Tipo.PASTA_PLANO);

    record Modelo(Receita receita, List<ConteudoTreino> treinos) {
        UUID id() {
            return receita.getId();
        }
    }

    private final ReceitaRepository receitas;
    private final JsonMapper json;

    ModelosDeTreino(ReceitaRepository receitas, JsonMapper json) {
        this.receitas = receitas;
        this.json = json;
    }

    List<Modelo> todos() {
        return receitas.findByTipoIn(TIPOS).stream().map(r -> new Modelo(r, treinosDe(r))).toList();
    }

    private List<ConteudoTreino> treinosDe(Receita r) {
        if (r.getTipo() != Receita.Tipo.PASTA_PLANO) {
            return List.of(json.readValue(r.getConteudo(), ConteudoTreino.class));
        }
        return json.readValue(r.getConteudo(), ConteudoPastaModelo.class).planos().stream()
                .map(ConteudoPastaModelo.Plano::treino).filter(Objects::nonNull).toList();
    }

    void alterar(Receita r, UnaryOperator<ConteudoTreino> f) {
        Object novo;
        if (r.getTipo() != Receita.Tipo.PASTA_PLANO) {
            novo = f.apply(json.readValue(r.getConteudo(), ConteudoTreino.class));
        } else {
            novo = new ConteudoPastaModelo(json.readValue(r.getConteudo(), ConteudoPastaModelo.class).planos().stream()
                    .map(p -> new ConteudoPastaModelo.Plano(p.titulo(), p.treino() == null ? null : f.apply(p.treino()),
                            p.dieta(), p.mobilidade()))
                    .toList());
        }
        r.alterar(r.getNome(), r.getDescricao(), json.writeValueAsString(novo));
    }
}
