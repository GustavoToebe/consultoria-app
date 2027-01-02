package br.com.treinos.api.alunos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.conta.PlanoDaConsultoria;
import br.com.treinos.api.conta.PlanoException;
import br.com.treinos.api.questionarios.QuestionarioService;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.tags.TagsDeAlunoDtos.TagResumo;
import br.com.treinos.api.tags.TagsDeAlunoDtos.TagsDoAlunoRequest;
import br.com.treinos.api.tags.TagsDeAlunoService;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Ações em lote na lista de alunos: trocar responsável, trocar questionário e desativar. Tudo ou nada numa transação:
 * qualquer id que não seja da consultoria (ou não exista) responde 404 e nada muda, e um aluno anonimizado recusa o
 * lote inteiro (409). Cada aluno alterado gera a sua linha de auditoria, com as mesmas ações das rotas individuais.
 * Não confere a versão (lock otimista) do aluno: vale a última escrita. Exceção do desativar: o aluno ativo com contrato
 * fechado vigente não é inativado e volta em {@code recusados} (código {@code CONTRATO_FECHADO_VIGENTE}), sem auditoria nem efeito,
 * e os demais seguem. Também em {@code recusados}, sem derrubar o lote: o anonimizado no reativar, na pausa automática e nas tags;
 * no reativar, quem não cabe no limite; nas tags, quem passaria do teto por aluno. O acesso ao app em lote fica em {@link AcessoEmLote}.
 */
@Service
public class AlunoLoteService {

    public static final int LIMITE = 100;

    /** {@code alunoId} recusado no lote, com o {@code codigo} e a {@code mensagem} que a rota individual daria. */
    public record Recusado(UUID alunoId, String codigo, String mensagem) { }

    public record Resultado(int selecionados, int alterados, List<Recusado> recusados) { }

    private final AlunoRepository alunos;
    private final AlunoService alunoService;
    private final QuestionarioService questionarios;
    private final Auditoria auditoria;
    private final LimiteDoTreinador limiteDoTreinador;
    private final PlanoDaConsultoria plano;
    private final TagsDeAlunoService tags;

    public AlunoLoteService(AlunoRepository alunos, AlunoService alunoService, QuestionarioService questionarios,
                            Auditoria auditoria, LimiteDoTreinador limiteDoTreinador, PlanoDaConsultoria plano,
                            TagsDeAlunoService tags) {
        this.limiteDoTreinador = limiteDoTreinador;
        this.plano = plano;
        this.tags = tags;
        this.alunos = alunos;
        this.alunoService = alunoService;
        this.questionarios = questionarios;
        this.auditoria = auditoria;
    }

    @Transactional
    public Resultado trocarResponsavel(List<UUID> ids, UUID responsavelId) {
        if (responsavelId != null) {
            alunoService.travarConsultoria(); // D9: a consultoria antes dos alunos, como a vaga do plano e a agenda
        }
        List<Aluno> selecionados = travar(alunos, ids);
        selecionados.forEach(AlunoService::exigirNaoAnonimizado);
        if (responsavelId != null) {
            // D15: só os selecionados ativos que ainda não são do membro ocupam vaga nele; tudo ou nada, antes de mexer em qualquer um.
            UUID novo = alunoService.responsavelValido(responsavelId).getId();
            long chegando = selecionados.stream().filter(Aluno::isAtivo).filter(a -> !novo.equals(a.getResponsavelId())).count();
            limiteDoTreinador.exigirVaga(novo, chegando, null);
        }
        List<UUID> alterados = new ArrayList<>();
        for (Aluno aluno : selecionados) {
            UUID anterior = aluno.getResponsavelId();
            alunoService.definirResponsavel(aluno, responsavelId);
            if (!Objects.equals(anterior, aluno.getResponsavelId())) {
                alunos.save(aluno);
                alunoService.guardarResponsavelAnterior(aluno, anterior);
                auditoria.registrarEvento("ALUNO_RESPONSAVEL_ALTERADO", "ALUNO", aluno.getId(), "Alterou o responsável do aluno.");
                alterados.add(aluno.getId());
            }
        }
        alunos.flush();
        alunoService.avisarNovoResponsavel(responsavelId, alterados);
        return new Resultado(selecionados.size(), alterados.size(), List.of());
    }

    /** {@code questionarioId} nulo devolve os alunos ao padrão da consultoria. */
    @Transactional
    public Resultado trocarQuestionario(List<UUID> ids, UUID questionarioId) {
        List<Aluno> selecionados = travar(alunos, ids);
        selecionados.forEach(AlunoService::exigirNaoAnonimizado);
        questionarios.exigirEscolhivel(questionarioId);
        int alterados = 0;
        for (Aluno aluno : selecionados) {
            if (!Objects.equals(aluno.getQuestionarioId(), questionarioId)) {
                aluno.alterarQuestionario(questionarioId);
                alunos.save(aluno);
                auditoria.registrarEvento("ALUNO_QUESTIONARIO_ALTERADO", "ALUNO", aluno.getId(),
                        "Trocou o questionário de atualização do aluno.");
                alterados++;
            }
        }
        alunos.flush();
        return new Resultado(selecionados.size(), alterados, List.of());
    }

