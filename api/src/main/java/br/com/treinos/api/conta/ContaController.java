package br.com.treinos.api.conta;

import br.com.treinos.api.conta.AssinaturaDto.AssinarRequest;
import br.com.treinos.api.conta.AssinaturaDto.AssinaturaResposta;
import br.com.treinos.api.conta.AssinaturaDto.PlanoAssinavel;
import br.com.treinos.api.conta.DadosCobrancaDto.DadosCobrancaRequest;
import br.com.treinos.api.conta.PagamentoTransparenteDto.GerarPixAsaasRequest;
import br.com.treinos.api.conta.PagamentoTransparenteDto.PixAsaasResposta;
import br.com.treinos.api.conta.PagamentoTransparenteDto.SituacaoCobrancaResposta;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.plataforma.comum.web.ForbiddenException;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Minha conta e consumo do plano, só com {@code CONTA_LER} (nos perfis padrão, o Administrador). Permite consultar a
 * conta, pagar o Pix dentro do app (Asaas), consultar a situação da cobrança ou pedir o link de
 * pagamento externo (cartão pela página do Asaas, InfinitePay ou Mercado Pago).
 */
@RestController
public class ContaController {

    private final ContaService service;

    private final boolean contratarEPagarNoApp;

    public ContaController(ContaService service,
                           @Value("${treinos.conta.contratar-e-pagar-no-app:false}") boolean contratarEPagarNoApp) {
        this.service = service;
        this.contratarEPagarNoApp = contratarEPagarNoApp;
    }

    private void exigirContratacaoEPagamentoNoApp() {
        if (!contratarEPagarNoApp) {
            throw new ForbiddenException("Fale com nossa equipe pelo WhatsApp para contratar ou pagar.",
                    "CONTA_PAGAMENTO_PELO_WHATSAPP");
        }
    }

    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @GetMapping("/minha-conta")
    public MinhaContaResposta minhaConta() {
        return service.minhaConta();
    }

    /** Só contagens. Fora da lista do pagamento em atraso: aquela tela não mostra números. */
    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @GetMapping("/minha-conta/resumo")
    public ContaService.ResumoDaConta resumo() {
        return service.resumo();
    }

    /** POST porque grava: reserva a janela do fim do teste de hoje para quem pede. */
    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @PostMapping("/minha-conta/aviso-do-teste")
    public ContaService.AvisoDoTeste avisoDoTeste(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return service.reservarAvisoDoTeste(eu);
    }

    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @GetMapping("/minha-conta/consumo")
    public ConsumoPlanoDto consumo() {
        return service.consumo();
    }

    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @PostMapping("/minha-conta/cobrancas/{id}/pagar")
    public ContaService.LinkDePagamento pagar(@PathVariable UUID id) {
        exigirContratacaoEPagamentoNoApp();
        return service.linkDePagamento(id);
    }

    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @PostMapping("/minha-conta/cobrancas/{id}/asaas/pix")
    public PixAsaasResposta gerarPixAsaas(@PathVariable UUID id,
                                          @RequestBody(required = false) GerarPixAsaasRequest corpo) {
        exigirContratacaoEPagamentoNoApp();
        return service.gerarPixAsaas(id, corpo);
    }

    /** Planos assináveis, com o preço que a Central informa (contrato 6.7). */
    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @GetMapping("/minha-conta/planos")
    public List<PlanoAssinavel> planos() {
        return service.planos();
    }

    /**
     * Assina um plano no fim do teste. {@code Idempotency-Key} do cliente vai à Central sem mudança (mesma em toda repetição);
     * o pagamento da cobrança devolvida segue por {@code /minha-conta/cobrancas/{id}/...}. Fica sob {@code /minha-conta} para
     * valer no teste encerrado e ser barrada na sessão de suporte.
     */
    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @PostMapping("/minha-conta/assinatura")
    public AssinaturaResposta assinar(@RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                      @Valid @RequestBody AssinarRequest corpo) {
        exigirContratacaoEPagamentoNoApp();
        return service.assinar(idempotencyKey, corpo);
    }

    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @GetMapping("/minha-conta/cobrancas/{id}/situacao")
    public SituacaoCobrancaResposta consultarSituacao(@PathVariable UUID id) {
        return service.consultarSituacaoCobranca(id);
    }

    /** Regulariza os dados de cobrança/contato de uma consultoria em teste que entrou antes do cadastro completo (V159). */
    @PreAuthorize("hasAuthority('PERM_CONTA_LER')")
    @PutMapping("/minha-conta/dados-cobranca")
    public ResponseEntity<Void> atualizarDadosCobranca(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                       @Valid @RequestBody DadosCobrancaRequest corpo) {
        service.atualizarDadosCobranca(eu, corpo);
        return ResponseEntity.noContent().build();
    }
}
