package br.com.treinos.api.inscricoes;

import br.com.plataforma.comum.web.ApiError.FieldError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.anamneses.AnamneseService;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import br.com.treinos.api.inscricoes.InscricaoDtos.AprovacaoResponse;
import br.com.treinos.api.inscricoes.InscricaoDtos.AprovarRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.ModoFinanceiro;
import br.com.treinos.api.pagamentos.ContratacaoDaAprovacao;
import br.com.treinos.api.pagamentos.FinanceiroIndisponivelException;
import br.com.treinos.api.pagamentos.PagamentosProperties;
import br.com.treinos.api.questionarios.QuestionarioService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * "Aprovar aluno" em 1 passo ({@code POST /inscricoes/{id}/aprovar}): numa só transação cadastra o aluno (com o WhatsApp, e o
 * acesso por e-mail quando o e-mail está livre, que é do {@code AlunoService.criar}), aceita a inscrição, contrata o plano
 * (com a primeira cobrança já paga se for {@code PAGO_AGORA}) e envia a anamnese com o link. Qualquer recusa desfaz tudo.
 * Paga pelo link ({@code PAGO_ONLINE}), só aceita {@code PAGO_AGORA}, e a primeira cobrança recebe aquele pagamento em vez de um
 * registro manual (estornada, 409 {@code PAGAMENTO_ESTORNADO}); nos outros casos o link ainda aberto é cancelado.
 *
 * <p>Ordem: permissões e pedido (nada mudou ainda), trava da consultoria e da inscrição (aprovação repetida é 409
 * {@code INSCRICAO_JA_ACEITA} com o aluno, antes de conferir a versão), questionário, e-mail de aluno existente, e então os
 * efeitos: aluno, aceite, contratação (a trava do aluno, depois contratação e cobrança, é a ordem de {@code Travas} do
 * Financeiro) e anamnese. Auditoria só com resumo fixo (sem nome, valor, e-mail nem link): {@code ALUNO_CRIADO},
 * {@code INSCRICAO_APROVADA}, e as do contrato ({@code CONTRATACAO_CRIADA}), da cobrança paga
 * ({@code PAGAMENTO_MANUAL_REGISTRADO}) e da anamnese ({@code ANAMNESE_ATRIBUIDA}), todas na mesma transação.
 *
 * <p>{@code TESTE}: sem contrato nem cobrança, o aluno acessa por N dias contando hoje ({@link PoliticaDeAcesso}). Com modelo
 * de treino na oferta da inscrição (V248), a mesma transação entrega uma cópia ao aluno ({@link EntregaDaOferta}).
 */
@Service
public class AprovacaoDaInscricao {

    private final InscricaoRepository inscricoes;
    private final InscricaoService base;
    private final HistoricoDaInscricao historico;
    private final AnamneseService anamneses;
    private final QuestionarioService questionarios;
    private final ContratacaoDaAprovacao contratacoes;
    private final CobrancaOnlineDaInscricao cobrancaOnline;
    private final ConsultoriaRepository consultorias;
    private final Auditoria auditoria;
    private final PagamentosProperties pagamentos;
    private final OfertaDeInscricaoService ofertas;
    private final EntregaDaOferta entrega;
    private final PoliticaDeAcesso politica;
    private final br.com.treinos.api.conversas.VinculoDasConversas conversasDoWhatsApp;
    private final DetalheDaInscricao detalhes;

    AprovacaoDaInscricao(InscricaoRepository inscricoes, InscricaoService base, HistoricoDaInscricao historico,
                                AnamneseService anamneses, QuestionarioService questionarios,
                                ContratacaoDaAprovacao contratacoes, CobrancaOnlineDaInscricao cobrancaOnline,
                                ConsultoriaRepository consultorias, Auditoria auditoria,
                                PagamentosProperties pagamentos, OfertaDeInscricaoService ofertas, EntregaDaOferta entrega,
                                PoliticaDeAcesso politica, DetalheDaInscricao detalhes,
                                br.com.treinos.api.conversas.VinculoDasConversas conversasDoWhatsApp) {
        this.conversasDoWhatsApp = conversasDoWhatsApp;
        this.detalhes = detalhes;
        this.ofertas = ofertas;
        this.entrega = entrega;
        this.politica = politica;
        this.inscricoes = inscricoes;
        this.base = base;
        this.historico = historico;
        this.anamneses = anamneses;
        this.questionarios = questionarios;
        this.contratacoes = contratacoes;
        this.cobrancaOnline = cobrancaOnline;
        this.consultorias = consultorias;
        this.auditoria = auditoria;
        this.pagamentos = pagamentos;
    }

