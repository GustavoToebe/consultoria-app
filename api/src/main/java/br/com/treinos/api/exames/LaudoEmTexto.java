package br.com.treinos.api.exames;

import br.com.treinos.api.importacao.assistida.ChaveDoTermo;
import br.com.treinos.api.importacao.assistida.RedatorLgpdImportacao;
import br.com.treinos.api.web.Buscas;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Regras puras do laudo com texto: o leitor em código (só aceita nome conhecido, valor e unidade no formato esperado; na
 * dúvida deixa para a IA, porque valor errado é pior que valor faltando), a retirada das linhas de identificação antes de
 * qualquer envio e a conferência de que cada valor lido pela IA está mesmo no laudo.
 */
final class LaudoEmTexto {

    private static final String UNIDADE = "(?i:mg/dL|g/dL|mg/L|g/L|ng/mL|ng/dL|pg/mL|[µμu]g/dL|[µμu]g/L|[µμu]UI/mL|mUI/L|mUI/mL|mIU/L|[µμu]IU/mL"
            + "|U/L|U/mL|UI/mL|UI/L|mmol/L|[µμu]mol/L|nmol/L|pmol/L|mEq/L|milh(?:ões|oes)/mm[3³]|mil/mm[3³]|/mm[3³]|mm[3³]|mm/h|fL|pg|%)";
    private static final String NUMERO = "[<>]?\\s?\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|[<>]?\\s?\\d+(?:[.,]\\d+)?";
    private static final Pattern RESULTADO = Pattern.compile("^\\s*(?<nome>\\p{L}[^:]*?)[\\s.:]*?\\s+(?<valor>" + NUMERO
            + ")\\s*(?<unidade>" + UNIDADE + ")(?![\\p{L}\\d/])(?<resto>.*)$");
    /** Depois do valor só entra a faixa do próprio laudo ("70 a 99", "Ref.: até 40") e a marca de asterisco. */
    private static final Pattern FAIXA = Pattern.compile("(?i)^(?:(?:vr|ref\\.?|referência|referencia|valor(?:es)? de referência)\\s*:?\\s*)?"
            + "(?<faixa>(?:\\d[\\d.,]*\\s*(?:a|-|–)\\s*\\d[\\d.,]*|(?:até|ate|inferior a|superior a|<|>)\\s*\\d[\\d.,]*))"
            + "(?:\\s*(?:" + UNIDADE + "))?$");
    private static final Pattern LINHA_DE_REFERENCIA = Pattern.compile(
            "(?i)^\\s*(?:v\\.?r\\b|ref|valor(?:es)? de ref|desej|normal|inferior|superior|até|ate|maior|menor|acima|abaixo|de \\d|homens|mulheres|adultos).*");
    private static final Pattern DATA = Pattern.compile("\\b(\\d{2})/(\\d{2})/(\\d{4})\\b");

    /** Quem assina ou pede o exame: o nome vem logo depois. */
    private static final String FEITO_POR = "(?:solicitad|requisitad|assinad|liberad|conferid)[oa] (?:por|pel[oa])";
    /** Rótulos de dado da pessoa, no texto já sem acento e em minúsculas. */
    private static final String ROTULOS = "nome|paciente|cliente|cpf|rg|(?:(?:data|dt)\\.? ?(?:de )?)?nasc(?:imento)?|d\\.?n\\.?|idade|sexo"
            + "|medico|solicitante|" + FEITO_POR + "|convenio|endereco|telefone|celular|e-?mail|mae|pai|responsavel|documento"
            + "|prontuario|protocolo|requisicao|pedido|atendimento|matricula|carteirinha";
    private static final Pattern IDENTIFICACAO = Pattern.compile("(?:^|\\s)(?:" + ROTULOS + ")\\s*[.:]"
            + "|^\\s*(?:nome|paciente|cliente|medico|solicitante|convenio)\\b|\\bnasc(?:imento)?\\b|\\b" + FEITO_POR + "\\b"
            + "|\\bdra?\\.\\s|\\bcr[mfbn]\\b");
    /** A linha é só o rótulo ("Paciente", "Nome do paciente:"): o valor está na seguinte. */
    private static final Pattern ROTULO_SOZINHO = Pattern.compile("(?:(?:" + ROTULOS + "|completo|do|da|de)(?![a-z])[\\s./]*)+[\\s.:]*");
    /** Nome e um número solto, sem unidade que o código conheça: pode ser um resultado. */
    private static final Pattern TEXTO_E_NUMERO = Pattern.compile("\\p{L}{2}.*\\s[<>]?\\s?\\d+(?:[.,]\\d+)*\\s?\\*?(?=\\s|$)");
    private static final Pattern CABECALHO = Pattern.compile("colet|pagina|\\bpag\\b|emiss|emitid|impress|recebid|cadastr|entrada|\\bdata\\b"
            + "|laboratorio|unidade|\\brua\\b|avenida|\\bav\\b|\\bcep\\b|\\bfone\\b|whatsapp|cnpj|cnes");
    private static final Set<String> PARTICULAS = Set.of("das", "dos", "del", "von");

    private LaudoEmTexto() {
    }

    /** {@code sobrou}: há linha que parece resultado e o código não entendeu (ou mais de uma coleta): a IA precisa ler. */
    record Leitura(LocalDate dataColeta, List<ExameDtos.MarcadorProposto> marcadores, boolean sobrou) {
        @Override
        public String toString() {
            return "Leitura[***]";
        }
    }

