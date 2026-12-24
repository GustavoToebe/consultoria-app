package br.com.treinos.api.web;

import br.com.plataforma.comum.web.BadRequestException;

import java.util.Locale;
import java.util.Set;

/**
 * Formato único de telefone, CPF, CNPJ, CEP e UF do cadastro. {@code cpf}, {@code cnpj}, {@code cep}, {@code uf} e {@code UFS} são cópia do
 * {@code web/Formatos} da Central ({@code central-api-back/src/main/java/br/com/central/api/web/Formatos.java}, mesmas
 * regras do Servirea); o {@code telefone} é o do Servirea. Cada método aceita o valor com ou sem pontuação (tudo que não
 * é dígito é descartado antes de conferir), devolve {@code null} para vazio e grava sempre no mesmo formato
 * ({@code 123.456.789-09}, {@code 85800-000}, {@code (45) 99999-8888}), para o mesmo documento digitado de dois jeitos ser
 * o mesmo texto (a unicidade do CPF compara esse texto). Valor inválido vira {@link BadRequestException} com mensagem fixa:
 * o valor enviado nunca é repetido no erro (é dado pessoal).
 */
public final class Formatos {

    /** As 27 siglas de estado. */
    public static final Set<String> UFS = Set.of(
            "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
            "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO");

    private Formatos() { }

    /** CPF com dígitos verificadores; recusa os onze dígitos iguais. */
    public static String cpf(String valor) {
        String d = digitos(valor);
        if (d == null) {
            return null;
        }
        if (d.length() != 11 || todosIguais(d) || !dvCpfConfere(d)) {
            throw new BadRequestException("CPF inválido.");
        }
        return d.substring(0, 3) + "." + d.substring(3, 6) + "." + d.substring(6, 9) + "-" + d.substring(9);
    }

    /**
     * CNPJ numérico ou alfanumérico (Receita Federal, desde julho de 2026): as 12 primeiras posições aceitam 0-9 e A-Z, os dois
     * dígitos verificadores são numéricos e cada caractere vale o código ASCII menos 48. Cópia do {@code cnpj} da Central.
     */
    public static String cnpj(String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        String c = valor.toUpperCase(Locale.ROOT).replaceAll("[^0-9A-Z]", "");
        if (c.length() != 14 || !c.matches("[0-9A-Z]{12}[0-9]{2}") || todosIguais(c) || !dvCnpjConfere(c)) {
            throw new BadRequestException("CNPJ inválido.");
        }
        return c.substring(0, 2) + "." + c.substring(2, 5) + "." + c.substring(5, 8) + "/" + c.substring(8, 12) + "-" + c.substring(12);
    }

    /**
     * Documento do cadastro conforme o tipo ({@code PF} = CPF, {@code PJ} = CNPJ), só com letras e dígitos, em maiúsculas: a forma que
     * a Central recebe no contrato 6.8. Vazio vira {@code null}; documento do outro tipo ou inválido, mensagem fixa (sem o valor).
     */
    public static String documento(String tipoPessoa, String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        String c = valor.toUpperCase(Locale.ROOT).replaceAll("[^0-9A-Z]", "");
        if ("PF".equals(tipoPessoa)) {
            if (c.length() == 14) {
                throw new BadRequestException("Para pessoa física, informe o CPF.");
            }
            if (!c.matches("\\d{11}")) {
                throw new BadRequestException("CPF inválido.");
            }
            cpf(c);
        } else if ("PJ".equals(tipoPessoa)) {
            if (c.length() == 11) {
                throw new BadRequestException("Para pessoa jurídica, informe o CNPJ.");
            }
            cnpj(c);
        } else {
            throw new BadRequestException("Escolha pessoa física ou jurídica.");
        }
        return c;
    }

    public static String cep(String valor) {
        String d = digitos(valor);
        if (d == null) {
            return null;
        }
        if (d.length() != 8) {
            throw new BadRequestException("CEP inválido.");
        }
        return d.substring(0, 5) + "-" + d.substring(5);
    }

