package br.com.treinos.api.alunos;

import br.com.treinos.api.termos.TermosService;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.UUID;

/**
 * Dado de saúde de um aluno só vai a um provedor de IA se nada aqui impedir: todo caminho que envia (o assistente e a leitura
 * de laudo) pergunta aqui. Desativar o acesso ou inativar é como a equipe atende quem retira o consentimento; a opção da ficha
 * ({@code semIaNaSaude}) faz o mesmo sem tirar o aluno do app.
 */
@Component
public class SaudeNaIa {

    /** {@code motivo}: dito a quem é da equipe, com o que fazer. */
    public enum Impedimento {
        DESLIGADA_NA_FICHA("A ficha deste aluno está marcada para não usar IA com os dados de saúde dele. Se o aluno mudar de ideia, "
                + "a equipe desmarca a opção na ficha."),
        ACESSO_DESATIVADO("Ele está inativo ou com o acesso desativado. Reative o aluno ou o acesso dele na ficha."),
        PRAZO_ENCERRADO("O prazo de acesso dele terminou. Ajuste a data do acesso na ficha."),
        SEM_ACEITE("Ele ainda não aceitou a versão atual do aviso de privacidade. Peça para o aluno abrir o app e aceitar o aviso "
                + "(se ele ainda não tem conta, envie o convite pela ficha).");

        private final String motivo;

        Impedimento(String motivo) {
            this.motivo = motivo;
        }

        public String motivo() {
            return motivo;
        }
    }

    private final TermosService termos;
    private final PoliticaDeAcesso politica;

    private final AlunoRepository alunos;

    public SaudeNaIa(TermosService termos, PoliticaDeAcesso politica, AlunoRepository alunos) {
        this.alunos = alunos;
        this.termos = termos;
        this.politica = politica;
    }

    /** Para quem só tem o id: 404 se o aluno não existe nesta consultoria. */
    public Optional<Impedimento> impedimentoDe(UUID alunoId) {
        return impedimento(alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado.")));
    }

    public Optional<Impedimento> impedimento(Aluno a) {
        Impedimento i = a.isSemIaNaSaude() ? Impedimento.DESLIGADA_NA_FICHA
                : !a.isAtivo() || a.isAnonimizado() || a.getAcessoDesativadoEm() != null ? Impedimento.ACESSO_DESATIVADO
                : politica.encerrado(a.getConsultoriaId(), a.getId()) ? Impedimento.PRAZO_ENCERRADO
                : a.getUsuarioId() == null || termos.pendente(a.getUsuarioId()) ? Impedimento.SEM_ACEITE
                : null;
        return Optional.ofNullable(i);
    }
}
