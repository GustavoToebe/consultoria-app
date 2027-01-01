package br.com.treinos.api.conta;

import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conta.AssinaturaDto.AssinarRequest;
import br.com.treinos.api.conta.AssinaturaDto.AssinaturaResposta;
import br.com.treinos.api.conta.AssinaturaDto.PedidoDeAssinatura;
import br.com.treinos.api.conta.AssinaturaDto.PlanoAssinavel;
import br.com.treinos.api.conta.ConsumoPlanoDto.Item;
import br.com.treinos.api.conta.DadosCobrancaDto.DadosCobrancaEnvio;
import br.com.treinos.api.conta.DadosCobrancaDto.DadosCobrancaRequest;
import br.com.treinos.api.conta.PagamentoTransparenteDto.GerarPixAsaasRequest;
import br.com.treinos.api.conta.PagamentoTransparenteDto.PixAsaasResposta;
import br.com.treinos.api.conta.PagamentoTransparenteDto.SituacaoCobrancaResposta;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.termos.Termos;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.web.Formatos;
import br.com.treinos.api.web.Fuso;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ForbiddenException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Minha conta e consumo do plano da consultoria da requisição. Só leitura, nem entra na auditoria; quem bloqueia é o {@link PlanoDaConsultoria}, que usa a mesma contagem.
 * A consultoria vem do {@link TenantContext} (preenchido do banco), nunca do corpo ou de parâmetro.
 */
@Service
public class ContaService {

    private final FonteDaConta fonte;
    private final ContaLocalRepositorio contas;
    private final PlanoDaConsultoria plano;
    private final Auditoria auditoria;
    private final UsuarioRepository usuarios;
    private final ConsultoriaRepository consultorias;
    private final PermissoesDoUsuario permissoes;
    private final TransactionTemplate transacao;
    private final PlanoTreinoRepository treinos;
    private final PlanoDietaRepository dietas;

    public ContaService(FonteDaConta fonte, ContaLocalRepositorio contas, PlanoDaConsultoria plano, Auditoria auditoria,
                        UsuarioRepository usuarios, ConsultoriaRepository consultorias, PermissoesDoUsuario permissoes,
                        PlatformTransactionManager transacoes, PlanoTreinoRepository treinos, PlanoDietaRepository dietas) {
        this.fonte = fonte;
        this.contas = contas;
        this.plano = plano;
        this.auditoria = auditoria;
        this.usuarios = usuarios;
        this.consultorias = consultorias;
        this.permissoes = permissoes;
        this.transacao = new TransactionTemplate(transacoes);
        this.treinos = treinos;
        this.dietas = dietas;
    }

    /**
     * Sem transação de propósito: com a integração ligada a fonte faz HTTP à Central (até 15 s) e não pode segurar uma
     * conexão do pool nesse tempo. A fonte local lê com {@code JdbcTemplate}, cada consulta numa conexão curta; não há gravação.
     */
    public MinhaContaResposta minhaConta() {
        boolean travado = AlunosDoEscopo.ativo();
        return fonte.minhaConta(consultoria())
                .map(dto -> MinhaContaResposta.de(dto, fonte.previa()))
                // O abatimento do Split soma as cobranças de todos os alunos: fora de quem tem a trava "só os próprios alunos".
                .map(r -> travado ? new MinhaContaResposta(r.cliente(), r.contratacao(), r.cobrancas(), r.previa(), r.provedorAtivo(), null) : r)
                .orElseThrow(ContaNaoEncontradaException::new);
    }

    /**
     * Link para pagar uma cobrança aberta desta consultoria (a Central confere que a cobrança é dela). Sem transação: é
     * HTTP à Central, como a Minha conta.
     */
    public LinkDePagamento linkDePagamento(UUID cobrancaId) {
        return new LinkDePagamento(fonte.linkDePagamento(consultoria(), cobrancaId));
    }

    public record LinkDePagamento(String url) {}

    /** Sem transação: chamada HTTP à Central para gerar Pix transparente (Asaas). */
    public PixAsaasResposta gerarPixAsaas(UUID cobrancaId, GerarPixAsaasRequest request) {
        return fonte.gerarPixAsaas(consultoria(), cobrancaId, request);
    }

