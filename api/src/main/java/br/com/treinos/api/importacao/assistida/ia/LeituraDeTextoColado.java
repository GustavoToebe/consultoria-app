package br.com.treinos.api.importacao.assistida.ia;

import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Map;

/**
 * O que a leitura de um texto colado pelo assistente tem em comum com a importação assistida: o formato pedido à IA, o
 * aviso de que o texto é dado e o decodificador. Quem chama o provedor e cobra os créditos é o
 * {@code InterpretacaoDeTextoService}; o nome de aluno que a IA ache no texto é ignorado.
 */
public final class LeituraDeTextoColado {

    private LeituraDeTextoColado() {
    }

    /** Parte fixa do sistema (igual para todas as consultorias). {@code treino} falso = dieta. */
    public static String instrucoes(boolean treino) {
        return "Você é o assistente de importação da plataforma Overtraining.\n"
                + "O treinador colou o texto de um plano de " + (treino ? "treino" : "dieta") + " de uma pessoa só. Extraia só "
                + (treino ? "o treino: \"dieta\" é null e \"pesos\" é vazio." : "a dieta: \"treino\" é null e \"pesos\" é vazio.")
                + " Responda com um único item em \"grupos\".\n"
                + InterpretadorIa.SOBRE_O_DOCUMENTO
                + DecodificadorDaProposta.FORMATO_DA_RESPOSTA
                + "Responda só com o JSON do formato.";
    }

    /** Os tipos de série da metodologia ({@code CODIGO = Nome (PAPEL)}); a biblioteca não vai: o app liga pelo nome. */
    public static String metodologia(List<String> tipos) {
        return DecodificadorDaProposta.trechoDeMetodologiaEBiblioteca(contexto("", tipos));
    }

    /** O texto entre as marcas de dado. */
    public static String mensagem(String texto) {
        return InterpretadorIa.emDocumento(texto);
    }

    /** Lança {@link IllegalStateException} quando a resposta não tem objeto JSON nem nada aproveitável. */
    public static ResultadoInterpretacao decodificar(JsonMapper json, String resposta) {
        return DecodificadorDaProposta.decodificar(json, json.readTree(DecodificadorDaProposta.objetoJson(resposta)),
                contexto(resposta, List.of()));
    }

    private static ContextoIa contexto(String texto, List<String> tipos) {
        return new ContextoIa("texto", "TEXTO_LIVRE", List.of(), texto, tipos, Map.of());
    }
}
