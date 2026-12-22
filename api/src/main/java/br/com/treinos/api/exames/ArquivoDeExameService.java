package br.com.treinos.api.exames;

import br.com.treinos.api.exames.ExameDtos.ExameResponse;
import br.com.treinos.api.exames.ExameDtos.LeituraProposta;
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
    private final LeitorDeExameIa leitor;

    public ArquivoDeExameService(ExameService exames, ArquivosDeExame arquivos, LeitorDeExameIa leitor) {
        this.exames = exames;
        this.arquivos = arquivos;
        this.leitor = leitor;
    }

    /** Guarda mais um arquivo do laudo. JPEG sai sem metadados; PDF segue como veio (shortcut: o PDF pode ter metadados, não os limpamos). */
    public ExameResponse anexar(UUID alunoId, UUID exameId, boolean doAluno, byte[] recebido) {
        if (recebido != null && recebido.length > RegrasDoExame.ARQUIVO_BYTES_MAXIMO) {
            throw ExameException.arquivoGrande();
        }
        String tipo = RegrasDoExame.tipoDoArquivo(recebido);
        if (tipo == null) {
            throw ExameException.arquivoInvalido();
        }
        byte[] bytes = recebido;
        if ("JPEG".equals(tipo)) {
            try {
                bytes = JpegSemMetadados.limpar(recebido);
            } catch (IllegalArgumentException e) {
                throw ExameException.arquivoInvalido();
            }
        }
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

    /** Um arquivo do laudo para baixar. */
    public Original original(UUID alunoId, UUID exameId, UUID arquivoId) {
        return doBucket(exames.localizarArquivo(alunoId, exameId, arquivoId));
    }

    /** Pede à IA uma PROPOSTA de valores; nada é gravado. O laudo vai ao provedor, por isso a leitura fica na auditoria. */
    public LeituraProposta lerComIa(UUID alunoId, UUID exameId, boolean doAluno) {
        if (!leitor.disponivel() || !arquivos.disponivel()) {
            throw ExameException.leituraIndisponivel();
        }
        List<Original> laudo = exames.localizarParaLeitura(alunoId, exameId, doAluno).stream().map(this::doBucket).toList();
        exames.auditarLeitura(exameId);
        return leitor.ler(laudo);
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
