package br.com.treinos.api.agente.fontes;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.agente.fontes.AgenteFonte.Tipo;
import br.com.treinos.api.arte.FotoDaArte;
import br.com.treinos.api.arte.VagaDeDesenho;
import br.com.treinos.api.fotos.JpegSemMetadados;
import br.com.treinos.api.importacao.LeitorDePlanilha;
import br.com.treinos.api.importacao.assistida.ExtracaoRecusadaException;
import br.com.treinos.api.importacao.assistida.ExtratorDocx;
import br.com.treinos.api.importacao.assistida.ExtratorPdf;
import br.com.treinos.api.importacao.assistida.ExtratorXlsxCsv;
import br.com.treinos.api.importacao.assistida.ResultadoExtracao;
import br.com.treinos.api.web.ValidacaoException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.io.MemoryUsageSetting;
import org.apache.pdfbox.multipdf.Splitter;
import org.apache.pdfbox.pdmodel.PDDocument;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Do arquivo ao texto por parte, pelos extratores da importação assistida. Imagem e PDF escaneado não têm texto: saem como os bytes
 * que a leitura com IA vai receber (a imagem já reduzida e sem metadados). Nada é gravado aqui.
 */
final class LeitorDaFonte {

    static final int ARQUIVO_MAXIMO = 10 * 1024 * 1024;
    static final int PAGINAS_ESCANEADAS_MAXIMAS = 50;
    /** Páginas por chamada ao provedor: a resposta cabe no teto de saída e no tempo de uma chamada. */
    static final int PAGINAS_POR_CHAMADA = 5;
    private static final int LADO_DA_IMAGEM = 2000;

    /** {@code partes} vazia e {@code paraProvedor} preenchido = precisa da leitura com IA. */
    @SuppressWarnings("ArrayRecordComponent")
    record Lida(Tipo tipo, Integer paginas, List<LimpezaDaFonte.Parte> partes, byte[] paraProvedor, String tipoDeMidia) {
        boolean precisaDoProvedor() {
            return paraProvedor != null;
        }

        @Override
        public String toString() {
            return "Lida[" + tipo + "]";
        }
    }

    private LeitorDaFonte() {
    }