    /** Sem transação: chamada HTTP à Central para consultar situação da cobrança. */
    public SituacaoCobrancaResposta consultarSituacaoCobranca(UUID cobrancaId) {
        return fonte.consultarSituacaoCobranca(consultoria(), cobrancaId);
    }

    /** Sem transação: chamada HTTP à Central (contrato 6.7). */
    public List<PlanoAssinavel> planos() {
        return fonte.planos();
    }

    /**
     * Assina um plano para a consultoria da sessão (nunca a do corpo), com a versão vigente dos termos. Sem transação: HTTP
     * à Central; a auditoria grava depois da resposta, com resumo fixo (sem plano, valor nem documento). Só o administrador
     * (perfil de acesso total) assina: quem tem só {@code CONTA_LER} vê a conta e paga, mas não contrata.
     */
    public AssinaturaResposta assinar(String idempotencyKey, AssinarRequest corpo) {
        exigirAdministrador();
        if (idempotencyKey == null || !CHAVE_DE_IDEMPOTENCIA.matcher(idempotencyKey).matches()) {
            throw new BadRequestException("Envie o cabeçalho Idempotency-Key (até 100 caracteres).", "IDEMPOTENCY_KEY_INVALIDA");
        }
        String documento = corpo.documento() == null || corpo.documento().isBlank() ? null : corpo.documento().strip();
        UUID consultoria = consultoria();
        AssinaturaResposta resposta = fonte.assinar(consultoria, idempotencyKey,
                new PedidoDeAssinatura(corpo.planoCodigo().strip(), corpo.periodicidade().strip(), documento, Termos.VERSAO));
        // A auditoria exige transação; curta, depois do HTTP, para não segurar conexão do pool durante a chamada à Central.
        transacao.executeWithoutResult(s -> auditoria.registrarEvento("ASSINATURA_SOLICITADA", "CONTA", consultoria,
                "Pediu a assinatura de um plano pelo app."));
        return resposta;
    }

