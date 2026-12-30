package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PaginaTransferencias;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.TransferenciaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.TransferenciaResponse;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** Transferência entre contas: um registro, duas pontas, nunca receita nem despesa. A descrição não vai a log nem a auditoria. */
@Service
public class TransferenciaService {

    private final TransferenciaRepository transferencias;
    private final ContasDaBaixa contas;
    private final ConsultoriaRepository consultorias;
    private final Auditoria auditoria;

    TransferenciaService(TransferenciaRepository transferencias, ContasDaBaixa contas, ConsultoriaRepository consultorias,
                         Auditoria auditoria) {
        this.transferencias = transferencias;
        this.contas = contas;
        this.consultorias = consultorias;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public PaginaTransferencias listar(int pagina) {
        var page = transferencias.findAllByOrderByDataDescIdDesc(
                PageRequest.of(Math.max(0, pagina), LancamentoService.TAMANHO_PAGINA));
        return new PaginaTransferencias(page.getContent().stream().map(TransferenciaService::resposta).toList(),
                page.getTotalElements(), Math.max(0, pagina));
    }

    /** O mesmo {@code pedidoId} de novo devolve o que já foi gravado, sem gravar nem auditar; com outro conteúdo é 409. */
    @Transactional
    public TransferenciaResponse criar(TransferenciaRequest r, UUID usuarioId) {
        if (r.pedidoId() == null) {
            throw invalida("pedidoId", "Informe o identificador do pedido.");
        }
        consultorias.travar(TenantContext.get());
        var repetida = transferencias.findByPedidoId(r.pedidoId());
        if (repetida.isPresent()) {
            TransferenciaFinanceira ja = repetida.get();
            if (!ja.getOrigemId().equals(r.origemId()) || !ja.getDestinoId().equals(r.destinoId())
                    || ja.getValorCentavos() != r.valorCentavos() || !ja.getData().equals(r.data())
                    || !Objects.equals(ja.getDescricao(), Buscas.opcional(r.descricao()))) {
                throw new ConflictException("Este pedido já foi usado em outra transferência.", "PEDIDO_JA_USADO");
            }
            return resposta(ja);
        }
        TransferenciaFinanceira t = new TransferenciaFinanceira(r.pedidoId(), usuarioId);
        preencher(t, r);
        transferencias.saveAndFlush(t);
        auditoria.registrarEvento("TRANSFERENCIA_CRIADA", "TRANSFERENCIA", t.getId(), "Registrou uma transferência entre contas.");
        return resposta(t);
    }

    @Transactional
    public TransferenciaResponse alterar(UUID id, TransferenciaRequest r) {
        TransferenciaFinanceira t = buscar(id);
        conferirVersao(t, r.versao());
        preencher(t, r);
        transferencias.saveAndFlush(t);
        auditoria.registrarEvento("TRANSFERENCIA_ALTERADA", "TRANSFERENCIA", id, "Editou uma transferência entre contas.");
        return resposta(t);
    }

    @Transactional
    public void excluir(UUID id, Long versao) {
        TransferenciaFinanceira t = buscar(id);
        conferirVersao(t, versao);
        transferencias.delete(t);
        transferencias.flush();
        auditoria.registrarEvento("TRANSFERENCIA_EXCLUIDA", "TRANSFERENCIA", id, "Excluiu uma transferência entre contas.");
    }

    private void preencher(TransferenciaFinanceira t, TransferenciaRequest r) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (r.origemId().equals(r.destinoId())) {
            throw invalida("destinoId", "Escolha duas contas diferentes.");
        }
        if (r.data().isAfter(hoje) || r.data().isBefore(hoje.minusYears(10))) {
            throw invalida("data", "A data precisa estar entre os últimos 10 anos e hoje.");
        }
        t.preencher(contas.usar(r.origemId(), t.getOrigemId()), contas.usar(r.destinoId(), t.getDestinoId()), r.valorCentavos(),
                r.data(), Buscas.opcional(r.descricao()));
    }

    private static ValidacaoException invalida(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados da transferência.", "TRANSFERENCIA_INVALIDA",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }

    private TransferenciaFinanceira buscar(UUID id) {
        return transferencias.findById(id).orElseThrow(() -> new NaoEncontradoException("Transferência não encontrada."));
    }

    private static void conferirVersao(TransferenciaFinanceira t, Long versao) {
        if (versao == null || !versao.equals(t.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta transferência. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
    }

    private static TransferenciaResponse resposta(TransferenciaFinanceira t) {
        return new TransferenciaResponse(t.getId(), t.getOrigemId(), t.getDestinoId(), t.getValorCentavos(), t.getData(),
                t.getDescricao(), t.getVersao());
    }
}
