package br.com.treinos.api.exames;

import br.com.treinos.api.exames.ExameDtos.ExameResponse;
import br.com.treinos.api.exames.ExameService.Localizado;
import br.com.treinos.api.fotos.ArquivosDeExame;
import br.com.treinos.api.fotos.JpegSemMetadados;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

/**
 * Os arquivos do laudo (PDF ou JPEG, até 10 MiB cada, {@link RegrasDoExame#ARQUIVO_BYTES_MAXIMO}) e a leitura pela IA. Falar com o bucket e com o provedor
 * é HTTP e fica FORA das transações do banco: cada passo de banco é uma chamada curta do {@link ExameService}, que trava o aluno e
 * confere dono e situação. O {@code consultoriaId} do objeto vem sempre do banco. Nada do arquivo, do id nem da chave vai a log.
 */
@Service
public class ArquivoDeExameService {

    private final ExameService exames;
    private final ArquivosDeExame arquivos;

    public ArquivoDeExameService(ExameService exames, ArquivosDeExame arquivos) {
        this.exames = exames;
        this.arquivos = arquivos;
    }

    /** Guarda mais um arquivo do laudo. JPEG sai sem metadados; PDF segue como veio (shortcut: o PDF pode ter metadados, não os limpamos). */
    public ExameResponse anexar(UUID alunoId, UUID exameId, boolean doAluno, byte[] recebido) {
        Original arquivo = validado(recebido);
        String tipo = arquivo.tipo();
        byte[] bytes = arquivo.bytes();
        UUID arquivoId = UUID.randomUUID();
        UUID consultoriaId = exames.reservarArquivo(alunoId, exameId, doAluno, arquivoId);
        arquivos.gravar(consultoriaId, arquivoId, RegrasDoExame.extensao(tipo), bytes);
        try {
            return exames.registrarArquivo(alunoId, exameId, doAluno, arquivoId, tipo, bytes.length);
        } catch (RuntimeException falha) {
            // O objeto já está no bucket e nenhuma linha o aponta: sai agora, sem esperar a reserva vencer na fila.
            arquivos.apagarExtensao(consultoriaId, arquivoId, RegrasDoExame.extensao(tipo));
            throw falha;
        }
    }

    private static Original validado(byte[] recebido) {
        if (recebido != null && recebido.length > RegrasDoExame.ARQUIVO_BYTES_MAXIMO) {
            throw ExameException.arquivoGrande();
        }
        String tipo = RegrasDoExame.tipoDoArquivo(recebido);
        if (tipo == null) {
            throw ExameException.arquivoInvalido();
        }
        if (!"JPEG".equals(tipo)) {
            return new Original(tipo, recebido);
        }
        try {
            return new Original(tipo, JpegSemMetadados.limpar(recebido));
        } catch (IllegalArgumentException e) {
            throw ExameException.arquivoInvalido();
        }
    }

    /** Os arquivos de um laudo ainda não salvo, com os mesmos limites do anexo e da leitura. */
    static List<Original> paraLeitura(List<byte[]> recebidos) {
        if (recebidos.isEmpty()) {
            throw ExameException.semArquivo();
        }
        if (recebidos.size() > RegrasDoExame.ARQUIVOS_POR_EXAME) {
            throw ExameException.limiteDeArquivos();
        }
        if (recebidos.stream().mapToLong(b -> b.length).sum() > RegrasDoExame.LEITURA_BYTES_MAXIMO) {
            throw ExameException.leituraGrande();
        }
        return recebidos.stream().map(ArquivoDeExameService::validado).toList();
    }

    /** Os arquivos guardados de um exame; o aluno só os lê enquanto não foi conferido. */
    List<Original> doExame(UUID alunoId, UUID exameId, boolean doAluno) {
        if (!arquivos.disponivel()) {
            throw ExameException.leituraIndisponivel();
        }
        return exames.localizarParaLeitura(alunoId, exameId, doAluno).stream().map(this::doBucket).toList();
    }

    /** Um arquivo do laudo para baixar. */
    public Original original(UUID alunoId, UUID exameId, UUID arquivoId) {
        return doBucket(exames.localizarArquivo(alunoId, exameId, arquivoId));
    }

    private Original doBucket(Localizado arquivo) {
        return new Original(arquivo.tipo(),
                arquivos.ler(arquivo.consultoriaId(), arquivo.arquivoId(), RegrasDoExame.extensao(arquivo.tipo())));
    }

    /** O arquivo original lido do bucket (classe, não record: o Error Prone recusa array em record). */
    public static final class Original {
        private final String tipo;
        private final byte[] bytes;

        Original(String tipo, byte[] bytes) {
            this.tipo = tipo;
            this.bytes = bytes;
        }

        public String tipo() {
            return tipo;
        }

        public byte[] bytes() {
            return bytes;
        }

        public String contentType() {
            return RegrasDoExame.contentType(tipo);
        }

        public String nomeDoArquivo() {
            return "exame." + RegrasDoExame.extensao(tipo);
        }
    }
}
