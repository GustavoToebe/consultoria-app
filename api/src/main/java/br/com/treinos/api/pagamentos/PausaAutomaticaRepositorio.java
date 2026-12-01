package br.com.treinos.api.pagamentos;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** JPQL dentro da consultoria da rotina: o {@code @TenantId} de {@code CobrancaAluno} e de {@code Aluno} filtra as duas. */
interface PausaAutomaticaRepositorio extends Repository<CobrancaAluno, UUID> {

    /**
     * Alunos ativos, não anonimizados, com acesso ao app, com o acesso normal (nem pausado nem desativado), sem a exceção "nunca
     * pausar" e com alguma cobrança ABERTA vencendo até {@code ate}. Só a lista: a rotina relê tudo sob a trava do aluno e tira a
     * mensalidade da Kiwify lá (a regra dela depende da chave e da credencial, não cabe aqui).
     */
    @Query("select distinct c.alunoId from CobrancaAluno c, br.com.treinos.api.alunos.Aluno a where a.id = c.alunoId "
            + "and c.situacao = :aberta and c.vencimento <= :ate and a.ativo = true and a.anonimizadoEm is null "
            + "and a.usuarioId is not null and a.acessoDesativadoMotivo is null and a.pausaAutomaticaNunca = false "
            + "order by c.alunoId")
    List<UUID> candidatos(CobrancaAluno.Situacao aberta, LocalDate ate);
}
