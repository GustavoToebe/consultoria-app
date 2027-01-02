package br.com.treinos.api.automacoes;

import br.com.treinos.api.notificacoes.AvisoDoSino;
import br.com.treinos.api.notificacoes.AvisosParaAEquipe;
import br.com.treinos.api.notificacoes.NotificacaoService;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * O item do sino da equipe (texto fixo, sem nome nem conteúdo): vai ao responsável do aluno, se é membro ativo que lê a conversa;
 * senão aos administradores (o mesmo critério dos avisos do financeiro). Sem push: o sino basta para o que espera revisão.
 */
@Component
class AvisosDaEquipe {

    static final String DESTINO = "/treinador/automacoes";

    private final AvisosParaAEquipe equipe;
    private final NotificacaoService notificacoes;

    AvisosDaEquipe(AvisosParaAEquipe equipe, NotificacaoService notificacoes) {
        this.equipe = equipe;
        this.notificacoes = notificacoes;
    }

    void paraRevisar(UUID consultoriaId, UUID responsavel, String chave) {
        avisar(consultoriaId, responsavel, "AUTOMACAO_REVISAR", "Mensagens para revisar", "Há avisos das Automações para conferir.", chave);
    }

    void resposta(UUID consultoriaId, UUID responsavel, String chave) {
        avisar(consultoriaId, responsavel, "AUTOMACAO_RESPOSTA", "Resposta de aluno", "Um aluno respondeu uma mensagem. Abra para ler.", chave);
    }

    private void avisar(UUID consultoriaId, UUID responsavel, String tipo, String titulo, String texto, String chave) {
        equipe.quemRecebe(consultoriaId, responsavel, AvisoDoSino.MENSAGEM.permissoes()).forEach(u ->
                notificacoes.registrarParaMembro(consultoriaId, u.getId(), tipo, titulo, texto, DESTINO, chave));
    }
}
