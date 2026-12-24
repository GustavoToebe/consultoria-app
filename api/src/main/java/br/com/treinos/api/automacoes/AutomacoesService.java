package br.com.treinos.api.automacoes;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.TelefoneDoAluno;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.automacoes.AutomacoesDtos.Entrega;
import br.com.treinos.api.automacoes.AutomacoesDtos.FiltroDoHistorico;
import br.com.treinos.api.automacoes.AutomacoesDtos.Mensagem;
import br.com.treinos.api.automacoes.AutomacoesDtos.MensagemExportada;
import br.com.treinos.api.automacoes.AutomacoesDtos.Pagina;
import br.com.treinos.api.automacoes.AutomacoesDtos.Proximos;
import br.com.treinos.api.automacoes.AutomacoesDtos.RegraRequest;
import br.com.treinos.api.automacoes.AutomacoesDtos.RegraResponse;
import br.com.treinos.api.automacoes.AutomacoesDtos.ResponderRequest;
import br.com.treinos.api.automacoes.AutomacoesDtos.Resposta;
import br.com.treinos.api.automacoes.EntregaDeAutomacao.Motivo;
import br.com.treinos.api.automacoes.EntregaDeAutomacao.Situacao;
import br.com.treinos.api.automacoes.RegraDeAutomacao.Publico;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.push.TipoDePush;
import br.com.treinos.api.tags.TagAlunoRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * As regras das Automações, a caixa da equipe (revisar, enviar, responder) e a do aluno. Texto de mensagem e de resposta nunca vai a
 * log nem à auditoria. Quem avisa o celular é o controller, depois do commit (o retorno diz a quem).
 */
@Service
public class AutomacoesService {

    static final int POR_PAGINA = 50;
    /** Trava simples contra enxurrada: respostas do aluno numa mesma conversa. */
    static final int RESPOSTAS_DO_ALUNO_POR_CONVERSA = 30;

    /** {@code celular} = usuário do aluno a avisar depois do commit; nulo quando não há o que avisar. */
    public record Feito(Entrega entrega, UUID celular) {
    }

    private final RegraDeAutomacaoRepository regras;
    private final EntregaDeAutomacaoRepository entregas;
    private final RespostaDeAutomacaoRepository respostas;
    private final AutomacoesRepositorio gravacao;
    private final CandidatosDaAutomacao candidatos;
    private final ProximosDaAutomacao proximos;
    private final AlunoRepository alunos;
    private final TagAlunoRepository tags;
    private final AvisosDaEquipe equipe;
    private final PushService sino;
    private final Auditoria auditoria;
    private final ConsultoriaRepository consultorias;

    AutomacoesService(RegraDeAutomacaoRepository regras, EntregaDeAutomacaoRepository entregas, RespostaDeAutomacaoRepository respostas,
                      AutomacoesRepositorio gravacao, CandidatosDaAutomacao candidatos, ProximosDaAutomacao proximos,
                      AlunoRepository alunos, TagAlunoRepository tags,
                      AvisosDaEquipe equipe, PushService sino, Auditoria auditoria, ConsultoriaRepository consultorias) {
        this.regras = regras;
        this.entregas = entregas;
        this.respostas = respostas;
        this.gravacao = gravacao;
        this.candidatos = candidatos;
        this.proximos = proximos;
        this.alunos = alunos;
        this.tags = tags;
        this.equipe = equipe;
        this.sino = sino;
        this.auditoria = auditoria;
        this.consultorias = consultorias;
    }

    // ---- regras ----

    @Transactional(readOnly = true)
    public List<RegraResponse> regras() {
        return regras.emOrdem().stream().map(RegraResponse::de).toList();
    }

    /** Quem receberia a seguir, ligada ou não. Não grava nem envia nada. */
    @Transactional(readOnly = true)
    public Proximos proximos(UUID id) {
        return proximos.de(regra(id), LocalDateTime.now(Fuso.BRASILIA));
    }

    @Transactional
    public RegraResponse criar(RegraRequest r) {
        RegraDeAutomacao regra = new RegraDeAutomacao(r.evento());
        definir(regra, r);
        regras.saveAndFlush(regra);
        auditar("AUTOMACAO_CRIADA", regra, "Criou uma automação.");
        return RegraResponse.de(regra);
    }

