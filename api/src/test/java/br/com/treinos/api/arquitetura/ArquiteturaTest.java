package br.com.treinos.api.arquitetura;

import com.tngtech.archunit.base.DescribedPredicate;
import br.com.plataforma.comum.teste.RegrasDeArquitetura;
import br.com.treinos.api.pagamentos.ExigePagamentos;
import br.com.treinos.api.planos.PlanoServiceBase;
import com.tngtech.archunit.core.domain.JavaAccess;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import jakarta.persistence.Entity;
import org.hibernate.annotations.TenantId;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Set;
import java.util.function.BiPredicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * Regras de arquitetura que viraram teste (como o {@code ArquiteturaTest} da Central). Exceção nova entra numa
 * das listas abaixo, com o porquê: a lista é o lugar visível da decisão.
 */
class ArquiteturaTest {

    private static JavaClasses codigo;

    /**
     * SQL nativo, sempre com consultoria/aluno explícitos:
     * {@code ContadorBanco} (contador de login com {@code ON CONFLICT} atômico);
     * {@code CadastroPendenteRepositorio} (V120, pedidos do cadastro público de treinador à espera da confirmação por e-mail: tabela
     * global, sem tenant, porque a consultoria só nasce na confirmação; a chave é o e-mail normalizado ou o hash do código, nunca o
     * código; troca o pedido do e-mail, trava a linha na confirmação e apaga os vencidos na limpeza; nada devolve além do pedido
     * buscado; {@code conviteDaCentralPendente} lê {@code usuario_convite} atravessando consultorias de propósito, porque o cadastro
     * cria uma consultoria nova e a resposta é só sim ou não, sem nada da consultoria);
     * {@code NumerosPublicosRepositorio} (contador do site, sem login: atravessa consultorias de propósito e devolve só dois totais,
     * treinadores e alunos ativos das consultorias com plano liberado);
     * {@code EscolhaDeContaRepositorio} (V146, escolha da conta depois da senha ou do código quando o e-mail tem conta em mais de uma
     * consultoria: tabela global, sem tenant, porque o login começa antes de saber a consultoria; guarda só o hash do token, o usuário
     * e a versão das credenciais; não lê tabela de consultoria);
     * {@code ListaDeEsperaRepositorio} (V138, antiga lista de espera da landing: tabela global, sem tenant; só apaga os parados há 12
     * meses; não lê dado de consultoria nenhuma);
     * {@code ExecucaoUpsert} (registro idempotente do aluno, {@code ON CONFLICT ... WHERE} mais novo);
     * {@code TreinoAoVivoUpsert} (V300, último sinal de treino do aluno: um upsert, um update condicional, o apagar de quando o
     * aluno desliga e a leitura da escolha dele com {@code for share}, com consultoria e aluno explícitos, vindos da sessão);
     * {@code MobilidadeRegistroUpsert} (item de mobilidade marcado pelo aluno, idempotente pelo id do aparelho,
     * {@code ON CONFLICT ... WHERE} mais novo; consultoria e aluno vêm da sessão, como no {@code ExecucaoUpsert});
     * {@code SessaoConcluidaUpsert} (sessão do treino concluída pelo aluno, "Concluir treino": idempotente pelo id do aparelho e pela
     * chave natural, {@code ON CONFLICT ... WHERE} mais novo; consultoria e aluno vêm da sessão, como na mobilidade; guarda o
     * comentário e o nome do treino do aluno, dado sensível, que a anonimização apaga; também conta e escolhe a miniatura, só leitura, nas linhas OK de
     * {@code sessao_midia} (V122) com consultoria e aluno explícitos);
     * {@code NotaDeExercicioUpsert} (V122, nota do aluno num exercício do treino: idempotente pelo id do aparelho e pela chave natural
     * (aluno, versão, exercício, dia), {@code ON CONFLICT ... WHERE} mais novo; consultoria e aluno vêm da sessão, como na sessão
     * concluída; guarda o texto do aluno, dado sensível, que a anonimização apaga);
     * {@code AguaDoDiaUpsert} (água que o aluno marcou no dia e a preferência de recipientes e meta, idempotentes pelo id do aparelho e pela chave (aluno, dia),
     * {@code ON CONFLICT ... WHERE} mais novo; consultoria e aluno vêm da sessão, como na mobilidade; apaga as linhas do
     * aluno na anonimização, filtrando consultoria e aluno);
     * {@code MarcacaoDaDietaUpsert} (alimentos que o aluno marcou da dieta no dia e a preferência de marcar, idempotentes pela chave
     * (aluno, dia) e pelo aluno, {@code ON CONFLICT ... WHERE} mais novo; consultoria e aluno vêm da sessão, como na água; os jsonb
     * entram por {@code cast(? as jsonb)}; apaga as linhas do aluno na anonimização, filtrando consultoria e aluno);
     * {@code LogoRepositorio} (bytes da logo fora da entidade, filtrado pelo id da consultoria);
     * {@code AuditoriaGravacao} (insert na transação global do login e limpeza diária, sempre com consultoria explícita);
     * {@code ImportacaoRetencao} (limpeza diária das importações com mais de um ano: um delete por consultoria, sempre com
     * {@code consultoria_id} explícito; a linha não guarda o arquivo nem valor de célula);
     * {@code ConviteEquipeBusca} (descobre apenas o tenant pelo hash, e se o convite é do sistema, para o aceite público da equipe);
     * {@code ConviteBusca} (convite público: descobre só a consultoria do convite antes de abrir a sessão nela);
     * {@code ContratoPublicoBusca} (página pública do contrato do responsável: descobre só a consultoria do link, pelo hash do código e
     * só de contrato pendente com link vigente, como {@code ConviteBusca}; devolve apenas o id da consultoria, e consulta, conferência do CPF
     * e assinatura rodam dentro dela com {@code @TenantId});
     * {@code ContratoGuardaRepository} (guarda do contrato assinado, D16: lista os assinados de aluno anonimizado e apaga texto, evidências,
     * link e o PDF; a entidade não escreve o apagado e os campos são imutáveis; toda consulta filtra {@code consultoria_id} explícito e
     * confere o aluno anonimizado);
     * {@code ContaLocalRepositorio} (tabelas globais da Minha conta, lidas também fora do tenant pela integração futura:
     * todo método recebe e filtra {@code consultoria_id});
     * {@code IntegracaoRepositorio} (nonce, operações idempotentes e provisionamento da integração com a Central: roda
     * fora do tenant, e todo método recebe e filtra {@code consultoria_id});
     * {@code AnonimizacaoRepositorio} (anonimização do aluno: limpa texto livre de {@code execucao_serie} e títulos de versões,
     * que a JPA trata como imutáveis, e posts, comentários e reações da comunidade, que guardam {@code autor_id}/{@code usuario_id} e não
     * {@code aluno_id}, e o {@code corpo} do push pendente de nota no treino, que guarda o aluno em {@code referencia}; todo método
     * filtra {@code consultoria_id} e o aluno, ou o usuário dele);
     * {@code FotoRemocaoRepositorio} (fila durável de remoção das fotos no bucket e limpeza das fotos pendentes vencidas: roda no job, sem tenant,
     * e só mexe em ids de objeto e em linhas ainda não ligadas a nenhuma atualização ou post do mural ({@code comunidade_mural_foto}); nenhum método devolve dado de pessoa;
     * {@code ehIdDeFotoDeAtualizacao} atravessa consultorias de propósito e responde só sim ou não: o id da mídia do treino vem do
     * aparelho e não pode ser o de uma foto de atualização de ninguém, porque a fila é única por id e apaga as duas chaves);
     * {@code InscricaoBusca} (link público de inscrição: descobre só a consultoria de um link aberto pelo código, antes de abrir a
     * sessão nela);
     * {@code VitrinePublicaRepositorio} (leituras públicas da vitrine, sem login e sem tenant: a página da loja descobre só a
     * consultoria de uma página ligada pelo código do link, como {@code InscricaoBusca}, e o resto roda dentro dela com
     * {@code @TenantId}; o marketplace (D15) lê entre consultorias com projeção fechada (marca, código da loja e, por item, nome,
     * descrição, tipo, preço e data da foto, nunca bytes, cupom, link nem dado de equipe ou de aluno) e filtros explícitos em toda
     * consulta: opt-in da consultoria e do item, página ligada, item ativo, digital e na página, e consultoria não suspensa em
     * {@code direitos_locais});
     * {@code VerificacaoDasCredenciais} (na subida, sem tenant: lê só os ids de chave das API Keys cifradas do recebimento online e
     * das quatro credenciais da Kiwify (V095), de todas as consultorias, para a API não subir sem a chave que decifra o que já está
     * gravado; nunca lê o segredo);
     * {@code AvisoDePagamentoRepositorio} (caixa de entrada dos avisos da InfinitePay e da Kiwify (V095, provedor {@code KIWIFY}):
     * a busca do token do webhook de cada uma roda antes de se saber a consultoria, e a fila do conciliador (uma por provedor) e a
     * limpeza dos avisos antigos são globais, sem tenant; todo o resto leva {@code consultoria_id} explícito e nada guarda nem
     * devolve o corpo do aviso nem o e-mail do comprador, só ids, o hash e o andamento);
     * {@code FilaDeCancelamentoAsaas} (V110, fila durável dos cancelamentos no Asaas das cobranças que ficaram órfãs: a operação do
     * treinador só grava o pedido, na própria transação, e o worker varre e reserva de todas as consultorias, sem tenant; toda
     * escrita leva {@code consultoria_id} ou o id da linha reservada, e a tabela só guarda ids, nunca valor, nome nem segredo);
     * {@code LembretesRepositorio} (fila dos lembretes de cobrança por e-mail: o job planeja e reserva de todas as consultorias,
     * sem tenant; toda escrita depois da reserva leva {@code consultoria_id} explícito e confere a posse, e nada lê ou grava
     * endereço, nome ou texto, só ids, datas, a configuração e o andamento; a Kiwify (D18) só acrescenta a exclusão da mensalidade de
     * plano com assinatura, pelas tabelas da própria consultoria da cobrança);
     * {@code PushRepositorio} (token de push do aparelho do aluno e fila dos envios do Expo: o job reserva e envia de todas as
     * consultorias, sem tenant; toda escrita leva {@code consultoria_id} explícito e confere a posse da reserva, menos duas,
     * globais de propósito: registrar apaga o MESMO token de qualquer outra conta ou consultoria (o token é único no banco: um
     * aparelho que muda de conta ou de consultoria não pode avisar o dono antigo) e a limpeza apaga o token vencido (30 dias sem
     * renovar) e a fila antiga; o valor do token só sai para o envio; a fila não guarda compromisso nem texto do aluno, só o
     * usuário, o andamento e, no aviso {@code NOTA_NO_TREINO} (V122), o aluno em {@code referencia} e o {@code corpo} pronto com o
     * primeiro nome dele e o nome do exercício (nunca o texto da nota), apagado quando o envio sai, é cancelado, esgota as tentativas
     * ou vence e na anonimização; o nome do aluno é lido, com consultoria explícita, só para montar esse corpo e o do aviso de atenção);
     * {@code GoogleAgendaRepositorio} (V233, conexão e fila do Google Agenda: o job reserva e encerra de todas as consultorias, sem
     * tenant; toda consulta e escrita leva {@code consultoria_id} explícito e do compromisso só lê horário, tipo, local e link; na
     * ida e volta, V607, também o vínculo, o código de erro e o título do evento pessoal do próprio dono).
     */
    private static final Set<String> SQL_NATIVO_PERMITIDO = Set.of(
            // Extrato de Movimentações: UNION das cobranças pagas, taxas, lançamentos e transferências, paginado; consultoria_id em cada ramo
            "br.com.treinos.api.pagamentos.ExtratoConsulta",
            // V671: o que valia antes de cada troca do repasse (on conflict do nothing e distinct on); consultoria_id em tudo
            "br.com.treinos.api.pagamentos.HistoricoDoRepasse",
            "br.com.treinos.api.auth.ContadorBanco",
            // Contador do site: só os totais de treinadores e alunos, entre consultorias
            "br.com.treinos.api.numerospublicos.NumerosPublicosRepositorio",
            // plataforma.refresh_token (sem tenant, só hash e sujeito): marca as sessões de quem perdeu o acesso e acha a marca pelo hash
            "br.com.treinos.api.auth.AcessoRetirado",
            // V244: suspensão do Over (a linha global não tem consultoria; a leitura e a gravação filtram a consultoria atual)
            "br.com.treinos.api.agente.SuspensaoDoAgente",
            // V360: fila das fontes do Over (FOR UPDATE SKIP LOCKED) e retenção dos bytes temporários; consultoria_id em tudo
            "br.com.treinos.api.agente.fontes.FilaDasFontes",
            // A2: busca textual do PostgreSQL nas fontes (to_tsquery); consultoria_id nas duas tabelas
            "br.com.treinos.api.agente.fontes.BuscaNasFontes",
            "br.com.treinos.api.auth.CadastroPendenteRepositorio",
            // V139: código de 6 dígitos do aluno por e-mail (tabela global, só o hash; consultoria descoberta pelo usuário)
            "br.com.treinos.api.auth.CodigoLoginEmailRepositorio",
            // V146: escolha da conta entre as do mesmo e-mail (tabela global, só o hash do token)
            "br.com.treinos.api.auth.EscolhaDeContaRepositorio",
            // V139: link público de uso único da anamnese (descobre a consultoria pelo hash, só PENDENTE)
            "br.com.treinos.api.anamneses.AnamnesePublicaBusca",
            // V331: convite externo da coleta de avaliação (descobre a consultoria pelo hash, só convite vivo)
            "br.com.treinos.api.avaliacoes.ColetaPublicaBusca",
            "br.com.treinos.api.listadeespera.ListaDeEsperaRepositorio",
            // V299: temas de hoje dos posts (tabela global, iguais para todas as consultorias, sem dado de ninguém)
            "br.com.treinos.api.posts.TemaDoDiaRepositorio",
            // V561: materiais da Central (tabelas globais, gravadas pelo job sem TenantContext; o treinador só lê)
            "br.com.treinos.api.posts.MaterialRepositorio",
            "br.com.treinos.api.posts.EmAltaRepositorio",
            "br.com.treinos.api.execucao.ExecucaoUpsert",
            // V368: registro de cardio (upsert pela chave natural ou pelo id, consultoria e aluno explícitos)
            "br.com.treinos.api.cardio.CardioUpsert",
            "br.com.treinos.api.mobilidade.MobilidadeRegistroUpsert",
            "br.com.treinos.api.treinoaovivo.TreinoAoVivoUpsert",
            "br.com.treinos.api.sessoesconcluidas.SessaoConcluidaUpsert",
            "br.com.treinos.api.notas.NotaDeExercicioUpsert",
            "br.com.treinos.api.agua.AguaDoDiaUpsert",
            "br.com.treinos.api.marcacaodieta.MarcacaoDaDietaUpsert",
            "br.com.treinos.api.consultoria.LogoRepositorio",
            "br.com.treinos.api.alunos.ConviteBusca",
            // V248: prazo de acesso; só pergunta se há contrato posterior (nunca valor nem dívida), sem depender de pagamentos/
            "br.com.treinos.api.alunos.PoliticaDeAcesso",
            "br.com.treinos.api.contratos.ContratoPublicoBusca",
            "br.com.treinos.api.contratos.ContratoGuardaRepository",
            "br.com.treinos.api.equipe.ConviteEquipeBusca",
            "br.com.treinos.api.auditoria.AuditoriaGravacao",
            "br.com.treinos.api.importacao.ImportacaoRetencao",
            "br.com.treinos.api.conta.ContaLocalRepositorio",
            "br.com.treinos.api.integracao.IntegracaoRepositorio",
            // V149: código de suporte da Central (tabela global, só o hash; lido pelo filtro JWT antes de saber a consultoria,
            // por id ou hash; a consultoria sai da própria linha; a lista da auditoria e o usuário técnico filtram consultoria_id
            // explícito, que vem da linha do código)
            "br.com.treinos.api.integracao.SuporteRepositorio",
            "br.com.treinos.api.privacidade.AnonimizacaoRepositorio",
            "br.com.treinos.api.fotos.FotoRemocaoRepositorio",
            "br.com.treinos.api.inscricoes.InscricaoBusca",
            "br.com.treinos.api.vitrine.VitrinePublicaRepositorio",
            // V290: busca pública de profissionais, entre consultorias (só perfil publicado; junções por consultoria_id)
            "br.com.treinos.api.profissionais.ProfissionaisBusca",
            // V625: o link com nome é único entre consultorias (on conflict); toda leitura e escrita filtra consultoria_id
            "br.com.treinos.api.profissionais.EnderecoDoPerfilRepositorio",
            // V350/V351: link público de reserva e credencial de gerenciar (descobre só a consultoria, antes de abrir a sessão nela)
            "br.com.treinos.api.agenda.ReservaBusca",
            "br.com.treinos.api.pagamentos.VerificacaoDasCredenciais",
            "br.com.treinos.api.pagamentos.AvisoDePagamentoRepositorio",
            "br.com.treinos.api.pagamentos.FilaDeCancelamentoAsaas",
            "br.com.treinos.api.pagamentos.LembretesRepositorio",
            "br.com.treinos.api.push.PushRepositorio",
            // V369: última versão do app por usuário ("on conflict do update" fora de transação; o job do aviso lê todas as consultorias)
            "br.com.treinos.api.versao.VersaoDoAppRepositorio",
            // V233: Google Agenda (o job sem TenantContext; consultoria_id explícito em tudo)
            "br.com.treinos.api.googleagenda.GoogleAgendaRepositorio",
            // V173: avisos do sino (INSERT ... SELECT idempotente pela chave de origem, consultoria_id explícito; a retenção apaga os lidos
            // antigos de todas as consultorias numa rotina sem TenantContext)
            "br.com.treinos.api.notificacoes.NotificacaoRepositorio",
            // V174: comunicados da Central (tabela global gravada pelo job sem TenantContext) e a leitura por usuário (consultoria e usuário explícitos)
            "br.com.treinos.api.notificacoes.ComunicadoRepositorio",
            // V140: avisos do reengajamento automático (reserva com "on conflict do nothing" na chave do sumiço, liberação e a
            // leitura em lote do painel); consultoria_id explícito em tudo, a linha só guarda ids e datas
            "br.com.treinos.api.reengajamento.AvisosDeReengajamento",
            // V222: inserções idempotentes das Automações ("on conflict do nothing") e a limpeza da anonimização; consultoria_id explícito
            "br.com.treinos.api.automacoes.AutomacoesRepositorio",
            "br.com.treinos.api.conversas.EventosDaContaRepositorio",
            // Caixa de eventos e fila de envio das conversas: webhook e jobs rodam sem TenantContext; escrita com consultoria_id
            "br.com.treinos.api.conversas.FilaDasConversas",
            // V634: o job da mídia roda sem TenantContext e só tira ids; a única escrita (linha sem mensagem) leva consultoria_id
            "br.com.treinos.api.conversas.FilaDaMidia",
            "br.com.treinos.api.whatsapp.WhatsAppRepositorio",
            "br.com.treinos.api.whatsapp.VerificacaoDasConexoes",
            // Domínio de e-mail: o endereço verificado (lido também pelo job, com a consultoria explícita) e o "já é de outra
            // consultoria", que só devolve sim ou não.
            "br.com.treinos.api.dominioemail.DominioDeEmailRepositorio");

