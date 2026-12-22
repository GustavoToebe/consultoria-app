package br.com.treinos.api.agente;

import br.com.treinos.api.importacao.assistida.ia.ConfiguracaoIaImportacao;
import org.springframework.stereotype.Component;

/**
 * Fail-closed: o agente só existe com a chave ligada e uma chave de API do Claude. A chave própria
 * ({@code TREINOS_AGENTE_CLAUDE_API_KEY}) vale mais que a da importação assistida ({@code TREINOS_IA_CLAUDE_API_KEY}), que serve de
 * reserva. Nunca grava nem imprime a chave.
 */
@Component
public class AgenteDisponibilidade {

    private final AgenteProperties propriedades;
    private final ConfiguracaoIaImportacao importacao;

    public AgenteDisponibilidade(AgenteProperties propriedades, ConfiguracaoIaImportacao importacao) {
        this.propriedades = propriedades;
        this.importacao = importacao;
    }

    public String chave() {
        String propria = propriedades.getClaudeApiKey();
        return propria.isBlank() ? importacao.getClaudeApiKey() : propria;
    }

    public boolean disponivel() {
        return propriedades.isHabilitado() && !chave().isBlank();
    }
}
