package br.com.treinos.api.profissionais;

import br.com.treinos.api.web.Buscas;

import java.util.Set;
import java.util.regex.Pattern;

/**
 * Regras do link com nome ({@code /t/nome}). Espelho do formato em {@code app/src/dominio/paginaDoProfissional.ts}; a lista de
 * reservados é só daqui.
 */
final class EnderecoDoPerfil {

    static final int MINIMO = 3;
    static final int MAXIMO = 40;
    static final int POR_PESSOA = 5;
    static final String INDISPONIVEL = "Esse endereço não está disponível. Escolha outro.";

    private static final Pattern FORMATO = Pattern.compile("[a-z0-9]+(-[a-z0-9]+)*");
    /** Nomes do próprio produto e telas do app: quem os tivesse pareceria a plataforma. Comparados sem hífen. */
    private static final Set<String> RESERVADOS = Set.of("admin", "administrador", "ajuda", "aluno", "alunos", "anamnese", "api",
            "app", "assinatura", "atendimento", "blog", "cadastro", "cobranca", "consultoria", "consultorias", "contato", "contrato",
            "convite", "entrar", "equipe", "financeiro", "inscricao", "login", "loja", "oficial", "pagamento", "pagamentos",
            "perfil", "privacidade", "profissionais", "profissional", "reservar", "seguranca", "senha", "sistema", "termos",
            "treinador", "verificado", "www");

    private EnderecoDoPerfil() {
    }

    /** Sem acento, em minúsculas e sem espaço nas pontas; nulo vira vazio. */
    static String normalizar(String bruto) {
        return Buscas.semAcento(bruto);
    }

    static String chave(String nome) {
        return nome.replace("-", "");
    }

    /** O motivo da recusa de um nome já normalizado; nulo = pode. */
    static String erro(String nome) {
        if (nome.length() < MINIMO || nome.length() > MAXIMO || !FORMATO.matcher(nome).matches()) {
            return "Use de " + MINIMO + " a " + MAXIMO + " letras sem acento ou números, com hífen só entre as palavras.";
        }
        String chave = chave(nome);
        return RESERVADOS.contains(chave) || chave.contains("overtraining") || chave.contains("suporte") ? INDISPONIVEL : null;
    }
}