    /**
     * Entidades sem {@code @TenantId}: {@code Consultoria} é a raiz do isolamento; {@code Usuario}
     * é do login, que acontece antes de saber a consultoria; {@code CatalogoExercicio} e
     * {@code CatalogoAlimento} são o catálogo público, igual para todos e só leitura. AtualizacaoModelo é o questionário global versionado, sem respostas.
     */
    private static final Set<String> ENTIDADES_GLOBAIS = Set.of("Consultoria", "Usuario",
            "CatalogoExercicio", "CatalogoAlimento", "AtualizacaoModelo");

    /**
     * Controllers das rotas públicas (login, refresh, cadastro, convite, logo, inscrição pelo link, aviso da InfinitePay, aviso da
     * Kiwify (V095: autenticado pelo token do caminho e pelo HMAC-SHA1 do corpo cru, conferidos no serviço antes de gravar), termos sem
     * login, lista pública de lojas do marketplace).
     */
    private static final Set<String> CONTROLLERS_PUBLICOS = Set.of("AuthController", "ConvitePublicoController",
            "MarcaPublicaController", "ConviteEquipePublicoController", "ConfiguracaoPublicaController",
            "InscricaoPublicaController", "AnamnesePublicaController", "ColetaPublicaController", "AvisoInfinitePayController", "AvisoKiwifyController", "AvisoAsaasController", "TermosPublicoController", "VitrinePublicaController", "MarketplaceController", "ProfissionaisPublicosController", "EnderecoPublicoController", "ConsultoriasPublicasController", "RetiradaPorLinkController",
            "WhatsAppWebhookController",
            // Página pública do contrato do responsável (V109): código no corpo, nunca no caminho; marca e título só com o link, texto e PDF só
            // com o CPF do responsável conferido; limite por IP e por código nos erros de CPF (LimiteTentativas); 503 com a chave desligada.
            "ContratoPublicoController",
            // CEP do passo Endereço do cadastro de treinador (15/12): sem login, CEP no corpo, limite por IP, 404 com o cadastro fechado.
            "CepDoCadastroController",
            // Números do site: sem login, só dois totais, limite por IP; 404 com a chave desligada.
            "NumerosPublicosController",
            // Reserva online (V350/V351): sem login; código do link no caminho, credencial no corpo, limite por IP e por e-mail.
            "ReservaPublicaController");