    static Leitura ler(String texto, MarcadoresConhecidos conhecidos) {
        Set<String> nomes = conhecidos.nomes();
        List<ExameDtos.MarcadorProposto> marcadores = new ArrayList<>();
        Set<LocalDate> coletas = new LinkedHashSet<>();
        boolean sobrou = false;
        for (String bruta : texto.split("\\R")) {
            String linha = bruta.replace('\u00a0', ' ').strip();
            String simples = Buscas.semAcento(linha);
            if (simples.contains("colet")) {
                Matcher d = DATA.matcher(linha);
                while (d.find()) {
                    data(d).ifPresent(coletas::add);
                }
            }
            if (linha.isEmpty() || LINHA_DE_REFERENCIA.matcher(linha).matches()) {
                continue;
            }
            ExameDtos.MarcadorProposto m = resultado(linha, nomes);
            if (m != null) {
                marcadores.add(m);
            } else if (RESULTADO.matcher(linha).matches() || simples.contains("reagente") || pareceResultado(linha, simples)
                    || nomes.contains(ChaveDoTermo.de(ChaveDoTermo.MARCADOR, linha.split(":")[0]))) {
                sobrou = true;
            }
        }
        return new Leitura(coletas.size() == 1 ? coletas.iterator().next() : null, marcadores,
                sobrou || coletas.size() > 1 || marcadores.size() > RegrasDoExame.MARCADORES_POR_EXAME);
    }

    /** Fora do cabeçalho e da faixa de referência, "texto + número" que o código não entendeu vai para a IA. */
    private static boolean pareceResultado(String linha, String simples) {
        return TEXTO_E_NUMERO.matcher(linha).find() && !FAIXA.matcher(linha).matches()
                && !IDENTIFICACAO.matcher(simples).find() && !CABECALHO.matcher(simples).find();
    }

    private static ExameDtos.MarcadorProposto resultado(String linha, Set<String> nomes) {
        Matcher r = RESULTADO.matcher(linha);
        if (!r.matches()) {
            return null;
        }
        String nome = r.group("nome").replaceAll("[\\s.]+$", "");
        if (nome.length() > 120 || !nomes.contains(ChaveDoTermo.de(ChaveDoTermo.MARCADOR, nome))) {
            return null;
        }
        String resto = r.group("resto").strip();
        boolean marcado = resto.startsWith("*");
        if (marcado) {
            resto = resto.substring(1).strip();
        }
        String faixa = null;
        if (!resto.isEmpty()) {
            Matcher f = FAIXA.matcher(resto);
            if (!f.matches() || f.group("faixa").length() > 80) {
                return null; // outro número na linha (resultado anterior, nota): quem decide é a IA
            }
            faixa = f.group("faixa");
        }
        return new ExameDtos.MarcadorProposto(nome, r.group("valor"), r.group("unidade"), faixa, marcado, false);
    }

    private static java.util.Optional<LocalDate> data(Matcher d) {
        try {
            return java.util.Optional.of(LocalDate.of(Integer.parseInt(d.group(3)), Integer.parseInt(d.group(2)),
                    Integer.parseInt(d.group(1))));
        } catch (DateTimeException e) {
            return java.util.Optional.empty();
        }
    }

    /**
     * O texto que pode sair do servidor: sem CPF, e-mail, telefone e CEP, sem as linhas de identificação e sem o nome do
     * aluno. shortcut: o filtro reconhece rótulos e o nome cadastrado; o nome de outra pessoa sem rótulo ainda passa.
     */
    static String semIdentificacao(String texto, String nomeDoAluno, MarcadoresConhecidos conhecidos) {
        List<String> partes = Arrays.stream(Buscas.semAcento(nomeDoAluno).split("[^a-z]+"))
                .filter(p -> p.length() >= 3 && !PARTICULAS.contains(p)).toList();
        Set<String> nomes = conhecidos.nomes();
        List<String> linhas = new ArrayList<>();
        boolean valorNaSeguinte = false;
        for (String linha : RedatorLgpdImportacao.redigir(texto).textoRedigido().split("\\R")) {
            String simples = Buscas.semAcento(linha.replace('\u00a0', ' '));
            boolean sozinho = ROTULO_SOZINHO.matcher(simples).matches();
            if (sozinho || IDENTIFICACAO.matcher(simples).find()) {
                valorNaSeguinte = sozinho || simples.endsWith(":");
                continue;
            }
            if (valorNaSeguinte && !simples.isEmpty()) {
                valorNaSeguinte = false;
                // Outro campo ("Data da coleta: ...") ou um resultado com unidade não são o valor do rótulo.
                if (!simples.contains(":") && !RESULTADO.matcher(linha.strip()).matches()) {
                    continue;
                }
            }
            boolean temNome = Arrays.stream(simples.split("[^a-z]+")).anyMatch(partes::contains);
            // A linha de um marcador conhecido fica mesmo que o nome dele coincida com um sobrenome ("Ferro").
            if (!temNome || resultado(linha.strip(), nomes) != null) {
                linhas.add(linha);
            }
        }
        return String.join("\n", linhas);
    }

    /** O valor aparece no laudo, como número inteiro (nunca um pedaço de outro) ou como o mesmo texto. */
    static boolean estaNoLaudo(String valor, String texto) {
        String v = valor.strip().replaceFirst("^[<>]\\s*", "");
        if (v.isEmpty()) {
            return false;
        }
        if (!v.matches("\\d[\\d.,]*")) {
            return Buscas.semAcento(texto).contains(Buscas.semAcento(v));
        }
        String qualquerDecimal = Arrays.stream(v.split("[.,]", -1)).map(Pattern::quote)
                .collect(java.util.stream.Collectors.joining("[.,]"));
        return Pattern.compile("(?<![\\d.,])" + qualquerDecimal + "(?![\\d]|[.,]\\d)").matcher(texto).find();
    }
}
