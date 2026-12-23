package br.com.treinos.api.integracao;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

/**
 * Aplica os direitos que a Central manda (webhook, contrato 5.3) ou lista na sincronização (6.1). Regra única: só versão
 * maior que a gravada altera o snapshot; reenvio idempotente da mesma versão renova {@code confirmado_em}, que é o que mantém o
 * acesso liberado dentro da tolerância; versão inferior é ignorada sem alterar o banco. A consultoria precisa ter linha em
 * {@code direitos_locais} (provisionada, ou o teste gravado aqui, V156): linha sem contratação é adotada pela primeira contratação
 * que a Central enviar (webhook ou sincronização, desenho do 6.8) e, vinculada, só a mesma contratação a altera; sem linha, a
 * Central não adota uma consultoria só por conhecer o UUID dela.
 */
@Service
public class DireitosService {

    private static final Logger LOG = LoggerFactory.getLogger(DireitosService.class);

    public enum Efeito { APLICADO, CONFIRMADO, IGNORADO }

    public record Resultado(boolean aplicado, long versaoAtual) { }

    private final ContaLocalRepositorio contas;
    private final IntegracaoProperties propriedades;

    private final BoasVindasClienteEmail boasVindas;

    public DireitosService(ContaLocalRepositorio contas, IntegracaoProperties propriedades, BoasVindasClienteEmail boasVindas) {
        this.boasVindas = boasVindas;
        this.contas = contas;
        this.propriedades = propriedades;
    }

    /** Webhook: consultoria da URL; erro de contrato vira 4xx para a Central ver no painel dela. */
    @Transactional
    public Resultado aplicar(UUID consultoriaId, DireitosInstancia d) {
        if (d.tenantId() != null && !d.tenantId().equals(consultoriaId)) {
            throw new BadRequestException("O tenantId do corpo não é o da URL.");
        }
        if (!propriedades.produto().equalsIgnoreCase(d.produto())) {
            throw new BadRequestException("Direitos de outro produto.");
        }
        DireitosLocais existente = contas.direitos(consultoriaId).orElseThrow(IntegracaoException::instanciaNaoEncontrada);
        if (!daContratacao(existente, d)) {
            throw new ConflictException("A contratação dos direitos não é a vinculada a esta instância.",
                    "IDEMPOTENCY_KEY_CONFLITO");
        }
        boolean aplicado = gravar(consultoriaId, d, existente);
        return new Resultado(aplicado, contas.direitos(consultoriaId).map(DireitosLocais::versao).orElse(d.versao()));
    }

    /** Sincronização: item que não bate com o que existe aqui é ignorado e registrado, nunca derruba a rodada. */
    @Transactional
    public Efeito sincronizar(DireitosInstancia d) {
        if (d.tenantId() == null || !propriedades.produto().equalsIgnoreCase(d.produto())) {
            LOG.warn("Sincronização: item sem tenantId ou de outro produto ({}); ignorado.", d.produto());
            return Efeito.IGNORADO;
        }
        DireitosLocais existente = contas.direitos(d.tenantId()).orElse(null);
        if (existente == null) {
            LOG.warn("Sincronização: a central lista a instância {} que não foi provisionada aqui; ignorada.", d.tenantId());
            return Efeito.IGNORADO;
        }
        if (!daContratacao(existente, d)) {
            LOG.warn("Sincronização: a instância {} está vinculada a outra contratação; ignorada.", d.tenantId());
            return Efeito.IGNORADO;
        }
        if (existente.contratacaoId() != null && d.versao() < existente.versao()) {
            return Efeito.IGNORADO;
        }
        return gravar(d.tenantId(), d, existente) ? Efeito.APLICADO : Efeito.CONFIRMADO;
    }

    /** A linha local sem contratação (teste gravado aqui, V156) é assumida pela da Central; com contratação, tem de ser a mesma. */
    static boolean daContratacao(DireitosLocais existente, DireitosInstancia d) {
        return existente.contratacaoId() == null || existente.contratacaoId().equals(d.contratacaoId());
    }

    private boolean gravar(UUID consultoriaId, DireitosInstancia d, DireitosLocais existente) {
        Instant agora = Instant.now();
        if (existente.contratacaoId() != null && d.versao() < existente.versao()) {
            return false;
        }
        boolean aplicado = contas.aplicarSeMaisNova(d.paraLocal(consultoriaId, agora));
        // Só confirma se a linha é desta contratação: a adoção é atômica e outra pode tê-la levado depois da leitura.
        if (!aplicado && d.versao() == existente.versao()
                && contas.direitos(consultoriaId).filter(l -> d.contratacaoId().equals(l.contratacaoId())).isPresent()) {
            contas.confirmar(consultoriaId, agora);
        }
        boasVindas.aposGravarDireitos(consultoriaId, existente);
        return aplicado;
    }
}