    @BeforeAll
    static void importar() {
        codigo = new ClassFileImporter()
                .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("br.com.treinos.api");
    }

    @Test
    void listasDeExcecaoSoCitamClassesQueExistem() {
        RegrasDeArquitetura.exigirQueAsExcecoesExistem(codigo, "SQL_NATIVO_PERMITIDO", SQL_NATIVO_PERMITIDO);
        Set<String> todas = codigo.stream().map(JavaClass::getSimpleName).collect(Collectors.toSet());
        org.assertj.core.api.Assertions.assertThat(todas).as("ENTIDADES_GLOBAIS").containsAll(ENTIDADES_GLOBAIS);
        org.assertj.core.api.Assertions.assertThat(todas).as("CONTROLLERS_PUBLICOS").containsAll(CONTROLLERS_PUBLICOS);
    }

    @Test
    void entidadeDeNegocioTemTenantId() {
        classes().that().areAnnotatedWith(Entity.class)
                .and(DescribedPredicate.describe("não estão em ENTIDADES_GLOBAIS",
                        (JavaClass c) -> !ENTIDADES_GLOBAIS.contains(c.getSimpleName())))
                .should(new ArchCondition<>("ter um campo @TenantId") {
                    @Override
                    public void check(JavaClass c, ConditionEvents eventos) {
                        boolean tem = c.getAllFields().stream().anyMatch(f -> f.isAnnotatedWith(TenantId.class));
                        if (!tem) {
                            eventos.add(SimpleConditionEvent.violated(c, c.getName() + " não tem @TenantId"));
                        }
                    }
                })
                .because("um treinador nunca vê dado de outra consultoria")
                .check(codigo);
    }

