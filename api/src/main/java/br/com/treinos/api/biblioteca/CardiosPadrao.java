package br.com.treinos.api.biblioteca;

import java.util.List;

/**
 * Cardios que toda consultoria recebe na biblioteca (R1128-C12, 01/12: "põe bike, caminhada, corrida"): são os itens da
 * folha "Escolher cardio". Só nome, modalidade e tipo; nada de valor de saúde, e as medidas ficam no padrão (as duas). Não
 * há tipo "Caminhada" no {@link Exercicio.TipoDeCardio}: ela entra como {@code OUTRO}. A V128 grava esta lista nas
 * consultorias que já existiam; as novas a recebem em {@code ReceitaService.garantirPadrao}. Nome que a consultoria já
 * tem (ativo ou excluído, sem caixa) fica de fora: não duplica o que o treinador cadastrou nem volta o que ele excluiu.
 */
public final class CardiosPadrao {

    private CardiosPadrao() {
    }

    public record Item(String nome, Exercicio.TipoDeCardio tipo) {
    }

    public static final List<Item> ITENS = List.of(
            new Item("Bike", Exercicio.TipoDeCardio.BIKE),
            new Item("Caminhada", Exercicio.TipoDeCardio.OUTRO),
            new Item("Corrida", Exercicio.TipoDeCardio.CORRIDA_AO_AR_LIVRE));
}
