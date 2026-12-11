package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.web.Buscas;

import java.util.EnumSet;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * A assinatura dos PDFs de treino e de dieta do maior concorrente (formato fixo, gerado por sistema; plano
 * {@code docs/planos/pdf-concorrente-migracao-10-12.md}). Só o texto decide; função pura.
 */
public final class FormatoDoPdf {

    public enum Tipo { TREINO, DIETA }

    /** "1 aquec, 2 prep, 3 válidas" (sem acento e caixa): a mesma do Colar treino do app. */
    public static final Pattern SERIES = Pattern.compile(
            "(\\d{1,3})\\s*aquec\\w*\\s*,?\\s*(\\d{1,3})\\s*prep\\w*\\s*,?\\s*(\\d{1,3})\\s*validas?");
    static final Pattern FICHA_DE_DIETA = Pattern.compile("^ficha de dieta$");
    public static final Pattern PARA_O_ALUNO = Pattern.compile("^para\\s+(.+?),\\s*em\\s+\\d{1,2}/\\d{1,2}/\\d{4}\\b");

    private FormatoDoPdf() {
    }

    /** Treino: ao menos 2 linhas "N aquec, N prep, N válidas". Dieta: "Ficha de dieta" e "Para X, em dd/mm/aaaa". */
    public static Set<Tipo> reconhecer(String texto) {
        Set<Tipo> tipos = EnumSet.noneOf(Tipo.class);
        if (texto == null || texto.isBlank()) {
            return tipos;
        }
        int comSeries = 0;
        boolean ficha = false;
        boolean para = false;
        for (String linha : texto.split("\\R")) {
            String simples = Buscas.semAcento(linha);
            if (SERIES.matcher(simples).find()) {
                comSeries++;
            }
            ficha |= FICHA_DE_DIETA.matcher(simples).find();
            para |= PARA_O_ALUNO.matcher(simples).find();
        }
        if (comSeries >= 2) {
            tipos.add(Tipo.TREINO);
        }
        if (ficha && para) {
            tipos.add(Tipo.DIETA);
        }
        return tipos;
    }
}