    @Test
    void rotaDeControllerNaoPublicoTemPreAuthorize() {
        classes().that().areAnnotatedWith(RestController.class)
                .and(DescribedPredicate.describe("não estão em CONTROLLERS_PUBLICOS",
                        (JavaClass c) -> !CONTROLLERS_PUBLICOS.contains(c.getSimpleName())))
                .should(new ArchCondition<>("ter @PreAuthorize em toda rota") {
                    @Override
                    public void check(JavaClass c, ConditionEvents eventos) {
                        c.getMethods().stream().filter(ArquiteturaTest::eRota)
                                .filter(m -> !m.isAnnotatedWith(PreAuthorize.class))
                                .forEach(m -> eventos.add(SimpleConditionEvent.violated(m,
                                        m.getFullName() + " não tem @PreAuthorize")));
                    }
                })
                .because("toda rota nova declara o papel")
                .check(codigo);
    }

    @Test
    void rotaDaEquipeDeclaraPermissao() {
        classes().that().areAnnotatedWith(RestController.class)
                .and(DescribedPredicate.describe("rotas da equipe (exceto /eu, /eu/mfa e /termos, que são da própria conta, e rotas públicas/aluno)",
                        (JavaClass c) -> !CONTROLLERS_PUBLICOS.contains(c.getSimpleName())
                                && !Set.of("EuController", "MfaController", "TermosController", "AlunoAppController", "TreinoAoVivoAlunoController", "AtualizacaoAlunoController", "FotoAlunoController",
                                // Foto de perfil do próprio aluno (hasRole ALUNO, sempre a da sessão); a da equipe declara PERM_ALUNO_LER.
                                "FotoPerfilAlunoController",
                                // Anamnese do próprio aluno e imagens das perguntas que ele responde (hasRole ALUNO, sempre a da sessão).
                                "AnamneseAlunoController",
                                // Coleta e fotos de avaliação do próprio aluno (hasRole ALUNO, sempre o da sessão); a da equipe declara PERM_ALUNO_SENSIVEL_LER.
                                "ColetaAlunoController",
                                // Itens de mobilidade que o próprio aluno marca (hasRole ALUNO, sempre o da sessão); a leitura do treinador declara PERM_REGISTRO_LER.
                                "AlunoMobilidadeRegistrosController",
                                // Sessões que o próprio aluno conclui (hasRole ALUNO, sempre o da sessão); a leitura do treinador declara PERM_REGISTRO_LER.
                                "AlunoSessoesConcluidasController",
                                // Notas do próprio aluno nos exercícios (hasRole ALUNO, sempre o da sessão); a leitura do treinador declara PERM_REGISTRO_LER.
                                "AlunoNotasDeExercicioController",
                                // Fotos e vídeos do treino concluído do próprio aluno (hasRole ALUNO, sempre o aluno da sessão); mover para o
                                // FotoAlunoController perderia o @ExigeRetorno da classe. A equipe lê pelo SessaoMidiaTreinadorController (PERM_REGISTRO_LER e PERM_ALUNO_SENSIVEL_LER).
                                "SessaoMidiaAlunoController",
                                // Água que o próprio aluno marca no dia (hasRole ALUNO, sempre o da sessão); a leitura da equipe declara PERM_REGISTRO_LER e PERM_ALUNO_SENSIVEL_LER.
                                "AlunoAguaController",
                                // Cardio do próprio aluno (hasRole ALUNO, sempre o da sessão); a equipe está no CardiosTreinadorController.
                                "AlunoCardioController",
                                // Alimentos da dieta que o próprio aluno marca e a preferência de marcar (hasRole ALUNO, sempre o da sessão); a leitura da equipe declara PERM_REGISTRO_LER e PERM_ALUNO_SENSIVEL_LER.
                                "AlunoMarcacaoDaDietaController",
                                // Aparelhos do próprio aluno (hasRole ALUNO, sempre o da sessão); a exportação LGPD os lê com REGISTRO_LER.
                                "AlunoAparelhosController",
                                // Academia do próprio aluno (hasRole ALUNO, sempre o da sessão); a exportação LGPD a lê com REGISTRO_LER.
                                "AlunoAcademiaController",
                                // "Excluir minha conta" (hasRole ALUNO, sempre a conta da sessão, com a senha dela).
                                "ExclusaoDeContaController",
                                // Plano comercial e cobranças do próprio aluno (hasRole ALUNO, sempre o da sessão, só leitura).
                                "AlunoFinanceiroController",
                                // Demonstração dos exercícios do plano do próprio aluno (hasRole ALUNO, sempre o da sessão); a da equipe declara PERM_BIBLIOTECA_LER.
                                "AlunoExercicioController",
                                // Placas do próprio aluno (hasRole ALUNO, sempre o da sessão); a equipe lê com PERM_REGISTRO_LER e ajusta com PERM_ALUNO_ALTERAR.
                                "AlunoPlacasController",
                                // Exames de sangue do próprio aluno (hasRole ALUNO, sempre o da sessão); a equipe declara PERM_EXAME_LER/PERM_EXAME_ALTERAR.
                                "AlunoExamesController",
                                // "Meus dados" (cadastro, telefone, endereço, sexo e CPF vazio) e ciclo da própria aluna (hasRole ALUNO, sempre a da sessão).
                                // A leitura do treinador declara PERM_ALUNO_LER e PERM_ALUNO_SENSIVEL_LER.
                                "MeusDadosDoAlunoController", "CicloAlunoController", "FeedbackEmPostAlunoController",
                                // Próximos compromissos da agenda presencial do próprio aluno e o "Vou"/"Não posso" dele (hasRole ALUNO, sempre o da sessão).
                                "AlunoCompromissosController",
                                // Avisos de compromisso do próprio aluno (hasRole ALUNO, sempre o da sessão): os não vistos e marcar como visto.
                                "AlunoAvisosDeCompromissoController",
                                // Token de push do aparelho do próprio aluno (hasRole ALUNO, sempre o da sessão; registrar dá 503 com a chave desligada, apagar não).
                                "AlunoPushTokenController",
                                // Avaliações físicas do próprio aluno, só leitura (hasRole ALUNO, sempre o da sessão); a equipe declara PERM_ALUNO_SENSIVEL_LER.
                                "AvaliacaoFisicaAlunoController", "AlunoComunidadeController",
                                // Link de indicação do próprio aluno, só o link (hasRole ALUNO, sempre o da sessão).
                                "IndicacaoDoAlunoController",
                                // Vitrine vista pelo próprio aluno, só os itens ativos (hasRole ALUNO); a equipe declara PERM_VITRINE_LER/ALTERAR.
                                "VitrineAlunoController",
                                // O próprio aluno retirando avaliação e fotos (hasRole ALUNO).
                                "RetiradaDaPaginaController",
                                // Opt-in do próprio aluno aos avisos pelo WhatsApp (hasRole ALUNO, sempre o da sessão); a conexão e os modelos declaram PERM_WHATSAPP_ALTERAR.
                                "AlunoAvisosPeloWhatsAppController",
                                // Contratos do próprio aluno: ler e assinar (hasRole ALUNO, sempre o da sessão); a equipe declara PERM_CONTRATO_LER/ALTERAR.
                                "ContratoAlunoController",
                                // Pesquisa de satisfação do próprio aluno: convite pendente, "Agora não" e resposta (hasRole ALUNO, sempre o da sessão); a equipe declara PERM_SATISFACAO_LER/ALTERAR.
                                "SatisfacaoAlunoController",
                                // Mensagens das Automações do próprio aluno (hasRole ALUNO, sempre o da sessão); a equipe está no AutomacoesController.
                                "AlunoAutomacoesController",
                                // Novidades do painel: estado da própria conta da equipe (hasRole TREINADOR, sempre o usuário da sessão);
                                // sem permissão granular, o app filtra as novidades por permissão.
                                "NovidadesController",
                                // Primeiros passos do Início: estado da própria conta da equipe (hasRole TREINADOR, sempre o usuário da sessão); a
                                // resposta só diz "feito ou não" e omite o que o perfil não pode saber (Financeiro, Contratos, alunos fora da trava).
                                "PrimeirosPassosController",
                                // Assistente de IA: conversa, créditos e Desfazer pedem PERM_AGENTE_USAR (conversa de outra pessoa = 404); identidade e avatar
                                // só o papel TREINADOR (leitura); cada ferramenta confere a permissão da rota equivalente. Configuração e preferências declaram PERM_.
                                "AgenteController",
                                // Sino do treinador e do aluno (V190): a caixa de entrada da própria conta (hasAnyRole TREINADOR/ALUNO, sempre o
                                // usuário da sessão; item de outro usuário é 404); sem permissão granular.
                                "NotificacoesController",
                                // Patente, emblemas, extrato e ranking do próprio aluno (hasRole ALUNO, sempre o da sessão); a equipe lê no GamificacaoController.
                                "AlunoGamificacaoController",
                                // Tarefas do próprio membro (hasRole TREINADOR, sempre o usuário da sessão; a de outro é 404): todo membro tem as suas;
                                // ligar a um aluno ou interessado confere ALUNO_LER ou INSCRICAO_LER e o escopo no serviço.
                                "TarefaController").contains(c.getSimpleName())))
                .should(new ArchCondition<>("usar hasAuthority(PERM_...) em toda rota") {
                    @Override public void check(JavaClass c, ConditionEvents eventos) {
                        c.getMethods().stream().filter(ArquiteturaTest::eRota).forEach(m -> {
                            // Só este método: quem perdeu a Agenda ainda desliga a própria conta do Google (sempre a da sessão).
                            if (c.getSimpleName().equals("GoogleAgendaController") && m.getName().equals("desconectar")
                                    && m.isAnnotatedWith(PreAuthorize.class)
                                    && m.getAnnotationOfType(PreAuthorize.class).value().equals("hasRole('TREINADOR')"))
                                return;
                            // Só este método: apagar o próprio perfil profissional (sempre o da sessão) não depende de permissão.
                            if (c.getSimpleName().equals("PerfilProfissionalController") && m.getName().equals("excluir")
                                    && m.isAnnotatedWith(PreAuthorize.class)
                                    && m.getAnnotationOfType(PreAuthorize.class).value().equals("hasRole('TREINADOR') and !hasAuthority('SUPORTE')"))
                                return;
                            if (!m.isAnnotatedWith(PreAuthorize.class)
                                    || !m.getAnnotationOfType(PreAuthorize.class).value().contains("hasAuthority('PERM_"))
                                eventos.add(SimpleConditionEvent.violated(m, m.getFullName()+" não declara permissão"));
                        });
                    }
                }).check(codigo);
    }

