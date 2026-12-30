package br.com.treinos.api.push;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.notificacoes.NotificacaoService;
import br.com.treinos.api.push.PushDtos.PreferenciasDePush;
import br.com.treinos.api.push.PushDtos.PushExportado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * O token de push do aparelho (do aluno e do membro da equipe) e a fila dos avisos. Registrar e remover valem sempre para o
 * usuário da sessão (o controller o entrega). O valor do token nunca vai a log, auditoria nem exportação. Cada gancho de aviso grava também o
 * item do sino ({@link NotificacaoService}, V173) na mesma transação, com o mesmo texto fixo do push e SEM depender da chave do push, do
 * token nem da preferência de push: o push é só o aviso e o sino é o histórico (decisão 3 e 6 do plano da central de notificações).
 * Os dois que saem direto, fora da fila, registram por {@link #registrarNoSino}.
 */
@Service
public class PushService {

    /** Quantos aparelhos um usuário registra; o 6º troca o mais antigo. */
    static final int MAXIMO_DE_TOKENS = 5;

    /** R8: quem lê os pontos de atenção (o Administrador tem todas, por {@code PermissoesDoUsuario}). */
    static final Set<String> PERMISSOES_DA_ATENCAO = Set.of("ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER");

    /** Quem vê o financeiro do aluno (V141): os avisos {@link TipoDePush#doFinanceiro} só vão a ele. */
    static final Set<String> PERMISSOES_DO_FINANCEIRO = Set.of("ALUNO_LER", "FINANCEIRO_LER");

    /** Quem recebe e abre os avisos de interessado. */
    static final Set<String> PERMISSOES_DA_INSCRICAO = Set.of("INSCRICAO_LER");

    /** Quem abre a ficha que recebeu ({@link TipoDePush#ALUNO_RECEBIDO}). */
    static final Set<String> PERMISSOES_DO_ALUNO = Set.of("ALUNO_LER");

    /**
     * shortcut: "várias inscrições seguidas" = chegadas até 5 min depois do último push do mesmo tipo; virar ajuste se a equipe
     * pedir outro ritmo.
     */
    static final int MINUTOS_PARA_JUNTAR_INTERESSADOS = 5;

    /** O membro, conferido de novo pelo job na hora do envio do push de atenção. */
    public enum Membro { RECEBE, NAO_RECEBE, INATIVO }

    private final PushRepositorio repositorio;
    private final PushTokenRepository tokens;
    private final PushProperties propriedades;
    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final Auditoria auditoria;
    private final NotificacaoService notificacoes;

    PushService(PushRepositorio repositorio, PushTokenRepository tokens, PushProperties propriedades, UsuarioRepository usuarios,
            PermissoesDoUsuario permissoes, Auditoria auditoria, NotificacaoService notificacoes) {
        this.repositorio = repositorio;
        this.tokens = tokens;
        this.propriedades = propriedades;
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.auditoria = auditoria;
        this.notificacoes = notificacoes;
    }

    @Transactional
    public void registrar(UUID usuarioId, String token, String plataforma) {
        repositorio.registrar(TenantContext.get(), usuarioId, token, plataforma, MAXIMO_DE_TOKENS);
    }

    /** Idempotente: token que não existe não é erro. */
    @Transactional
    public void remover(UUID usuarioId, String token) {
        repositorio.removerToken(TenantContext.get(), usuarioId, token);
    }

    /** Sem informar o token (o aparelho não o devolveu): apaga todos os do próprio usuário da sessão. */
    @Transactional
    public void removerTodos(UUID usuarioId) {
        repositorio.apagarDoUsuario(TenantContext.get(), usuarioId);
    }

    /**
     * Apaga todos os tokens do usuário. Chamado onde as sessões dele são encerradas (inativar, senha provisória, troca de
     * senha, "esqueci a senha", anonimização, "Excluir minha conta" e, na equipe, desativar, trocar o perfil ou tirar
     * permissões dele), com a consultoria dada, sem depender do {@code TenantContext}.
     */
    @Transactional
    public void apagarDoUsuario(UUID consultoriaId, UUID usuarioId) {
        if (consultoriaId != null && usuarioId != null) {
            repositorio.apagarDoUsuario(consultoriaId, usuarioId);
        }
    }

    /**
     * Gancho do aviso de compromisso: na MESMA transação que grava o aviso interno, deixa um envio na fila para cada aluno
     * avisado que tem token. Com a chave desligada não faz nada.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void enfileirarParaAlunos(UUID consultoriaId, Collection<UUID> alunoIds) {
        alunoIds.forEach(alunoId -> avisarAluno(consultoriaId, alunoId, TipoDePush.COMPROMISSO));
        if (propriedades.habilitado() && !alunoIds.isEmpty()) {
            repositorio.enfileirar(consultoriaId, alunoIds, TipoDePush.COMPROMISSO);
        }
    }

    /**
     * Gancho do plano liberado: na MESMA transação que o libera, deixa um envio {@code PLANO_LIBERADO} na fila (texto fixo, sem
     * dado pessoal) se o aluno tem token. Chave desligada: não faz nada (fica só o aviso dentro do app).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void enfileirarPlanoLiberado(UUID consultoriaId, UUID alunoId) {
        avisarAluno(consultoriaId, alunoId, TipoDePush.PLANO_LIBERADO);
        if (propriedades.habilitado()) {
            repositorio.enfileirar(consultoriaId, List.of(alunoId), TipoDePush.PLANO_LIBERADO);
        }
    }

    /**
     * Gancho das regras de atenção (R7, R8): na MESMA transação do envio da atualização que teve pontos de atenção (depois de os
     * fatos serem gravados), deixa um {@code ATUALIZACAO_ATENCAO} para o responsável do aluno, se ele é membro ativo, tem
     * {@link #PERMISSOES_DA_ATENCAO}, a preferência ligada e token. Sem responsável, ninguém; nenhum outro membro da equipe. O corpo
     * (primeiro nome do aluno, sem quantos nem o que bateu) é montado pelo job na hora do envio. Chave do push desligada: nada.
     * O item do sino abre a própria atualização.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void enfileirarAtencaoAoResponsavel(UUID consultoriaId, UUID alunoId, UUID atualizacaoId) {
        responsavelDoSino(consultoriaId, alunoId).ifPresent(u -> avisarMembro(consultoriaId, u.getId(), TipoDePush.ATUALIZACAO_ATENCAO,
                "/treinador/atualizacoes/" + atualizacaoId, atualizacaoId.toString()));
        responsavelQueRecebe(consultoriaId, alunoId).ifPresent(u -> repositorio.enfileirarAtencao(consultoriaId, u.getId(), alunoId));
    }

    /**
     * Gancho da regra "Nota no treino" (D7), chamado por {@code atencao.NotaNoTreinoAtencao} numa transação própria: o mesmo
     * destinatário e a mesma preferência do aviso de atenção ({@link #PERMISSOES_DA_ATENCAO}, {@code push_atencao}, token). O corpo
     * leva o primeiro nome do aluno e o exercício ({@link TipoDePush#corpoDaNota}), nunca o texto da nota; nada vai a log. Sem limite
     * por hora: quem chama decide quando avisar (uma vez por sessão); só o pendente repetido do mesmo aluno é juntado, e os de
     * alunos diferentes saem num push só no job ({@code "N alunos escreveram notas no treino"}). Exige {@code TenantContext} e
     * transação abertos pelo chamador. Chave do push desligada, sem responsável ou sem token: nada.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void enfileirarNotaNoTreinoAoResponsavel(UUID consultoriaId, UUID alunoId, String exercicioNome) {
        responsavelDoSino(consultoriaId, alunoId).ifPresent(u -> avisarMembro(consultoriaId, u.getId(), TipoDePush.NOTA_NO_TREINO,
                "/treinador/alunos/" + alunoId + "?aba=acompanhamento", chaveDaHora(alunoId)));
        responsavelQueRecebe(consultoriaId, alunoId).ifPresent(u -> repositorio.enfileirarNotaNoTreino(consultoriaId, u.getId(),
                alunoId, TipoDePush.corpoDaNota(repositorio.nomeDoAluno(consultoriaId, alunoId), exercicioNome)));
    }

    /**
     * Gancho da gamificação: na MESMA transação que concede os emblemas, um item no sino e um envio {@code EMBLEMAS} (se o aluno
     * tem token). O sino conta os {@code novos} do evento; o push conta os {@code naoVistos}, porque vários eventos antes do envio
     * viram um push só. Só a contagem vai no texto.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void enfileirarEmblemas(UUID consultoriaId, UUID alunoId, int novos, int naoVistos, String chave) {
        TipoDePush tipo = TipoDePush.EMBLEMAS;
        notificacoes.registrarParaAluno(consultoriaId, alunoId, tipo.name(), tipo.titulo(), TipoDePush.corpoDosEmblemas(novos),
                tipo.destinoNoApp(), chave);
        if (propriedades.habilitado()) {
            repositorio.enfileirarEmblemas(consultoriaId, alunoId, TipoDePush.corpoDosEmblemas(naoVistos));
        }
    }

    /**
     * Patente nova: o mesmo tipo {@code EMBLEMAS} (e a mesma escolha do aluno). A {@code chave} é da patente: se o XP cair e
     * voltar, o sino não repete e o push não sai. Devolve se o aviso entrou.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean enfileirarPatente(UUID consultoriaId, UUID alunoId, String corpo, String chave) {
        TipoDePush tipo = TipoDePush.EMBLEMAS;
        return enfileirarUmaVez(consultoriaId, alunoId, tipo.titulo(), corpo, chave);
    }

    /**
     * Fim de temporada chegando ou resultado: o mesmo tipo {@code EMBLEMAS} (um tipo novo pediria refazer o CHECK de
     * {@code push_envio}); no sino o título é "Temporada". A {@code chave} é da temporada e do momento.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean enfileirarTemporada(UUID consultoriaId, UUID alunoId, String corpo, String chave) {
        return enfileirarUmaVez(consultoriaId, alunoId, "Temporada", corpo, chave);
    }

    private boolean enfileirarUmaVez(UUID consultoriaId, UUID alunoId, String titulo, String corpo, String chave) {
        TipoDePush tipo = TipoDePush.EMBLEMAS;
        boolean novo = notificacoes.registrarParaAluno(consultoriaId, alunoId, tipo.name(), titulo, corpo,
                tipo.destinoNoApp(), chave);
        if (novo && propriedades.habilitado()) {
            repositorio.enfileirarEmblemas(consultoriaId, alunoId, corpo);
        }
        return novo;
    }

    /**
     * Item do sino do aluno para os avisos que saem direto, fora da fila ({@code REENGAJAMENTO} e {@code SATISFACAO}): texto fixo do
     * tipo (nunca o texto da consultoria, que leva o nome). Quem chama é dono do evento e dá a {@code chave} dele.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void registrarNoSino(UUID consultoriaId, UUID alunoId, TipoDePush tipo, String chave) {
        notificacoes.registrarParaAluno(consultoriaId, alunoId, tipo.name(), tipo.titulo(), tipo.corpo(), tipo.destinoNoApp(), chave);
    }

    /** A chave do push ({@code TREINOS_PUSH_HABILITADO}): a rotina do pagamento atrasado não grava marco com ela desligada. */
    public boolean habilitado() {
        return propriedades.habilitado();
    }

    /**
     * Gancho da regra "Pagamento atrasado" (V141), chamado pela rotina do financeiro na MESMA transação que grava o marco em
     * {@code aviso_de_atraso}: um {@code COBRANCA_ATRASADA} para cada membro que recebe o financeiro do aluno
     * ({@link #quemRecebeOFinanceiro}). {@code referencia} é a da cobrança e do marco (dois marcos não se juntam); {@code dias} nulo
     * = o marco do último lembrete. O corpo leva o primeiro nome e os dias, nunca o valor. O item do sino abre a {@code cobrancaId} nas
     * cobranças do aluno. Devolve quantas linhas entraram.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public int enfileirarCobrancaAtrasada(UUID consultoriaId, UUID alunoId, UUID cobrancaId, UUID referencia, Integer dias) {
        // O sino registra para quem vê o financeiro mesmo sem push; a chave é a cobrança e o marco, então a repetição diária não duplica.
        quemRecebeOFinanceiro(consultoriaId, alunoId, false)
                .forEach(u -> avisarMembro(consultoriaId, u.getId(), TipoDePush.COBRANCA_ATRASADA,
                        "/treinador/financeiro?aba=cobrancas&alunoId=" + alunoId + "&cobranca=" + cobrancaId, referencia.toString()));
        List<Usuario> quem = quemRecebeOFinanceiro(consultoriaId, alunoId, true);
        if (quem.isEmpty()) {
            return 0;
        }
        String corpo = TipoDePush.corpoDaCobrancaAtrasada(repositorio.nomeDoAluno(consultoriaId, alunoId), dias);
        return (int) quem.stream().filter(u -> repositorio.enfileirarAoMembro(consultoriaId, u.getId(), TipoDePush.COBRANCA_ATRASADA,
                corpo, referencia)).count();
    }

    /**
     * Gancho da pausa automática por atraso (V141), na MESMA transação que pausa o acesso: um {@code ACESSO_PAUSADO} para cada membro
     * que recebe o financeiro do aluno. O corpo leva o primeiro nome, nunca o valor; a referência é o aluno.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void enfileirarAcessoPausado(UUID consultoriaId, UUID alunoId) {
        quemRecebeOFinanceiro(consultoriaId, alunoId, false)
                .forEach(u -> avisarMembro(consultoriaId, u.getId(), TipoDePush.ACESSO_PAUSADO,
                        "/treinador/alunos/" + alunoId + "?aba=ficha&secao=acesso", chaveDaHora(alunoId)));
        List<Usuario> quem = quemRecebeOFinanceiro(consultoriaId, alunoId, true);
        if (!quem.isEmpty()) {
            String corpo = TipoDePush.corpoDoAcessoPausado(repositorio.nomeDoAluno(consultoriaId, alunoId));
            quem.forEach(u -> repositorio.enfileirarAoMembro(consultoriaId, u.getId(), TipoDePush.ACESSO_PAUSADO, corpo, alunoId));
        }
    }

    /**
     * Aviso de interessado (V411), depois do commit que o criou, na transação de quem chama: item do sino (um por inscrição) e, se a
     * preferência do tipo está ligada, o push. Vai ao responsável, se ele pode ver interessados; sem ele, à equipe toda que pode.
     * {@code soResponsavel} (cadastro manual atribuído a outra pessoa): nunca cai para a equipe, que incluiria quem cadastrou.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void avisarInscricao(UUID consultoriaId, UUID inscricaoId, TipoDePush tipo, UUID responsavelId, boolean soResponsavel) {
        List<Usuario> quem = responsavelId == null ? List.of() : usuarios.findById(responsavelId).stream()
                .filter(u -> consultoriaId.equals(u.getConsultoriaId()) && veInscricoes(u)).toList();
        if (quem.isEmpty() && !soResponsavel) {
            quem = usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(consultoriaId, Papel.TREINADOR).stream()
                    .filter(this::veInscricoes).toList();
        }
        for (Usuario u : quem) {
            avisarMembro(consultoriaId, u.getId(), tipo, "/treinador/interessados/" + inscricaoId, inscricaoId.toString());
            if (propriedades.habilitado() && ligado(u, tipo)) {
                repositorio.enfileirarDeInteressados(consultoriaId, u.getId(), tipo, inscricaoId, MINUTOS_PARA_JUNTAR_INTERESSADOS);
            }
        }
    }

    /**
     * Troca de responsável (V411), na transação que troca, uma vez por operação (não por aluno ou interessado): só o novo
     * responsável. Quem troca para si ou tira o responsável não avisa, nem quem não pode ver o que recebeu; nunca cai para a equipe.
     * No sino, um item só abre a ficha; vários, a lista dele. shortcut: o push vai sem referência, então duas trocas antes do envio
     * saem num push só.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void avisarNovoResponsavel(UUID consultoriaId, UUID responsavelId, UUID quem, TipoDePush tipo, List<UUID> ids) {
        if (responsavelId == null || responsavelId.equals(quem) || ids.isEmpty()) {
            return;
        }
        boolean deAlunos = tipo == TipoDePush.ALUNO_RECEBIDO;
        String lista = deAlunos ? "/treinador/alunos" : "/treinador/interessados";
        usuarios.findById(responsavelId)
                .filter(u -> consultoriaId.equals(u.getConsultoriaId()) && (deAlunos ? veAlunos(u) : veInscricoes(u)))
                .ifPresent(u -> {
                    avisarMembro(consultoriaId, u.getId(), tipo, ids.size() == 1 ? lista + "/" + ids.getFirst() : lista + "?meus=true",
                            UUID.randomUUID().toString());
                    if (propriedades.habilitado() && ligado(u, tipo)) {
                        repositorio.enfileirarDeInteressados(consultoriaId, u.getId(), tipo, PushRepositorio.Reservado.SEM_REFERENCIA, 0);
                    }
                });
    }

    /**
     * Resumo dos retornos (V411) de uma consultoria no dia {@code hoje}: um por responsável que pode ver interessados. O item do
     * sino tem o dia como chave (único no banco): só quem o gravou enfileira o push, então rodar de novo, ou em duas instâncias ao
     * mesmo tempo (blue-green), não repete. Devolve quantos entraram no sino.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public int avisarRetornos(UUID consultoriaId, LocalDate hoje) {
        TipoDePush tipo = TipoDePush.RETORNOS_DO_DIA;
        int avisados = 0;
        for (var retornos : repositorio.retornosPorResponsavel(consultoriaId, hoje).entrySet()) {
            Usuario u = usuarios.findById(retornos.getKey())
                    .filter(x -> consultoriaId.equals(x.getConsultoriaId()) && veInscricoes(x)).orElse(null);
            if (u == null || !notificacoes.registrarParaMembro(consultoriaId, u.getId(), tipo.name(), tipo.titulo(),
                    TipoDePush.corpoDosRetornos(retornos.getValue()), "/treinador/interessados?retornos=ATE_HOJE&meus=true",
                    hoje.toString())) {
                continue;
            }
            avisados++;
            if (propriedades.habilitado() && ligado(u, tipo)) {
                repositorio.enfileirarDeInteressados(consultoriaId, u.getId(), tipo, PushRepositorio.Reservado.SEM_REFERENCIA, 0);
            }
        }
        return avisados;
    }

    private boolean veInscricoes(Usuario u) {
        return u.isAtivo() && u.getPapel() == Papel.TREINADOR && !u.isTecnico()
                && permissoes.codigos(u).containsAll(PERMISSOES_DA_INSCRICAO);
    }

    private boolean veAlunos(Usuario u) {
        return u.isAtivo() && u.getPapel() == Papel.TREINADOR && !u.isTecnico() && permissoes.codigos(u).containsAll(PERMISSOES_DO_ALUNO);
    }

    private static boolean ligado(Usuario u, TipoDePush tipo) {
        return switch (tipo) {
            case INSCRICAO_NOVA, INSCRICAO_RECEBIDA -> u.isPushInscricao();
            case INSCRICAO_PAGA -> u.isPushInscricaoPaga();
            case RETORNOS_DO_DIA -> u.isPushRetornos();
            default -> u.isPushAtencao();
        };
    }

    /**
     * Quem recebe os avisos do financeiro de um aluno (decisão do Gustavo, 07/12): o responsável dele, se é membro ativo com
     * {@link #PERMISSOES_DO_FINANCEIRO} (e então só ele, com a preferência {@code push_atencao}); senão os administradores ativos da
     * consultoria com a preferência ligada. {@code paraPush}: só quem recebe o push (vazio com a chave do push desligada, e só com a
     * preferência ligada); falso: quem vê o item do sino, sem olhar a chave nem a preferência.
     */
    private List<Usuario> quemRecebeOFinanceiro(UUID consultoriaId, UUID alunoId, boolean paraPush) {
        if (paraPush && !propriedades.habilitado()) {
            return List.of();
        }
        UUID responsavel = repositorio.responsavelDoAluno(consultoriaId, alunoId);
        Optional<Usuario> doAluno = responsavel == null ? Optional.empty() : usuarios.findById(responsavel)
                .filter(u -> consultoriaId.equals(u.getConsultoriaId()) && u.isAtivo() && u.getPapel() == Papel.TREINADOR && !u.isTecnico())
                .filter(u -> permissoes.codigos(u).containsAll(PERMISSOES_DO_FINANCEIRO));
        if (doAluno.isPresent()) {
            return doAluno.filter(u -> !paraPush || u.isPushAtencao()).map(List::of).orElse(List.of());
        }
        return usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(consultoriaId, Papel.TREINADOR).stream()
                .filter(u -> u.isAtivo() && (!paraPush || u.isPushAtencao()) && permissoes.administrador(u)).toList();
    }

    /** O responsável do aluno que vê os pontos de atenção (membro ativo, com as permissões), para o item do sino: sem olhar a chave nem a preferência do push. */
    private Optional<Usuario> responsavelDoSino(UUID consultoriaId, UUID alunoId) {
        UUID responsavel = repositorio.responsavelDoAluno(consultoriaId, alunoId);
        return responsavel == null ? Optional.empty()
                : usuarios.findById(responsavel).filter(u -> consultoriaId.equals(u.getConsultoriaId())).filter(this::veAtencao);
    }

    /** O responsável do aluno, se é membro ativo da consultoria e recebe os avisos de atenção; vazio com a chave do push desligada. */
    private Optional<Usuario> responsavelQueRecebe(UUID consultoriaId, UUID alunoId) {
        if (!propriedades.habilitado()) {
            return Optional.empty();
        }
        UUID responsavel = repositorio.responsavelDoAluno(consultoriaId, alunoId);
        if (responsavel == null) {
            return Optional.empty();
        }
        return usuarios.findById(responsavel).filter(u -> consultoriaId.equals(u.getConsultoriaId())).filter(this::recebeAtencao);
    }

    /**
     * O job confere de novo o membro de um {@code ATUALIZACAO_ATENCAO} (a fila não guarda o aluno: "ainda responsável" é conferido
     * ao enfileirar e, para pôr o nome no corpo, em {@code PushRepositorio.nomesDaAtencao}). Quem chama já está em {@code TenantContext.executarComo(consultoriaId)}, com a transação aberta
     * aqui dentro: o perfil tem {@code @TenantId} e, sem o contexto, ninguém teria permissão. Os do financeiro
     * ({@link TipoDePush#doFinanceiro}) conferem {@link #PERMISSOES_DO_FINANCEIRO}; os de interessado,
     * {@link #PERMISSOES_DA_INSCRICAO}; os demais, {@link #PERMISSOES_DA_ATENCAO}. Cada tipo olha a sua preferência.
     */
    @Transactional(readOnly = true)
    public Membro situacaoDoMembro(UUID consultoriaId, UUID usuarioId, TipoDePush tipo) {
        Usuario u = usuarios.findById(usuarioId).filter(x -> consultoriaId.equals(x.getConsultoriaId())).orElse(null);
        if (u == null || !u.isAtivo()) {
            return Membro.INATIVO;
        }
        Set<String> exigidas = tipo.deInteressados() ? PERMISSOES_DA_INSCRICAO
                : tipo.doFinanceiro() ? PERMISSOES_DO_FINANCEIRO
                : tipo == TipoDePush.ALUNO_RECEBIDO ? PERMISSOES_DO_ALUNO : PERMISSOES_DA_ATENCAO;
        boolean recebe = u.getPapel() == Papel.TREINADOR && ligado(u, tipo) && permissoes.codigos(u).containsAll(exigidas);
        return recebe ? Membro.RECEBE : Membro.NAO_RECEBE;
    }

    private boolean recebeAtencao(Usuario u) {
        return u.isPushAtencao() && veAtencao(u);
    }

    private boolean veAtencao(Usuario u) {
        return u.isAtivo() && u.getPapel() == Papel.TREINADOR && !u.isTecnico() && permissoes.codigos(u).containsAll(PERMISSOES_DA_ATENCAO);
    }

    /** Item do sino do aluno (usuário do aluno ativo e não anonimizado), com o texto fixo do push; sem destinatário não grava. */
    private void avisarAluno(UUID consultoriaId, UUID alunoId, TipoDePush tipo) {
        notificacoes.registrarParaAluno(consultoriaId, alunoId, tipo.name(), tipo.titulo(), tipo.corpo(), tipo.destinoNoApp(), chaveDaHora(alunoId));
    }

    private void avisarMembro(UUID consultoriaId, UUID usuarioId, TipoDePush tipo, String destino, String chave) {
        notificacoes.registrarParaMembro(consultoriaId, usuarioId, tipo.name(), tipo.titulo(), tipo.corpo(), destino, chave);
    }

    /**
     * Chave de origem de um aviso sem id próprio: o aluno e a hora. O mesmo evento repetido na hora (reenvio, nova tentativa) não duplica o item
     * do sino, no mesmo molde do push pendente que junta os repetidos; dois eventos de horas diferentes viram dois itens. shortcut: o limite é a
     * hora cheia (um aviso lido às 10h05 e outro evento às 10h30 não geram item novo), trocar por id do evento se o produto pedir.
     */
    private static String chaveDaHora(UUID origem) {
        return origem + ":" + Instant.now().truncatedTo(ChronoUnit.HOURS);
    }

    /** {@code GET /eu/preferencias-de-push}: as preferências da conta do membro da sessão. */
    @Transactional(readOnly = true)
    public PreferenciasDePush preferencias(UUID usuarioId) {
        return preferenciasDe(daSessao(usuarios.findById(usuarioId)));
    }

    /**
     * {@code PUT /eu/preferencias-de-push}: campo de interessado ausente mantém; mesmo valor não grava nem audita; quando muda,
     * auditoria de resumo fixo.
     */
    @Transactional
    public PreferenciasDePush alterarPreferencias(UUID usuarioId, PreferenciasDePush novas) {
        Usuario u = daSessao(usuarios.buscarParaAlterar(usuarioId));
        if (u.isPushAtencao() != novas.atencao()) {
            u.alterarPushAtencao(novas.atencao());
            auditoria.registrarEvento("PUSH_ATENCAO_ALTERADO", "USUARIO", u.getId(), "Alterou o aviso no celular de pontos de atenção.");
        }
        boolean inscricao = novas.inscricao() == null ? u.isPushInscricao() : novas.inscricao();
        boolean paga = novas.inscricaoPaga() == null ? u.isPushInscricaoPaga() : novas.inscricaoPaga();
        boolean retornos = novas.retornos() == null ? u.isPushRetornos() : novas.retornos();
        if (u.isPushInscricao() != inscricao || u.isPushInscricaoPaga() != paga || u.isPushRetornos() != retornos) {
            u.alterarPushDeInteressados(inscricao, paga, retornos);
            auditoria.registrarEvento("PUSH_INSCRICAO_ALTERADO", "USUARIO", u.getId(), "Alterou os avisos no celular de interessados.");
        }
        return preferenciasDe(u);
    }

    private static PreferenciasDePush preferenciasDe(Usuario u) {
        return new PreferenciasDePush(u.isPushAtencao(), u.isPushInscricao(), u.isPushInscricaoPaga(), u.isPushRetornos());
    }

    private static Usuario daSessao(Optional<Usuario> u) {
        return u.filter(x -> x.getConsultoriaId().equals(TenantContext.get()))
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
    }

    /** Exportação do aluno (LGPD): plataforma e data de cada aparelho; nunca o valor do token. */
    @Transactional(readOnly = true)
    public List<PushExportado> exportarDoAluno(UUID alunoId) {
        return tokens.doAluno(TenantContext.get(), alunoId).stream()
                .map(t -> new PushExportado(t.getPlataforma(), t.getCriadoEm())).toList();
    }
}
