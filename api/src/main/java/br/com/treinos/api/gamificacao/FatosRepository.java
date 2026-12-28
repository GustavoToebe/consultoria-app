package br.com.treinos.api.gamificacao;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.gamificacao.regras.Calculo.CardioAPe;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * As leituras que alimentam o cálculo, juntas num lugar só. JPQL: o {@code @TenantId} filtra a consultoria e o aluno (ou o
 * usuário dele) vai sempre explícito. Só datas, marcas e a distância do cardio: nenhum texto, peso, foto ou dado de saúde.
 */
interface FatosRepository extends Repository<Aluno, UUID> {

    record DiaMarcado(LocalDate data, String marcadas) {
    }

    record Envio(LocalDate combinada, Instant enviadaEm) {
    }

    record Voto(UUID postId, Instant votadoEm) {
    }

    record PeriodoDePlano(LocalDate inicio, LocalDate fim, Instant publicadoEm, UUID versaoId) {
    }

    /** Uma série feita, com o que a versão precisa para dizer se é aquecimento ou preparação. */
    record SerieMarcada(LocalDate data, UUID planoVersaoId, UUID serieUid) {
    }

    @Query("select new br.com.treinos.api.gamificacao.FatosRepository$SerieMarcada(e.data, e.planoVersaoId, e.serieUid) "
            + "from ExecucaoSerie e where e.alunoId = :alunoId and e.concluida = true")
    List<SerieMarcada> series(UUID alunoId);

    @Query("select new br.com.treinos.api.gamificacao.regras.Calculo$CardioAPe(c.data, c.distanciaM) from RegistroCardio c "
            + "where c.alunoId = :alunoId and c.removido = false and c.distanciaM is not null "
            + "and c.tipo in ('ESTEIRA', 'CORRIDA_AO_AR_LIVRE', 'CAMINHADA')")
    List<CardioAPe> cardiosAPe(UUID alunoId);

    @Query("select distinct r.data from MobilidadeRegistro r where r.alunoId = :alunoId and r.feito = true and r.situacao = 'ACEITO'")
    List<LocalDate> diasDeMobilidade(UUID alunoId);

    @Query("select new br.com.treinos.api.gamificacao.FatosRepository$DiaMarcado(m.data, m.refeicoesMarcadas) "
            + "from MarcacaoDaDieta m where m.alunoId = :alunoId")
    List<DiaMarcado> diasDeDieta(UUID alunoId);

    @Query("select distinct a.data from AguaDoDia a where a.alunoId = :alunoId and a.aguaMl > 0")
    List<LocalDate> diasDeAgua(UUID alunoId);

    @Query("select new br.com.treinos.api.gamificacao.FatosRepository$Envio(a.dataAtualizacao, a.enviadaEm) "
            + "from Atualizacao a where a.alunoId = :alunoId and a.enviadaEm is not null")
    List<Envio> atualizacoesEnviadas(UUID alunoId);

    @Query("select new br.com.treinos.api.gamificacao.FatosRepository$PeriodoDePlano(v.inicio, v.fim, v.publicadoEm, v.id) "
            + "from PlanoTreinoVersao v, PlanoTreino p where p.id = v.planoId and p.alunoId = :alunoId order by v.publicadoEm")
    List<PeriodoDePlano> periodosDePlano(UUID alunoId);

    @Query("select min(p.criadoEm) from ComunidadeMuralPost p where p.autorId = :usuarioId")
    Instant primeiraPublicacao(UUID usuarioId);

    @Query("select min(c.criadoEm) from ComunidadeMuralComentario c where c.autorId = :usuarioId")
    Instant primeiroComentarioNoMural(UUID usuarioId);

    @Query("select min(c.criadoEm) from ComunidadeAulaComentario c where c.autorId = :usuarioId")
    Instant primeiroComentarioEmAula(UUID usuarioId);

    @Query("select new br.com.treinos.api.gamificacao.FatosRepository$Voto(v.postId, v.votadoEm) "
            + "from ComunidadeEnqueteVoto v where v.usuarioId = :usuarioId")
    List<Voto> votos(UUID usuarioId);
}