    @Test
    void controllerDoWhatsAppExigeWhatsAppHabilitado() {
        classes().that().areAnnotatedWith(RestController.class)
                .and().resideInAPackage("br.com.treinos.api.whatsapp..")
                // O webhook também serve as conversas: confere as duas chaves no serviço (WhatsAppWebhookService.exigirLigado).
                .and().doNotHaveFullyQualifiedName("br.com.treinos.api.whatsapp.WhatsAppWebhookController")
                .should().beAnnotatedWith(br.com.treinos.api.whatsapp.ExigeWhatsApp.class)
                .because("com TREINOS_WHATSAPP_HABILITADO=false toda rota do WhatsApp (webhook inclusive, que nunca aceita assinatura com "
                        + "app secret vazio) responde 503 (WhatsAppConfiguracao); controller novo sem a anotação ficaria aberto com o módulo desligado")
                .check(codigo);
    }

    @Test
    void controllerDePagamentosExigePagamentosHabilitados() {
        classes().that().areAnnotatedWith(RestController.class)
                .and().resideInAPackage("br.com.treinos.api.pagamentos..")
                .should().beAnnotatedWith(ExigePagamentos.class)
                .because("com TREINOS_PAGAMENTOS_HABILITADO=false toda rota do financeiro responde 503 (PagamentosInterceptor); "
                        + "controller novo sem a anotação ficaria aberto com o módulo desligado")
                .check(codigo);
    }