    static Lida ler(String nome, byte[] bytes) {
        if (bytes == null || bytes.length == 0) throw recusa("FONTE_ILEGIVEL", "O arquivo está vazio.");
        if (bytes.length > ARQUIVO_MAXIMO) throw recusa("FONTE_GRANDE_DEMAIS", "Cada arquivo pode ter no máximo 10 MB.");
        String ext = nome == null ? "" : nome.substring(nome.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        try {
            if (comecaCom(bytes, 0x25, 0x50, 0x44, 0x46)) return pdf(bytes);
            if (comecaCom(bytes, 0xFF, 0xD8) || comecaCom(bytes, 0x89, 0x50, 0x4E, 0x47)) return imagem(bytes);
            boolean zip = comecaCom(bytes, 0x50, 0x4B);
            if (zip && "docx".equals(ext)) {
                var blocos = ExtratorDocx.extrair("fonte.docx", bytes);
                return texto(Tipo.DOCX, null, blocos.blocos().stream()
                        .map(b -> new LimpezaDaFonte.Parte(null, null, b.conteudo())).toList());
            }
            if ((zip && "xlsx".equals(ext)) || (!zip && "csv".equals(ext))) {
                if (bytes.length > LeitorDePlanilha.ARQUIVO_MAXIMO) {
                    throw recusa("FONTE_GRANDE_DEMAIS", "A planilha pode ter no máximo 900 KB.");
                }
                ResultadoExtracao planilha = ExtratorXlsxCsv.extrair("fonte." + ext, bytes);
                return texto(Tipo.PLANILHA, null, planilha.blocos().stream()
                        .map(b -> new LimpezaDaFonte.Parte(null, b.titulo(), b.conteudo())).toList());
            }
        } catch (ExtracaoRecusadaException e) {
            throw recusa("FONTE_ILEGIVEL", switch (e.codigo()) {
                case "PDF_PROTEGIDO_POR_SENHA" -> "O PDF está protegido por senha.";
                case "PDF_PAGINAS_DEMAIS" -> "O PDF passa de " + 200 + " páginas.";
                default -> "Não conseguimos ler este arquivo.";
            });
        }
        throw recusa("FONTE_FORMATO_NAO_ACEITO", "Envie PDF, Word (.docx), planilha (.xlsx ou .csv), JPG ou PNG.");
    }

    private static Lida pdf(byte[] bytes) {
        ResultadoExtracao r = ExtratorPdf.extrair("fonte.pdf", bytes);
        int total = (int) r.metadados().get("paginasTotal");
        // escaneado: a maioria das páginas não tem texto selecionável
        if ((int) r.metadados().get("paginasSemTexto") > (int) r.metadados().get("paginasLidas")) {
            if (total > PAGINAS_ESCANEADAS_MAXIMAS) {
                throw recusa("FONTE_GRANDE_DEMAIS", "PDF escaneado pode ter no máximo " + PAGINAS_ESCANEADAS_MAXIMAS + " páginas.");
            }
            return new Lida(Tipo.PDF_ESCANEADO, total, List.of(), bytes, "application/pdf");
        }
        return texto(Tipo.PDF, total, r.blocos().stream()
                .map(b -> new LimpezaDaFonte.Parte(b.linhaOuPagina(), null, b.conteudo())).toList());
    }

    private static Lida imagem(byte[] bytes) {
        if (bytes[0] == (byte) 0xFF && JpegSemMetadados.varreduras(bytes) > JpegSemMetadados.VARREDURAS_MAXIMAS) {
            throw recusa("FONTE_ILEGIVEL", "Não conseguimos abrir esta imagem.");
        }
        try {
            // shortcut: PNG transparente fica com fundo preto e a rotação do EXIF se perde; tratar se a leitura errar por isso
            byte[] jpeg = VagaDeDesenho.comVaga(() -> FotoDaArte.reduzida(bytes, LADO_DA_IMAGEM));
            return new Lida(Tipo.IMAGEM, null, List.of(), jpeg, "image/jpeg");
        } catch (ValidacaoException e) {
            throw recusa("FONTE_ILEGIVEL", "Não conseguimos abrir esta imagem.");
        }
    }

    private static Lida texto(Tipo tipo, Integer paginas, List<LimpezaDaFonte.Parte> partes) {
        if (partes.isEmpty()) throw recusa("FONTE_ILEGIVEL", "Não achamos texto neste arquivo.");
        return new Lida(tipo, paginas, partes, null, null);
    }

    /** O PDF em arquivos de até {@value #PAGINAS_POR_CHAMADA} páginas, sem os metadados do original. */
    static List<byte[]> lotes(byte[] pdf) {
        try (PDDocument documento = Loader.loadPDF(pdf, "", null, null,
                MemoryUsageSetting.setupMainMemoryOnly(64L * 1024 * 1024).streamCache)) {
            Splitter divisor = new Splitter();
            divisor.setSplitAtPage(PAGINAS_POR_CHAMADA);
            List<byte[]> lotes = new ArrayList<>();
            for (PDDocument parte : divisor.split(documento)) {
                try (parte) {
                    ByteArrayOutputStream saida = new ByteArrayOutputStream();
                    parte.save(saida);
                    lotes.add(saida.toByteArray());
                }
            }
            return lotes;
        } catch (IOException e) {
            throw recusa("FONTE_ILEGIVEL", "Não conseguimos ler este arquivo.");
        }
    }

    private static boolean comecaCom(byte[] b, int... inicio) {
        if (b.length < inicio.length) return false;
        for (int i = 0; i < inicio.length; i++) {
            if ((b[i] & 0xFF) != inicio[i]) return false;
        }
        return true;
    }

    static ValidacaoException recusa(String codigo, String mensagem) {
        return new ValidacaoException(mensagem, codigo, List.of(new ApiError.FieldError("arquivo", mensagem)));
    }
}
