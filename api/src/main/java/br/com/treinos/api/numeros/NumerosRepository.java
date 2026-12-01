package br.com.treinos.api.numeros;

import br.com.treinos.api.alunos.Aluno;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Consultas agregadas do relatório "Números". Só JPQL: o {@code @TenantId} das entidades vale em todas as consultas,
 * então a consultoria nunca vem do cliente. Nada aqui chega à resposta com id, nome ou dado de pessoa: os ids que as
 * projeções trazem ({@code pastaId}, {@code alunoId}) servem só ao cálculo interno de {@link VigenciaNaData}.
 */
public interface NumerosRepository extends Repository<Aluno, UUID> {

    /**
     * Alunos que existiam e estavam ativos no instante {@code limite} (exclusivo): criados antes dele e ainda não
     * inativados nem anonimizados. Ver a aproximação sobre reativação em {@link NumerosService}.
     */
    @Query("select count(a) from Aluno a where a.criadoEm < :limite "
            + "and (a.inativadoEm is null or a.inativadoEm >= :limite) "
            + "and (a.anonimizadoEm is null or a.anonimizadoEm >= :limite)")
    long ativosEm(Instant limite);

    /** Mês corrente ("agora"): mesma regra, mais a situação de hoje, que é a que o painel conta. */
    @Query("select count(a) from Aluno a where a.ativo = true and a.criadoEm < :limite "
            + "and (a.inativadoEm is null or a.inativadoEm >= :limite) "
            + "and (a.anonimizadoEm is null or a.anonimizadoEm >= :limite)")
    long ativosAgora(Instant limite);

    /**
     * As datas de cada atualização da consultoria, com a pasta e o aluno (só para o cálculo interno da pasta vigente) e o
     * {@code fim} da pasta, que é o prazo original. Filtro grosso por data (o prazo é {@code max(data, atrasoAte)}, ou seja,
     * está na janela se uma das duas datas está em {@code [inicio, ...]}); o recorte exato do mês é feito em Java com
     * {@code RegrasAtualizacao.prazo}. As datas de situação do aluno servem para conferir, como na pasta sem linha, se ele
     * existia e estava ativo no prazo.
     */
    @Query("select new br.com.treinos.api.numeros.LinhaPrazo(u.pastaId, u.alunoId, p.fim, u.dataAtualizacao, u.atrasoAte, "
            + "u.enviadaEm, a.criadoEm, a.inativadoEm, a.anonimizadoEm) from Atualizacao u "
            + "join PastaPlano p on p.id = u.pastaId join Aluno a on a.id = u.alunoId "
            + "where u.dataAtualizacao <= :fim and (u.dataAtualizacao >= :inicio or u.atrasoAte >= :inicio)")
    List<LinhaPrazo> prazosNaJanela(LocalDate inicio, LocalDate fim);

    /**
     * Pastas da janela sem linha de atualização, que o painel trataria como "tem atualização": não arquivada, com
     * {@code fim} e com treino ou dieta publicado (e não arquivado). Cada pasta aparece uma vez. O recorte por mês e
     * "prazo antes de hoje" é feito em Java; aqui só o filtro grosso por {@code fim}.
     */
    @Query("select new br.com.treinos.api.numeros.PastaSemLinha(p.id, p.alunoId, p.fim, a.criadoEm, a.inativadoEm, "
            + "a.anonimizadoEm) from PastaPlano p join Aluno a on a.id = p.alunoId "
            + "where p.arquivado = false and p.fim between :inicio and :fim "
            + "and not exists (select u.id from Atualizacao u where u.pastaId = p.id) "
            + "and (exists (select t.id from PlanoTreino t where t.pastaId = p.id and t.arquivado = false "
            + "and t.versaoLiberada > 0) "
            + "or exists (select d.id from PlanoDieta d where d.pastaId = p.id and d.arquivado = false "
            + "and d.versaoLiberada > 0))")
    List<PastaSemLinha> pastasSemLinhaNaJanela(LocalDate inicio, LocalDate fim);

    /**
     * Todas as pastas que podem ter sido a vigente de um aluno até {@code fimJanela}: não arquivada, com {@code inicio} e
     * {@code fim} e com treino ou dieta publicado (e não arquivado), tenham ou não linha de atualização. Sem filtro por
     * aluno: a linha pode cair na janela pelo {@code atrasoAte} com a pasta acabando antes dela, e o {@code @TenantId} já
     * restringe à consultoria. A escolha da vigente em cada data é feita em {@link VigenciaNaData}.
     */
    @Query("select new br.com.treinos.api.numeros.PastaCandidata(p.id, p.alunoId, p.inicio, p.criadoEm) "
            + "from PastaPlano p where p.arquivado = false and p.inicio is not null and p.fim is not null "
            + "and p.inicio <= :fimJanela "
            + "and (exists (select t.id from PlanoTreino t where t.pastaId = p.id and t.arquivado = false "
            + "and t.versaoLiberada > 0) "
            + "or exists (select d.id from PlanoDieta d where d.pastaId = p.id and d.arquivado = false "
            + "and d.versaoLiberada > 0))")
    List<PastaCandidata> pastasCandidatasAVigente(LocalDate fimJanela);

    /**
     * Os alunos ativos e não anonimizados de hoje com o responsável de cada um (nulo = sem responsável): a base da tabela da
     * equipe (D6, D16). Os ids servem só ao cálculo interno; nunca chegam à resposta.
     */
    @Query("select new br.com.treinos.api.numeros.ResponsavelDoAluno(a.id, a.responsavelId) from Aluno a "
            + "where a.ativo = true and a.anonimizadoEm is null")
    List<ResponsavelDoAluno> responsaveisDosAlunosAtivos();

    /** Os alunos com atualização enviada e ainda não revisada (o que o treinador tem para revisar); um id por atualização. */
    @Query("select u.alunoId from Atualizacao u where u.estado = 'ENVIADA'")
    List<UUID> alunosComAtualizacaoParaRevisar();
}