    @Test
    void controllerDeContratosExigeContratosHabilitado() {
        classes().that().areAnnotatedWith(RestController.class)
                .and().resideInAPackage("br.com.treinos.api.contratos..")
                .should().beAnnotatedWith(br.com.treinos.api.contratos.ExigeContratos.class)
                .because("com TREINOS_CONTRATOS_HABILITADO=false toda rota de contrato responde 503 (ContratosConfiguracao); "
                        + "controller novo sem a anotação ficaria aberto com o módulo desligado")
                .check(codigo);
    }

    @Test
    void controllerDoAgenteExigeAgenteHabilitado() {
        classes().that().areAnnotatedWith(RestController.class)
                .and().resideInAPackage("br.com.treinos.api.agente..")
                .should().beAnnotatedWith(br.com.treinos.api.agente.ExigeAgente.class)
                .because("sem TREINOS_AGENTE_HABILITADO e a chave do provedor toda rota do assistente responde 503 "
                        + "(AgenteConfiguracao); controller novo sem a anotação ficaria aberto com o assistente desligado")
                .check(codigo);
    }

    @Test
    void rotaDoAgenteQueGastaCreditoOuMostraConversaExigeAgenteUsar() {
        classes().that().haveSimpleName("AgenteController")
                .should(new ArchCondition<>("exigir PERM_AGENTE_USAR em toda rota, menos identidade e avatar (só leitura, sem crédito)") {
                    @Override public void check(JavaClass c, ConditionEvents eventos) {
                        c.getMethods().stream().filter(ArquiteturaTest::eRota)
                                .filter(m -> !Set.of("identidade", "avatar").contains(m.getName()))
                                .forEach(m -> {
                                    if (!m.isAnnotatedWith(PreAuthorize.class)
                                            || !m.getAnnotationOfType(PreAuthorize.class).value().contains("PERM_AGENTE_USAR"))
                                        eventos.add(SimpleConditionEvent.violated(m, m.getFullName() + " não exige AGENTE_USAR"));
                                });
                    }
                }).check(codigo);
    }

    @Test
    void controllerDasRegrasDeAtencaoExigeRegrasAtencaoHabilitadas() {
        classes().that().areAnnotatedWith(RestController.class)
                .and().resideInAPackage("br.com.treinos.api.atencao..")
                .should().beAnnotatedWith(br.com.treinos.api.atencao.ExigeRegrasAtencao.class)
                .because("com TREINOS_REGRAS_ATENCAO_HABILITADO=false toda rota das regras de atenção responde 503 "
                        + "(RegrasAtencaoConfiguracao); controller novo sem a anotação ficaria aberto com o módulo desligado")
                .check(codigo);
    }

    @Test
    void controllerDaVitrineExigeVitrineLojaOuMarketplaceHabilitado() {
        classes().that().areAnnotatedWith(RestController.class)
                .and().resideInAPackage("br.com.treinos.api.vitrine..")
                // Retirar consentimento vale com as chaves desligadas; o controller confere as chaves no que liga.
                .and().doNotHaveFullyQualifiedName("br.com.treinos.api.vitrine.RetiradaDaPaginaController")
                .and().doNotHaveFullyQualifiedName("br.com.treinos.api.vitrine.RetiradaPorLinkController")
                .should().beAnnotatedWith(br.com.treinos.api.vitrine.ExigeVitrine.class)
                .orShould().beAnnotatedWith(br.com.treinos.api.vitrine.ExigeLoja.class)
                .orShould().beAnnotatedWith(br.com.treinos.api.vitrine.ExigeMarketplace.class)
                .because("com TREINOS_VITRINE_HABILITADA=false (ou TREINOS_LOJA_HABILITADA=false na página pública, ou "
                        + "TREINOS_MARKETPLACE_HABILITADO=false na lista de lojas) toda rota responde 503 "
                        + "(VitrineConfiguracao); controller novo sem a anotação ficaria aberto com o recurso desligado")
                .check(codigo);
    }

    @Test
    void nadaForaDoModuloDePagamentosLeCobrancaOuContratacaoDoAluno() {
        // Cobrança em atraso nunca bloqueia treino, dieta, mobilidade nem registro: quem decide acesso não pode nem ler a dívida.
        // Fora de pagamentos/ só se fala com PagamentosDoAluno (encerrar quem saiu) e a exportação financeira.
        for (String prefixo : new String[] {"CobrancaAluno", "ContratacaoAluno"}) {
            noClasses().that().resideOutsideOfPackage("br.com.treinos.api.pagamentos..")
                    .should().dependOnClassesThat().haveSimpleNameStartingWith(prefixo)
                    .because("o financeiro do aluno é só informação: nenhum acesso é negado por cobrança aberta ou vencida")
                    .check(codigo);
        }
    }

    @Test
    void controllerDasConversasExigeConversasHabilitadas() {
        classes().that().areAnnotatedWith(RestController.class)
                .and().resideInAPackage("br.com.treinos.api.conversas..")
                .should().beAnnotatedWith(br.com.treinos.api.conversas.ExigeConversas.class)
                .because("com TREINOS_WHATSAPP_CONVERSAS_HABILITADO=false toda rota das conversas responde 503")
                .check(codigo);
    }

