package br.com.treinos.api.whatsapp;

import br.com.treinos.api.equipe.AcessoAtual;

import java.util.Arrays;
import java.util.List;

/**
 * O que a consultoria avisa pelo WhatsApp, cada tipo com o seu modelo (template) da Meta. Os três primeiros são os de
 * {@code TipoDeLembrete} (lembrete de cobrança, mesmos nomes); os outros, o compromisso marcado, remarcado ou cancelado.
 */
public enum TipoDeAviso {
    ANTES, NO_DIA, DEPOIS, COMPROMISSO_NOVO, COMPROMISSO_REMARCADO, COMPROMISSO_CANCELADO;

    /** Aviso de cobrança (a referência é a cobrança); senão, de compromisso (a referência é o compromisso). */
    public boolean ehLembrete() {
        return this == ANTES || this == NO_DIA || this == DEPOIS;
    }

    /** O que a equipe pode ver do histórico: sem {@code FINANCEIRO_LER}, o aviso de cobrança não entra em consulta nenhuma. */
    static List<TipoDeAviso> visiveisParaAEquipe() {
        boolean financeiro = AcessoAtual.pode("FINANCEIRO_LER");
        return Arrays.stream(values()).filter(t -> financeiro || !t.ehLembrete()).toList();
    }
}
