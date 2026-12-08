package br.com.treinos.api.contratos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.contratos.ContratoDtos.ImportarDocxResponse;
import br.com.treinos.api.web.ValidacaoException;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Importador de documentos {@code .docx} (OOXML) para modelos de contrato usando apenas o JDK 25 ({@code ZipInputStream} + StAX).
 * Valida assinatura ZIP ({@code PK\x03\x04}), teto comprimido (2 MiB), proteção contra Zip Bomb (<= 5 MiB descomprimidos e <= 80 entradas)
 * e contra XXE ({@code SUPPORT_DTD=false}, {@code IS_SUPPORTING_EXTERNAL_ENTITIES=false}). Erros nunca ecoam nome ou conteúdo do arquivo.
 */
final class ImportadorDocxContrato {

    static final int MAX_COMPRIMIDO_BYTES = 2 * 1024 * 1024;
    static final int MAX_DESCOMPRIMIDO_BYTES = 5 * 1024 * 1024;
    static final int MAX_ENTRADAS = 80;
    private static final String WORD_DOCUMENT_XML = "word/document.xml";

    private ImportadorDocxContrato() { }

    static ImportarDocxResponse importar(String nomeArquivoOriginal, byte[] bytesDocx) {
        if (bytesDocx == null || bytesDocx.length < 4 || bytesDocx.length > MAX_COMPRIMIDO_BYTES || !ehZip(bytesDocx)) {
            throw docxInvalido();
        }
        byte[] documentXml = extrairDocumentXml(bytesDocx);
        if (documentXml == null || documentXml.length == 0) {
            throw docxInvalido();
        }
        String htmlBruto = converterXmlParaHtml(documentXml);
        String html = SanitizadorHtmlContrato.sanitizar(htmlBruto);
        if (html.isBlank()) {
            throw docxInvalido();
        }
        return new ImportarDocxResponse(nomeSugerido(nomeArquivoOriginal), html);
    }

    private static boolean ehZip(byte[] bytes) {
        return bytes[0] == 0x50 && bytes[1] == 0x4B && bytes[2] == 0x03 && bytes[3] == 0x04;
    }