    /** Conversa é dado sensível e o assistente não a lê: nem as classes nem as tabelas. */
    @Test
    void iaNaoLeConversas() throws IOException {
        noClasses().that().resideInAnyPackage("..api.agente..", "..api.importacao.assistida..", "..api.exames..")
                .should().dependOnClassesThat().resideInAPackage("br.com.treinos.api.conversas..")
                .check(codigo);
        try (var fontes = Files.walk(Path.of("src/main/java/br/com/treinos/api"))) {
            assertThat(fontes.filter(p -> p.toString().endsWith(".java") && p.toString().replace('\\', '/')
                            .matches(".*/api/(agente|exames|importacao/assistida)/.*"))
                    .filter(p -> {
                        try {
                            String texto = Files.readString(p);
                            return texto.contains("whatsapp_conversa") || texto.contains("whatsapp_mensagem");
                        } catch (IOException e) {
                            throw new UncheckedIOException(e);
                        }
                    })).isEmpty();
        }
    }

    @Test
    void sqlNativoSoNasClassesPermitidas() {
        RegrasDeArquitetura.sqlNativoSoEm(SQL_NATIVO_PERMITIDO).check(codigo);
    }

    @Test
    void controllerSoFalaComService() {
        RegrasDeArquitetura.CONTROLLER_SO_FALA_COM_SERVICE.check(codigo);
    }

    @Test
    void controllerNaoAbreTransacao() {
        RegrasDeArquitetura.CONTROLLER_NAO_ABRE_TRANSACAO.check(codigo);
    }

    @Test
    void serviceERepositorioNaoDependemDeController() {
        RegrasDeArquitetura.NADA_DEPENDE_DE_CONTROLLER.check(codigo);
    }

    @Test
    void modoSistemaSoParaOsSeedsDeDemonstracao() {
        noClasses().that().haveNameNotMatching("br\\.com\\.treinos\\.api\\.(demo\\.SeedDemo|execucao\\.SeedHistoricoDemo)(\\$.*)?")
                .should().callMethod(br.com.treinos.api.equipe.AcessoAtual.class, "comoSistema", java.util.function.Supplier.class)
                .because("comoSistema concede ALUNO_SENSIVEL_LER/ALTERAR sem usuário; só os seeds (sem HTTP) podem usar")
                .check(codigo);
    }

    @Test
    void gravacaoDeExecucaoNaoEPublica() {
        classes().that().haveSimpleName("ExecucaoUpsert").should().notBePublic()
                .because("grava execucao_serie com consultoria e aluno explícitos; só o pacote execucao (e o seed que mora nele) usa")
                .check(codigo);
    }

    @Test
    void gravacaoDeSessaoConcluidaNaoEPublica() {
        classes().that().haveSimpleName("SessaoConcluidaUpsert").should().notBePublic()
                .because("grava sessao_concluida com consultoria e aluno explícitos; só o pacote sessoesconcluidas usa")
                .check(codigo);
    }

    @Test
    void gravacaoDeNotaDeExercicioNaoEPublica() {
        classes().that().haveSimpleName("NotaDeExercicioUpsert").should().notBePublic()
                .because("grava nota_de_exercicio com consultoria e aluno explícitos; só o pacote notas usa")
                .check(codigo);
    }

    @Test
    void gravacaoDaAguaNaoEPublica() {
        classes().that().haveSimpleName("AguaDoDiaUpsert").should().notBePublic()
                .because("grava e apaga agua_do_dia com consultoria e aluno explícitos; só o pacote agua usa")
                .check(codigo);
    }

    @Test
    void gravacaoDaMarcacaoDaDietaNaoEPublica() {
        classes().that().haveSimpleName("MarcacaoDaDietaUpsert").should().notBePublic()
                .because("grava e apaga marcacao_da_dieta e preferencia_de_marcacao com consultoria e aluno explícitos; só o pacote marcacaodieta usa")
                .check(codigo);
    }

    @Test
    void gravacaoDoSinalAoVivoNaoEPublica() {
        classes().that().haveSimpleName("TreinoAoVivoUpsert").should().notBePublic()
                .because("grava treino_ao_vivo com consultoria e aluno explícitos; só o pacote treinoaovivo usa")
                .check(codigo);
    }

    @Test
    void gravacaoDeMobilidadeNaoEPublica() {
        classes().that().haveSimpleName("MobilidadeRegistroUpsert").should().notBePublic()
                .because("grava mobilidade_registro com consultoria e aluno explícitos; só o pacote mobilidade usa")
                .check(codigo);
    }

    /**
     * O que as ferramentas do assistente chamam em service e repositório: só leitura (e a conferência de quem pede). Negado por padrão:
     * chamada nova entra aqui, à vista de quem revisa.
     */
    private static final Set<String> LEITURAS_DAS_FERRAMENTAS = Set.of(
            "AgendaService.listar", "AlimentoRepository.buscarAtivos", "AlimentoRepository.findById", "AlunoRepository.findById",
            "AlunoService.detalhe", "AlunoService.listar", "AlunosDoEscopo.alcancaveis", "AlunosDoEscopo.exigir", "AlunosDoEscopo.responsavelDoFiltro",
            "AlunosDoEscopo.responsavelTravado", "AnamneseService.detalhe", "AnamneseService.doAluno", "CardioService.paraTreinador",
            "ArquivoDeExameService.paraOAssistente", "AtualizacaoService.contar", "AtualizacaoService.listar",
            "AutomacoesService.paraRevisar", "AutomacoesService.regras", "CobrancaService.doAluno", "CobrancaService.listar",
            "ComparacaoDeFotosService.baixar", "ComparacaoDeFotosService.linhaDoTempo",
            "ComunidadeDesafioParticipanteRepository.findByDesafioIdIn", "DesafiosService.listar", "ExameService.listar",
            "ExercicioRepository.buscarAtivos", "ExercicioRepository.findById", "GamificacaoService.doAluno", "MarcaService.exigirAdministrador", "PastaService.listar",
            "PlanoDietaService.listar", "PlanoTreinoService.listar", "RascunhosDoAgente.lerDieta", "RascunhosDoAgente.lerTreino",
            "RetornosService.pendentes", "SatisfacaoPainelService.painel", "SessaoConcluidaService.doAluno",
            "CuidadoService.listarParaOAssistente", "AtualizacaoService.enviadasParaOAssistente",
            "TreinosConcluidosService.frequencia",
            // plano novo: a metodologia padrão da consultoria e a normalização pura de texto (sem banco)
            "ReceitaService.metodologiaPadrao", "MemoriaDoAgente.normalizar");

    @Test
    void ferramentaDoAssistenteNaoGrava() {
        classes().that().resideInAPackage("br.com.treinos.api.agente.ferramentas..")
                .should(naoChamar("chamar service ou repositório fora das leituras conhecidas", (dono, metodo) ->
                        eBean(dono) && !dono.getPackageName().startsWith("br.com.treinos.api.agente.ferramentas")
                                && !LEITURAS_DAS_FERRAMENTAS.contains(dono.getSimpleName() + "." + metodo)))
                .check(codigo);
        noClasses().that().resideInAPackage("br.com.treinos.api.agente.ferramentas..")
                .should().dependOnClassesThat().resideInAnyPackage("org.springframework.jdbc..", "jakarta.persistence..")
                .because("ferramenta do assistente lê pelo service, nunca direto no banco")
                .check(codigo);
    }

