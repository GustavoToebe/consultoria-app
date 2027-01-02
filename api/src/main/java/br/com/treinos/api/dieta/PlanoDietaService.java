package br.com.treinos.api.dieta;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.biblioteca.BibliotecaService;
import br.com.treinos.api.biblioteca.GrupoDoAlimento;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.FatoresDoAlimento;
import br.com.treinos.api.cuidados.AlertasDaDietaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.planos.PlanoServiceBase;
import br.com.treinos.api.planos.ResultadoValidacao;
import br.com.treinos.api.receitas.ReceitaService;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class PlanoDietaService extends PlanoServiceBase<PlanoDieta, PlanoDietaVersao, ConteudoDieta> {

    private final PlanoDietaRepository dietas;
    private final ReceitaService receitas;
    private final ValidadorDieta validador;
    private final AlimentoRepository alimentos;
    private final BibliotecaService biblioteca;
    private final AlertasDaDietaService alertas;

    public PlanoDietaService(PlanoDietaRepository planos, PlanoDietaVersaoRepository versoes, AlunoRepository alunos, PastaRepository pastas, JsonMapper json, ReceitaService receitas, ValidadorDieta validador, AlimentoRepository alimentos, BibliotecaService biblioteca, AlertasDaDietaService alertas) {
        super(planos, versoes, alunos, pastas, json, ConteudoDieta.class, "Plano de dieta");
        this.dietas = planos;
        this.receitas = receitas;
        this.validador = validador;
        this.alimentos = alimentos;
        this.biblioteca = biblioteca;
        this.alertas = alertas;
    }

    /** Sugestões do campo Objetivo do editor: o que a consultoria já usou, dentro do escopo de quem pede. */
    @Transactional(readOnly = true)
    public List<String> objetivosUsados() {
        return dietas.objetivosUsados(AlunosDoEscopo.responsavelTravado(), Limit.of(50));
    }

    @Override
    protected PlanoDieta novoPlano(UUID alunoId, String titulo, LocalDate inicio, LocalDate fim, String rascunho) {
        return new PlanoDieta(alunoId, titulo, inicio, fim, rascunho);
    }

    @Override
    protected String tipoDoTitulo() {
        return "Dieta";
    }

    @Override
    protected PlanoDietaVersao novaVersao(PlanoDieta plano, int numero, String conteudo, UUID publicadoPor,
                                          Instant quando) {
        return new PlanoDietaVersao(plano, numero, conteudo, publicadoPor, quando);
    }

    @Override
    protected ConteudoDieta vazio() {
        return ConteudoDieta.vazio();
    }

    @Override
    protected ConteudoDieta comUidsNovos(ConteudoDieta conteudo) {
        return conteudo.comUidsNovos();
    }

    /** Sem ERGOGENICO_LER a lista de medicação e ergogênicos sai nula (rascunho e versão publicada). */
    @Override
    protected ConteudoDieta paraLeitura(ConteudoDieta conteudo) {
        return AcessoAtual.pode("ERGOGENICO_LER") ? conteudo : conteudo.semErgogenicos();
    }

    /**
     * Sem ERGOGENICO_ALTERAR o que veio no corpo é ignorado e a lista que já está no rascunho fica como está (quem não
     * vê não apaga sem querer). Com a permissão, corpo sem a lista ({@code null}) também mantém a que está gravada: o
     * editor carregado antes de ganhar a permissão manda {@code null}; apagar tudo é mandar a lista vazia. Plano sem aluno (modelo) nunca guarda a lista.
     */
    @Override
    protected ConteudoDieta paraGravarRascunho(ConteudoDieta novo, ConteudoDieta atual, PlanoDieta plano) {
        if (plano.getAlunoId() == null) {
            return novo.semErgogenicos();
        }
        boolean manter = !AcessoAtual.pode("ERGOGENICO_ALTERAR") || novo.ergogenicos() == null;
        return manter ? novo.comErgogenicos(atual.ergogenicos()) : novo;
    }

    /** O que o aluno usa é pessoal: copiar a dieta de outro aluno leva só o plano alimentar. */
    @Override
    protected ConteudoDieta paraCopiaDeOutroAluno(ConteudoDieta conteudo) {
        return conteudo.semErgogenicos();
    }

    /**
     * Lista de compras do aluno (reunião de 17/10, R13/R14/R32): cada item que veio da biblioteca recebe o fator de
     * correção e o de cocção que o alimento tem <b>agora</b>, e a versão publicada (imutável) passa a levá-los. Assim o
     * app do aluno calcula a lista sem internet e sem rota nova, e mudar o fator na biblioteca depois só vale na próxima
     * publicação, como os outros números do item. A busca passa pelo {@code @TenantId}: alimento de outra consultoria
     * (ou id que não existe) não é achado e o item fica sem fatores; item manual (sem {@code alimentoId}) também. O que o
     * cliente mandou nesses campos é sempre sobrescrito. Alimento inativado continua valendo: a dieta ainda o usa e os
     * fatores são os que o treinador digitou.
     *
     * <p>O grupo do alimento ({@code Alimento.grupo}, que agrupa a lista de compras, pedido do Gustavo em 28/10) segue
     * exatamente a mesma regra: o do momento, sobrescrevendo o que o cliente mandou; nulo no item manual ou sem alimento.
     *
     * <p>O nome do item não segue essa regra: é o nome mostrado que o treinador escolheu (pode diferir do da biblioteca
     * mantendo o {@code alimentoId}) e a versão o guarda como veio. O nome do alimento na biblioteca vai à parte, em
     * {@code nomeBiblioteca} (mesma regra do grupo; a lista de compras estima por ele o fator que falta, pendência P4 do
     * lote 2C). O {@code exibicaoValores}, a medida caseira e os substitutos passam intactos.
     *
     * <p>Leitura direta da TACO (V161): o {@code alimentoId} que não é de alimento da consultoria e é de um item do
     * catálogo público recebe os fatores, o grupo e o nome dele pela regra única de {@code BibliotecaService.fatoresDoCatalogo}
     * (a mesma da cópia do "Importar do catálogo"). O alimento da consultoria tem precedência; o id que não existe em lugar
     * nenhum segue sem fatores.
     */
    @Override
    protected ConteudoDieta paraPublicar(ConteudoDieta conteudo) {
        // todasAsRefeicoes: raiz e variações; só a raiz deixaria fator e grupo nulos nas variações (lista de compras errada).
        Set<UUID> ids = conteudo.todasAsRefeicoes().stream().flatMap(r -> r.opcoesOuVazio().stream())
                .flatMap(o -> o.itensOuVazio().stream()).map(ConteudoDieta.Item::alimentoId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<UUID, Alimento> porId = ids.isEmpty() ? Map.of()
                : alimentos.findAllById(ids).stream().collect(Collectors.toMap(Alimento::getId, Function.identity()));
        Set<UUID> faltam = new HashSet<>(ids);
        faltam.removeAll(porId.keySet());
        Map<UUID, FatoresDoAlimento> doCatalogo = biblioteca.fatoresDoCatalogo(faltam);
        return conteudo.comItens(i -> {
            Alimento a = i.alimentoId() == null ? null : porId.get(i.alimentoId());
            if (a != null) {
                return i.comDadosDaBiblioteca(a.getFatorCorrecao(), a.getFatorCoccao(), a.getGrupo(), a.getNome());
            }
            FatoresDoAlimento c = i.alimentoId() == null ? null : doCatalogo.get(i.alimentoId());
            if (c != null) {
                return i.comDadosDaBiblioteca(c.fatorCorrecao(), c.fatorCoccao(), c.grupo(), c.nome());
            }
            // Itens manuais podem trazer o grupo escolhido na montagem, sem copiar fatores de outro alimento.
            String grupoManual = i.alimentoId() == null && Boolean.TRUE.equals(i.manual()) ? GrupoDoAlimento.normalizar(i.grupo()) : null;
            return i.comDadosDaBiblioteca(null, null, grupoManual, null);
        });
    }

    @Override
    protected ConteudoDieta daReceita(UUID receitaId) {
        return receitas.conteudoDieta(receitaId);
    }

    @Override
    protected ResultadoValidacao validar(ConteudoDieta conteudo, LocalDate inicio, LocalDate fim) {
        return validador.validar(conteudo, inicio, fim);
    }

    /** Sem o alérgeno nem o nome do alimento: dado de saúde não vai em mensagem de erro. O editor mostra o motivo na linha. */
    private static final String AVISO_DE_ALERTA = "Há um alimento com alerta de cuidado de saúde. Publicar mantém o alimento e fica registrado.";

    @Override
    protected ResultadoValidacao validarDoAluno(PlanoDieta plano, ConteudoDieta conteudo) {
        ResultadoValidacao base = super.validarDoAluno(plano, conteudo);
        if (plano.getAlunoId() == null) {
            return base;
        }
        List<ResultadoValidacao.Problema> avisos = new ArrayList<>(base.avisos());
        var pendencias = alertas.pendentes(plano.getAlunoId(), plano.getId(), conteudo);
        pendencias.stream().map(p -> new ResultadoValidacao.Problema(p.caminho(), p.onde() + ": " + AVISO_DE_ALERTA)).distinct()
                .forEach(avisos::add);
        return new ResultadoValidacao(base.erros(), List.copyOf(avisos), AlertasDaDietaService.assinatura(pendencias));
    }

    @Override
    protected void aoPublicar(PlanoDieta plano, ConteudoDieta conteudo, String assinaturaDosAlertas, UUID usuarioId) {
        alertas.registrarMantidos(plano.getAlunoId(), plano.getId(), conteudo, assinaturaDosAlertas, usuarioId);
    }
}
