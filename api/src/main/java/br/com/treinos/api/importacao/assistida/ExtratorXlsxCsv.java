package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.importacao.LeitorDePlanilha;
import br.com.treinos.api.importacao.completa.LeituraDasAbas;
import br.com.treinos.api.importacao.completa.ReconhecimentoDeAbas;
import br.com.treinos.api.importacao.LeitorDePlanilha.Linha;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Extrator para planilhas XLSX e CSV aproveitando o LeituraDasAbas existente.
 * Transforma cada aba em blocos estruturados preservando nome da aba, colunas e linhas. O texto que vai ao provedor
 * de IA marca a linha de títulos de cada aba ("Colunas: ..."), achada pela mesma detecção da planilha completa, para
 * a IA saber o nome de cada coluna; os blocos (que as regras locais leem) ficam sem a marca. Para em
 * {@link #CARACTERES_MAXIMOS} de texto de células: com textos compartilhados repetidos o texto fica muito maior que o arquivo.
 */
public final class ExtratorXlsxCsv {

    /** Só o texto das células: um CSV de 900 KB nunca chega aqui. */
    static final int CARACTERES_MAXIMOS = 1_000_000;

    private ExtratorXlsxCsv() {
    }

    public static ResultadoExtracao extrair(String nomeArquivo, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            return new ResultadoExtracao("PLANILHA", "", List.of(), Map.of());
        }

        StringBuilder textoCompleto = new StringBuilder();
        List<BlocoTexto> blocos = new ArrayList<>();

        int restante = CARACTERES_MAXIMOS;
        boolean cortado = false;

        try {
            LeituraDasAbas.Leitura leitura = LeituraDasAbas.ler(nomeArquivo, bytes);
            for (LeituraDasAbas.AbaLida aba : leitura.abas()) {
                StringBuilder conteudoAba = new StringBuilder();
                StringBuilder paraProvedor = new StringBuilder();
                String titulo = "=== ABA: " + aba.nome() + " ===\n";
                conteudoAba.append(titulo);
                paraProvedor.append(titulo);
                boolean temConteudo = false;
                int posicaoDoCabecalho = ReconhecimentoDeAbas.posicaoDoCabecalho(aba.linhas());

                for (int i = 0; i < aba.linhas().size() && !cortado; i++) {
                    Linha linha = aba.linhas().get(i);
                    StringBuilder montada = new StringBuilder();
                    boolean vazia = true;
                    for (int k = 0; k < linha.celulas().size() && !cortado; k++) {
                        LeitorDePlanilha.Celula c = linha.celulas().get(k);
                        String txt = c == null || c.texto() == null ? "" : c.texto().strip();
                        vazia &= txt.isEmpty();
                        cortado = txt.length() > restante;
                        if (cortado) txt = txt.substring(0, restante);
                        restante -= txt.length();
                        montada.append(k == 0 ? "" : " | ").append(txt);
                    }
                    // Ignora linhas totalmente vazias
                    if (vazia) {
                        continue;
                    }
                    temConteudo = true;
                    String linhaFormatada = montada.toString();
                    conteudoAba.append(linhaFormatada).append('\n');
                    paraProvedor.append(i == posicaoDoCabecalho ? "Colunas: " : "").append(linhaFormatada).append('\n');
                }

                if (temConteudo) {
                    String textoAba = conteudoAba.toString();
                    textoCompleto.append(paraProvedor).append('\n');
                    blocos.add(new BlocoTexto("Aba: " + aba.nome(), textoAba, nomeArquivo, aba.indice() + 1));
                }
            }
        } catch (Exception e) {
            throw new ExtracaoRecusadaException("PLANILHA_CORROMPIDA");
        }

        String cobertura = blocos.isEmpty() ? "SEM_TEXTO" : cortado ? "PARCIAL" : "COMPLETA";
        return new ResultadoExtracao("PLANILHA", textoCompleto.toString(), List.copyOf(blocos),
                Map.of("cobertura", cobertura, "abas", blocos.size(), "blocos", blocos.size()));
    }
}
