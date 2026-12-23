package br.com.treinos.api.agente;

import br.com.treinos.api.pagamentos.FormaDePagamento;
import br.com.treinos.api.web.Buscas;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Trava fora do prompt contra texto injetado (ficha do aluno, plano): a ação, o aluno, a data, a forma e o mês da cobrança têm de estar
 * no que a PESSOA escreveu nas duas últimas mensagens dela, nunca no que o modelo leu.
 * shortcut: palavra-chave simples, não entende negação ("não apague"); as duas confirmações seguram o engano.
 */
final class PedidoDaPessoa {

    private static final Map<AcaoSensivel, List<Pattern>> PEDIDOS = Map.of(
            AcaoSensivel.COBRANCA_VENCIMENTO, todos(
                    "(mud|troc|pass|adi|prorrog|alter|empurr|jog|coloc|remarc|antecip|posterg|estend)\\w*",
                    "(venc\\w*|cobranca|mensalidade|parcela|boleto|fatura|pagamento)"),
            AcaoSensivel.COBRANCA_PAGAMENTO, todos(
                    "(pagou|pagaram|pago|paga|pagamento|recebi|recebeu|recebemos|recebido|recebimento|quitou|quitad[oa]|baixa|acertou)"),
            AcaoSensivel.TREINO_EXCLUIR, todos("(apag|exclu|delet|remov|elimin)\\w*", "(treino|plano|ficha|rascunho)s?"),
            AcaoSensivel.DIETA_EXCLUIR, todos("(apag|exclu|delet|remov|elimin)\\w*", "(dieta|plano|cardapio|rascunho)s?"),
            AcaoSensivel.ACESSO_DESATIVAR, todos("(desativ|bloque|suspend|cort|tir|remov|revog|paus|inativ)\\w*",
                    "(acess\\w*|app|aplicativo|login|entrar?)"),
            AcaoSensivel.ACESSO_REATIVAR, todos("(reativ|ativ|desbloque|liber|devolv|volt|restaur|reabr)\\w*",
                    "(acess\\w*|app|aplicativo|login|entrar?)"));

    private static final Map<FormaDePagamento, Pattern> FORMAS = Map.of(
            FormaDePagamento.DINHEIRO, palavra("(dinheiro|especie)"),
            FormaDePagamento.PIX_DIRETO, palavra("pix"),
            FormaDePagamento.TRANSFERENCIA, palavra("(transfer\\w*|ted|doc|deposit\\w*)"),
            FormaDePagamento.OUTRO, palavra("(outr[oa]|cartao|cheque|boleto|maquininha|credito|debito|permuta)"));

    private static final List<String> DIAS = List.of("segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo");
    private static final List<String> MESES = List.of("janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto",
            "setembro", "outubro", "novembro", "dezembro");
    private static final Set<String> LIGACOES = Set.of("de", "da", "do", "das", "dos", "e");

    private final String texto;

    PedidoDaPessoa(List<String> mensagens) {
        this.texto = Buscas.semAcento(String.join("\n", mensagens));
    }

    private static List<Pattern> todos(String... partes) {
        return Arrays.stream(partes).map(PedidoDaPessoa::palavra).toList();
    }

    private static Pattern palavra(String p) {
        return Pattern.compile("\\b" + p + "\\b");
    }

    boolean pediu(AcaoSensivel acao) {
        return PEDIDOS.get(acao).stream().allMatch(p -> p.matcher(texto).find());
    }

    /**
     * O nome do aluno está no pedido e não serve melhor (nem igual) a outro aluno com o mesmo primeiro nome: "João" com dois Joões não
     * escolhe nenhum, e "João Silva" não vira o João Souza.
     */
    boolean citou(String nome, Collection<String> outrosAlunos) {
        List<String> alvo = partes(nome);
        Set<String> ditas = new HashSet<>(partes(texto));
        if (alvo.isEmpty() || !ditas.contains(alvo.getFirst())) return false;
        long pontos = alvo.stream().filter(ditas::contains).count();
        boolean inteiro = pontos == alvo.size();
        return outrosAlunos.stream().map(PedidoDaPessoa::partes)
                .filter(o -> !o.isEmpty() && o.getFirst().equals(alvo.getFirst()))
                .noneMatch(o -> {
                    long dele = o.stream().filter(ditas::contains).count();
                    return dele > pontos || (dele == pontos && !(inteiro && dele < o.size()));
                });
    }

