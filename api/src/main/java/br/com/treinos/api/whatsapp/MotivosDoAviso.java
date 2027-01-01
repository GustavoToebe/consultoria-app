package br.com.treinos.api.whatsapp;

import java.util.Objects;

/**
 * O código gravado na fila vira frase para o treinador; o código cru nunca sai da API. "Não enviado" ({@code CANCELADO}) lê só o
 * {@code motivo} e "Falhou" lê só o {@code codigo_erro} (um cancelado ou pendente pode carregar o erro de uma tentativa antiga).
 * Código que não está aqui recebe a frase genérica.
 */
final class MotivosDoAviso {

    static final String NAO_ENVIADO = "O aviso não foi enviado";
    static final String FALHA = "O WhatsApp não conseguiu enviar o aviso";

    private MotivosDoAviso() {
    }

    static String de(WhatsAppEnvio.Situacao situacao, String motivo, String codigoErro) {
        return switch (situacao) {
            case CANCELADO -> doCancelamento(Objects.toString(motivo, ""));
            case FALHOU -> daFalha(Objects.toString(codigoErro, ""));
            default -> null;
        };
    }

    private static String doCancelamento(String motivo) {
        return switch (motivo) {
            case "OPT_IN_DESLIGADO" -> "O aluno desligou os avisos";
            case "ALUNO_DESLIGOU" -> "O aluno desligou os lembretes de cobrança";
            case "ALUNO_INATIVO" -> "Aluno inativo";
            case "ALUNO_ANONIMIZADO" -> "Os dados do aluno foram anonimizados";
            case "SEM_TELEFONE" -> "Aluno sem telefone";
            case "SEM_CONEXAO" -> "WhatsApp não conectado";
            case "CONEXAO_REMOVIDA" -> "A conexão com o WhatsApp foi removida";
            case "SEM_MODELO" -> "Sem modelo cadastrado para este aviso";
            case "EXPIRADO" -> "Passou do prazo de envio";
            case "FINANCEIRO_DESLIGADO" -> "O financeiro está desligado";
            case "TESTE_ENCERRADO" -> "O período de teste da consultoria terminou";
            case "COBRANCA_NAO_ABERTA" -> "A cobrança não estava mais em aberto";
            case "NAO_E_MENSALIDADE" -> "A cobrança não é uma mensalidade";
            case "NAO_E_MAIS_DEVIDO" -> "O lembrete não valia mais para a data";
            case "CONTRATACAO_NAO_ATIVA" -> "O plano do aluno não está mais ativo";
            default -> NAO_ENVIADO;
        };
    }

    // Só os códigos da Meta que o repositório já usa (MetaFalsa e testes do webhook); os demais ficam na frase genérica.
    private static String daFalha(String codigo) {
        return switch (codigo) {
            case "META_132001" -> "Modelo não aprovado pela Meta";
            case "META_190" -> "A Meta recusou o acesso: confira a conexão do WhatsApp";
            case "META_131026" -> "A mensagem não pôde ser entregue a este número";
            case "META_80007" -> "Limite de envios da Meta atingido";
            default -> FALHA;
        };
    }
}
