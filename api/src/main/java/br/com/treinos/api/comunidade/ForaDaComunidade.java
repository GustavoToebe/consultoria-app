package br.com.treinos.api.comunidade;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.contratos.TravaPorContrato;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.UUID;

/**
 * A regra única de quem os colegas não veem (ranking, lista de colegas, perfil e foto): inativo, anonimizado, acesso desativado ou
 * pausado, prazo de acesso encerrado e contrato pendente vencido. Perfil reservado, idade e saída do ranking são outra coisa e
 * ficam em cada caminho.
 */
@Component
public class ForaDaComunidade {

    private final PoliticaDeAcesso politica;
    private final TravaPorContrato trava;

    public ForaDaComunidade(PoliticaDeAcesso politica, TravaPorContrato trava) {
        this.politica = politica;
        this.trava = trava;
    }

    public boolean fora(Aluno a) {
        return !a.isAtivo() || a.isAnonimizado() || a.getAcessoDesativadoMotivo() != null
                || politica.encerrado(a.getConsultoriaId(), a.getId())
                || trava.contratoPendenteVencido(a.getConsultoriaId(), a.getId());
    }

    /**
     * Em lote, a parte que não está no cadastro (prazo encerrado e contrato pendente vencido), da consultoria da sessão: quem lista
     * já filtra inativo, anonimizado e acesso desativado.
     */
    public Set<UUID> porPrazoOuContrato() {
        UUID consultoriaId = TenantContext.get();
        Set<UUID> fora = politica.encerrados(consultoriaId);
        fora.addAll(trava.comContratoPendenteVencido(consultoriaId));
        return fora;
    }
}