    @Transactional
    public AprovacaoResponse aprovar(UUID id, AprovarRequest r, UUID usuarioId) {
        ModoFinanceiro modo = r.modoFinanceiro();
        boolean pagoAgora = modo == ModoFinanceiro.PAGO_AGORA;
        boolean cortesia = modo == ModoFinanceiro.CORTESIA;
        boolean teste = modo == ModoFinanceiro.TESTE;
        boolean semCobrar = cortesia || teste;
        // Cortesia e teste não cobram: plano e valor do corpo são ignorados (a tela pode ter deixado o plano preenchido).
        UUID planoId = semCobrar ? null : r.planoComercialId();
        UUID questionarioId = r.anamneseQuestionarioId();

        if (pagoAgora || planoId != null) {
            AcessoAtual.exigir("FINANCEIRO_ALTERAR");
            if (!pagamentos.habilitado()) throw new FinanceiroIndisponivelException();
        }
        if (pagoAgora && planoId == null) {
            throw new ValidacaoException("Confira os dados da aprovação.", "APROVACAO_INVALIDA",
                    List.of(new FieldError("planoComercialId", "Escolha o plano para registrar o pagamento.")));
        }
        if (questionarioId != null) {
            AcessoAtual.exigir("ANAMNESE_LER");
            AcessoAtual.exigir("ANAMNESE_ALTERAR");
            AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        }

        consultorias.travar(TenantContext.get());
        Inscricao i = inscricoes.buscarParaAlterar(id).orElseThrow(InscricaoService::naoEncontrada);
        InscricaoService.exigirNaoAceita(i);
        InscricaoService.exigirVersao(i, r.versao());
        boolean pagoOnline = i.getPagamento() == PagamentoInscricao.PAGO_ONLINE;
        if ((semCobrar && i.getPagamento().confirmado()) || (pagoOnline && !pagoAgora)) {
            throw new ConflictException("O pagamento desta inscrição já foi confirmado; escolha outra opção.",
                    "PAGAMENTO_JA_CONFIRMADO");
        }
        if (questionarioId != null) questionarios.exigirAnamneseUsavel(questionarioId);
        OfertaDeInscricao oferta = ofertas.daInscricao(i);
        Integer diasDeTeste = !teste ? null : r.diasDeTeste() != null ? r.diasDeTeste()
                : oferta == null ? null : oferta.getDiasDeTeste();
        if (teste && diasDeTeste == null) {
            throw new ValidacaoException("Confira os dados da aprovação.", "APROVACAO_INVALIDA",
                    List.of(new FieldError("diasDeTeste", "Informe quantos dias dura o teste.")));
        }
        boolean temModelo = oferta != null && oferta.getModeloReceitaId() != null;
        boolean entregar = temModelo && !Boolean.FALSE.equals(r.entregarTreino());
        if (entregar) EntregaDaOferta.exigirPermissoes();
        String informado = Buscas.opcional(r.email());
        String email = informado != null ? informado : i.getEmail();
        InscricaoService.exigirEmailSemAluno(inscricoes, detalhes, email);

        AlunoDetalhe aluno = base.cadastrarAluno(i, email);
        String de = i.getSituacao().name();
        if (pagoAgora && !i.getPagamento().confirmado()) {
            String dePagamento = i.getPagamento().name();
            i.alterarPagamento(PagamentoInscricao.CONFIRMADO_MANUAL, usuarioId);
            historico.registrar(i, TipoEvento.PAGAMENTO, dePagamento, PagamentoInscricao.CONFIRMADO_MANUAL.name(), null, usuarioId);
            auditoria.registrarEvento("INSCRICAO_PAGAMENTO_CONFIRMADO", "INSCRICAO", i.getId(),
                    "Registrou o pagamento de uma inscrição como confirmado manualmente.");
        }
        i.aceitar(aluno.id());
        conversasDoWhatsApp.interessadoVirouAluno(i.getId(), aluno.id());
        if (cortesia) i.marcarAceitaSemCobranca();
        cobrancaOnline.cancelarAberto(i, usuarioId);
        inscricoes.saveAndFlush(i);
        historico.registrar(i, TipoEvento.ACEITA, de, SituacaoInscricao.ACEITA.name(),
                cortesia ? "Aceita sem cobrança (cortesia)" : teste ? "Aceita em período de teste, sem cobrança" : null,
                usuarioId);
        auditoria.registrarEvento("INSCRICAO_APROVADA", "INSCRICAO", i.getId(),
                "Aprovou uma inscrição em um passo e cadastrou o aluno.");

        UUID contratacaoId = planoId == null ? null
                : pagoOnline ? contratacoes.contratarComPagamentoOnline(i.getId(), aluno.id(), planoId, r.valorCentavos(),
                        r.motivoValor(), usuarioId)
                : contratacoes.contratar(aluno.id(), planoId, r.valorCentavos(), r.motivoValor(), pagoAgora, usuarioId);

        UUID anamneseId;
        String anamneseLink = null;
        if (questionarioId != null) {
            var atribuida = anamneses.atribuirComLink(aluno.id(), questionarioId, usuarioId);
            anamneseId = atribuida.anamnese().id();
            anamneseLink = atribuida.link();
        } else {
            anamneseId = base.anamneseDasRespostas(i, aluno.id(), usuarioId);
        }

        LocalDate acessoAte = null;
        if (teste) {
            // Hoje é o primeiro dia e o último é inclusivo.
            acessoAte = PoliticaDeAcesso.hoje().plusDays(diasDeTeste - 1L);
            politica.definir(TenantContext.get(), aluno.id(), acessoAte, PoliticaDeAcesso.Origem.TESTE);
        }
        String treino = !temModelo ? null : entregar ? entrega.entregar(oferta, aluno.id(), usuarioId) : "PENDENTE";

        boolean acessoLiberado = aluno.emailDeAcesso() != null;
        return new AprovacaoResponse(i.getId(), aluno.id(), i.getWhatsapp(), aluno.emailDeAcesso(), acessoLiberado,
                email != null && !acessoLiberado, contratacaoId, anamneseId, anamneseLink, !acessoLiberado, treino, acessoAte);
    }
}
