package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.Dados;
import br.com.treinos.api.agente.ferramentas.ErroDaFerramenta;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.planos.PlanoServiceBase;
import br.com.treinos.api.planos.ResultadoValidacao;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe;
import br.com.treinos.api.planos.dto.PlanoDtos.SalvarRascunhoRequest;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoService;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * Único caminho pelo qual o assistente altera o conteúdo de um plano: sempre o RASCUNHO, pelo mesmo serviço da rota do treinador (que dá o lock
 * otimista, a pasta e a preservação dos ergogênicos). Nunca publica nem toca versão publicada. Cada edição guarda, na primeira vez
 * por mensagem e plano, o rascunho de antes (Desfazer) e registra um evento de auditoria só com os NOMES dos campos mudados.
 */
@Component
public class RascunhosDoAgente {

    /** {@code erros}/{@code avisos}: "caminho: mensagem" do validador do plano (mensagens fixas, sem valor). */
    public record Resultado(long versao, List<String> erros, List<String> avisos) {
    }

    /** O cartão de publicação: título do plano e os avisos do validador ("caminho: mensagem"). */
    public record Preparo(String titulo, long versao, List<String> avisos) {
    }

    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final PlanoTreinoRepository planosDeTreino;
    private final PlanoDietaRepository planosDeDieta;
    private final AgenteAlteracaoRepository alteracoes;
    private final Auditoria auditoria;
    private final JsonMapper json;

    public RascunhosDoAgente(PlanoTreinoService treinos, PlanoDietaService dietas, PlanoTreinoRepository planosDeTreino,
                             PlanoDietaRepository planosDeDieta, AgenteAlteracaoRepository alteracoes, Auditoria auditoria,
                             JsonMapper json) {
        this.treinos = treinos;
        this.dietas = dietas;
        this.planosDeTreino = planosDeTreino;
        this.planosDeDieta = planosDeDieta;
        this.alteracoes = alteracoes;
        this.auditoria = auditoria;
        this.json = json;
    }

    /** O rascunho do plano de treino do aluno, como o treinador o lê (sem o que o perfil dele não vê). */
    @Transactional(readOnly = true)
    public PlanoDetalhe<ConteudoTreino> lerTreino(UUID alunoId, UUID planoId) {
        AcessoAtual.exigir("TREINO_LER");
        exigirDoAluno(treinos, alunoId, planoId);
        return treinos.detalhe(planoId);
    }

    @Transactional(readOnly = true)
    public PlanoDetalhe<ConteudoDieta> lerDieta(UUID alunoId, UUID planoId) {
        AcessoAtual.exigir("DIETA_LER");
        exigirDoAluno(dietas, alunoId, planoId);
        return dietas.detalhe(planoId);
    }

    /** Confere se o plano do aluno pode ser publicado por quem pede. Só leitura: NUNCA publica nem grava. */
    @Transactional(readOnly = true)
    public Preparo prepararPublicacao(String tipo, UUID alunoId, UUID planoId) {
        boolean treino = AgenteAlteracao.TREINO.equals(tipo);
        AcessoAtual.exigir(treino ? "TREINO_LER" : "DIETA_LER");
        AcessoAtual.exigir(treino ? "TREINO_PUBLICAR" : "DIETA_PUBLICAR");
        PlanoServiceBase<?, ?, ?> servico = treino ? treinos : dietas;
        exigirDoAluno(servico, alunoId, planoId);
        if (!aPublicar(tipo, planoId)) throw new ErroDaFerramenta("Este plano já está publicado e não tem alteração para publicar.");
        ResultadoValidacao v = servico.validar(planoId);
        if (v.temErros()) throw new ErroDaFerramenta("O plano tem erros que impedem a publicação.", textos(v.erros()));
        var plano = servico.detalhe(planoId).plano();
        return new Preparo(plano.titulo(), plano.versao(), textos(v.avisos()));
    }

    /** Nunca publicado, ou com o rascunho mudado depois da última publicação (plano removido = não). */
    @Transactional(readOnly = true)
    public boolean aPublicar(String tipo, UUID planoId) {
        var plano = AgenteAlteracao.TREINO.equals(tipo) ? planosDeTreino.findById(planoId) : planosDeDieta.findById(planoId);
        return plano.filter(p -> !p.isArquivado() && (p.getVersaoPublicada() == 0 || p.rascunhoAlteradoDepoisDePublicar())).isPresent();
    }

    private static List<String> textos(List<ResultadoValidacao.Problema> problemas) {
        return problemas.stream().map(p -> Dados.problema(p.caminho(), p.mensagem())).distinct().toList();
    }

    @Transactional
    public Resultado alterarTreino(ContextoDoAgente ctx, UUID alunoId, UUID planoId, String descricao, List<String> campos,
                                   UnaryOperator<ObjectNode> mutacao) {
        AcessoAtual.exigir("TREINO_LER");
        AcessoAtual.exigir("TREINO_ALTERAR");
        return alterar(AgenteAlteracao.TREINO, treinos, ConteudoTreino.class, ctx, alunoId, planoId, descricao, campos, mutacao);
    }

