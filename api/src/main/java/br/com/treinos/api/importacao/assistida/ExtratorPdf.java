package br.com.treinos.api.importacao.assistida;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.io.MemoryUsageSetting;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;

/**
 * Extrator textual de PDFs usando Apache PDFBox ({@link Loader#loadPDF(byte[])} + {@link PDFTextStripper} página a
 * página), com limites defensivos e diagnóstico explícito de páginas lidas vs. sem texto selecionável.
 */
public final class ExtratorPdf {

    static final int PAGINAS_MAXIMAS = 200;
    static final int CARACTERES_MAXIMOS = 500_000;
    /** Leituras ao mesmo tempo na API toda (laudo, leitura única e importação); quem chega depois espera a vez. */
    static final int VAGAS = 2;
    public static final Semaphore LENDO = new Semaphore(VAGAS, true);
    // shortcut: como no ImportadorPdfContrato, o teto não segura bomba de Flate num content stream; fica para a mesma frente.
    private static final long MEMORIA_MAXIMA = 64L * 1024 * 1024;

    private ExtratorPdf() {
    }

    /** O {@link PDFTextStripper} que também guarda a altura do centro de cada linha (de cima para baixo), por página. */
    private static final class ComAlturas extends PDFTextStripper {
        final List<Double> alturas = new ArrayList<>();
        private Double ultima;

        ComAlturas() throws IOException {
            setSortByPosition(true);
        }

        @Override
        protected void writeString(String texto, List<TextPosition> posicoes) throws IOException {
            if (!posicoes.isEmpty()) {
                TextPosition p = posicoes.get(0);
                double y = p.getYDirAdj() - 0.3 * p.getFontSizeInPt();
                if (ultima == null || Math.abs(y - ultima) > 2) {
                    alturas.add(y);
                }
                ultima = y;
            }
            super.writeString(texto, posicoes);
        }

        void recomecar() {
            alturas.clear();
            ultima = null;
        }
    }

    /** Página lida: onde o bloco dela está na lista e a altura de cada linha (para ler a borda depois). */
    private record Lida(int pagina, int indiceDoBloco, List<Double> alturas) {
    }

    public static ResultadoExtracao extrair(String nomeArquivo, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new ExtracaoRecusadaException("PDF_CORROMPIDO");
        }

        LENDO.acquireUninterruptibly();
        try (PDDocument documento = Loader.loadPDF(bytes, "", null, null,
                MemoryUsageSetting.setupMainMemoryOnly(MEMORIA_MAXIMA).streamCache)) {
            int paginasTotal = documento.getNumberOfPages();
            if (paginasTotal <= 0) {
                throw new ExtracaoRecusadaException("PDF_SEM_PAGINAS");
            }
            if (paginasTotal > PAGINAS_MAXIMAS) {
                throw new ExtracaoRecusadaException("PDF_PAGINAS_DEMAIS");
            }

            ComAlturas stripper = new ComAlturas();
            List<Lida> lidas = new ArrayList<>();

            StringBuilder textoCompleto = new StringBuilder();
            List<BlocoTexto> blocos = new ArrayList<>();
            int paginasLidas = 0;
            int paginasSemTexto = 0;
            boolean truncado = false;

            for (int pagina = 1; pagina <= paginasTotal; pagina++) {
                stripper.recomecar();
                stripper.setStartPage(pagina);
                stripper.setEndPage(pagina);
                String textoPagina = stripper.getText(documento);
                String limpo = textoPagina == null ? "" : textoPagina.strip();
                if (limpo.isEmpty()) {
                    paginasSemTexto++;
                    continue;
                }

                int restante = CARACTERES_MAXIMOS - textoCompleto.length();
                if (restante <= 0) {
                    truncado = true;
                    break;
                }
                if (limpo.length() > restante) {
                    limpo = limpo.substring(0, restante).strip();
                    truncado = true;
                }
                if (limpo.isEmpty()) {
                    paginasSemTexto++;
                    continue;
                }

                paginasLidas++;
                lidas.add(new Lida(pagina, blocos.size(), List.copyOf(stripper.alturas)));
                blocos.add(new BlocoTexto("Página " + pagina, limpo, nomeArquivo, pagina));
                if (textoCompleto.length() > 0) {
                    textoCompleto.append("\n\n");
                }
                textoCompleto.append("=== PÁGINA ").append(pagina).append(" ===\n").append(limpo);
                if (truncado) {
                    break;
                }
            }

            if (!truncado && !FormatoDoPdf.reconhecer(textoCompleto.toString()).isEmpty()) {
                comBordas(documento, blocos, lidas);
            }

            String cobertura = paginasLidas == 0
                    ? "SEM_TEXTO"
                    : paginasSemTexto > 0 || truncado ? "PARCIAL" : "COMPLETA";

            Map<String, Object> metadados = new LinkedHashMap<>();
            metadados.put("cobertura", cobertura);
            metadados.put("paginasTotal", paginasTotal);
            metadados.put("paginasLidas", paginasLidas);
            metadados.put("paginasSemTexto", paginasSemTexto);
            metadados.put("blocos", blocos.size());
            if (truncado) {
                metadados.put("truncado", true);
            }

            return new ResultadoExtracao("PDF", textoCompleto.toString(), List.copyOf(blocos), Map.copyOf(metadados));
        } catch (ExtracaoRecusadaException e) {
            throw e;
        } catch (InvalidPasswordException e) {
            throw new ExtracaoRecusadaException("PDF_PROTEGIDO_POR_SENHA");
        } catch (IOException | RuntimeException e) {
            throw new ExtracaoRecusadaException("PDF_CORROMPIDO");
        } finally {
            LENDO.release();
        }
    }

    /**
     * Só nos PDFs de formato conhecido: lê a borda laranja de cada página e põe o grupo de cada linha no bloco (números
     * únicos no documento). Página com rotação, ou em que a conta de linhas não fecha com o texto, fica sem grupos.
     */
    private static void comBordas(PDDocument documento, List<BlocoTexto> blocos, List<Lida> lidas) {
        int somar = 0;
        for (Lida l : lidas) {
            BlocoTexto b = blocos.get(l.indiceDoBloco());
            try {
                List<Integer> grupos = l.alturas().size() == b.conteudo().split("\\R").length
                        ? BordaLaranja.ler(documento.getPage(l.pagina() - 1), l.alturas()) : null;
                if (grupos == null) {
                    continue;
                }
                int maior = grupos.stream().mapToInt(Integer::intValue).max().orElse(0);
                int deslocamento = somar;
                blocos.set(l.indiceDoBloco(), new BlocoTexto(b.titulo(), b.conteudo(), b.identificadorOrigem(),
                        b.linhaOuPagina(), grupos.stream().map(g -> g == 0 ? 0 : g + deslocamento).toList()));
                somar += maior;
            } catch (IOException | RuntimeException e) {
                // shortcut: sem a borda o leitor avisa e lê os itens soltos; quando a leitura falhar com frequência, registrar a contagem
            }
        }
    }
}