    /** Sigla de um dos 27 estados, em maiúsculas. */
    public static String uf(String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        String uf = valor.trim().toUpperCase(Locale.ROOT);
        if (!UFS.contains(uf)) {
            throw new BadRequestException("UF inválida.");
        }
        return uf;
    }

    /**
     * Brasil (sem "+" ou com +55): o formato do Servirea, {@code (45) 99999-8888}. Outro país, com "+": {@code +DDI nacional}
     * (ex.: {@code +351 912345678}), ver {@link #telefoneEstrangeiro}. Sem ecoar o valor no erro.
     */
    public static String telefone(String valor) {
        if (valor == null || valor.isBlank()) return null;
        String v = valor.strip();
        if (v.startsWith("+") && !v.replaceAll("\\D", "").startsWith("55")) return telefoneEstrangeiro(v.substring(1).strip());
        String d = v.replaceAll("\\D", "");
        if ((d.length() == 12 || d.length() == 13) && d.startsWith("55")) d = d.substring(2);
        boolean ddd = d.length() >= 2 && d.charAt(0) != '0' && d.charAt(1) != '0';
        boolean fixo = d.length() == 10 && d.charAt(2) >= '2' && d.charAt(2) <= '8';
        boolean celular = d.length() == 11 && d.charAt(2) == '9';
        if (!ddd || !(fixo || celular)) throw new BadRequestException("Telefone inválido. Informe o DDD e o número.");
        int corte = d.length() - 4;
        return "(" + d.substring(0, 2) + ") " + d.substring(2, corte) + "-" + d.substring(corte);
    }

    /**
     * Número de outro país, sem o "+": só dígitos, espaço, parênteses, hífen e ponto; de 8 a 15 dígitos com o DDI (E.164), sem
     * zero na frente. Grava {@code +DDI nacional}: o primeiro bloco é o DDI e só ganha o espaço se o cliente separou com espaço
     * (a API não tem tabela de DDI); no máximo 17 caracteres.
     */
    private static String telefoneEstrangeiro(String semMais) {
        String d = semMais.replaceAll("\\D", "");
        if (!semMais.matches("[0-9 ().-]+") || d.length() < 8 || d.length() > 15 || d.charAt(0) == '0') {
            throw new BadRequestException("Telefone inválido. Informe o código do país e o número.");
        }
        int espaco = semMais.indexOf(' ');
        String ddi = espaco < 0 ? d : semMais.substring(0, espaco).replaceAll("\\D", "");
        return ddi.isEmpty() || ddi.length() == d.length() ? "+" + d : "+" + ddi + " " + d.substring(ddi.length());
    }

    private static String digitos(String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        return valor.replaceAll("\\D", "");
    }

    private static boolean todosIguais(String s) {
        return s.chars().allMatch(c -> c == s.charAt(0));
    }

    /** Onze dígitos, não todos iguais, com os verificadores certos. */
    public static boolean cpfValido(String digitos) {
        return digitos.length() == 11 && !todosIguais(digitos) && dvCpfConfere(digitos);
    }

    private static boolean dvCpfConfere(String d) {
        return dvCpf(d, 9) == d.charAt(9) - '0' && dvCpf(d, 10) == d.charAt(10) - '0';
    }

    private static boolean dvCnpjConfere(String c) {
        return dvCnpj(c, 12) == c.charAt(12) - '0' && dvCnpj(c, 13) == c.charAt(13) - '0';
    }

    private static int dvCnpj(String c, int tamanho) {
        int soma = 0;
        int peso = tamanho - 7;
        for (int i = 0; i < tamanho; i++) {
            soma += (c.charAt(i) - '0') * peso;
            peso = peso == 2 ? 9 : peso - 1;
        }
        int resto = soma % 11;
        return resto < 2 ? 0 : 11 - resto;
    }

    private static int dvCpf(String d, int tamanho) {
        int soma = 0;
        for (int i = 0; i < tamanho; i++) {
            soma += (d.charAt(i) - '0') * (tamanho + 1 - i);
        }
        int resto = soma % 11;
        return resto < 2 ? 0 : 11 - resto;
    }
}
