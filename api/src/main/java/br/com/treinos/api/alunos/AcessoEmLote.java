package br.com.treinos.api.alunos;

import br.com.plataforma.comum.auth.EmailsDeAcesso;
import br.com.plataforma.comum.web.ForbiddenException;
import br.com.treinos.api.alunos.AlunoLoteService.Recusado;
import br.com.treinos.api.alunos.AlunoLoteService.Resultado;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.web.Emails;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Acesso ao app em lote ({@code ALUNO_CONVITE}): liberar pelo e-mail do cadastro, desativar (MANUAL) e reativar. Uma transação
 * com os alunos travados em ordem de id; id fora da consultoria ou do escopo derruba o lote (404), como as outras ações em lote.
 * Cada aluno é classificado ANTES de chamar a regra individual, que lança em qualquer impedimento e marcaria a transação para
 * desfazer: assim um impedido vira contagem ou recusado e não derruba os outros. Nada de nome nem e-mail em log ou auditoria.
 */
@Service
public class AcessoEmLote {

    /** Cada aluno da seleção cai em um contador só, na ordem de precedência; os sete somam {@code selecionados}. */
    public record Liberacao(int selecionados, int liberados, int jaTinhamAcesso, int semEmail, int emailEmUso,
                            int emailRepetidoNaSelecao, int inativosOuDesativados, int anonimizados) { }

    private final AlunoRepository alunos;
    private final UsuarioRepository usuarios;
    private final AcessoAutomaticoDoAluno acessoAutomatico;
    private final AcessoDoAlunoService acessos;

    public AcessoEmLote(AlunoRepository alunos, UsuarioRepository usuarios, AcessoAutomaticoDoAluno acessoAutomatico,
                        AcessoDoAlunoService acessos) {
        this.alunos = alunos;
        this.usuarios = usuarios;
        this.acessoAutomatico = acessoAutomatico;
        this.acessos = acessos;
    }

    /**
     * Precedência: anonimizado, inativo ou acesso desativado (MANUAL ou ATRASO, com ou sem conta), já tem conta, sem e-mail ou
     * inválido, e-mail igual ao de outro aluno ativo, não anonimizado e sem conta da consultoria, na seleção ou não (nenhum deles
     * ganha conta; independe de como o app fatia em 100), e-mail de outra conta, libera.
     */
    @Transactional
    public Liberacao liberar(List<UUID> ids) {
        List<Aluno> selecionados = AlunoLoteService.travar(alunos, ids);
        int anonimizados = 0, inativos = 0, jaTinham = 0, semEmail = 0, repetidos = 0, emUso = 0, liberados = 0;
        List<Aluno> candidatos = new ArrayList<>();
        for (Aluno aluno : selecionados) {
            String email = Emails.normalizar(aluno.getEmail());
            if (aluno.isAnonimizado()) {
                anonimizados++;
            } else if (!aluno.isAtivo() || aluno.getAcessoDesativadoMotivo() != null) {
                inativos++;
            } else if (aluno.getUsuarioId() != null) {
                jaTinham++;
            } else if (email.isEmpty() || !EmailsDeAcesso.enderecoValido(email)) {
                semEmail++;
            } else {
                candidatos.add(aluno);
            }
        }
        // Uma consulta para todos, antes de liberar qualquer um: vale também com o outro aluno fora desta fatia de 100.
        Set<String> repetidosNaConsultoria = candidatos.isEmpty() ? Set.of() : Set.copyOf(alunos.emailsRepetidosSemConta(
                candidatos.stream().map(a -> Emails.normalizar(a.getEmail())).collect(Collectors.toSet())));
        for (Aluno aluno : candidatos) {
            String email = Emails.normalizar(aluno.getEmail());
            if (repetidosNaConsultoria.contains(email)) {
                repetidos++;
            } else if (usuarios.existeEmailNaConsultoria(aluno.getConsultoriaId(), email)) {
                emUso++;
            } else if (acessoAutomatico.liberarPeloEmail(aluno)) {
                liberados++;
            } else {
                emUso++; // shortcut: corrida rara no índice único ux_usuario_email_consultoria não cai aqui, aborta a transação (500) e desfaz o lote; trocar por insert ... on conflict se aparecer
            }
        }
        return new Liberacao(selecionados.size(), liberados, jaTinham, semEmail, emUso, repetidos, inativos, anonimizados);
    }

