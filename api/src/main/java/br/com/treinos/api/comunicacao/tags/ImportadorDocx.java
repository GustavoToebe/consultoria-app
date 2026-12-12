package br.com.treinos.api.comunicacao.tags;

import br.com.treinos.api.web.ValidacaoException;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Importador seguro de arquivos Word {@code .docx} em Java puro (JDK 25: {@link ZipInputStream} + StAX).
 * Protege contra Zip Bomb, XXE e arquivos corrompidos, retornando HTML sanitizado sem links externos.
 */
public final class ImportadorDocx {

    public static final String CODIGO_ERRO = "DOCX_INVALIDO";
    static final int MAX_BYTES_COMPRIMIDOS = 2 * 1024 * 1024;
    static final int MAX_BYTES_DESCOMPRIMIDOS = 5 * 1024 * 1024;
    static final int MAX_ENTRADAS_ZIP = 80;

    private static final String MENSAGEM_INVALIDO =
            "Não foi possível importar o arquivo .docx. Verifique se é um documento Word válido.";

    private ImportadorDocx() { }

    public record ResultadoDocx(String nomeSugerido, String html) { }

    public static ResultadoDocx importar(String nomeArquivoOriginal, byte[] bytesDocx) {
        if (bytesDocx == null || bytesDocx.length < 4 || bytesDocx.length > MAX_BYTES_COMPRIMIDOS) {
            throw invalido();
        }
        if (bytesDocx[0] != 'P' || bytesDocx[1] != 'K' || bytesDocx[2] != 0x03 || bytesDocx[3] != 0x04) {
            throw invalido();
        }

        byte[] documentXml = extrairDocumentXml(bytesDocx);
        if (documentXml == null || documentXml.length == 0) {
            throw invalido();
        }

        String htmlBruto = converterXmlParaHtml(documentXml);
        String htmlLimpo = SanitizadorHtmlRico.sanitizar(htmlBruto, false);
        if (htmlLimpo.isBlank()) {
            throw invalido();
        }

        return new ResultadoDocx(sugerirNome(nomeArquivoOriginal), htmlLimpo);
    }

    private static byte[] extrairDocumentXml(byte[] bytesDocx) {
        byte[] documentXml = null;
        int totalEntradas = 0;
        long totalDescomprimido = 0;
        byte[] buffer = new byte[8192];

        try (var zis = new ZipInputStream(new ByteArrayInputStream(bytesDocx))) {
            ZipEntry entrada;
            while ((entrada = zis.getNextEntry()) != null) {
                totalEntradas++;
                if (totalEntradas > MAX_ENTRADAS_ZIP) {
                    throw invalido();
                }

                String nome = entrada.getName();
                if (nome != null && nome.startsWith("/")) {
                    nome = nome.substring(1);
                }
                boolean ehDocumentXml = "word/document.xml".equals(nome);
                ByteArrayOutputStream destino = ehDocumentXml ? new ByteArrayOutputStream() : null;

                int lidos;
                while ((lidos = zis.read(buffer)) != -1) {
                    totalDescomprimido += lidos;
                    if (totalDescomprimido > MAX_BYTES_DESCOMPRIMIDOS) {
                        throw invalido();
                    }
                    if (destino != null) {
                        destino.write(buffer, 0, lidos);
                    }
                }
                if (destino != null) {
                    documentXml = destino.toByteArray();
                }
                zis.closeEntry();
            }
        } catch (ValidacaoException e) {
            throw e;
        } catch (Exception e) {
            throw invalido();
        }

        return documentXml;
    }

