package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pastas.PastaDtos;
import br.com.treinos.api.pastas.PastaService;
import br.com.treinos.api.planos.dto.PlanoDtos.CriarPlanoRequest;
import br.com.treinos.api.planos.dto.PlanoDtos.PublicarRequest;
import br.com.treinos.api.planos.dto.PlanoDtos.SalvarRascunhoRequest;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoService;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.util.UUID;

/**
 * Entrega o modelo de treino da oferta ao aluno aprovado: uma pasta e uma cópia individual (uids novos). Sai publicado só
 * se o treinador aprovou a publicação na oferta e o plano não tem erro; senão fica em rascunho. Roda dentro da transação
 * da aprovação, e a inscrição travada garante uma entrega só.
 */
@Component
class EntregaDaOferta {

    private final PastaService pastas;
    private final PlanoTreinoService treinos;
    private final ReceitaService receitas;
    private final JsonMapper json;

    EntregaDaOferta(PastaService pastas, PlanoTreinoService treinos, ReceitaService receitas, JsonMapper json) {
        this.pastas = pastas;
        this.treinos = treinos;
        this.receitas = receitas;
        this.json = json;
    }

    static void exigirPermissoes() {
        AcessoAtual.exigir("TREINO_ALTERAR");
        AcessoAtual.exigir("PASTA_ALTERAR");
    }

    /** {@code PUBLICADO} ou {@code RASCUNHO}. */
    String entregar(OfertaDeInscricao oferta, UUID alunoId, UUID usuarioId) {
        String titulo = oferta.getModeloNome();
        UUID pastaId = pastas.criar(alunoId, new PastaDtos.PastaRequest(titulo, PoliticaDeAcesso.hoje(), null)).id();
        var novo = treinos.criar(alunoId, new CriarPlanoRequest(titulo, null, null, null, null, pastaId));
        var rascunho = treinos.salvarRascunho(novo.plano().id(), new SalvarRascunhoRequest<>(titulo, novo.plano().inicio(),
                novo.plano().fim(), receitas.paraCopiar(json.readValue(oferta.getModeloConteudo(), ConteudoTreino.class)),
                novo.plano().versao()));
        // Exercício apagado da biblioteca depois de aprovada a oferta, ou cuidado de saúde a conferir (quem decide é o
        // treinador, na publicação), deixa o plano em rascunho, sem derrubar a aprovação.
        if (!oferta.isPublicarModelo()) {
            return "RASCUNHO";
        }
        var validacao = treinos.validar(novo.plano().id());
        if (validacao.temErros() || validacao.assinaturaDosAlertas() != null) {
            return "RASCUNHO";
        }
        treinos.publicar(novo.plano().id(), new PublicarRequest(rascunho.plano().versao(), true), usuarioId);
        return "PUBLICADO";
    }
}