    private static List<String> partes(String t) {
        return Arrays.stream(Buscas.semAcento(t).split("[^\\p{L}\\p{N}]+")).filter(p -> !p.isEmpty() && !LIGACOES.contains(p)).toList();
    }

    boolean disse(FormaDePagamento forma) {
        Pattern p = FORMAS.get(forma);
        return p != null && p.matcher(texto).find();
    }

    /** A data está escrita (20/12, dia 20, 20 de dezembro) ou é a de hoje, ontem, amanhã, "10 dias" ou o dia da semana mais próximo. */
    boolean disse(LocalDate data, LocalDate hoje) {
        long distancia = hoje.until(data, ChronoUnit.DAYS);
        String dia = "0?" + data.getDayOfMonth();
        String ano = String.valueOf(data.getYear());
        if (texto.contains(data.toString())
                || acha("(?<![\\d/])" + dia + "/0?" + data.getMonthValue() + anoSeHouver(data.getYear()))
                || acha("\\b" + dia + " de " + MESES.get(data.getMonthValue() - 1) + "\\b(?! de (?!" + ano + ")\\d)")
                || acha("\\bdia " + dia + "\\b(?!/| de [a-z])")) {
            return true;
        }
        return (distancia == 0 && acha("\\bhoje\\b")) || (distancia == -1 && acha("\\bontem\\b"))
                || (distancia == -2 && acha("\\banteontem\\b")) || (distancia == 1 && acha("(?<!depois de )\\bamanha\\b"))
                || (distancia == 2 && acha("\\bdepois de amanha\\b"))
                || (distancia != 0 && acha("(?<!\\d)" + Math.abs(distancia) + " dias?\\b"))
                || (Math.abs(distancia) <= 7 && acha("\\b" + DIAS.get(data.getDayOfWeek().getValue() - 1) + "\\b"));
    }

    /**
     * O mês da cobrança está escrito: o nome, mm/aaaa, dd/mm, "este mês", "mês passado" ou "mês que vem". Aluno chamado como um mês
     * (Marco, sem a cedilha) não vale como o mês: aí só "em março" ou "mês de março".
     */
    boolean disse(YearMonth mes, LocalDate hoje, String nomeDoAluno) {
        long distancia = YearMonth.from(hoje).until(mes, ChronoUnit.MONTHS);
        String nome = MESES.get(mes.getMonthValue() - 1);
        String antes = partes(nomeDoAluno).contains(nome) ? "\\b(?:em|mes de) " : "\\b";
        String numero = "0?" + mes.getMonthValue();
        return acha(antes + nome + "\\b(?!(?: de |/| )(?!" + mes.getYear() + ")\\d{4})")
                || acha("(?<![\\d/])" + numero + "/" + mes.getYear() + "(?!\\d)")
                || acha("(?<![\\d/])(?:0?[1-9]|[12]\\d|3[01])/" + numero + anoSeHouver(mes.getYear()))
                || (distancia == 0 && acha("\\b(?:es|nes|des)(?:te|se) mes\\b(?! (?:passado|que vem))"))
                || (distancia == -1 && acha("\\bmes passado\\b"))
                || (distancia == 1 && acha("\\bmes que vem\\b"));
    }

    /** Depois de dd/mm: sem ano, ou o ano certo (com 4 ou 2 dígitos). */
    private static String anoSeHouver(int ano) {
        return "(?!\\d|/(?!(?:" + ano + "|" + String.valueOf(ano).substring(2) + ")(?!\\d))\\d)";
    }

    private boolean acha(String regex) {
        return Pattern.compile(regex).matcher(texto).find();
    }
}
