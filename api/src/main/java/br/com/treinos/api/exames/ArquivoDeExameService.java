package br.com.treinos.api.exames;

import br.com.treinos.api.exames.ExameDtos.ExameResponse;
import br.com.treinos.api.exames.ExameDtos.LeituraProposta;
import br.com.treinos.api.exames.ExameService.Reserva;
import br.com.treinos.api.fotos.ArquivosDeExame;
import br.com.treinos.api.fotos.JpegSemMetadados;
import org.springframework.stereotype.Service;

import java.util.UUID;

/**
 * O original do exame (PDF ou JPEG, até 10 MiB, {@link RegrasDoExame#ARQUIVO_BYTES_MAXIMO}) e a leitura dele pela IA. Falar com o bucket e com o provedor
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

    /** Guarda (ou troca) o original. JPEG sai sem metadados; PDF segue como veio (shortcut: o PDF pode ter metadados, não os limpamos). */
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
        Reserva reserva = exames.reservarArquivo(alunoId, exameId, doAluno);
        arquivos.gravar(reserva.consultoriaId(), exameId, RegrasDoExame.extensao(tipo), bytes);
        ExameResponse resposta;
        try {
            resposta = exames.registrarArquivo(alunoId, exameId, doAluno, tipo, bytes.length);
        } catch (RuntimeException falha) {
            // O objeto novo já está no bucket: sem linha que o aponte, sairia órfão. Se era o mesmo tipo do anterior, o arquivo
            // foi sobrescrito na mesma chave (shortcut: sem versão do objeto não há como restaurar o antigo; a janela é o upload).
            if (!tipo.equals(reserva.tipoAtual())) {
                arquivos.apagarExtensao(reserva.consultoriaId(), exameId, RegrasDoExame.extensao(tipo));
            }
            throw falha;
        }
        if (reserva.tipoAtual() != null && !reserva.tipoAtual().equals(tipo)) {
            arquivos.apagarExtensao(reserva.consultoriaId(), exameId, RegrasDoExame.extensao(reserva.tipoAtual()));
        }
        return resposta;
    }

    /** O original para baixar. */
    public Original original(UUID alunoId, UUID exameId) {
        Reserva reserva = exames.localizarArquivo(alunoId, exameId);
        byte[] bytes = arquivos.ler(reserva.consultoriaId(), exameId, RegrasDoExame.extensao(reserva.tipoAtual()));
        return new Original(reserva.tipoAtual(), bytes);
    }

    /** Pede à IA uma PROPOSTA de valores; nada é gravado. O laudo vai ao provedor, por isso a leitura fica na auditoria. */
    public LeituraProposta lerComIa(UUID alunoId, UUID exameId, boolean doAluno) {
        if (!leitor.disponivel() || !arquivos.disponivel()) {
            throw ExameException.leituraIndisponivel();
        }
        Reserva reserva = exames.localizarParaLeitura(alunoId, exameId, doAluno);
        byte[] bytes = arquivos.ler(reserva.consultoriaId(), exameId, RegrasDoExame.extensao(reserva.tipoAtual()));
        exames.auditarLeitura(exameId);
        return leitor.ler(bytes, reserva.tipoAtual());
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