    /** Mudou quem recebe, quando ou o quê numa regra ligada: ela desliga, para nada novo sair sem o treinador ligar de novo. */
    @Transactional
    public RegraResponse salvar(UUID id, RegraRequest r) {
        travarConsultoria();
        RegraDeAutomacao regra = regra(id);
        if (r.versao() == null || r.versao() != regra.getVersao()) {
            throw new ConflictException("Outra pessoa ou aba alterou a automação. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
        }
        if (r.evento() != regra.getEvento()) {
            throw invalida("O evento não muda depois de criada: crie outra automação.");
        }
        List<Object> antes = regra.alcance();
        definir(regra, r);
        boolean desliga = regra.isAtiva() && !antes.equals(regra.alcance());
        if (desliga) {
            desligar(regra, Motivo.REGRA_ALTERADA);
        }
        regras.saveAndFlush(regra);
        auditar("AUTOMACAO_ALTERADA", regra, desliga ? "Alterou e desligou uma automação." : "Alterou uma automação.");
        return RegraResponse.de(regra);
    }

    @Transactional
    public RegraResponse ativar(UUID id) {
        travarConsultoria();
        // Antes de ler a regra, para a resposta já sair sem a falha antiga.
        gravacao.limparFalha(TenantContext.get(), id);
        RegraDeAutomacao regra = regra(id);
        if (!regra.isAtiva()) {
            regra.ativar(Instant.now());
            regras.saveAndFlush(regra);
            if (regra.getEvento() == Evento.BOAS_VINDAS) {
                gravacao.marcarQuemJaEntrou(TenantContext.get(), regra.getId());
            } else if (regra.getEvento() == Evento.SEM_TREINO) {
                marcarAusenciasAbertas(regra);
            }
            auditar("AUTOMACAO_ATIVADA", regra, "Ativou uma automação.");
        }
        return RegraResponse.de(regra);
    }

    /** Aluno trazido pela importação já é aluno do treinador: as boas-vindas que existem não são para ele. */
    // shortcut: vale para as regras que existem agora; uma de boas-vindas criada depois ainda alcança quem não entrou no app.
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void naoDarBoasVindas(UUID alunoId) {
        regras.emOrdem().stream().filter(r -> r.getEvento() == Evento.BOAS_VINDAS)
                .forEach(r -> gravacao.inserir(TenantContext.get(), r.getId(), alunoId, "unica", Situacao.IGNORADA, ""));
    }

    /** Pausar cancela o que estava esperando revisão: regra pausada não envia pendências. */
    @Transactional
    public RegraResponse pausar(UUID id) {
        travarConsultoria();
        RegraDeAutomacao regra = regra(id);
        if (regra.isAtiva()) {
            desligar(regra, Motivo.REGRA_PAUSADA);
            regras.saveAndFlush(regra);
            auditar("AUTOMACAO_PAUSADA", regra, "Pausou uma automação.");
        }
        return RegraResponse.de(regra);
    }

    /** Só a regra que nunca enviou: a que enviou tem conversa com o aluno e é pausada. */
    @Transactional
    public void excluir(UUID id) {
        travarConsultoria();
        RegraDeAutomacao regra = regra(id);
        if (entregas.existsByRegraIdAndSituacao(id, Situacao.ENVIADA)) {
            throw new ConflictException("Esta automação já enviou mensagens. Pause em vez de excluir.", "AUTOMACAO_COM_ENVIOS");
        }
        regras.delete(regra);
        auditar("AUTOMACAO_EXCLUIDA", regra, "Excluiu uma automação.");
    }

    /**
     * Ligar (ou religar) "sem treino" em automático não alcança quem já está ausente: o episódio aberto fica ignorado. Em revisão
     * os ausentes de agora voltam para a lista, inclusive os ignorados numa ligação automática anterior.
     */
    private void marcarAusenciasAbertas(RegraDeAutomacao regra) {
        UUID consultoriaId = TenantContext.get();
        if (regra.getModo() == RegraDeAutomacao.Modo.REVISAR) {
            gravacao.esquecerIgnoradas(consultoriaId, regra.getId());
            return;
        }
        candidatos.de(regra, candidatos.publico(regra), LocalDate.now(Fuso.BRASILIA))
                .forEach(c -> gravacao.inserir(consultoriaId, regra.getId(), c.aluno().getId(), c.ocorrencia(), Situacao.IGNORADA, ""));
    }

    private void desligar(RegraDeAutomacao regra, Motivo motivo) {
        regra.pausar();
        entregas.findByRegraIdAndSituacao(regra.getId(), Situacao.PENDENTE).forEach(e -> e.cancelar(motivo));
    }

    /** Antes de ler regra, entrega ou aluno: a mesma trava e ordem da anonimização; a rotina e a equipe não se cruzam. */
    private void travarConsultoria() {
        if (consultorias.travar(TenantContext.get()).isEmpty()) {
            throw new NaoEncontradoException("Consultoria não encontrada.");
        }
    }

    private RegraDeAutomacao regra(UUID id) {
        return regras.findById(id).orElseThrow(() -> new NaoEncontradoException("Automação não encontrada."));
    }

    private void definir(RegraDeAutomacao regra, RegraRequest r) {
        Evento evento = regra.getEvento();
        Integer dias = evento == Evento.SEM_TREINO ? r.dias() : null;
        if (evento == Evento.SEM_TREINO && (dias == null || dias < 1 || dias > 365)) {
            throw invalida("Dias sem treino precisa estar entre 1 e 365.");
        }
        Integer diaDaSemana = evento == Evento.PERGUNTA_SEMANAL ? r.diaDaSemana() : null;
        if (evento == Evento.PERGUNTA_SEMANAL && (diaDaSemana == null || diaDaSemana < 1 || diaDaSemana > 7)) {
            throw invalida("Escolha o dia da semana.");
        }
        if (r.hora() < RotinaDeAutomacoes.HORA_MINIMA || r.hora() >= RotinaDeAutomacoes.FIM_DO_DIA) {
            throw invalida("Escolha um horário entre 8h e 20h.");
        }
        String texto = r.texto().strip();
        String problema = TextoDaAutomacao.problema(texto, evento);
        if (problema != null) {
            throw invalida(problema);
        }
        UUID tagId = r.publico() == Publico.TAG ? r.tagId() : null;
        if (r.publico() == Publico.TAG && (tagId == null || tags.contarExistentes(List.of(tagId)) != 1)) {
            throw invalida("Escolha uma tag.");
        }
        List<UUID> escolhidos = r.publico() == Publico.ALUNOS && r.alunos() != null
                ? r.alunos().stream().filter(Objects::nonNull).distinct().toList() : List.of();
        if (r.publico() == Publico.ALUNOS && (escolhidos.isEmpty() || alunos.findAllById(escolhidos).size() != escolhidos.size())) {
            throw invalida("Escolha os alunos.");
        }
        regra.definir(r.nome().strip(), dias, diaDaSemana, r.hora(), r.modo(), r.publico(), tagId, escolhidos, texto);
    }

    private static ValidacaoException invalida(String mensagem) {
        return new ValidacaoException(mensagem, "REGRA_INVALIDA", List.of());
    }

    private void auditar(String acao, RegraDeAutomacao regra, String resumo) {
        auditoria.registrarEvento(acao, "AUTOMACAO", regra.getId(), resumo);
    }

    // ---- caixa da equipe ----

    @Transactional(readOnly = true)
    public Pagina paraRevisar(int pagina) {
        return pagina(entregas.paraRevisar(AlunosDoEscopo.responsavel(false, null), PageRequest.of(Math.max(0, pagina), POR_PAGINA)));
    }

    @Transactional(readOnly = true)
    public Pagina historico(FiltroDoHistorico filtro, int pagina) {
        EnumSet<Situacao> situacoes = filtro == FiltroDoHistorico.NAO_ENVIADAS
                ? EnumSet.of(Situacao.CANCELADA, Situacao.DESCARTADA, Situacao.MANUAL)
                : EnumSet.complementOf(EnumSet.of(Situacao.IGNORADA));
        return pagina(entregas.historico(AlunosDoEscopo.responsavel(false, null), situacoes, filtro == FiltroDoHistorico.RESPOSTAS,
                PageRequest.of(Math.max(0, pagina), POR_PAGINA)));
    }

    /**
     * Envia o aviso revisado. Confere de novo na hora: regra ligada, aluno no público e, em "sem treino", o mesmo episódio. O que
     * não vale mais já sai da fila aqui (por isso o conflito não desfaz a transação).
     */
    @Transactional(noRollbackFor = ConflictException.class)
    public Feito enviar(UUID id, String texto, UUID eu) {
        travarConsultoria();
        EntregaDeAutomacao e = pendente(id);
        RegraDeAutomacao regra = regra(e.getRegraId());
        Aluno aluno = aluno(e.getAlunoId());
        Motivo motivo = candidatos.porQueNaoVale(regra, aluno, e.getOcorrencia());
        if (motivo != null) {
            e.cancelar(motivo);
            throw new ConflictException("Este aviso não vale mais: o aluno voltou a treinar, saiu do público ou a regra foi pausada.",
                    "AVISO_NAO_VALE_MAIS");
        }
        e.enviar(texto.strip(), eu);
        sino.registrarNoSino(TenantContext.get(), aluno.getId(), TipoDePush.MENSAGEM, e.getId().toString());
        auditoria.registrarEvento("AUTOMACAO_MENSAGEM_ENVIADA", "ALUNO", aluno.getId(), "Enviou uma mensagem das Automações.");
        return new Feito(uma(e), aluno.getUsuarioId());
    }

    @Transactional
    public Entrega resolver(UUID id, boolean manual, UUID eu) {
        // A mesma trava da rotina: sem ela, o cancelamento dela cobriria o "descartada" ou o "contato por fora".
        travarConsultoria();
        EntregaDeAutomacao e = pendente(id);
        e.encerrar(manual ? Situacao.MANUAL : Situacao.DESCARTADA, eu);
        return uma(e);
    }

    /** A equipe abriu a conversa: sai de "para revisar". */
    @Transactional
    public void vista(UUID id) {
        travada(id).vistaPelaEquipe();
    }

    @Transactional
    public Feito responder(UUID id, ResponderRequest r, UUID eu) {
        EntregaDeAutomacao e = travada(id);
        Aluno aluno = aluno(e.getAlunoId());
        if (e.getSituacao() != Situacao.ENVIADA || !CandidatosDaAutomacao.recebe(aluno)) {
            throw new ConflictException("Não dá para responder esta conversa.", "CONVERSA_FECHADA");
        }
        UUID celular = null;
        if (gravacao.responder(TenantContext.get(), r.id(), id, false, eu, r.texto().strip())) {
            e.respondeuAEquipe();
            sino.registrarNoSino(TenantContext.get(), aluno.getId(), TipoDePush.MENSAGEM, r.id().toString());
            celular = aluno.getUsuarioId();
        }
        return new Feito(uma(e), celular);
    }

    private EntregaDeAutomacao travada(UUID id) {
        return entregas.travar(id).orElseThrow(() -> new NaoEncontradoException("Mensagem não encontrada."));
    }

    private EntregaDeAutomacao pendente(UUID id) {
        EntregaDeAutomacao e = travada(id);
        if (e.getSituacao() != Situacao.PENDENTE) {
            throw new ConflictException("Este aviso já foi resolvido.", "AVISO_RESOLVIDO");
        }
        return e;
    }

    private Aluno aluno(UUID id) {
        return alunos.findById(id).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private Entrega uma(EntregaDeAutomacao e) {
        return montar(List.of(e)).getFirst();
    }

    private Pagina pagina(Page<EntregaDeAutomacao> p) {
        return new Pagina(montar(p.getContent()), p.getTotalElements());
    }

    private List<Entrega> montar(List<EntregaDeAutomacao> lista) {
        if (lista.isEmpty()) {
            return List.of();
        }
        List<UUID> ids = lista.stream().map(EntregaDeAutomacao::getAlunoId).distinct().toList();
        Map<UUID, Aluno> dosAlunos = alunos.findAllById(ids).stream().collect(Collectors.toMap(Aluno::getId, Function.identity()));
        Map<UUID, String> telefones = alunos.telefones(ids).stream().filter(t -> t.telefone() != null)
                .collect(Collectors.toMap(TelefoneDoAluno::alunoId, TelefoneDoAluno::telefone, (x, y) -> x));
        Map<UUID, RegraDeAutomacao> dasRegras = regras.findAllById(lista.stream().map(EntregaDeAutomacao::getRegraId).distinct().toList())
                .stream().collect(Collectors.toMap(RegraDeAutomacao::getId, Function.identity()));
        Map<UUID, List<Resposta>> conversas = conversas(lista);
        return lista.stream().map(e -> {
            RegraDeAutomacao regra = dasRegras.get(e.getRegraId());
            return new Entrega(e.getId(), e.getAlunoId(), dosAlunos.get(e.getAlunoId()).getNome(), telefones.get(e.getAlunoId()),
                    regra.getNome(), regra.getEvento(), e.getSituacao(), e.getMotivo(), e.getTexto(), e.getCriadaEm(), e.getEnviadaEm(),
                    e.isAguardaEquipe(), conversas.getOrDefault(e.getId(), List.of()));
        }).toList();
    }

    private Map<UUID, List<Resposta>> conversas(List<EntregaDeAutomacao> lista) {
        return respostas.findByEntregaIdInOrderByCriadaEmAscIdAsc(lista.stream().map(EntregaDeAutomacao::getId).toList()).stream()
                .collect(Collectors.groupingBy(RespostaDeAutomacao::getEntregaId,
                        Collectors.mapping(x -> new Resposta(x.getId(), x.isDoAluno(), x.getTexto(), x.getCriadaEm()), Collectors.toList())));
    }

    // ---- aluno ----

    @Transactional(readOnly = true)
    public List<Mensagem> mensagens(UUID usuarioId) {
        return doAluno(entregas.findTop50ByAlunoIdAndSituacaoOrderByEnviadaEmDescIdDesc(eu(usuarioId).getId(), Situacao.ENVIADA));
    }

    @Transactional
    public void lida(UUID usuarioId, UUID id) {
        minha(usuarioId, id).lidaPeloAluno();
    }

    @Transactional
    public Mensagem responderComoAluno(UUID usuarioId, UUID id, ResponderRequest r) {
        EntregaDeAutomacao e = minha(usuarioId, id);
        if (respostas.countByEntregaIdAndDoAlunoTrue(id) >= RESPOSTAS_DO_ALUNO_POR_CONVERSA) {
            throw new ConflictException("Esta conversa chegou ao limite de respostas.", "CONVERSA_FECHADA");
        }
        if (gravacao.responder(TenantContext.get(), r.id(), id, true, usuarioId, r.texto().strip())) {
            e.respondeuOAluno();
            e.lidaPeloAluno();
            equipe.resposta(TenantContext.get(), eu(usuarioId).getResponsavelId(), r.id().toString());
        }
        return doAluno(List.of(e)).getFirst();
    }

    private List<Mensagem> doAluno(List<EntregaDeAutomacao> lista) {
        Map<UUID, List<Resposta>> conversas = lista.isEmpty() ? Map.of() : conversas(lista);
        return lista.stream().map(e -> new Mensagem(e.getId(), e.getTexto(), e.getEnviadaEm(), e.getLidaPeloAlunoEm() != null,
                conversas.getOrDefault(e.getId(), List.of()))).toList();
    }

    private Aluno eu(UUID usuarioId) {
        return alunos.findByUsuarioId(usuarioId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    /** A enviada a mim; o resto (de outro aluno, pendente, inexistente) é o mesmo 404. */
    private EntregaDeAutomacao minha(UUID usuarioId, UUID id) {
        UUID alunoId = eu(usuarioId).getId();
        return entregas.travar(id).filter(e -> e.getAlunoId().equals(alunoId) && e.getSituacao() == Situacao.ENVIADA)
                .orElseThrow(() -> new NaoEncontradoException("Mensagem não encontrada."));
    }

    // ---- LGPD ----

    /** Tudo o que foi gerado sobre o aluno, inclusive o que não foi enviado (menos a linha de base das boas-vindas). */
    @Transactional(readOnly = true)
    public List<MensagemExportada> exportar(UUID alunoId) {
        List<EntregaDeAutomacao> lista = entregas.findByAlunoIdAndSituacaoNotOrderByCriadaEmAscIdAsc(alunoId, Situacao.IGNORADA);
        Map<UUID, List<Resposta>> conversas = lista.isEmpty() ? Map.of() : conversas(lista);
        return lista.stream().map(e -> new MensagemExportada(e.getTexto(), e.getSituacao(), e.getCriadaEm(), e.getEnviadaEm(),
                conversas.getOrDefault(e.getId(), List.of()))).toList();
    }
}
