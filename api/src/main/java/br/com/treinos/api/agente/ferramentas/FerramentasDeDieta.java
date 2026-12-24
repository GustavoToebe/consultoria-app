package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Equivalente;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Macro;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Valores;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.UUID;

/**
 * Conta de equivalência entre alimentos; não grava nada. A conta é do servidor ({@link EquivalenciaNutricional}); o modelo só
 * escolhe os alimentos, da biblioteca da consultoria.
 */
@Component
class FerramentasDeDieta implements GrupoDeFerramentas {

    private final AlimentoRepository alimentos;

    FerramentasDeDieta(AlimentoRepository alimentos) {
        this.alimentos = alimentos;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(new FerramentaDoAgente("calcular_equivalencia_alimento",
                "Calcula quanto de um alimento de destino entrega o mesmo nutriente que uma quantidade de um alimento de origem "
                        + "(regra de três feita pelo servidor). Não altera nada.",
                "{\"type\":\"object\",\"properties\":{\"origemAlimentoId\":{\"type\":\"string\"},\"quantidade\":{\"type\":\"number\"},"
                        + "\"unidade\":{\"type\":\"string\"},\"destinoAlimentoId\":{\"type\":\"string\"},"
                        + "\"nutriente\":{\"type\":\"string\",\"enum\":[\"kcal\",\"proteina\",\"carboidrato\",\"gordura\"]}},"
                        + "\"required\":[\"origemAlimentoId\",\"quantidade\",\"unidade\",\"destinoAlimentoId\",\"nutriente\"]}",
                () -> AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("BIBLIOTECA_LER"), this::calcular));
    }

    private JsonNode calcular(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("DIETA_LER");
        AcessoAtual.exigir("BIBLIOTECA_LER");
        Alimento origem = alimento(Dados.uuid(in, "origemAlimentoId"));
        Alimento destino = alimento(Dados.uuid(in, "destinoAlimentoId"));
        Macro m = EquivalenciaNutricional.macro(Dados.texto(in, "nutriente"));
        Valores deOrigem = EquivalenciaNutricional.valores(origem, Dados.decimal(in, "quantidade"), Dados.textoObrigatorio(in, "unidade"));
        Equivalente e = EquivalenciaNutricional.equivalente(deOrigem.de(m), m, destino);
        ObjectNode r = Dados.objeto();
        r.put("alimento", Dados.neutro(destino.getNome())).put("quantidade", e.quantidade()).put("unidade", e.unidade());
        Valores v = e.valores();
        r.putObject("valores").put("kcal", v.kcal()).put("proteina", v.proteina()).put("carboidrato", v.carboidrato())
                .put("gordura", v.gordura());
        return r;
    }

    /** Só alimento da biblioteca da consultoria (o {@code @TenantId} esconde o das outras); o do catálogo TACO não está aqui. */
    private Alimento alimento(UUID id) {
        return alimentos.findById(id).filter(Alimento::isAtivo)
                .orElseThrow(() -> new ErroDaFerramenta("Alimento não encontrado na biblioteca da consultoria."));
    }
}
