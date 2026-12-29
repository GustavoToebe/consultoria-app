package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.exames.RegrasDoExame;
import br.com.treinos.api.fotos.ArquivosDeComprovante;
import br.com.treinos.api.fotos.JpegSemMetadados;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.LinkDoComprovante;
import br.com.treinos.api.pagamentos.PagamentosDtos.LancamentoResponse;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * O comprovante (PDF ou JPEG, até 5 MB) de um lançamento, no bucket privado. O envio ao bucket é HTTP e fica fora das
 * transações: reserva, grava e confirma, como o original do exame. Nada do arquivo, do id nem da chave vai a log.
 */
@Service
public class ComprovanteService {

    /** Cabe no teto de 6 MiB do proxy para rota comum: não pede mudança nele. */
    private static final int BYTES_MAXIMO = 5_000_000;

    private final LancamentoFinanceiroRepository lancamentos;
    private final SerieDeLancamentoRepository series;
    private final ArquivosDeComprovante arquivos;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    ComprovanteService(LancamentoFinanceiroRepository lancamentos, SerieDeLancamentoRepository series,
                       ArquivosDeComprovante arquivos, Auditoria auditoria, PlatformTransactionManager transacoes) {
        this.lancamentos = lancamentos;
        this.series = series;
        this.arquivos = arquivos;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    public LancamentoResponse anexar(UUID lancamentoId, byte[] recebido) {
        String tipo = recebido == null || recebido.length > BYTES_MAXIMO ? null
                : RegrasDoExame.tipoDoArquivo(recebido);
        if (tipo == null) {
            throw invalido();
        }
        byte[] bytes;
        try {
            // A foto sai sem os metadados (lugar e aparelho); o PDF segue como veio.
            bytes = "JPEG".equals(tipo) ? JpegSemMetadados.limpar(recebido) : recebido;
        } catch (IllegalArgumentException e) {
            throw invalido();
        }
        String extensao = RegrasDoExame.extensao(tipo);
        UUID consultoriaId = TenantContext.get();
        UUID arquivoId = UUID.randomUUID();
        transacao.executeWithoutResult(s -> {
            buscar(lancamentoId);
            arquivos.reservar(consultoriaId, arquivoId);
        });
        arquivos.gravar(consultoriaId, arquivoId, extensao, bytes, RegrasDoExame.contentType(tipo));
        try {
            return transacao.execute(s -> {
                LancamentoFinanceiro l = buscar(lancamentoId);
                UUID anterior = l.getComprovanteId();
                l.comprovante(arquivoId, extensao);
                lancamentos.saveAndFlush(l);
                arquivos.confirmar(consultoriaId, arquivoId);
                if (anterior != null) {
                    arquivos.enfileirarRemocao(consultoriaId, List.of(anterior));
                }
                auditoria.registrarEvento("LANCAMENTO_FINANCEIRO_ALTERADO", "LANCAMENTO_FINANCEIRO", lancamentoId,
                        "Anexou o comprovante de um lançamento.");
                return resposta(l);
            });
        } catch (RuntimeException falha) {
            // O objeto já está no bucket e nenhuma linha o aponta: sai agora, sem esperar a reserva vencer na fila.
            arquivos.apagar(consultoriaId, arquivoId, extensao);
            throw falha;
        }
    }

    public LinkDoComprovante link(UUID lancamentoId) {
        LancamentoFinanceiro l = transacao.execute(s -> buscar(lancamentoId));
        if (l.getComprovanteId() == null) {
            throw new NaoEncontradoException("Comprovante não encontrado.");
        }
        var link = arquivos.linkDeLeitura(TenantContext.get(), l.getComprovanteId(), l.getComprovanteTipo());
        return new LinkDoComprovante(link.url(), link.expiraEm());
    }

    public LancamentoResponse remover(UUID lancamentoId) {
        return transacao.execute(s -> {
            LancamentoFinanceiro l = buscar(lancamentoId);
            UUID anterior = l.getComprovanteId();
            if (anterior != null) {
                l.comprovante(null, null);
                lancamentos.saveAndFlush(l);
                arquivos.enfileirarRemocao(TenantContext.get(), List.of(anterior));
                auditoria.registrarEvento("LANCAMENTO_FINANCEIRO_ALTERADO", "LANCAMENTO_FINANCEIRO", lancamentoId,
                        "Removeu o comprovante de um lançamento.");
            }
            return resposta(l);
        });
    }

    private LancamentoResponse resposta(LancamentoFinanceiro l) {
        return Respostas.lancamento(l, l.getSerieId() == null ? null : series.findById(l.getSerieId()).orElse(null),
                LocalDate.now(Fuso.BRASILIA));
    }

    private LancamentoFinanceiro buscar(UUID id) {
        return lancamentos.findById(id).orElseThrow(() -> new NaoEncontradoException("Lançamento não encontrado."));
    }

    private static ValidacaoException invalido() {
        return new ValidacaoException("Confira o comprovante.", "COMPROVANTE_INVALIDO",
                List.of(new ApiError.FieldError("arquivo", "Envie um PDF ou uma imagem JPEG de até 5 MB.")));
    }
}