    private static byte[] extrairDocumentXml(byte[] bytesDocx) {
        byte[] documentXml = null;
        int entradas = 0;
        long totalLido = 0;
        byte[] buffer = new byte[8192];
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(bytesDocx))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                entradas++;
                if (entradas > MAX_ENTRADAS) {
                    throw docxInvalido();
                }
                if (entry.isDirectory()) {
                    zis.closeEntry();
                    continue;
                }
                boolean alvo = WORD_DOCUMENT_XML.equals(entry.getName());
                ByteArrayOutputStream out = alvo ? new ByteArrayOutputStream() : null;
                int n;
                while ((n = zis.read(buffer)) != -1) {
                    totalLido += n;
                    if (totalLido > MAX_DESCOMPRIMIDO_BYTES) {
                        throw docxInvalido();
                    }
                    if (out != null) {
                        out.write(buffer, 0, n);
                    }
                }
                if (out != null) {
                    documentXml = out.toByteArray();
                }
                zis.closeEntry();
            }
        } catch (ValidacaoException e) {
            throw e;
        } catch (IOException | IllegalArgumentException e) {
            throw docxInvalido();
        }
        return documentXml;
    }

    private static String converterXmlParaHtml(byte[] documentXml) {
        XMLInputFactory factory = XMLInputFactory.newInstance();
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        try {
            XMLStreamReader reader = factory.createXMLStreamReader(new ByteArrayInputStream(documentXml));
            try {
                StringBuilder html = new StringBuilder();
                boolean emParagrafo = false;
                boolean emPPr = false;
                boolean emRun = false;
                boolean emRPr = false;
                boolean emTexto = false;
                boolean emListaAberta = false;

                String tagParagrafo = "p";
                boolean paragrafoLista = false;
                StringBuilder conteudoParagrafo = new StringBuilder();

                boolean negrito = false;
                boolean italico = false;
                boolean sublinhado = false;
                boolean tachado = false;
                StringBuilder textoRun = new StringBuilder();

                while (reader.hasNext()) {
                    int evento = reader.next();
                    if (evento == XMLStreamConstants.DTD) {
                        throw docxInvalido();
                    }
                    if (evento == XMLStreamConstants.START_ELEMENT) {
                        String local = reader.getLocalName();
                        switch (local) {
                            case "p" -> {
                                emParagrafo = true;
                                tagParagrafo = "p";
                                paragrafoLista = false;
                                conteudoParagrafo.setLength(0);
                            }
                            case "pPr" -> {
                                if (emParagrafo) emPPr = true;
                            }
                            case "pStyle" -> {
                                if (emPPr) {
                                    String val = atributoVal(reader);
                                    tagParagrafo = tagDoEstilo(val);
                                }
                            }
                            case "numPr" -> {
                                if (emPPr) paragrafoLista = true;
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
                            case "rPr" -> {
                                if (emRun) emRPr = true;
                            }
                            case "b" -> {
                                if (emRPr && ativo(atributoVal(reader))) negrito = true;
                            }
                            case "i" -> {
                                if (emRPr && ativo(atributoVal(reader))) italico = true;
                            }
                            case "u" -> {
                                if (emRPr) {
                                    String val = atributoVal(reader);
                                    if (val == null || !"none".equalsIgnoreCase(val)) {
                                        sublinhado = true;
                                    }
                                }
                            }
                            case "strike" -> {
                                if (emRPr && ativo(atributoVal(reader))) tachado = true;
                            }
                            case "t" -> {
                                if (emRun) emTexto = true;
                            }
                            case "br" -> {
                                if (emRun) {
                                    anexarRun(conteudoParagrafo, textoRun, negrito, italico, sublinhado, tachado);
                                    textoRun.setLength(0);
                                    conteudoParagrafo.append("<br>");
                                }
                            }
                            case "tab" -> {
                                if (emRun) textoRun.append(' ');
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
                            case "rPr" -> emRPr = false;
                            case "r" -> {
                                if (emRun) {
                                    anexarRun(conteudoParagrafo, textoRun, negrito, italico, sublinhado, tachado);
                                    textoRun.setLength(0);
                                    emRun = false;
                                }
                            }
                            case "pPr" -> emPPr = false;
                            case "p" -> {
                                if (emParagrafo) {
                                    String corpo = conteudoParagrafo.toString().strip();
                                    if (!corpo.isEmpty()) {
                                        if (paragrafoLista) {
                                            if (!emListaAberta) {
                                                html.append("<ul>");
                                                emListaAberta = true;
                                            }
                                            html.append("<li>").append(corpo).append("</li>");
                                        } else {
                                            if (emListaAberta) {
                                                html.append("</ul>");
                                                emListaAberta = false;
                                            }
                                            html.append('<').append(tagParagrafo).append('>')
                                                    .append(corpo)
                                                    .append("</").append(tagParagrafo).append('>');
                                        }
                                    }
                                    emParagrafo = false;
                                }
                            }
                            default -> { }
                        }
                    }
                }
                if (emListaAberta) {
                    html.append("</ul>");
                }
                return html.toString();
            } finally {
                reader.close();
            }
        } catch (ValidacaoException e) {
            throw e;
        } catch (XMLStreamException e) {
            throw docxInvalido();
        }
    }

    private static void anexarRun(StringBuilder destino, StringBuilder textoRun,
                                  boolean negrito, boolean italico, boolean sublinhado, boolean tachado) {
        if (textoRun.isEmpty()) {
            return;
        }
        String trecho = SanitizadorHtmlContrato.escaparHtml(textoRun.toString());
        if (tachado) trecho = "<s>" + trecho + "</s>";
        if (sublinhado) trecho = "<u>" + trecho + "</u>";
        if (italico) trecho = "<em>" + trecho + "</em>";
        if (negrito) trecho = "<strong>" + trecho + "</strong>";
        destino.append(trecho);
    }

    private static String atributoVal(XMLStreamReader reader) {
        for (int i = 0; i < reader.getAttributeCount(); i++) {
            if ("val".equals(reader.getAttributeLocalName(i))) {
                return reader.getAttributeValue(i);
            }
        }
        return null;
    }

    private static boolean ativo(String val) {
        return val == null || (!"0".equals(val) && !"false".equalsIgnoreCase(val));
    }

    private static String tagDoEstilo(String estilo) {
        if (estilo == null || estilo.isBlank()) {
            return "p";
        }
        String s = Normalizer.normalize(estilo.strip(), Normalizer.Form.NFD)
                .replaceAll("\\p{Mn}", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[\\s_-]+", "");
        return switch (s) {
            case "heading1", "titulo1", "title", "1" -> "h1";
            case "heading2", "titulo2", "subtitle", "2" -> "h2";
            case "heading3", "titulo3", "3" -> "h3";
            default -> "p";
        };
    }

    private static String nomeSugerido(String nomeArquivoOriginal) {
        if (nomeArquivoOriginal == null || nomeArquivoOriginal.isBlank()) {
            return "Modelo importado";
        }
        String base = nomeArquivoOriginal.replace('\\', '/');
        int barra = base.lastIndexOf('/');
        if (barra >= 0) {
            base = base.substring(barra + 1);
        }
        if (base.toLowerCase(Locale.ROOT).endsWith(".docx")) {
            base = base.substring(0, base.length() - 5);
        }
        base = Normalizer.normalize(base.replaceAll("\\p{Cntrl}", "").replace('_', ' ').replaceAll("\\s+", " ").strip(),
                Normalizer.Form.NFC);
        if (base.isEmpty()) {
            return "Modelo importado";
        }
        return base.length() > ContratoModeloService.NOME_MAXIMO
                ? base.substring(0, ContratoModeloService.NOME_MAXIMO).strip()
                : base;
    }

    static ValidacaoException docxInvalido() {
        return new ValidacaoException("Não foi possível importar o arquivo .docx.", "DOCX_INVALIDO",
                List.of(new ApiError.FieldError("arquivo", "Envie um arquivo .docx válido de até 2 MB.")));
    }
}
