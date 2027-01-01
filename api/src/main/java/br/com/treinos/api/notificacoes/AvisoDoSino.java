package br.com.treinos.api.notificacoes;

import br.com.treinos.api.auth.Usuario;

import java.util.List;
import java.util.Set;
import java.util.function.Predicate;

/**
 * Os avisos da equipe que cada membro pode desligar no sino (V626), com a permissão de quem pode ver cada um. A permissão vale
 * para gravar (quem recebe) e para ler; o desligado só vale para ler, então o que chegou volta quando ligar de novo.
 */
public enum AvisoDoSino {

    ATRASO(Set.of("ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"), Usuario::isSinoAtraso, "ATRASO_AVISADO"),
    /** A resposta do aluno a uma mensagem das Automações. */
    MENSAGEM(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "REGISTRO_LER"), Usuario::isSinoMensagem, "AUTOMACAO_RESPOSTA"),
    CONTRATO(Set.of("ALUNO_LER", "CONTRATO_LER"), Usuario::isSinoContrato, "CONTRATO_ASSINADO"),
    COBRANCA_PAGA(Set.of("ALUNO_LER", "FINANCEIRO_LER"), Usuario::isSinoCobrancaPaga, "COBRANCA_PAGA"),
    INTERESSADO(Set.of("INSCRICAO_LER"), Usuario::isSinoInteressado, "INSCRICAO_NOVA", "INSCRICAO_PAGA");

    private final Set<String> permissoes;
    private final Predicate<Usuario> ligado;
    private final List<String> tipos;

    AvisoDoSino(Set<String> permissoes, Predicate<Usuario> ligado, String... tipos) {
        this.permissoes = permissoes;
        this.ligado = ligado;
        this.tipos = List.of(tipos);
    }

    public Set<String> permissoes() {
        return permissoes;
    }

    boolean ligado(Usuario u) {
        return ligado.test(u);
    }

    List<String> tipos() {
        return tipos;
    }
}
