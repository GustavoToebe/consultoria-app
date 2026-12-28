package br.com.treinos.api.importacao.assistida;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Extrator nativo para documentos .docx (Google Docs baixado ou Microsoft Word).
 * Um arquivo DOCX é um ZIP contendo 'word/document.xml'.
 * Lê parágrafos e células de tabelas na ordem exata sem dependências externas vulneráveis.
 */
public final class ExtratorDocx {

    /** Teto do {@code word/document.xml} já descomprimido (o arquivo enviado tem no máximo 900 KiB). */
    static final int XML_MAXIMO = 8 * 1024 * 1024;
    private static final int ENTRADAS_MAXIMAS = 2000;
    /** Soma das entradas descomprimidas antes do document.xml (imagens e estilos). */
    private static final long DESCOMPRIMIDO_MAXIMO = 64L * 1024 * 1024;

    private ExtratorDocx() {
    }

    public static ResultadoExtracao extrair(String nomeArquivo, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            return new ResultadoExtracao("DOCX", "", List.of(), Map.of());
        }

        StringBuilder textoCompleto = new StringBuilder();
        List<BlocoTexto> blocos = new ArrayList<>();
        boolean cortado = false;

        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            int entradas = 0;
            long descomprimidos = 0;
            byte[] descarte = new byte[8192];
            while ((entry = zis.getNextEntry()) != null) {
                if (++entradas > ENTRADAS_MAXIMAS) {
                    throw new ExtracaoRecusadaException("DOCX_COMPACTADO_DEMAIS");
                }
                if ("word/document.xml".equals(entry.getName())) {
                    // Teto de descompressão (zip-bomba): lê no máximo XML_MAXIMO bytes do document.xml; passou, recusa.
                    byte[] xml = zis.readNBytes(XML_MAXIMO + 1);
                    if (xml.length > XML_MAXIMO) {
                        throw new ExtracaoRecusadaException("DOCX_COMPACTADO_DEMAIS");
                    }
                    XMLInputFactory factory = XMLInputFactory.newFactory();
                    factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
                    factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);

                    XMLStreamReader reader = factory.createXMLStreamReader(new ByteArrayInputStream(xml),
                            StandardCharsets.UTF_8.name());
                    StringBuilder paragrafoAtual = new StringBuilder();
                    StringBuilder celulaAtual = new StringBuilder();
                    List<String> celulasLinha = new ArrayList<>();
                    int tabelaProfundidade = 0;
                    boolean emTexto = false;

                    while (!cortado && reader.hasNext()) {
                        int event = reader.next();
                        boolean emTabela = tabelaProfundidade > 0;
                        switch (event) {
                            case XMLStreamConstants.START_ELEMENT -> {
                                String localName = reader.getLocalName();
                                if ("tbl".equals(localName)) {
                                    tabelaProfundidade++;
                                } else if ("tr".equals(localName)) {
                                    celulasLinha.clear();
                                    celulaAtual.setLength(0);
                                } else if ("tc".equals(localName)) {
                                    celulaAtual.setLength(0);
                                } else if ("t".equals(localName)) {
                                    emTexto = true;
                                } else if ("br".equals(localName) || "cr".equals(localName)) {
                                    if (emTabela) {
                                        celulaAtual.append(' ');
                                    } else {
                                        paragrafoAtual.append('\n');
                                    }
                                } else if ("tab".equals(localName) && reader.getAttributeCount() == 0) {
                                    // Com atributos é a parada de tabulação do parágrafo (w:tabs), não um caractere do texto.
                                    (emTabela ? celulaAtual : paragrafoAtual).append(' ');
                                }
                            }
                            case XMLStreamConstants.CHARACTERS -> {
                                if (emTexto) {
                                    String txt = reader.getText();
                                    if (txt != null && !txt.isEmpty()) {
                                        if (emTabela) {
                                            celulaAtual.append(txt);
                                        } else {
                                            paragrafoAtual.append(txt);
                                        }
                                    }
                                }
                            }
                            case XMLStreamConstants.END_ELEMENT -> {
                                String localName = reader.getLocalName();
                                if ("t".equals(localName)) {
                                    emTexto = false;
                                } else if ("tc".equals(localName)) {
                                    if (emTabela) {
                                        celulasLinha.add(celulaAtual.toString().strip());
                                        celulaAtual.setLength(0);
                                    }
                                } else if ("tr".equals(localName)) {
                                    if (!celulasLinha.isEmpty()) {
                                        String lin = String.join(" | ", celulasLinha).strip();
                                        if (!lin.isEmpty()) {
                                            cortado = guardar(textoCompleto, blocos, "Tabela linha ", lin, nomeArquivo);
                                        }
                                    }
                                    celulasLinha.clear();
                                } else if ("tbl".equals(localName)) {
                                    if (tabelaProfundidade > 0) {
                                        tabelaProfundidade--;
                                    }
                                    if (tabelaProfundidade == 0) {
                                        textoCompleto.append('\n');
                                    }
                                } else if ("p".equals(localName)) {
                                    if (emTabela) {
                                        if (celulaAtual.length() > 0
                                                && !Character.isWhitespace(celulaAtual.charAt(celulaAtual.length() - 1))) {
                                            celulaAtual.append(' ');
                                        }
                                    } else if (paragrafoAtual.length() > 0) {
                                        String p = paragrafoAtual.toString().strip();
                                        if (!p.isEmpty()) {
                                            cortado = guardar(textoCompleto, blocos, "Parágrafo ", p, nomeArquivo);
                                        }
                                        paragrafoAtual.setLength(0);
                                    }
                                }
                            }
                        }
                    }
                    break;
                }
                // o resto da entrada é descomprimido aqui, para entrar no teto (o getNextEntry não conta)
                for (int n; (n = zis.read(descarte)) > 0; ) {
                    if ((descomprimidos += n) > DESCOMPRIMIDO_MAXIMO) {
                        throw new ExtracaoRecusadaException("DOCX_COMPACTADO_DEMAIS");
                    }
                }
            }
        } catch (ExtracaoRecusadaException e) {
            throw e;
        } catch (Exception e) {
            throw new ExtracaoRecusadaException("DOCX_CORROMPIDO");
        }

        String cobertura = blocos.isEmpty() ? "SEM_TEXTO" : cortado ? "PARCIAL" : "COMPLETA";
        return new ResultadoExtracao("DOCX", textoCompleto.toString(), List.copyOf(blocos),
                Map.of("cobertura", cobertura, "paragrafosETabelas", blocos.size(), "blocos", blocos.size()));
    }

    /** Mesmo teto de caracteres do PDF; devolve true quando precisou cortar. */
    private static boolean guardar(StringBuilder texto, List<BlocoTexto> blocos, String rotulo, String conteudo,
                                   String nomeArquivo) {
        int restante = Math.max(0, ExtratorPdf.CARACTERES_MAXIMOS - texto.length());
        boolean cortou = conteudo.length() > restante;
        String cabe = cortou ? conteudo.substring(0, restante).strip() : conteudo;
        if (!cabe.isEmpty()) {
            int numero = blocos.size() + 1;
            texto.append(cabe).append('\n');
            blocos.add(new BlocoTexto(rotulo + numero, cabe, nomeArquivo, numero));
        }
        return cortou;
    }
}
