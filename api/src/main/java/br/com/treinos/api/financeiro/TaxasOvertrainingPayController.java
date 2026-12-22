package br.com.treinos.api.financeiro;

import br.com.treinos.api.integracao.TaxasAsaasService.Taxa;
import br.com.treinos.api.pagamentos.ExigePagamentos;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Taxas e prazos do Asaas para a folha "Prazos e taxas" (plano {@code overtraining-pay-taxas-21-12}). Controller próprio, fora
 * do {@code OvertrainingPayController}: não leva {@code ExigeAsaas}, porque a folha abre antes de o treinador ativar o
 * Overtraining Pay; só o financeiro precisa estar ligado. Os valores vêm da Central (fonte única) e nunca são gravados aqui.
 */
@RestController
@ExigePagamentos
public class TaxasOvertrainingPayController {

    /** Retenção da plataforma desta consultoria (direitos da Central); sem direitos vale {@code ISENTO} e 0. */
    public record Split(String modo, int percentualBps) { }

    /**
     * {@code disponivel=false} = a Central não respondeu: a lista vem vazia e o app mostra "—" com o aviso. Valor fixo em
     * centavos e percentual em milésimos de ponto (2,99% = 2990); {@code prazoDias} nulo = ainda não informado ("—").
     */
    public record TaxasResposta(boolean disponivel, String aviso, String atualizadoEm, List<Taxa> taxas, Split split) { }

    private final TaxasOvertrainingPayService service;

    public TaxasOvertrainingPayController(TaxasOvertrainingPayService service) {
        this.service = service;
    }

    @PreAuthorize("hasAuthority('PERM_FINANCEIRO_LER')")
    @GetMapping("/financeiro/overtraining-pay/taxas")
    public ResponseEntity<TaxasResposta> taxas() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.taxas());
    }
}