    /**
     * Desativação MANUAL, como o "Desativar acesso" do cartão (encerra as sessões, inativa o usuário). Pula quem não tem conta e quem
     * já está MANUAL; anonimizado volta em {@code recusados}. Aluno em ATRASO sem {@code FINANCEIRO_ALTERAR} = 403 para o lote inteiro.
     */
    @Transactional
    public Resultado desativar(List<UUID> ids) {
        List<Aluno> selecionados = AlunoLoteService.travar(alunos, ids);
        exigirPermissaoDoAtraso(selecionados);
        List<Recusado> recusados = new ArrayList<>();
        List<UUID> alterar = new ArrayList<>();
        for (Aluno aluno : selecionados) {
            if (aluno.isAnonimizado()) {
                recusados.add(anonimizado(aluno));
            } else if (aluno.getUsuarioId() != null && aluno.getAcessoDesativadoMotivo() != MotivoDoAcessoDesativado.MANUAL) {
                alterar.add(aluno.getId());
            }
        }
        // Só depois de classificar todos: cada chamada encerra as sessões, que não voltam atrás.
        alterar.forEach(acessos::desativar);
        return new Resultado(selecionados.size(), alterar.size(), List.copyOf(recusados));
    }

    /**
     * "Reativar acesso" em lote: limpa a desativação (MANUAL liga o usuário de novo). Pula quem não está desativado; inativo e anonimizado voltam em {@code recusados}. ATRASO sem {@code FINANCEIRO_ALTERAR} = 403 para o lote inteiro.
     */
    @Transactional
    public Resultado reativar(List<UUID> ids) {
        List<Aluno> selecionados = AlunoLoteService.travar(alunos, ids);
        exigirPermissaoDoAtraso(selecionados);
        List<Recusado> recusados = new ArrayList<>();
        List<UUID> alterar = new ArrayList<>();
        for (Aluno aluno : selecionados) {
            MotivoDoAcessoDesativado motivo = aluno.getAcessoDesativadoMotivo();
            // A pausa por atraso não exige conta (o individual também a limpa sem usuário); o MANUAL sem conta não existe.
            boolean semNadaAReativar = motivo == null || (motivo == MotivoDoAcessoDesativado.MANUAL && aluno.getUsuarioId() == null);
            if (aluno.isAnonimizado()) {
                recusados.add(anonimizado(aluno));
            } else if (semNadaAReativar) {
                continue;
            } else if (!aluno.isAtivo()) {
                recusados.add(new Recusado(aluno.getId(), "ALUNO_INATIVO", "Aluno inativo. Reative o aluno antes de reativar o acesso."));
            } else {
                alterar.add(aluno.getId());
            }
        }
        alterar.forEach(acessos::reativar);
        return new Resultado(selecionados.size(), alterar.size(), List.copyOf(recusados));
    }

    /** O 403 neutro do individual, antes de qualquer efeito: a pausa por atraso só sai (ou vira MANUAL) com o Financeiro. */
    private static void exigirPermissaoDoAtraso(List<Aluno> selecionados) {
        boolean temAtraso = selecionados.stream()
                .anyMatch(a -> !a.isAnonimizado() && a.getAcessoDesativadoMotivo() == MotivoDoAcessoDesativado.ATRASO);
        if (temAtraso && !AcessoAtual.pode("FINANCEIRO_ALTERAR")) {
            throw new ForbiddenException(AcessoDoAlunoService.MENSAGEM_SEM_PERMISSAO, "PERMISSAO_NEGADA");
        }
    }

    private static Recusado anonimizado(Aluno aluno) {
        return new Recusado(aluno.getId(), "ALUNO_ANONIMIZADO", "Este aluno foi anonimizado e não pode mais ser alterado.");
    }
}
