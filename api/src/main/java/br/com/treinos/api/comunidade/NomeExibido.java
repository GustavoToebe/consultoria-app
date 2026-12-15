package br.com.treinos.api.comunidade;

import br.com.treinos.api.alunos.VotanteDaComunidade;

import java.util.regex.Pattern;

/**
 * O único ponto que monta o nome de um aluno para OUTRO aluno (mural, comentários, votos, Colegas, perfil do colega). Só o servidor
 * monta: o nome completo nunca sai quando a escolha não é {@link ExibicaoDoNome#NOME_COMPLETO}. Função pura, sem banco.
 */
public final class NomeExibido {

    private static final String SEM_NOME = "Membro";
    private static final Pattern ESPACOS = Pattern.compile("[\\p{javaWhitespace}\\p{Zs}\\u0085]+");

    private NomeExibido() {}

    /** Nome e apelido prontos para o visualizador; {@code apelido} é nulo para aluno (já entrou no nome) e para quem não tem. */
    public record Nome(String nome, String apelido) {}

    /**
     * Um aluno (qualquer situação) visto por quem pede. Equipe: {@code nomeParaEquipe} (o nome completo gravado) e o apelido, só de
     * aluno ativo (o anonimizado mostra o texto já anonimizado). Aluno: o nome montado por {@link #paraColegas} a partir do aluno
     * de hoje e apelido nulo; o inativo mantém o apelido escolhido (decisão do Gustavo, 14/12: cair no primeiro nome mostraria mais
     * do que ele aceitou) e o anonimizado vira "Membro".
     */
    public static Nome doAluno(boolean paraAluno, VotanteDaComunidade a, String nomeParaEquipe) {
        boolean anonimizado = a.anonimizadoEm() != null;
        if (!paraAluno) {
            return new Nome(nomeParaEquipe, a.ativo() && !anonimizado ? a.apelido() : null);
        }
        return new Nome(anonimizado ? SEM_NOME : paraColegas(a.exibicaoDoNome(), a.nome(), a.apelido()), null);
    }

    /**
     * {@code exibicao} nula = {@link ExibicaoDoNome#PADRAO}. {@code APELIDO} e {@code NOME_E_APELIDO} sem apelido caem no primeiro
     * nome. Primeiro nome = primeira palavra do nome sem espaços nas pontas, com a caixa que o aluno cadastrou.
     */
    public static String paraColegas(ExibicaoDoNome exibicao, String nomeCompleto, String apelido) {
        // Troca os espaços por ' ' ANTES do strip: o strip não tira NBSP, e o primeiro nome sairia vazio.
        String completo = nomeCompleto == null ? "" : ESPACOS.matcher(nomeCompleto).replaceAll(" ").strip();
        if (completo.isEmpty()) {
            return SEM_NOME;
        }
        String primeiro = completo.substring(0, completo.indexOf(' ') < 0 ? completo.length() : completo.indexOf(' '));
        boolean temApelido = apelido != null && !apelido.isBlank();
        return switch (exibicao == null ? ExibicaoDoNome.PADRAO : exibicao) {
            case NOME_COMPLETO -> completo;
            case APELIDO -> temApelido ? apelido : primeiro;
            case NOME_E_APELIDO -> temApelido ? primeiro + " (" + apelido + ")" : primeiro;
            case NOME -> primeiro;
        };
    }
}