    /**
     * Quem já está inativo (inclusive anonimizado) fica como está; os demais perdem o acesso e as sessões e têm os
     * compromissos futuros cancelados (D18). Quem tem contrato fechado vigente é recusado (ver a classe), sem derrubar o lote.
     */
    @Transactional
    public Resultado desativar(List<UUID> ids) {
        alunoService.travarConsultoria(); // antes de travar os alunos (D18: a agenda trava a consultoria primeiro)
        List<Aluno> selecionados = travar(alunos, ids);
        int alterados = 0;
        List<Recusado> recusados = new ArrayList<>();
        for (Aluno aluno : selecionados) {
            if (aluno.isAtivo() && alunoService.temContratoFechadoVigente(aluno)) {
                recusados.add(new Recusado(aluno.getId(), AlunoService.CODIGO_CONTRATO_FECHADO_VIGENTE,
                        AlunoService.MENSAGEM_CONTRATO_FECHADO_VIGENTE));
            } else if (aluno.isAtivo()) {
                alunoService.aplicarSituacao(aluno, false);
                alunos.save(aluno);
                alunoService.auditarSituacao(aluno);
                alterados++;
            }
        }
        alunos.flush();
        return new Resultado(selecionados.size(), alterados, List.copyOf(recusados));
    }

    /**
     * O inverso do {@link #desativar}: reativa o cadastro de quem está inativo ({@code aplicarSituacao}, que não religa o login
     * desativado pela equipe). Quem já está ativo fica como está. Não derruba o lote: anonimizado e quem não cabe no limite do plano
     * ({@code LIMITE_DO_PLANO}, conferido primeiro, como na rota individual) ou do responsável ({@code LIMITE_DO_TREINADOR}) voltam em
     * {@code recusados}, na ordem de id. As vagas são lidas uma vez, com a consultoria travada, e descontadas a cada reativação.
     */
    @Transactional
    public Resultado reativar(List<UUID> ids) {
        alunoService.travarConsultoria(); // D9: consultoria antes dos alunos, como o desativar e a vaga do plano
        List<Aluno> selecionados = travar(alunos, ids);
        Long vagasDoPlano = plano.vagasDeAluno(); // nulo = sem limite
        Map<UUID, Long> vagasDoResponsavel = new HashMap<>();
        int alterados = 0;
        List<Recusado> recusados = new ArrayList<>();
        for (Aluno aluno : selecionados) {
            if (aluno.isAtivo()) {
                continue;
            }
            UUID responsavel = aluno.getResponsavelId();
            // Lido antes de reativar qualquer aluno deste responsável; vagas(null, …) = sem limite.
            Long vagasDele = responsavel == null ? null
                    : vagasDoResponsavel.computeIfAbsent(responsavel, r -> limiteDoTreinador.vagas(r, null));
            if (aluno.isAnonimizado()) {
                recusados.add(anonimizado(aluno));
            } else if (vagasDoPlano != null && vagasDoPlano <= 0) {
                recusados.add(new Recusado(aluno.getId(), PlanoException.LIMITE, MENSAGEM_SEM_VAGA_NO_PLANO));
            } else if (vagasDele != null && vagasDele <= 0) {
                recusados.add(new Recusado(aluno.getId(), LimiteDoTreinador.CODIGO, LimiteDoTreinador.MENSAGEM));
            } else {
                alunoService.aplicarSituacao(aluno, true);
                alunos.save(aluno);
                alunoService.auditarSituacao(aluno);
                alterados++;
                if (vagasDoPlano != null) {
                    vagasDoPlano--;
                }
                if (vagasDele != null) {
                    vagasDoResponsavel.put(responsavel, vagasDele - 1);
                }
            }
        }
        alunos.flush();
        return new Resultado(selecionados.size(), alterados, List.copyOf(recusados));
    }

    static final String MENSAGEM_SEM_VAGA_NO_PLANO = "Seu plano não tem mais vagas de aluno ativo.";

