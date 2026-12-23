package br.com.treinos.api.automacoes;

import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.notificacoes.NotificacaoService;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * O item do sino da equipe (texto fixo, sem nome nem conteúdo): vai ao responsável do aluno, se é membro ativo que lê a conversa;
 * senão aos administradores (o mesmo critério dos avisos do financeiro). Sem push: o sino basta para o que espera revisão.
 */
@Component
class AvisosDaEquipe {

    static final Set<String> PERMISSOES = Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "REGISTRO_LER");
    static final String DESTINO = "/treinador/automacoes";

    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final NotificacaoService notificacoes;

    AvisosDaEquipe(UsuarioRepository usuarios, PermissoesDoUsuario permissoes, NotificacaoService notificacoes) {
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.notificacoes = notificacoes;
    }

    void paraRevisar(UUID consultoriaId, UUID responsavel, String chave) {
        quem(consultoriaId, responsavel).forEach(u -> notificacoes.registrarParaMembro(consultoriaId, u.getId(), "AUTOMACAO_REVISAR",
                "Mensagens para revisar", "Há avisos das Automações para conferir.", DESTINO, chave));
    }

    void resposta(UUID consultoriaId, UUID responsavel, String chave) {
        quem(consultoriaId, responsavel).forEach(u -> notificacoes.registrarParaMembro(consultoriaId, u.getId(), "AUTOMACAO_RESPOSTA",
                "Resposta de aluno", "Um aluno respondeu uma mensagem. Abra para ler.", DESTINO, chave));
    }

    private List<Usuario> quem(UUID consultoriaId, UUID responsavel) {
        List<Usuario> doAluno = responsavel == null ? List.of() : usuarios.findById(responsavel).stream()
                .filter(u -> consultoriaId.equals(u.getConsultoriaId()) && u.isAtivo() && u.getPapel() == Papel.TREINADOR && !u.isTecnico())
                .filter(u -> permissoes.codigos(u).containsAll(PERMISSOES)).toList();
        return !doAluno.isEmpty() ? doAluno : usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(consultoriaId, Papel.TREINADOR).stream()
                .filter(u -> u.isAtivo() && permissoes.administrador(u)).toList();
    }
}