    private static String converterXmlParaHtml(byte[] documentXml) {
        XMLInputFactory factory = XMLInputFactory.newInstance();
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        factory.setProperty(XMLInputFactory.IS_REPLACING_ENTITY_REFERENCES, false);

        var html = new StringBuilder();
        boolean emLista = false;

        boolean emParagrafo = false;
        String tagParagrafo = "p";
        String alinhamento = null;
        boolean paragrafoLista = false;
        var conteudoParagrafo = new StringBuilder();

        boolean emRun = false;
        boolean negrito = false;
        boolean italico = false;
        boolean sublinhado = false;
        boolean tachado = false;
        boolean emTexto = false;
        var textoRun = new StringBuilder();

        try {
            XMLStreamReader reader = factory.createXMLStreamReader(new ByteArrayInputStream(documentXml));
            while (reader.hasNext()) {
                int evento = reader.next();
                if (evento == XMLStreamConstants.DTD || evento == XMLStreamConstants.ENTITY_REFERENCE) {
                    throw invalido();
                }

                if (evento == XMLStreamConstants.START_ELEMENT) {
                    String local = reader.getLocalName();
                    switch (local) {
                        case "p" -> {
                            emParagrafo = true;
                            tagParagrafo = "p";
                            alinhamento = null;
                            paragrafoLista = false;
                            conteudoParagrafo.setLength(0);
                        }
                        case "pStyle" -> {
                            if (emParagrafo) {
                                tagParagrafo = mapearEstiloParagrafo(lerAtributoVal(reader));
                            }
                        }
                        case "jc" -> {
                            if (emParagrafo) {
                                alinhamento = mapearAlinhamento(lerAtributoVal(reader));
                            }
                        }
                        case "numPr" -> {
                            if (emParagrafo) {
                                paragrafoLista = true;
                            }
                        }
                        case "r" -> {
                            if (emParagrafo) {
                                emRun = true;
                                negrito = false;
                                italico = false;
                                sublinhado = false;
                                tachado = false;
                                textoRun.setLength(0);
                            }
                        }
                        case "b" -> {
                            if (emRun) {
                                negrito = ativoFlag(lerAtributoVal(reader));
                            }
                        }
                        case "i" -> {
                            if (emRun) {
                                italico = ativoFlag(lerAtributoVal(reader));
                            }
                        }
                        case "u" -> {
                            if (emRun) {
                                String val = lerAtributoVal(reader);
                                sublinhado = val == null || !"none".equalsIgnoreCase(val);
                            }
                        }
                        case "strike", "dstrike" -> {
                            if (emRun) {
                                tachado = ativoFlag(lerAtributoVal(reader));
                            }
                        }
                        case "t" -> {
                            if (emRun) {
                                emTexto = true;
                            }
                        }
                        case "br", "cr" -> {
                            if (emRun) {
                                descarregarTextoRun(conteudoParagrafo, textoRun, negrito, italico, sublinhado, tachado);
                                conteudoParagrafo.append("<br>");
                            }
                        }
                        case "tab" -> {
                            if (emRun) {
                                textoRun.append(' ');
                            }
                        }
                        default -> { }
                    }
                } else if (evento == XMLStreamConstants.CHARACTERS || evento == XMLStreamConstants.CDATA) {
                    if (emTexto) {
                        textoRun.append(reader.getText());
                    }
                } else if (evento == XMLStreamConstants.END_ELEMENT) {
                    String local = reader.getLocalName();
                    switch (local) {
                        case "t" -> emTexto = false;
                        case "r" -> {
                            if (emRun) {
                                descarregarTextoRun(conteudoParagrafo, textoRun, negrito, italico, sublinhado, tachado);
                                emRun = false;
                            }
                        }
                        case "p" -> {
                            if (emParagrafo) {
                                String corpo = conteudoParagrafo.toString().strip();
                                if (!corpo.isEmpty()) {
                                    if (paragrafoLista) {
                                        if (!emLista) {
                                            html.append("<ul>");
                                            emLista = true;
                                        }
                                        html.append("<li>").append(corpo).append("</li>");
                                    } else {
                                        if (emLista) {
                                            html.append("</ul>");
                                            emLista = false;
                                        }
                                        html.append('<').append(tagParagrafo);
                                        if (alinhamento != null) {
                                            html.append(" data-align=\"").append(alinhamento).append('"');
                                        }
                                        html.append('>').append(corpo).append("</").append(tagParagrafo).append('>');
                                    }
                                }
                                emParagrafo = false;
                            }
                        }
                        default -> { }
                    }
                }
            }
            reader.close();
        } catch (ValidacaoException e) {
            throw e;
        } catch (Exception e) {
            throw invalido();
        }

        if (emLista) {
            html.append("</ul>");
        }
        return html.toString();
    }