    /** O modelo só monta prévia: no pacote do assistente, só a confirmação e o Desfazer da pessoa gravam rascunho. */
    @Test
    void soOComponenteDeRascunhoDoAssistenteSalvaRascunho() {
        classes().that().resideInAPackage("br.com.treinos.api.agente..").and().doNotHaveSimpleName("RascunhosDoAgente")
                .should(naoChamar("salvar rascunho de plano", (dono, metodo) -> metodo.equals("salvarRascunho")))
                .check(codigo);
        classes().that().resideInAPackage("br.com.treinos.api.agente..").and().doNotHaveSimpleName("RascunhosDoAgente")
                .should(naoChamar("arquivar plano", (dono, metodo) -> "PlanoServiceBase.excluir".equals(dono.getSimpleName() + "." + metodo)))
                .check(codigo);
    }

    /** Vale para chamadas: o Financeiro é lido (nunca alterado) pela ferramenta {@code ver_financeiro}. */
    @Test
    void assistenteNaoPublicaNaoExcluiNemMexeEmCobrancaAcessoOuEquipe() {
        classes().that().resideInAPackage("br.com.treinos.api.agente..")
                .should(naoChamar("publicar, excluir ou mexer em cobrança, acesso ou equipe", (dono, metodo) -> {
                    if (dono.getPackageName().startsWith("br.com.treinos.api.agente")) return false;
                    // o Desfazer do plano novo (clique da pessoa) arquiva o rascunho que a própria proposta criou
                    if ("PlanoServiceBase.excluir".equals(dono.getSimpleName() + "." + metodo)) return false;
                    if (metodo.matches("(publicar|excluir|apagar|delete|remover|arquivar|desativar|reativar|inativar|convidar).*")) return true;
                    if (dono.getPackageName().startsWith("br.com.treinos.api.equipe")) {
                        // ler quem pede e o que ele pode
                        return !Set.of("AcessoAtual", "PermissoesDoUsuario").contains(dono.getSimpleName());
                    }
                    if (!eBean(dono)) return false;
                    // só a pergunta "o prazo terminou?" (V248), para não levar dado de saúde de quem saiu ao provedor
                    if ("PoliticaDeAcesso.encerrado".equals(dono.getSimpleName() + "." + metodo)) return false;
                    if (dono.getSimpleName().matches(".*(Acesso|Convite|Senha|Auth|Mfa|Otp).*")) return true;
                    return dono.getPackageName().startsWith("br.com.treinos.api.pagamentos")
                            && !Set.of("CobrancaService.doAluno", "CobrancaService.listar").contains(dono.getSimpleName() + "." + metodo);
                }))
                .check(codigo);
    }

    private static boolean eBean(JavaClass c) {
        return c.isAnnotatedWith(Component.class) || c.isMetaAnnotatedWith(Component.class)
                || c.isAssignableTo(org.springframework.data.repository.Repository.class) || c.isAssignableTo(PlanoServiceBase.class);
    }

    /** Chamada ou referência ({@code Classe::metodo}) a método da API que {@code proibido} recusa. */
    private static ArchCondition<JavaClass> naoChamar(String descricao, BiPredicate<JavaClass, String> proibido) {
        return new ArchCondition<>("não " + descricao) {
            @Override
            public void check(JavaClass c, ConditionEvents eventos) {
                Stream.<JavaAccess<?>>concat(c.getMethodCallsFromSelf().stream(), c.getMethodReferencesFromSelf().stream())
                        .filter(a -> a.getTargetOwner().getPackageName().startsWith("br.com.treinos.api")
                                && proibido.test(a.getTargetOwner(), a.getTarget().getName()))
                        .forEach(a -> eventos.add(SimpleConditionEvent.violated(c, a.getDescription())));
            }
        };
    }

    /** O aviso de privacidade promete: o assistente não consulta os eventos pessoais nem a agenda do Google. */
    @Test
    void iaNaoLeEventoPessoalNemGoogle() throws IOException {
        noClasses().that().resideInAnyPackage("..api.agente..", "..api.importacao.assistida..", "..api.exames..")
                .should().dependOnClassesThat(DescribedPredicate.describe("podem dar evento pessoal ou dado do Google",
                        (JavaClass c) -> (c.getPackageName().equals("br.com.treinos.api.agenda")
                                && !c.getName().matches(".*\\.(AgendaService|AgendaDtos|SituacaoCompromisso|TipoDeCompromisso)(\\$.*)?"))
                                || (c.getPackageName().startsWith("br.com.treinos.api.googleagenda")
                                && !c.getSimpleName().equals("GoogleAgendaProperties"))))
                .check(codigo);
        // A porta que o assistente usa na agenda também não pode passar a ler evento pessoal.
        noClasses().that().haveFullyQualifiedName("br.com.treinos.api.agenda.AgendaService")
                .should().dependOnClassesThat().haveSimpleNameStartingWith("EventoAgenda")
                .orShould().dependOnClassesThat().haveSimpleNameStartingWith("ExcecaoDeEvento")
                .orShould().dependOnClassesThat().haveSimpleNameStartingWith("AgendaPessoal")
                .check(codigo);
        // SQL nativo o ArchUnit não vê: as tabelas não aparecem no código da IA.
        try (var fontes = Files.walk(Path.of("src/main/java/br/com/treinos/api"))) {
            assertThat(fontes.filter(p -> p.toString().endsWith(".java") && p.toString().replace('\\', '/')
                            .matches(".*/api/(agente|exames|importacao/assistida)/.*"))
                    .filter(p -> {
                        try {
                            String texto = Files.readString(p);
                            return texto.contains("evento_agenda") || texto.contains("google_agenda");
                        } catch (IOException e) {
                            throw new UncheckedIOException(e);
                        }
                    })).isEmpty();
        }
    }

    @Test
    void jacksonTresNoCodigo() {
        RegrasDeArquitetura.JACKSON_TRES.check(codigo);
    }

    @Test
    void injecaoPorConstrutorELogPorSlf4j() {
        RegrasDeArquitetura.SEM_INJECAO_POR_CAMPO.check(codigo);
        RegrasDeArquitetura.SEM_JAVA_UTIL_LOGGING.check(codigo);
        RegrasDeArquitetura.SEM_SAIDA_PADRAO.check(codigo);
    }

    private static boolean eRota(JavaMethod m) {
        return m.isAnnotatedWith(GetMapping.class) || m.isAnnotatedWith(PostMapping.class)
                || m.isAnnotatedWith(PutMapping.class) || m.isAnnotatedWith(PatchMapping.class)
                || m.isAnnotatedWith(DeleteMapping.class) || m.isAnnotatedWith(RequestMapping.class);
    }
}