    @Transactional
    public Resultado alterarDieta(ContextoDoAgente ctx, UUID alunoId, UUID planoId, String descricao, List<String> campos,
                                  UnaryOperator<ObjectNode> mutacao) {
        AcessoAtual.exigir("DIETA_LER");
        AcessoAtual.exigir("DIETA_ALTERAR");
        return alterar(AgenteAlteracao.DIETA, dietas, ConteudoDieta.class, ctx, alunoId, planoId, descricao, campos, mutacao);
    }

    private <C> Resultado alterar(String tipo, PlanoServiceBase<?, ?, C> servico, Class<C> classe, ContextoDoAgente ctx,
                                  UUID alunoId, UUID planoId, String descricao, List<String> campos, UnaryOperator<ObjectNode> mutacao) {
        exigirDoAluno(servico, alunoId, planoId);
        PlanoDetalhe<C> antes = servico.detalhe(planoId);
        ObjectNode arvore = (ObjectNode) json.valueToTree(antes.rascunho());
        ObjectNode alterada = mutacao.apply(arvore); // lança ErroDaFerramenta: nada foi gravado
        C novo = json.treeToValue(alterada, classe);
        var plano = antes.plano();
        ctx.reservarEscrita(alunoId);
        PlanoDetalhe<C> depois = servico.salvarRascunho(planoId,
                new SalvarRascunhoRequest<>(plano.titulo(), plano.inicio(), plano.fim(), novo, plano.versao()));

        AgenteAlteracao a = alteracoes.findByMensagemIdAndPlanoId(ctx.mensagemId(), planoId).orElseGet(() ->
                new AgenteAlteracao(ctx.mensagemId(), tipo, planoId, alunoId, plano.titulo(), plano.inicio(), plano.fim(),
                        json.writeValueAsString(antes.rascunho()), depois.plano().versao(), Instant.now()));
        ArrayNode ds = a.getDescricoes() == null ? json.createArrayNode() : (ArrayNode) json.readTree(a.getDescricoes());
        ds.add(descricao);
        Set<String> cs = new LinkedHashSet<>();
        json.readTree(a.getCampos()).forEach(n -> cs.add(n.asText()));
        cs.addAll(campos);
        a.registrar(depois.plano().versao(), ds.toString(), json.writeValueAsString(cs));
        alteracoes.save(a);

        auditoria.registrarEvento("AGENTE_RASCUNHO_ALTERADO", AgenteAlteracao.TREINO.equals(tipo) ? "PLANO_TREINO" : "PLANO_DIETA",
                planoId, "Alterou o rascunho de um plano (campos: " + String.join(", ", cs) + ").");

        ResultadoValidacao v = servico.validar(planoId);
        return new Resultado(depois.plano().versao(), textos(v.erros()), textos(v.avisos()));
    }

    /**
     * Desfaz a alteração de uma mensagem: devolve o rascunho de antes, mas só se ninguém mexeu no plano depois (a versão do plano é a
     * que o assistente deixou); senão 409 {@code CONFLITO_EDICAO}. Quem chama confere que a conversa é do usuário.
     */
    @Transactional
    public AgenteAlteracao desfazer(UUID alteracaoId) {
        AgenteAlteracao a = alteracoes.findById(alteracaoId).orElseThrow(() -> new NaoEncontradoException("Alteração não encontrada."));
        if (a.getDesfeitoEm() != null) throw new ConflictException("Esta alteração já foi desfeita.", "ALTERACAO_JA_DESFEITA");
        if (AgenteAlteracao.TREINO.equals(a.getTipo())) {
            AcessoAtual.exigir("TREINO_ALTERAR");
            restaurar(treinos, ConteudoTreino.class, a);
        } else {
            AcessoAtual.exigir("DIETA_ALTERAR");
            restaurar(dietas, ConteudoDieta.class, a);
        }
        a.desfazer(Instant.now());
        auditoria.registrarEvento("AGENTE_RASCUNHO_DESFEITO", AgenteAlteracao.TREINO.equals(a.getTipo()) ? "PLANO_TREINO" : "PLANO_DIETA",
                a.getPlanoId(), "Desfez uma alteração do assistente no rascunho de um plano.");
        return a;
    }

    private <C> void restaurar(PlanoServiceBase<?, ?, C> servico, Class<C> classe, AgenteAlteracao a) {
        exigirDoAluno(servico, a.getAlunoId(), a.getPlanoId());
        var atual = servico.detalhe(a.getPlanoId()).plano();
        if (atual.versao() == null || atual.versao() != a.getVersaoDepois()) {
            throw new ConflictException("O plano foi editado depois da alteração do assistente.", "CONFLITO_EDICAO");
        }
        C antes = json.readValue(a.getSnapshotAntes(), classe);
        servico.salvarRascunho(a.getPlanoId(), new SalvarRascunhoRequest<>(a.getTituloAntes(), a.getInicioAntes(), a.getFimAntes(),
                antes, atual.versao()));
    }

    /** O plano tem de ser de um plano não arquivado do aluno (a listagem já confere o aluno e o alcance do usuário). */
    private static void exigirDoAluno(PlanoServiceBase<?, ?, ?> servico, UUID alunoId, UUID planoId) {
        if (servico.listar(alunoId).stream().noneMatch(p -> p.id().equals(planoId))) {
            throw new ErroDaFerramenta("Plano não encontrado para este aluno.");
        }
    }
}
