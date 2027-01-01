package br.com.treinos.api.alunos;

import br.com.plataforma.comum.web.ForbiddenException;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * A trava "só os próprios alunos" ({@link AlunosDoEscopo}) nas rotas da equipe, olhando o caminho já casado pelo Spring. Sem a trava
 * na sessão, devolve {@code true} na primeira linha (nada muda para os outros perfis). Com ela, antes do controller:
 * <ol>
 *   <li>rota da consultoria inteira que a trava não recorta ({@link #NEGADAS}): 403 {@code PERMISSAO_NEGADA};</li>
 *   <li>aluno no caminho ({@code {alunoId}}, ou {@code {id}} sob {@code /alunos/{id}}): 404 se não for de quem pede;</li>
 *   <li>recurso de um aluno no caminho ({@link #RECURSOS}: plano, pasta, atualização, anamnese, avaliação, cobrança, contratação,
 *   contrato, aviso de nota no treino): o dono é lido do banco (JPQL, com o {@code @TenantId}) e conferido como acima; compromisso da agenda: só o do próprio
 *   membro.</li>
 * </ol>
 * Recurso inexistente responde o mesmo 404 (com a mensagem do serviço), antes de corpo e permissão. Ids no corpo e listas ficam nos serviços e controllers
 * ({@link AlunosDoEscopo#exigirTodos}, {@link AlunosDoEscopo#responsavel}). O inventário de portas está em
 * {@code docs/planos/permissoes-da-equipe-01-12.md}; rota nova com aluno no caminho entra aqui sozinha, a com recurso entra em
 * {@link #RECURSOS} ({@code TravaDosAlunosPropriosCoberturaTest} acusa a que ficar de fora).
 */
@Configuration
public class TravaDosAlunosProprios implements HandlerInterceptor, WebMvcConfigurer {

    /**
     * Prefixo do caminho (padrão do Spring), a variável, a consulta que devolve o dono do recurso e a mensagem do 404 que o serviço
     * dá ao id inexistente (a mesma, para a trava não revelar que o recurso existe). As consultas de cobrança, contratação e acordo
     * moram fora de {@code pagamentos/} de propósito (exceção à regra do {@code ArquiteturaTest}, que não enxerga JPQL em texto): leem
     * só o {@code alunoId} para autorizar, nunca situação de pagamento, então "atraso nunca bloqueia o aluno" continua valendo.
     */
    record Recurso(String prefixo, String variavel, String dono, Dono tipo, String mensagem) {
        Recurso(String prefixo, String variavel, String entidade, String mensagem) {
            this(prefixo, variavel, "select e.alunoId from " + entidade + " e where e.id = :id", Dono.ALUNO, mensagem);
        }
    }

    /**
     * O que a consulta devolve: o aluno (precisa ser alcançável), o membro responsável (precisa ser quem pede) ou o aluno que pode
     * faltar (inscrição ainda não aceita: interessado sem aluno segue aberto a quem atende a fila).
     */
    enum Dono { ALUNO, RESPONSAVEL, ALUNO_SE_HOUVER }

    static final List<Recurso> RECURSOS = List.of(
            new Recurso("/planos-treino/{id}", "id", "PlanoTreino", "Plano de treino não encontrado."),
            new Recurso("/planos-dieta/{id}", "id", "PlanoDieta", "Plano de dieta não encontrado."),
            new Recurso("/planos-mobilidade/{id}", "id", "PlanoMobilidade", "Plano de mobilidade não encontrado."),
            new Recurso("/pastas/{id}", "id", "PastaPlano", "Pasta não encontrada."),
            new Recurso("/atualizacoes/{id}", "id", "Atualizacao", "Atualização não encontrada."),
            // Só a foto usa {atualizacaoId} e {anamneseId}: o 404 dela é o da foto.
            new Recurso("/atualizacoes/{atualizacaoId}", "atualizacaoId", "Atualizacao", "Foto não encontrada."),
            new Recurso("/anamneses/{id}", "id", "Anamnese", "Anamnese não encontrada."),
            new Recurso("/anamneses/{anamneseId}", "anamneseId", "Anamnese", "Foto não encontrada."),
            new Recurso("/avaliacoes-fisicas/{id}", "id", "AvaliacaoFisica", "Avaliação não encontrada."),
            new Recurso("/coletas-de-avaliacao/{id}", "id", "ColetaDeAvaliacao", "Coleta não encontrada."),
            new Recurso("/cobrancas/{id}", "id", "CobrancaAluno", "Cobrança não encontrada."),
            new Recurso("/cobrancas/acordos/{acordoId}", "acordoId", "AcordoDeCobranca", "Acordo não encontrado."),
            new Recurso("/contratacoes/{id}", "id", "ContratacaoAluno", "Contratação não encontrada."),
            new Recurso("/contratos/{id}", "id", "ContratoAluno", "Contrato não encontrado."),
            // Conversa do WhatsApp: a de aluno de outro responsável some; a sem aluno é conferida no serviço (dono ou interessado).
            new Recurso("/whatsapp/conversas/{id}", "id", "select c.alunoId from Conversa c where c.id = :id", Dono.ALUNO_SE_HOUVER,
                    "Conversa não encontrada."),
            // "Visto" do aviso da nota no treino (PUT/DELETE .../{id}/visto); o lote (.../vistas) confere os alunos no serviço.
            new Recurso("/notas-de-exercicio/avisos/{id}", "id", "AvisoNotaNoTreino", "Nota não encontrada."),
            new Recurso("/automacoes/entregas/{id}", "id", "EntregaDeAutomacao", "Mensagem não encontrada."),
            // Tentativa de campeonato (vídeo, validar, recusar): com a trava, só a dos próprios alunos.
            new Recurso("/comunidade/desafios/tentativas/{tentativaId}", "tentativaId", "CampeonatoTentativa",
                    "Tentativa não encontrada."),
            // O compromisso pode ter vários alunos: com a trava, só abre e altera o que é do próprio membro.
            new Recurso("/agenda/compromissos/{id}", "id", "select c.responsavelId from Compromisso c where c.id = :id", Dono.RESPONSAVEL,
                    "Compromisso não encontrado."),
            // Inscrição aceita é o aluno (respostas, objetivo, observação): de outro responsável, some como a inexistente.
            new Recurso("/inscricoes/{id}", "id", "select e.alunoId from Inscricao e where e.id = :id", Dono.ALUNO_SE_HOUVER,
                    "Inscrição não encontrada."),
            new Recurso("/inscricoes/retornos/{retornoId}", "retornoId",
                    "select i.alunoId from InscricaoRetorno r, Inscricao i where r.id = :id and i.id = r.inscricaoId",
                    Dono.ALUNO_SE_HOUVER, "Retorno não encontrado."));

    /**
     * Listas e números da consultoria inteira sem recorte por responsável (nomes, contagens ou planilha de todos): com a trava, 403.
     * Importar fica de fora porque a planilha casa e sobrescreve aluno existente de qualquer responsável; o pedido da pesquisa de
     * satisfação (envio e prévia) convida e conta os alunos da consultoria inteira, e a configuração dela vale para todos (ler segue
     * aberto); os indicadores somam aceites e propostas de todos (as Movimentações do caixa se fecham nos controllers). Entrada com o
     * método na frente ({@code "PUT /..."}) nega só esse método.
     */
    static final List<String> NEGADAS = List.of("/numeros", "/financeiro/numeros", "/financeiro/alunos-em-atraso",
            "/financeiro/conferencias", "/financeiro/exportacao", "/inscricoes/indicadores",
            "/importacoes", "/auditoria", "/satisfacao/pedir",
            "PUT /satisfacao/configuracao", "PUT /avaliacao-configuracao");

    private final AlunosDoEscopo escopo;
    private final EntityManager em;
    private final TransactionTemplate leitura;

    public TravaDosAlunosProprios(AlunosDoEscopo escopo, EntityManager em, PlatformTransactionManager transacoes) {
        this.escopo = escopo;
        this.em = em;
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setReadOnly(true);
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).excludePathPatterns("/auth/**", "/publico/**", "/actuator/**", "/aluno/**");
    }

    @Override
    @SuppressWarnings("unchecked")
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        UUID eu = AlunosDoEscopo.responsavelTravado();
        if (eu == null) return true;
        String padrao = (String) request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        if (padrao == null) return true;
        String comMetodo = request.getMethod() + " " + padrao;
        if (NEGADAS.stream().anyMatch(n -> casa(padrao, n) || casa(comMetodo, n))) {
            throw new ForbiddenException("Seu perfil vê só os próprios alunos e não abre esta área.", "PERMISSAO_NEGADA");
        }
        var variaveis = (Map<String, String>) request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        if (variaveis == null) return true;
        escopo.exigir(uuid(variaveis.get("alunoId")));
        if (casa(padrao, "/alunos/{id}")) escopo.exigir(uuid(variaveis.get("id")));
        for (Recurso r : RECURSOS) {
            UUID id = casa(padrao, r.prefixo()) ? uuid(variaveis.get(r.variavel())) : null;
            if (id == null) continue;
            List<UUID> achados = leitura.execute(t -> em.createQuery(r.dono(), UUID.class).setParameter("id", id).setMaxResults(1)
                    .getResultList());
            // Inexistente (ou de outra consultoria) também cai aqui, antes de corpo e permissão: a resposta é igual à do alheio.
            if (achados == null || achados.isEmpty()) throw new NaoEncontradoException(r.mensagem());
            UUID dono = achados.getFirst();
            boolean alcanca = switch (r.tipo()) {
                case RESPONSAVEL -> eu.equals(dono); // compromisso sem responsável não é de ninguém
                case ALUNO -> dono != null && escopo.alcancaTodos(List.of(dono));
                case ALUNO_SE_HOUVER -> dono == null || escopo.alcancaTodos(List.of(dono));
            };
            if (!alcanca) throw new NaoEncontradoException(r.mensagem());
        }
        return true;
    }

    /** O padrão é o prefixo ou começa por ele seguido de {@code /}. */
    static boolean casa(String padrao, String prefixo) {
        return padrao.equals(prefixo) || padrao.startsWith(prefixo + "/");
    }

    private static UUID uuid(String valor) {
        if (valor == null) return null;
        try {
            return UUID.fromString(valor);
        } catch (IllegalArgumentException malformado) {
            return null; // o controller recusa o id malformado com 400
        }
    }
}
