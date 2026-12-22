package br.com.treinos.api.financeiro;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.financeiro.TaxasOvertrainingPayController.Split;
import br.com.treinos.api.financeiro.TaxasOvertrainingPayController.TaxasResposta;
import br.com.treinos.api.integracao.TaxasAsaasService;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.stereotype.Service;

import java.util.List;

/** Junta as taxas da Central ({@link TaxasAsaasService}) com a retenção da plataforma desta consultoria (direitos locais). */
@Service
public class TaxasOvertrainingPayService {

    static final String AVISO_INDISPONIVEL = "Não foi possível ler as taxas do Asaas agora. Tente de novo em alguns minutos.";

    private final TaxasAsaasService taxas;
    private final ContaLocalRepositorio contas;

    public TaxasOvertrainingPayService(TaxasAsaasService taxas, ContaLocalRepositorio contas) {
        this.taxas = taxas;
        this.contas = contas;
    }

    public TaxasResposta taxas() {
        Split split = contas.direitos(TenantContext.get()).map(TaxasOvertrainingPayService::split).orElse(new Split("ISENTO", 0));
        return taxas.tabela()
                .map(t -> new TaxasResposta(true, t.aviso(), t.atualizadoEm(), t.taxas(), split))
                .orElseGet(() -> new TaxasResposta(false, AVISO_INDISPONIVEL, null, List.of(), split));
    }

    private static Split split(DireitosLocais d) {
        return new Split(d.splitModo(), d.splitPercentualBps());
    }
}
