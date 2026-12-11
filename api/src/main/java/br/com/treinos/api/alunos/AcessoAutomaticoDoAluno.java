package br.com.treinos.api.alunos;

import br.com.plataforma.comum.auth.EmailsDeAcesso;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.Emails;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Acesso do aluno liberado pelo e-mail (D4, 04/12): ao criar ou editar um aluno ativo, ainda sem conta, com e-mail válido e livre,
 * cria e liga o {@code Usuario} ativo SEM senha na mesma transação, levando o telefone guardado no cadastro. O aluno entra pelo
 * código de 6 dígitos no e-mail ({@code OtpAlunoService}) e pode criar a senha depois. E-mail que já é de outra conta não perde a
 * ficha: o aluno fica sem acesso e a ficha mostra {@code emailDeAcesso} nulo (o treinador usa "Alterar e-mail", a senha provisória
 * ou o convite). Só acontece quando quem age tem {@code ALUNO_CONVITE} (sem usuário autenticado também nega): senão um perfil só com
 * {@code ALUNO_ALTERAR} trocaria o e-mail do cadastro e entraria como o aluno; sem a permissão o aluno é salvo sem acesso, sem erro, e
 * quem tem o convite libera depois pelo cartão Acesso. A sessão de suporte da Central nunca libera (nem com a permissão do dono): o
 * aluno criado, editado ou importado em suporte fica sem acesso, sem erro, e o dono libera depois (D10 do plano do suporte; as rotas de
 * acesso e convite também são barradas ao suporte em {@code SessaoDeSuporte.SENSIVEIS}). As importações por planilha, de uma aba ({@code GravadorDaImportacao}) e completa ({@code GravacaoDaPlanilha}), também passam por aqui ({@link #liberarNaImportacao}), só com o aluno novo e sem mandar e-mail; o "Desfazer" da planilha completa apaga a conta que ela criou e nunca foi usada. Quem já tinha cadastro sem acesso não ganha conta por migration nem na importação (D16): só passa por aqui ao ser criado ou editado, ou pela manutenção coletiva (`POST /alunos/lote/acesso/liberar`, `AcessoEmLote`), que reaproveita {@link #liberarPeloEmail}.
 */
@Component
public class AcessoAutomaticoDoAluno {

    /** Aviso das importações (a linha foi gravada) do aluno novo cujo e-mail já é de outra conta: fixo, sem repetir o e-mail (D4). */
    public static final String EMAIL_DE_OUTRA_CONTA =
            "E-mail já usado por outra conta: o aluno foi salvo sem acesso ao app. Para liberar, troque o e-mail na ficha.";

    private final UsuarioRepository usuarios;
    private final AlunoRepository alunos;
    private final Auditoria auditoria;

    AcessoAutomaticoDoAluno(UsuarioRepository usuarios, AlunoRepository alunos, Auditoria auditoria) {
        this.usuarios = usuarios;
        this.alunos = alunos;
        this.auditoria = auditoria;
    }

    /**
     * O aluno já deve estar gravado (tem id) e, se for de um cadastro existente, travado por quem chama. Devolve se criou o acesso.
     * Roda só dentro da transação de quem chama.
     */
    // shortcut: confere o e-mail com existeEmailNaConsultoria e não captura a violação do índice único (o Postgres já abortou a transação); a corrida de dois cadastros do mesmo e-mail no mesmo instante dá erro e a pessoa repete, troque por insert ... on conflict se isso aparecer.
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean liberarPeloEmail(Aluno aluno) {
        if (!AcessoAtual.pode("ALUNO_CONVITE") || emSuporte() || aluno.getUsuarioId() != null || !aluno.isAtivo() || aluno.isAnonimizado()) {
            return false;
        }
        String email = Emails.normalizar(aluno.getEmail());
        if (email.isEmpty() || !EmailsDeAcesso.enderecoValido(email) || usuarios.existeEmailNaConsultoria(aluno.getConsultoriaId(), email)) {
            return false;
        }
        Usuario usuario = Usuario.alunoSemSenha(aluno.getConsultoriaId(), aluno.getId(), email, aluno.getNome());
        usuario.alterarTelefone(aluno.tirarTelefoneSemAcesso()); // o telefone guardado no cadastro passa ao usuário
        usuario = usuarios.saveAndFlush(usuario);
        // Não consome o convite: o treinador pode ter acabado de mandar o link (hotfix 10/12, "expirado" horas depois de gerar).
        aluno.ligarContaSemSenha(usuario.getId());
        alunos.saveAndFlush(aluno);
        auditoria.registrarEvento("ALUNO_ACESSO_LIBERADO", "ALUNO", aluno.getId(), "Liberou o acesso do aluno pelo e-mail do cadastro.");
        return true;
    }

    private static boolean emSuporte() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof UsuarioAutenticado eu && eu.suporte();
    }

    /**
     * Importações (uma aba e planilha completa), só com o aluno novo: libera como {@link #liberarPeloEmail} e devolve
     * {@link #EMAIL_DE_OUTRA_CONTA} quando o e-mail já é de outra conta (a linha fica gravada, sem acesso); nulo nos demais casos.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public String liberarNaImportacao(Aluno aluno) {
        if (liberarPeloEmail(aluno) || aluno.getEmail() == null) {
            return null;
        }
        return usuarios.existeEmailNaConsultoria(aluno.getConsultoriaId(), Emails.normalizar(aluno.getEmail())) ? EMAIL_DE_OUTRA_CONTA : null;
    }
}