    private static void descarregarTextoRun(
            StringBuilder destino,
            StringBuilder textoRun,
            boolean negrito,
            boolean italico,
            boolean sublinhado,
            boolean tachado
    ) {
        if (textoRun.isEmpty()) {
            return;
        }
        String escapado = RenderizadorDeTags.escaparHtml(textoRun.toString());
        textoRun.setLength(0);
        if (negrito) {
            destino.append("<strong>");
        }
        if (italico) {
            destino.append("<em>");
        }
        if (sublinhado) {
            destino.append("<u>");
        }
        if (tachado) {
            destino.append("<s>");
        }
        destino.append(escapado);
        if (tachado) {
            destino.append("</s>");
        }
        if (sublinhado) {
            destino.append("</u>");
        }
        if (italico) {
            destino.append("</em>");
        }
        if (negrito) {
            destino.append("</strong>");
        }
    }

    private static String lerAtributoVal(XMLStreamReader reader) {
        for (int i = 0; i < reader.getAttributeCount(); i++) {
            if ("val".equals(reader.getAttributeLocalName(i))) {
                return reader.getAttributeValue(i);
            }
        }
        return null;
    }

    private static boolean ativoFlag(String val) {
        if (val == null || val.isBlank()) {
            return true;
        }
        String v = val.strip().toLowerCase(Locale.ROOT);
        return !"0".equals(v) && !"false".equals(v) && !"off".equals(v);
    }

    private static String mapearEstiloParagrafo(String estilo) {
        if (estilo == null || estilo.isBlank()) {
            return "p";
        }
        String normalizado = estilo.strip().toLowerCase(Locale.ROOT).replace(" ", "");
        return switch (normalizado) {
            case "heading1", "ttulo1", "titulo1", "título1", "title" -> "h1";
            case "heading2", "ttulo2", "titulo2", "título2", "subtitle" -> "h2";
            case "heading3", "ttulo3", "titulo3", "título3" -> "h3";
            default -> "p";
        };
    }

    private static String mapearAlinhamento(String jc) {
        if (jc == null || jc.isBlank()) {
            return null;
        }
        return switch (jc.strip().toLowerCase(Locale.ROOT)) {
            case "center" -> "center";
            case "right", "end" -> "right";
            case "left", "start" -> "left";
            default -> null;
        };
    }

    /** Nome do modelo a partir do nome do arquivo (sem pasta e sem {@code .docx}/{@code .pdf}); também usado pelo PDF do contrato. */
    public static String sugerirNome(String nomeOriginal) {
        if (nomeOriginal == null || nomeOriginal.isBlank()) {
            return "Modelo importado";
        }
        String limpo = nomeOriginal.replace('\\', '/');
        int ultimaBarra = limpo.lastIndexOf('/');
        if (ultimaBarra >= 0) {
            limpo = limpo.substring(ultimaBarra + 1);
        }
        String minusculo = limpo.toLowerCase(Locale.ROOT);
        if (minusculo.endsWith(".docx") || minusculo.endsWith(".pdf")) {
            limpo = limpo.substring(0, limpo.lastIndexOf('.'));
        }
        limpo = limpo.replace('_', ' ').replaceAll("\\s+", " ").strip();
        if (limpo.isEmpty()) {
            return "Modelo importado";
        }
        return limpo.length() <= 80 ? limpo : limpo.substring(0, 80).strip();
    }

    private static ValidacaoException invalido() {
        return new ValidacaoException(MENSAGEM_INVALIDO, CODIGO_ERRO, List.of());
    }
}