    /**
     * "Nunca pausar automaticamente" por atraso em lote, pelo mesmo update dirigido do individual (a coluna é só leitura na JPA).
     * Quem já está no valor não muda nem é auditado. Anonimizado volta em {@code recusados} e os demais seguem.
     */
    @Transactional
    public Resultado definirPausaAutomaticaNunca(List<UUID> ids, boolean nunca) {
        List<Aluno> selecionados = travar(alunos, ids);
        List<Recusado> recusados = selecionados.stream().filter(Aluno::isAnonimizado).map(AlunoLoteService::anonimizado).toList();
        // Antes do primeiro update: ele limpa o contexto (clearAutomatically) e as entidades ficam desanexadas.
        List<Aluno> mudam = selecionados.stream().filter(a -> !a.isAnonimizado() && a.isPausaAutomaticaNunca() != nunca).toList();
        for (Aluno aluno : mudam) {
            alunos.definirPausaAutomaticaNunca(aluno.getConsultoriaId(), aluno.getId(), nunca);
            auditoria.registrarEvento("ALUNO_PAUSA_AUTOMATICA_ALTERADA", "ALUNO", aluno.getId(),
                    AcessoDoAlunoService.RESUMO_PAUSA_AUTOMATICA);
        }
        return new Resultado(selecionados.size(), mudam.size(), recusados);
    }

    public enum ModoDasTags { ADICIONAR, REMOVER, SUBSTITUIR }

    /**
     * Tags em lote pela regra do individual ({@code definirDoAluno}, que audita quem muda). Ordem das recusas do lote inteiro: id
     * 404, lista vazia em ADICIONAR/REMOVER 400, mais de 10 tags 422 {@code TAGS_LIMITE}, tag de outra consultoria 404. Voltam em
     * {@code recusados}, sem derrubar os outros: anonimizado ({@code ALUNO_ANONIMIZADO}) e quem passaria de 10 com o ADICIONAR
     * ({@code TAGS_LIMITE}).
     */
    @Transactional
    public Resultado alterarTags(List<UUID> ids, ModoDasTags modo, List<UUID> tagIds) {
        List<Aluno> selecionados = travar(alunos, ids);
        Set<UUID> pedidas = new LinkedHashSet<>(tagIds);
        if (pedidas.isEmpty() && modo != ModoDasTags.SUBSTITUIR) {
            throw new BadRequestException("Escolha ao menos uma tag.");
        }
        if (pedidas.size() > TagsDeAlunoService.TAGS_POR_ALUNO) {
            throw new ValidacaoException("Confira as tags.", "TAGS_LIMITE",
                    List.of(new ApiError.FieldError("tagIds", MENSAGEM_TAGS_LIMITE)));
        }
        tags.exigirExistem(pedidas);
        Map<UUID, List<TagResumo>> atuais = tags.dosAlunos(selecionados.stream().map(Aluno::getId).toList());
        int alterados = 0;
        List<Recusado> recusados = new ArrayList<>();
        for (Aluno aluno : selecionados) {
            if (aluno.isAnonimizado()) {
                recusados.add(anonimizado(aluno));
                continue;
            }
            Set<UUID> antes = new LinkedHashSet<>();
            atuais.getOrDefault(aluno.getId(), List.of()).forEach(t -> antes.add(t.id()));
            Set<UUID> depois = new LinkedHashSet<>(modo == ModoDasTags.SUBSTITUIR ? Set.of() : antes);
            if (modo == ModoDasTags.REMOVER) {
                depois.removeAll(pedidas);
            } else {
                depois.addAll(pedidas);
            }
            if (depois.equals(antes)) {
                continue;
            }
            if (depois.size() > TagsDeAlunoService.TAGS_POR_ALUNO) { // antes de chamar: o 422 de dentro desfaria o lote todo
                recusados.add(new Recusado(aluno.getId(), "TAGS_LIMITE", MENSAGEM_TAGS_LIMITE));
                continue;
            }
            tags.definirDoAluno(aluno.getId(), new TagsDoAlunoRequest(List.copyOf(depois)));
            alterados++;
        }
        return new Resultado(selecionados.size(), alterados, List.copyOf(recusados));
    }

    private static Recusado anonimizado(Aluno aluno) {
        return new Recusado(aluno.getId(), "ALUNO_ANONIMIZADO", "Este aluno foi anonimizado e não pode mais ser alterado.");
    }

    static final String MENSAGEM_TAGS_LIMITE = "Um aluno pode ter até " + TagsDeAlunoService.TAGS_POR_ALUNO + " tags.";

    /** Ids repetidos contam uma vez; id fora da consultoria atual não volta da consulta e derruba o lote com 404. */
    static List<Aluno> travar(AlunoRepository alunos, List<UUID> ids) {
        if (ids == null || ids.isEmpty()) {
            throw new BadRequestException("Escolha ao menos um aluno.");
        }
        var distintos = new LinkedHashSet<>(ids);
        if (distintos.contains(null) || distintos.size() > LIMITE) {
            throw new BadRequestException("Escolha de 1 a " + LIMITE + " alunos.");
        }
        List<Aluno> achados = alunos.buscarParaAlterarVarios(distintos);
        // Aluno de outro responsável, com a trava "só os próprios alunos", conta como não encontrado (o mesmo 404).
        if (achados.size() != distintos.size() || !achados.stream().allMatch(AlunosDoEscopo::alcanca)) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
        return achados;
    }
}
