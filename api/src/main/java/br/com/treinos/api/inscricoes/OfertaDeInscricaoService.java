package br.com.treinos.api.inscricoes;

import br.com.plataforma.comum.web.ApiError.FieldError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.auditoria.Auditar;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.InscricaoDtos.OfertaPublica;
import br.com.treinos.api.inscricoes.InscricaoDtos.OfertaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.OfertaResponse;
import br.com.treinos.api.questionarios.Finalidade;
import br.com.treinos.api.questionarios.Questionario;
import br.com.treinos.api.questionarios.QuestionarioRepository;
import br.com.treinos.api.questionarios.QuestionarioService;
import br.com.treinos.api.receitas.Receita;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ValidadorTreino;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * A oferta de um link de inscrição (V248): plano fixo ou à escolha, categoria, dias de teste, modelo de treino, anamnese,
 * validade e limite de entradas. Cada salvar grava uma versão nova. Oferta vencida, lotada ou com o plano fora do ar faz o
 * link responder o mesmo 404 do link fechado.
 */
@Service
public class OfertaDeInscricaoService {

    private final OfertaDeInscricaoRepository ofertas;
    private final InscricaoRepository inscricoes;
    private final QuestionarioRepository questionarios;
    private final QuestionarioService questionarioService;
    private final PlanosDaInscricao planos;
    private final ReceitaService receitas;
    private final ValidadorTreino validador;
    private final JsonMapper json;

