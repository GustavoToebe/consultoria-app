package br.com.treinos.api.pagamentos;

import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Ao subir a API e todo dia (4h30 de Brasília), em cada consultoria: converte o lançamento anterior a esta frente (situação
 * pela data e categoria em texto livre ligada a uma cadastrada, sem travar a tabela: só as linhas) e cria a próxima
 * ocorrência do que se repete. Idempotente: rodar de novo não muda nem duplica. Só contagens e a classe do erro no log.
 * Desligada junto com a geração de cobranças ({@code treinos.pagamentos.geracao.agendada=false}).
 */
@Component
public class RotinaDeLancamentos {

    private static final Logger LOG = LoggerFactory.getLogger(RotinaDeLancamentos.class);

    private final ConsultoriaRepository consultorias;
    private final LancamentoFinanceiroRepository lancamentos;
    private final CategoriaService categorias;
    private final SerieDeLancamentoRepository series;
    private final SeriesDeLancamento repeticoes;
    private final PagamentosProperties pagamentos;
    private final GeracaoProperties propriedades;
    private final TransactionTemplate transacao;

    RotinaDeLancamentos(ConsultoriaRepository consultorias, LancamentoFinanceiroRepository lancamentos,
                        CategoriaService categorias, SerieDeLancamentoRepository series, SeriesDeLancamento repeticoes,
                        PagamentosProperties pagamentos, GeracaoProperties propriedades,
                        PlatformTransactionManager transacoes) {
        this.consultorias = consultorias;
        this.lancamentos = lancamentos;
        this.categorias = categorias;
        this.series = series;
        this.repeticoes = repeticoes;
        this.pagamentos = pagamentos;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "0 30 4 * * *", zone = Fuso.ID)
    void rodarAgendado() {
        if (!Boolean.TRUE.equals(propriedades.agendada()) || !pagamentos.habilitado()) {
            return;
        }
        try {
            consultorias.findAll().forEach(c -> rodarNa(c.getId(), LocalDate.now(Fuso.BRASILIA)));
        } catch (RuntimeException e) {
            LOG.warn("Rotina de lançamentos falhou ({}).", e.getClass().getSimpleName());
        }
    }

    /** Uma consultoria, com {@code hoje} (Brasília); os testes chamam a do próprio dado. Falha de uma não derruba as outras. */
    public void rodarNa(UUID consultoriaId, LocalDate hoje) {
        try {
            TenantContext.executarComo(consultoriaId, () -> transacao.execute(s -> {
                converter(consultoriaId, hoje);
                return null;
            }));
            List<UUID> ids = TenantContext.executarComo(consultoriaId,
                    () -> transacao.execute(s -> series.idsQueContinuam()));
            for (UUID id : ids) {
                TenantContext.executarComo(consultoriaId, () -> transacao.execute(
                        s -> repeticoes.garantirProxima(series.travar(id).orElseThrow(), hoje)));
            }
        } catch (RuntimeException e) {
            LOG.warn("Rotina de lançamentos não concluída para uma consultoria ({}).", e.getClass().getSimpleName());
        }
    }

    private void converter(UUID consultoriaId, LocalDate hoje) {
        // Antes de qualquer linha, como quem cria: travar depois (na categoria) daria deadlock.
        consultorias.travar(consultoriaId);
        lancamentos.converterPagos(consultoriaId, hoje);
        lancamentos.converterAPagar(consultoriaId, hoje);
        // A projeção é lida inteira antes de gravar: criar a categoria e ligar as linhas limpam a sessão.
        for (var grafia : lancamentos.semCategoria()) {
            String texto = grafia.getCategoria();
            if (texto.isBlank()) {
                continue;
            }
            TipoDeLancamento tipo = grafia.getTipo();
            CategoriaFinanceira categoria = categorias.porNome(texto, tipo);
            lancamentos.ligarCategoria(consultoriaId, texto, tipo, categoria.getId(), categoria.getNome());
        }
    }
}
