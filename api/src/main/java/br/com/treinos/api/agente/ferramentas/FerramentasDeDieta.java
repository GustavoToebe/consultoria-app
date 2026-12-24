package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Equivalente;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Macro;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Valores;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.dieta.ConteudoDieta.Suplemento;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoResumo;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.UUID;

/**
 * Equivalência entre alimentos e leitura da suplementação cadastrada; nada grava. A conta é do servidor
 * ({@link EquivalenciaNutricional}); o modelo só escolhe os alimentos, da biblioteca da consultoria. A suplementação é o que o
 * treinador escreveu na seção Suplementação da dieta do aluno em foco: sem a lista de medicação e ergogênicos e sem opinião. O
 * texto é livre, então o que o treinador escreveu ali sai como está.
 */
@Component
class FerramentasDeDieta implements GrupoDeFerramentas {

    /** A lista para antes do teto de uma ferramenta e continua em outra chamada. */
    private static final int CARACTERES_DOS_SUPLEMENTOS = 9_000;

    private final AlimentoRepository alimentos;
    private final AlunosDoEscopo escopo;
    private final PlanoDietaService dietas;
    private final RascunhosDoAgente rascunhos;
    private final AlunoRepository cadastro;

    FerramentasDeDieta(AlimentoRepository alimentos, AlunosDoEscopo escopo, PlanoDietaService dietas, RascunhosDoAgente rascunhos,
                       AlunoRepository cadastro) {
        this.cadastro = cadastro;
        this.alimentos = alimentos;
        this.escopo = escopo;
        this.dietas = dietas;
        this.rascunhos = rascunhos;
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
                () -> AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("BIBLIOTECA_LER"), this::calcular),
                new FerramentaDoAgente("ler_suplementacao",
                        "Suplementação cadastrada na dieta do aluno em foco, como o treinador escreveu (nome, dose, horário, observação "
                                + "e cupom). Só relate o que está escrito, sem opinar. Não altera nada.",
                        "{\"type\":\"object\",\"properties\":{\"aPartirDe\":{\"type\":\"integer\","
                                + "\"description\":\"Continuação: o proximoItem da resposta anterior.\"}}}",
                        () -> AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("ALUNO_LER"), this::lerSuplementacao));
    }

    /** Sem alunoId na entrada: é o aluno da conversa, não o que o modelo escolher. Do plano ativo ou, sem ele, do mais recente. */
    private JsonNode lerSuplementacao(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("DIETA_LER");
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = ctx.alunoContextoId();
        if (alunoId == null) throw new ErroDaFerramenta("Escolha o aluno na conversa para ver a suplementação dele.");
        escopo.exigir(alunoId);
        FerramentasDeConsulta.exigirLiberado(cadastro, alunoId);
        ctx.citar(alunoId);
        List<PlanoResumo> planos = dietas.listar(alunoId);
        ObjectNode r = Dados.objeto();
        if (planos.isEmpty()) return r.put("suplementacao", "o aluno não tem plano de dieta");
        PlanoResumo plano = planos.stream().filter(PlanoResumo::ativo).findFirst().orElse(planos.getFirst());
        List<Suplemento> todos = rascunhos.lerDieta(alunoId, plano.id()).rascunho().suplementacaoOuVazio();
        r.put("plano", Dados.neutro(plano.titulo())).put("ativo", plano.ativo())
                .put("aPublicar", plano.versaoPublicada() == 0 || plano.rascunhoAlteradoDepoisDePublicar()).put("total", todos.size());
        ArrayNode lista = r.putArray("suplementos");
        Integer inicio = Dados.inteiroNaFaixa(in, "aPartirDe", 0, 1_000);
        int caracteres = 0;
        for (int i = inicio == null ? 0 : inicio; i < todos.size(); i++) {
            ObjectNode o = suplemento(todos.get(i));
            caracteres += o.toString().length();
            if (caracteres > CARACTERES_DOS_SUPLEMENTOS) {
                r.put("proximoItem", i);
                break;
            }
            lista.add(o);
        }
        return r;
    }

    /** Cadastro literal; o link fica na tela. */
    private static ObjectNode suplemento(Suplemento s) {
        ObjectNode o = Dados.objeto();
        String[][] campos = {{"nome", s.nome()}, {"dose", s.dose()}, {"horario", s.horario()}, {"observacao", s.observacao()},
                {"cupom", s.cupom()}};
        for (String[] c : campos) {
            if (c[1] != null && !c[1].isBlank()) o.put(c[0], Dados.neutro(c[1]));
        }
        return o;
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
