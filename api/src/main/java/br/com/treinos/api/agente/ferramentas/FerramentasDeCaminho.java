package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.AgenteDtos.AlunoSugerido;
import br.com.treinos.api.agente.AgenteDtos.Destino;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoResumo;
import br.com.treinos.api.alunos.dto.AlunoDtos.PaginaAlunos;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pagamentos.PagamentosProperties;
import br.com.treinos.api.web.Buscas;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * O próximo toque da pessoa, abaixo da resposta: continuar na conversa de um aluno (ou escolher qual, quando há mais de um com o
 * mesmo nome) e ir à tela que faz o que o assistente não faz. Nada aqui grava, e o que distingue os homônimos vai só ao app.
 */
@Component
class FerramentasDeCaminho implements GrupoDeFerramentas {

    private static final int MAXIMO_DE_ALUNOS = 10;
    private static final int POR_PAGINA = 100;

    private final AlunoService alunos;
    private final AlunosDoEscopo escopo;
    private final PagamentosProperties pagamentos;

    FerramentasDeCaminho(AlunoService alunos, AlunosDoEscopo escopo, PagamentosProperties pagamentos) {
        this.alunos = alunos;
        this.escopo = escopo;
        this.pagamentos = pagamentos;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(
                new FerramentaDoAgente("oferecer_conversa_do_aluno",
                        "Só na conversa geral, quando o pedido é sobre um aluno: mostra o botão para continuar na conversa dele levando o "
                                + "pedido. quem = a referência que a busca de alunos devolveu. Se mais de um aluno servir ao nome que a "
                                + "pessoa escreveu, mande todas as referências: ela escolhe numa lista.",
                        """
                        {"type":"object","properties":{"quem":{"type":"array","minItems":1,"maxItems":10,"items":{"type":"string"}}},\
                        "required":["quem"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER"), this::oferecerConversa),
                new FerramentaDoAgente("mostrar_onde_fica",
                        "Quando a pessoa pede algo que você não faz: mostra, abaixo da resposta, o botão que abre a tela certa. tela: "
                                + DestinoNoApp.explicados() + ". quem = a referência do aluno, só na conversa geral e nas telas de um aluno.",
                        """
                        {"type":"object","properties":{"tela":{"type":"string","enum":[%s]},"quem":{"type":"string"}},"required":["tela"]}"""
                                .formatted(DestinoNoApp.codigos()),
                        () -> AcessoAtual.pode("AGENTE_USAR"), this::mostrarOndeFica));
    }

    private JsonNode oferecerConversa(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        if (ctx.alunoContextoId() != null) throw new ErroDaFerramenta("Esta conversa já é de um aluno.");
        JsonNode quem = entrada.path("quem");
        if (!quem.isArray() || quem.isEmpty() || quem.size() > MAXIMO_DE_ALUNOS) {
            throw new ErroDaFerramenta("O campo 'quem' deve ser uma lista de 1 a " + MAXIMO_DE_ALUNOS + " referências.");
        }
        List<AlunoDetalhe> pedidos = new ArrayList<>();
        for (JsonNode id : quem) pedidos.add(aluno(Dados.uuid(Dados.objeto().set("quem", id), "quem"), ctx));
        return oferecido(oferecer(pedidos, ctx));
    }

    private JsonNode mostrarOndeFica(JsonNode entrada, ContextoDoAgente ctx) {
        String codigo = Dados.textoObrigatorio(entrada, "tela");
        DestinoNoApp destino;
        try {
            destino = DestinoNoApp.valueOf(codigo);
        } catch (IllegalArgumentException e) {
            throw new ErroDaFerramenta("Essa tela não existe na lista. Busque o caminho na ajuda.");
        }
        if (destino == DestinoNoApp.COBRANCAS && !pagamentos.habilitado()) {
            throw new ErroDaFerramenta("O Financeiro está desligado nesta instalação: não há tela para isso.");
        }
        if (!destino.permitido()) {
            throw new ErroDaFerramenta("O perfil de quem pede não faz isso: diga para pedir a quem administra a consultoria. Nenhum botão apareceu.");
        }
        if (!destino.deAluno()) {
            ctx.destino(new Destino(destino.name(), null, null));
            return mostrado();
        }
        // na conversa de um aluno é sempre ele, venha o que vier em "quem"
        boolean geral = ctx.alunoContextoId() == null;
        AlunoDetalhe a = aluno(geral ? Dados.uuid(entrada, "quem") : ctx.alunoContextoId(), ctx);
        // homônimo: abrir a ficha do outro seria pior que perguntar
        if (geral && comOMesmoNome(a.nome()).stream().anyMatch(outro -> !outro.id().equals(a.id()))) {
            return oferecido(oferecer(List.of(a), ctx));
        }
        ctx.destino(new Destino(destino.name(), a.id(), a.nome()));
        return mostrado();
    }

    /** Fora da carteira ou de outra consultoria = 404 ("não encontrado" para o modelo). */
    private AlunoDetalhe aluno(UUID id, ContextoDoAgente ctx) {
        escopo.exigir(id); // o detalhe não aplica "só os próprios alunos"
        AlunoDetalhe a = alunos.detalhe(id);
        ctx.citar(id);
        return a;
    }

    /** Os pedidos e os homônimos deles; com mais de um, cada um leva o que o distingue. Devolve quantos ficaram. */
    private int oferecer(List<AlunoDetalhe> pedidos, ContextoDoAgente ctx) {
        Map<UUID, AlunoSugerido> lista = new LinkedHashMap<>();
        for (AlunoDetalhe a : pedidos) {
            comOMesmoNome(a.nome()).forEach(r -> lista.put(r.id(), new AlunoSugerido(r.id(), r.nome(),
                    r.planoAtivo() == null ? null : r.planoAtivo().titulo(), r.ultimoRegistro(), r.telefone())));
            lista.putIfAbsent(a.id(), new AlunoSugerido(a.id(), a.nome(), null, null, null)); // inativo: a lista só traz ativos
        }
        ctx.sugerir(List.copyOf(lista.values()));
        return lista.size();
    }

    /** Os ativos que a pessoa vê com exatamente este nome, sem olhar acento nem caixa. */
    private List<AlunoResumo> comOMesmoNome(String nome) {
        String procurado = Buscas.semAcento(nome);
        List<AlunoResumo> iguais = new ArrayList<>();
        PaginaAlunos pagina;
        int numero = 0;
        do {
            pagina = alunos.listar(nome, "ATIVO", numero++, POR_PAGINA);
            pagina.itens().stream().filter(a -> Buscas.semAcento(a.nome()).equals(procurado)).forEach(iguais::add);
        } while ((long) numero * POR_PAGINA < pagina.total());
        return iguais;
    }

    private static ObjectNode oferecido(int quantos) {
        return Dados.objeto().put("oferecido", true).put("observacao", quantos == 1
                ? "O botão para continuar na conversa deste aluno aparece abaixo da sua resposta."
                : "Há " + quantos + " alunos para este nome. A lista para a pessoa escolher aparece abaixo da sua resposta: peça que "
                        + "escolha, sem dizer qual é qual.");
    }

    private static ObjectNode mostrado() {
        return Dados.objeto().put("mostrado", true)
                .put("observacao", "O botão que abre a tela aparece abaixo da sua resposta. Nada foi feito: quem faz é a pessoa, na tela.");
    }
}
