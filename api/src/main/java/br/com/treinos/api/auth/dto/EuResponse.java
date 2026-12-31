package br.com.treinos.api.auth.dto;

import br.com.treinos.api.consultoria.MarcaPublica;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record EuResponse(UsuarioResumo usuario, MarcaPublica marca, AlunoResumo aluno, PerfilResumo perfil, java.util.Set<String> permissoes,
                         boolean termosPendentes, String termosVersao, java.util.List<String> funcionalidadesDoPlano,
                         boolean pagamentosHabilitados, boolean recebimentoOnlineHabilitado,
                         /* Kiwify automática ligada (financeiro e {@code TREINOS_PAGAMENTOS_KIWIFY_HABILITADO}); desligada, o app esconde tudo dela. */
                         boolean kiwifyHabilitada,
                         /* Overtraining Pay via Asaas ligado (financeiro e {@code TREINOS_PAGAMENTOS_ASAAS_HABILITADO}); desligado, o app esconde tudo dele. */
                         boolean overtrainingPayHabilitado,
                         boolean pagarNoIos, boolean pagarNoAndroid,
                         /* Módulo do ciclo menstrual ligado ({@code TREINOS_CICLO_HABILITADO}); desligado, o app esconde tudo dele. */
                         boolean cicloHabilitado,
                         /* Concluir treino ligado ({@code TREINOS_RETORNO_HABILITADO}); desligado, o app esconde tudo dele. */
                         boolean retornoHabilitado,
                         /* Push do Expo ligado ({@code TREINOS_PUSH_HABILITADO}); desligado, o app não pede permissão nem registra token. */
                         boolean pushHabilitado,
                         /* Escolha de kg ou lb ({@code TREINOS_UNIDADE_CARGA_HABILITADA}); desligado, o app esconde a escolha e usa kg. */
                         boolean unidadeDeCargaHabilitada,
                         /* Migração assistida (diagnóstico do arquivo) ligada ({@code TREINOS_MIGRACAO_ASSISTIDA_HABILITADA}); desligada, o app esconde tudo dela. */
                         boolean migracaoAssistidaHabilitada,
                         /* Vitrine da consultoria ligada ({@code TREINOS_VITRINE_HABILITADA}); desligada, o app esconde tudo dela. */
                         boolean vitrineHabilitada,
                         /* Página pública da loja efetiva (vitrine e {@code TREINOS_LOJA_HABILITADA} ligadas); desligada, o app esconde o que é dela. */
                         boolean lojaHabilitada,
                         /* Marketplace efetivo (vitrine, loja e {@code TREINOS_MARKETPLACE_HABILITADO} ligadas); desligado, o app esconde o que é dele. */
                         boolean marketplaceHabilitado,
                         /* Avisos pelo WhatsApp oficial da Meta ligados ({@code TREINOS_WHATSAPP_HABILITADO}); desligado, o app esconde tudo deles. */
                         boolean whatsappHabilitado,
                         /* Conversas pelo WhatsApp ligadas ({@code TREINOS_WHATSAPP_CONVERSAS_HABILITADO}); desligadas, o app esconde tudo delas. */
                         boolean whatsappConversasHabilitado,
                         /* Domínio de e-mail próprio ligado ({@code TREINOS_EMAIL_DOMINIO_PROPRIO_HABILITADO}); desligado, o app esconde tudo dele. */
                         boolean emailDominioProprioHabilitado,
                         /* Contrato digital ligado ({@code TREINOS_CONTRATOS_HABILITADO}); desligado, o app esconde tudo dele. */
                         boolean contratosHabilitados,
                         /* Regras de atenção do treinador ligadas ({@code TREINOS_REGRAS_ATENCAO_HABILITADO}); desligadas, o app esconde tudo delas. */
                         boolean regrasAtencaoHabilitada,
                         /* Cardio intervalado novo liberado ({@code TREINOS_CARDIO_INTERVALADO_HABILITADO}); desligado, o editor só oferece o contínuo. */
                         boolean cardioIntervaladoHabilitado,
                         /* Importação assistida aceita JPG/PNG e manda o PDF sem texto inteiro ao Claude ({@code TREINOS_IA_ENVIAR_ARQUIVO_AO_PROVEDOR}, com o envio de dados e o Claude configurados); desligado, o app só oferece PDF, DOCX, XLSX, CSV e texto. */
                         boolean importacaoPorImagemHabilitada,
                         /* Só para o aluno: WhatsApp da consultoria só com dígitos (DDD + número, sem o 55), para o app montar wa.me/55<dígitos>; de outro país vem como gravado ("+351 912345678", sem o 55); some se não há. */
                         String whatsappDaConsultoria,
                         /* Só para o aluno: e-mail de contato da consultoria (o "responder para" de Configurações › Contato); some se não há. */
                         String emailDaConsultoria,
                         /* Só para o aluno: as redes sociais da consultoria que estão preenchidas (links https por chave); some se nenhuma. */
                         java.util.Map<String, String> redesSociaisDaConsultoria,
                         /* Só para o aluno, sempre presente: o que entra nos totais de volume e séries do treino ({@code TODAS} ou {@code SO_TRABALHO}); o app guarda com o perfil e usa offline. */
                         String totaisContam,
                         /* Só para o aluno, sempre presente: pode trocar o exercício do dia por qualquer um da biblioteca da consultoria (V131); o app guarda com o perfil. */
                         Boolean alunoTrocaLivre,
                         /* Só para o aluno, sempre presente: a consultoria ligou "Alunos anotam aquecimento e feeder" (V238); o app guarda com o perfil e usa offline. */
                         Boolean alunosAnotamAquecimento,
                         /* Só para o treinador: o modo do editor de treino que ele escolheu ({@code SIMPLES} ou {@code AVANCADO}, V137); some quando nunca escolheu (segue o padrão de {@code GET /consultoria}). */
                         String modoDoEditor,
                         /* Há senha definida; o aluno que entra só com o código do e-mail ainda não tem (a Conta oferece "Criar senha" em vez de "Trocar senha"). */
                         boolean temSenha,
                         /* Só na sessão de suporte da Central (acesso do Administrador, toda ação auditada com o operador): quem é o operador e até quando a sessão vale; some fora dela. */
                         SuporteResumo suporte,
                         /* Só quando a consultoria está bloqueada e quem pede entra apenas para assinar ({@code motivo = TESTE_ENCERRADO} ou {@code ATRASO_PAGAMENTO}, o Administrador); some fora disso. O app mostra a tela de bloqueio e só usa {@code /eu} e {@code /minha-conta/**}. */
                         BloqueioResumo bloqueio,
                         /* Teste grátis em curso (situação {@code TRIAL} em {@code direitos_locais}): o app mostra "Disponível depois de assinar um plano." na logo, na importação assistida e na IA, que a API recusa com 403 {@code RECURSO_FORA_DO_TESTE}. */
                         boolean emTeste,
                         /* Só para o treinador com {@code CONTA_LER} quando a consultoria entrou em teste antes dos dados de cobrança obrigatórios (V159): o app abre o modal bloqueante até o envio em {@code PUT /minha-conta/dados-cobranca}. */
                         boolean dadosCobrancaPendentes,
                         PrazoTesteResumo prazoTeste,
                         /* O assistente de IA está ligado e com chave (TREINOS_AGENTE_HABILITADO): só a equipe vê; o app esconde o assistente quando falso. */
                         boolean agenteHabilitado,
                         /* Sincronização com o Google Agenda ligada ({@code TREINOS_GOOGLE_AGENDA_HABILITADO}): só a equipe vê; desligada, o app esconde tudo dela. */
                         boolean googleAgendaHabilitado) {

    public record PrazoTesteResumo(java.time.Instant terminaEm, java.time.Instant servidorEm) { }

    public record SuporteResumo(String operadorNome, java.time.Instant expiraEm) { }

    /**
     * {@code testeJaUsado}: a Central respondeu, no registro do teste do cadastro, que o e-mail já tinha usado o teste grátis (o teste
     * nasceu encerrado); o app mostra "Você já usou seu teste grátis" em vez do fim do teste.
     */
    public record BloqueioResumo(String motivo, boolean testeJaUsado) { }

    /** {@code soAlunosProprios}: trava "só os próprios alunos" (V126); o app esconde o "Todos" com ela (a API já recorta). */
    public record PerfilResumo(UUID id,String nome,boolean acessoTotal,boolean soAlunosProprios) { }

    /**
     * {@code acessoDesativadoMotivo}: {@code ATRASO} = acesso pausado por atraso (o app mostra só a tela de regularização;
     * as outras rotas dão 403 {@code ACESSO_PAUSADO_POR_ATRASO}); nulo = acesso normal. O MANUAL não chega aqui (sem login).
     * {@code contratoPendenteVencido}: há contrato pendente do aluno com o prazo vencido (as outras rotas dão 403
     * {@code CONTRATO_PENDENTE}; o app mostra a tela de assinatura); sempre {@code false} com {@code TREINOS_CONTRATOS_HABILITADO} desligado.
     * {@code acessoAte}/{@code acessoOrigem} ({@code TESTE}|{@code LIBERACAO}): o prazo de acesso que vale ({@code PoliticaDeAcesso});
     * último dia inclusivo no dia de Brasília; depois dele as outras rotas dão 403 {@code ACESSO_ENCERRADO}. Nulos = sem prazo.
     */
    public record AlunoResumo(UUID id, String nome, String sexo, String acessoDesativadoMotivo, boolean contratoPendenteVencido,
                              java.time.LocalDate acessoAte, String acessoOrigem) {
    }
}