    private void exigirAdministrador() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        UUID consultoria = consultoria();
        boolean administrador = auth != null && auth.getPrincipal() instanceof UsuarioAutenticado eu && !eu.suporte()
                && usuarios.findById(eu.usuarioId()).filter(u -> consultoria.equals(u.getConsultoriaId()))
                        .map(permissoes::administrador).orElse(false);
        if (!administrador) {
            throw new ForbiddenException("Só o administrador da consultoria pode assinar um plano.", "PERMISSAO_NEGADA");
        }
    }

    /** ASCII visível, como o contrato 6.7 aceita: caractere de controle derrubaria o envio com 500. */
    private static final Pattern CHAVE_DE_IDEMPOTENCIA = Pattern.compile("[\\x21-\\x7E]{1,100}");

    /**
     * Completa os dados de cobrança/contato de uma consultoria em teste ({@code PUT /minha-conta/dados-cobranca}).
     * Sem transação no topo: envia à Central primeiro e, após sucesso, grava localmente em transação curta o telefone do usuário
     * (se vazio), o WhatsApp da consultoria (se vazio), zera {@code dados_cobranca_pendentes} e registra auditoria sem dados pessoais.
     */
    public void atualizarDadosCobranca(UsuarioAutenticado autenticado, DadosCobrancaRequest corpo) {
        if (autenticado == null || autenticado.suporte()) {
            throw new ForbiddenException("A sessão de suporte não pode alterar os dados de cobrança.", "PERMISSAO_NEGADA");
        }
        UUID consultoriaId = consultoria();
        String whatsappFormatado = Formatos.telefone(corpo.whatsapp());
        String complemento = corpo.complemento() == null || corpo.complemento().isBlank() ? null : corpo.complemento().strip();
        DadosCobrancaEnvio envio = new DadosCobrancaEnvio(
                corpo.tipoPessoa(),
                Formatos.documento(corpo.tipoPessoa(), corpo.documento()),
                corpo.nomeCobranca().strip(),
                whatsappFormatado,
                Formatos.cep(corpo.cep()),
                corpo.logradouro().strip(),
                corpo.numero().strip(),
                complemento,
                corpo.bairro().strip(),
                corpo.cidade().strip(),
                Formatos.uf(corpo.uf()));
        fonte.atualizarDadosCobranca(consultoriaId, envio);
        transacao.executeWithoutResult(s -> {
            usuarios.buscarParaAlterar(autenticado.usuarioId())
                    .filter(u -> consultoriaId.equals(u.getConsultoriaId()))
                    .ifPresent(u -> {
                        if (u.getTelefone() == null || u.getTelefone().isBlank()) {
                            u.alterarTelefone(whatsappFormatado);
                            usuarios.save(u);
                        }
                    });
            consultorias.findById(consultoriaId).ifPresent(c -> {
                c.preencherWhatsappSeVazio(whatsappFormatado);
                c.definirDadosCobrancaPendentes(false);
                consultorias.save(c);
            });
            auditoria.registrarEvento("DADOS_COBRANCA_ATUALIZADOS", "CONTA", consultoriaId,
                    "Completou os dados de cobrança da consultoria.");
        });
    }

    /**
     * O que a consultoria já montou, só em números (tela do fim do teste e escolha do plano). Alunos e equipe pela mesma
     * contagem que aplica o limite do plano; treinos e dietas são os planos de alunos e os modelos não removidos. Com a trava
     * "só os próprios alunos", todos vão nulos: são da consultoria inteira.
     */
    @Transactional(readOnly = true)
    public ResumoDaConta resumo() {
        UUID consultoria = consultoria();
        boolean travado = AlunosDoEscopo.ativo();
        if (travado) return new ResumoDaConta(null, null, null, null);
        return new ResumoDaConta(plano.alunosAtivos(), plano.membrosDaEquipe(consultoria),
                treinos.countByArquivadoFalse(), dietas.countByArquivadoFalse());
    }

    public record ResumoDaConta(Long alunos, Long equipe, Long treinos, Long dietas) {}

    /**
     * Janela do fim do teste (2 dias antes e último dia, relógio do servidor em Brasília): reserva o dia para esta pessoa e diz
     * se é para mostrar, uma vez por dia em qualquer aparelho. Só o Administrador (quem assina) e só o plano {@code TESTE},
     * o único que fecha sozinho na data.
     */
    @Transactional
    public AvisoDoTeste reservarAvisoDoTeste(UsuarioAutenticado eu) {
        exigirAdministrador();
        UUID consultoria = consultoria();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        boolean vale = contas.direitos(consultoria)
                .filter(d -> "TRIAL".equals(d.situacao()) && "TESTE".equals(d.planoCodigo()) && d.vigenteAte() != null)
                .map(d -> d.vigenteAte().equals(hoje) || d.vigenteAte().equals(hoje.plusDays(1)))
                .orElse(false);
        return new AvisoDoTeste(vale && usuarios.reservarAvisoDoTeste(eu.usuarioId(), consultoria, hoje) == 1);
    }

    public record AvisoDoTeste(boolean mostrar) {}

    /**
     * Uso real contado agora, na consultoria da sessão, contra os limites de {@code direitos_locais}. Com a trava "só os
     * próprios alunos" não vai item nenhum (usado, disponível e estado são derivados do total); o limite continua sendo aplicado por
     * {@link PlanoDaConsultoria}, sobre a consultoria inteira.
     */
    @Transactional(readOnly = true)
    public ConsumoPlanoDto consumo() {
        UUID consultoria = consultoria();
        DireitosLocais direitos = contas.direitos(consultoria).orElse(null);
        Map<String, Long> limites = direitos == null ? Map.of() : direitos.limites();
        List<Item> itens = AlunosDoEscopo.ativo() ? List.of() : List.of(
                item(RecursosDoApp.LIMITE_ALUNOS_ATIVOS, "Alunos ativos", plano.alunosAtivos(), limites),
                item(RecursosDoApp.LIMITE_MEMBROS_EQUIPE, "Membros da equipe", plano.membrosDaEquipe(consultoria), limites));
        return new ConsumoPlanoDto(direitos == null ? null : direitos.planoNome(),
                direitos == null ? null : direitos.versao(), direitos == null ? null : direitos.confirmadoEm(),
                Instant.now(), itens);
    }

    private static Item item(String codigo, String nome, long usado, Map<String, Long> limites) {
        Long limite = limites.get(codigo);
        return new Item(codigo, nome, usado, limite, limite == null ? null : Math.max(0, limite - usado), "unidade",
                EstadoDoConsumo.de(usado, limite));
    }

    private static UUID consultoria() {
        UUID id = TenantContext.get();
        if (id == null) {
            throw new ForbiddenException("Sem consultoria na sessão.");
        }
        return id;
    }
}