    OfertaDeInscricaoService(OfertaDeInscricaoRepository ofertas, InscricaoRepository inscricoes,
                             QuestionarioRepository questionarios, QuestionarioService questionarioService,
                             PlanosDaInscricao planos, ReceitaService receitas, ValidadorTreino validador,
                             JsonMapper json) {
        this.ofertas = ofertas;
        this.inscricoes = inscricoes;
        this.questionarios = questionarios;
        this.questionarioService = questionarioService;
        this.planos = planos;
        this.receitas = receitas;
        this.validador = validador;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public OfertaResponse ler(UUID questionarioId) {
        Exigir.existe(questionarios.findById(questionarioId), () -> new NaoEncontradoException("Questionário não encontrado."));
        return resposta(questionarioId, ofertas.findFirstByQuestionarioIdOrderByVersaoDesc(questionarioId).orElse(null));
    }

    /** {@code ativa = false} tira a oferta do link (ele volta a ser uma inscrição comum). */
    @Transactional
    @Auditar(acao = "INSCRICAO_CONFIGURACAO_ALTERADA", entidade = "QUESTIONARIO", resumo = "Alterou a oferta do link de inscrição.")
    public OfertaResponse salvar(UUID questionarioId, OfertaRequest r, UUID usuarioId) {
        Questionario q = questionarios.buscarParaAlterar(questionarioId)
                .orElseThrow(() -> new NaoEncontradoException("Questionário não encontrado."));
        if (q.getFinalidade() != Finalidade.INSCRICAO) {
            throw new ConflictException("Só o formulário de inscrição tem link público.", "LINK_SO_DA_INSCRICAO");
        }
        OfertaDeInscricao atual = ofertas.findFirstByQuestionarioIdOrderByVersaoDesc(questionarioId).orElse(null);
        if (!Objects.equals(r.versao(), atual == null ? null : atual.getVersao())) {
            throw new ConflictException("A oferta mudou em outro lugar. Recarregue e tente de novo.", "CONFLITO_EDICAO");
        }
        OfertaDeInscricao nova = ofertas.saveAndFlush(new OfertaDeInscricao(questionarioId,
                atual == null ? 1 : atual.getVersao() + 1, usuarioId, dados(questionarioId, r, atual)));
        return resposta(questionarioId, nova);
    }

    private OfertaDeInscricao.Dados dados(UUID questionarioId, OfertaRequest r, OfertaDeInscricao atual) {
        if (!r.ativa()) {
            return new OfertaDeInscricao.Dados(false, null, null, null, null, null, null, null, false, null, null, null);
        }
        if (r.planoComercialId() != null) {
            planos.exigirAtivo(r.planoComercialId());
        }
        if (r.anamneseQuestionarioId() != null) {
            questionarioService.exigirAnamneseUsavel(r.anamneseQuestionarioId());
        }
        FaixaDeData.exigir("OFERTA_INVALIDA", FaixaDeData.PLANEJAMENTO.campo("validaAte", "Inscrições até", r.validaAte()));
        if (r.validaAte() != null && r.validaAte().isBefore(PoliticaDeAcesso.hoje())) {
            throw invalida("validaAte", "Use uma data de hoje em diante.");
        }
        long entradas = inscricoes.countByQuestionarioIdAndOfertaIdNotNull(questionarioId);
        if (r.limiteEntradas() != null && r.limiteEntradas() <= entradas) {
            // Com a trava "só os próprios alunos" o total não aparece; o limite continua valendo.
            throw invalida("limiteEntradas", "Use um número maior que as inscrições que já entraram"
                    + (AlunosDoEscopo.ativo() ? "" : " (" + entradas + ")") + " ou deixe sem limite.");
        }

        // O modelo só se troca (ou se publica sozinho) por quem altera treino; sem mexer nele, a cópia aprovada continua.
        boolean mesmoModelo = atual != null && Objects.equals(atual.getModeloReceitaId(), r.modeloReceitaId())
                && !r.atualizarModelo();
        boolean publicar = r.modeloReceitaId() != null && r.publicarModelo();
        if (!mesmoModelo ? r.modeloReceitaId() != null : publicar != atual.isPublicarModelo()) {
            AcessoAtual.exigir("TREINO_ALTERAR");
        }
        // Publicar sozinho na aprovação é publicar: ligar, trocar o modelo ou atualizar a cópia exige quem publica.
        if (publicar && (!mesmoModelo || !atual.isPublicarModelo())) {
            AcessoAtual.exigir("TREINO_PUBLICAR");
        }
        String nome = null;
        String conteudo = null;
        if (r.modeloReceitaId() != null) {
            if (mesmoModelo) {
                nome = atual.getModeloNome();
                conteudo = atual.getModeloConteudo();
            } else {
                var receita = receitas.detalhe(r.modeloReceitaId());
                if (!Receita.Tipo.PLANO_TREINO.name().equals(receita.tipo())) {
                    throw invalida("modeloReceitaId", "Escolha um modelo de semana de treino.");
                }
                nome = receita.nome();
                conteudo = json.writeValueAsString(receita.conteudo());
            }
            if (publicar && validador.validar(receitas.paraCopiar(json.readValue(conteudo, ConteudoTreino.class)), null, null)
                    .temErros()) {
                throw invalida("publicarModelo", "Este modelo tem pendências e não pode ser publicado sozinho. "
                        + "Corrija o modelo ou deixe a entrega como rascunho.");
            }
        }
        return new OfertaDeInscricao.Dados(true, r.planoComercialId(), Buscas.opcional(r.categoria()),
                Buscas.opcional(r.descricao()), r.diasDeTeste(), r.modeloReceitaId(), nome, conteudo, publicar,
                r.anamneseQuestionarioId(), r.validaAte(), r.limiteEntradas());
    }

    private static ValidacaoException invalida(String campo, String mensagem) {
        return new ValidacaoException("Confira a oferta.", "OFERTA_INVALIDA", List.of(new FieldError(campo, mensagem)));
    }

    private OfertaResponse resposta(UUID questionarioId, OfertaDeInscricao o) {
        Long entradas = AlunosDoEscopo.ativo() ? null : inscricoes.countByQuestionarioIdAndOfertaIdNotNull(questionarioId);
        if (o == null) {
            return new OfertaResponse(null, false, null, null, null, null, null, null, false, false, null, null, null, entradas);
        }
        return new OfertaResponse(o.getVersao(), o.isAtiva(), o.getPlanoComercialId(), o.getCategoria(), o.getDescricao(),
                o.getDiasDeTeste(), o.getModeloReceitaId(), o.getModeloNome(), desatualizado(o), o.isPublicarModelo(),
                o.getAnamneseQuestionarioId(), o.getValidaAte(), o.getLimiteEntradas(), entradas);
    }

    /** O modelo mudou (ou sumiu) depois de aprovado: a oferta segue com a cópia até o treinador atualizar. */
    private boolean desatualizado(OfertaDeInscricao o) {
        if (o.getModeloReceitaId() == null) {
            return false;
        }
        try {
            return !receitas.detalhe(o.getModeloReceitaId()).conteudo().equals(json.readTree(o.getModeloConteudo()));
        } catch (NaoEncontradoException apagado) {
            return true;
        }
    }

    // ---- Usado pela página pública, pelo envio, pelo detalhe e pela aprovação ----

    /** A oferta que vale no link agora; vazio = inscrição comum. */
    Optional<OfertaDeInscricao> vigente(UUID questionarioId) {
        return ofertas.findFirstByQuestionarioIdOrderByVersaoDesc(questionarioId).filter(OfertaDeInscricao::isAtiva);
    }

    /** A versão por onde a inscrição entrou (nulo = entrou sem oferta). */
    OfertaDeInscricao daInscricao(Inscricao i) {
        return i.getOfertaId() == null ? null : ofertas.findById(i.getOfertaId()).orElse(null);
    }

    /** 404 de link encerrado quando a oferta venceu, lotou ou o plano dela saiu do ar. */
    void exigirDisponivel(UUID questionarioId, OfertaDeInscricao o) {
        boolean vencida = o.getValidaAte() != null && o.getValidaAte().isBefore(PoliticaDeAcesso.hoje());
        boolean lotada = o.getLimiteEntradas() != null
                && inscricoes.countByQuestionarioIdAndOfertaIdNotNull(questionarioId) >= o.getLimiteEntradas();
        if (vencida || lotada || (o.getPlanoComercialId() != null && plano(o) == null)) {
            throw InscricaoPublicaService.linkInvalido();
        }
    }

    /** O plano fixo, sempre com o preço (quem entra por uma oferta vê o que vai pagar); nulo = à escolha ou fora do ar. */
    private InscricaoDtos.PlanoDaPagina plano(OfertaDeInscricao o) {
        return o.getPlanoComercialId() == null ? null : planos.ativos(true).stream()
                .filter(p -> p.id().equals(o.getPlanoComercialId())).findFirst().orElse(null);
    }

    OfertaPublica publica(OfertaDeInscricao o) {
        return new OfertaPublica(o.getCategoria(), o.getDescricao(), o.getDiasDeTeste(), o.getValidaAte(), plano(o),
                o.getModeloReceitaId() != null, o.getAnamneseQuestionarioId() != null, o.getVersao());
    }
}
