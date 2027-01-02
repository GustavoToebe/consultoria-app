package br.com.treinos.api.alunos;

import br.com.treinos.api.alunos.dto.AlunoDtos.Endereco;
import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.OptimisticLock;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/**
 * Aluno de uma consultoria. "Ativo" é decisão do treinador e base da futura cobrança; não depende de login.
 * {@code observacoes} e {@code objetivo} podem ter dado de saúde, e {@code cpf} e o endereço são dado pessoal: nunca em log.
 * O telefone fica em {@code Usuario} (o aluno só o tem depois de criar o acesso).
 */
@Entity
@DynamicUpdate // só as colunas mudadas: ver as do ciclo menstrual
@Table(name = "aluno")
public class Aluno {

    public static final String NOME_ANONIMIZADO = "Aluno anonimizado";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(nullable = false)
    private String nome;

    private String email;

    private String objetivo;

    private String observacoes;

    /** CPF formatado ({@code 123.456.789-09}), único por consultoria quando preenchido. Dado pessoal: nunca em log. */
    private String cpf;
    /** Telefone de quem ainda não tem acesso (V048); com acesso, o telefone mora no {@code Usuario} e aqui fica nulo. */
    @Column(name = "telefone_sem_acesso")
    private String telefoneSemAcesso;

    /** Endereço em sete colunas, todas opcionais e independentes. Dado pessoal: nunca em log. */
    private String cep;
    private String logradouro;
    private String numero;
    private String complemento;
    private String bairro;
    private String cidade;
    private String uf;

    @Column(name = "dias_atualizacao")
    private Integer diasAtualizacao;

    @Column(name="responsavel_id") private UUID responsavelId;

    /** Questionário de atualização do aluno; nulo = o padrão da consultoria. */
    @Column(name = "questionario_id") private UUID questionarioId;
    public UUID getQuestionarioId() { return questionarioId; }
    public void alterarQuestionario(UUID id) { questionarioId=id; atualizadoEm=Instant.now(); }

    @Column(nullable = false)
    private boolean ativo = true;

    /** Opção da ficha: nenhum dado de saúde deste aluno vai a um provedor de IA ({@link SaudeNaIa}). */
    @Column(name = "sem_ia_na_saude", nullable = false)
    private boolean semIaNaSaude;
    public boolean isSemIaNaSaude() { return semIaNaSaude; }
    public void naoUsarIaNaSaude(boolean naoUsar) { semIaNaSaude = naoUsar; atualizadoEm = Instant.now(); }

    @Column(name = "inativado_em")
    private Instant inativadoEm;

    /** Preenchido quando os dados pessoais foram apagados; o cadastro não volta a ser editado nem reativado. */
    @Column(name = "anonimizado_em")
    private Instant anonimizadoEm;

    /** Quando o aluno autorizou o uso das fotos de evolução para divulgação. Nulo = não autorizado. */
    @Column(name = "uso_de_imagem_autorizado_em")
    private Instant usoDeImagemAutorizadoEm;

    /** O que ele escreveu nas atualizações pode ir a um post (V626); só o próprio aluno grava. */
    @Column(name = "feedback_em_post_autorizado_em")
    private Instant feedbackEmPostAutorizadoEm;

    @Column(name = "feedback_em_post_versao")
    private Integer feedbackEmPostVersao;

    /** Quando o aluno liberou as fotos de antes e depois para a página pública da consultoria (V619); nulo = não liberou. */
    @Column(name = "fotos_na_pagina_em")
    private Instant fotosNaPaginaEm;

    /** Se o rosto pode aparecer nessas fotos (V619). */
    @Column(name = "rosto_na_pagina", nullable = false)
    private boolean rostoNaPagina;

    /**
     * Quando o aluno desligou o "Treinando agora" (V301); nulo = ligado. Só leitura na JPA: quem grava é o update dirigido do
     * {@code AlunoRepository}, para uma ficha lida antes e salva depois nunca religar o que o aluno desligou.
     */
    @Column(name = "treino_ao_vivo_desligado_em", insertable = false, updatable = false)
    private Instant treinoAoVivoDesligadoEm;

    /**
     * Acesso ao app desativado (V100; ATRASO desde a V104), sem apagar nada; nulo = acesso normal. As duas colunas andam juntas.
     * {@code MANUAL} deixa o usuário do aluno inativo mesmo com o aluno ativo ({@code AlunoService.aplicarSituacao});
     * {@code ATRASO} não mexe no usuário: o {@code AcessoPausadoInterceptor} limita as rotas. Só leitura na JPA (como
     * {@code pod_id}): quem grava são os updates dirigidos de {@code AlunoRepository}, sob a trava do aluno, para uma ficha
     * lida antes e salva depois nunca desfazer uma desativação ou reativação. Não sobe a versão do cadastro.
     */
    @Column(name = "acesso_desativado_em", insertable = false, updatable = false)
    private Instant acessoDesativadoEm;

    @Enumerated(EnumType.STRING)
    @Column(name = "acesso_desativado_motivo", insertable = false, updatable = false)
    private MotivoDoAcessoDesativado acessoDesativadoMotivo;

    /** V124: "Nunca pausar automaticamente" por atraso. Só leitura na JPA: quem grava é o update dirigido do {@code AlunoRepository}. */
    @Column(name = "pausa_automatica_nunca", insertable = false, updatable = false)
    private boolean pausaAutomaticaNunca;

    /** Usuário (sem @) no Instagram e no TikTok (V101), já normalizados por {@code RedesSociais}. Dado pessoal: nunca em log, auditoria nem mensagem de erro. */
    private String instagram;
    private String tiktok;

    /** V401, até 80 caracteres; nulo = não informada. Dado pessoal: nunca em log nem em auditoria. */
    private String profissao;

    /** Link https normalizado (V103) de YouTube, Facebook, LinkedIn e Telegram, por {@code RedesSociais}; nulo = sem. Dado pessoal, como o Instagram. */
    private String youtube;
    private String facebook;
    private String linkedin;
    private String telegram;

    /**
     * "Mostrar minhas redes no meu perfil da Comunidade" (V129), escolha do aluno em Meus dados; desligada por padrão. Só com ela
     * as redes vão a outro aluno ({@code ColegasDaComunidadeService.perfil}). Preferência: não sobe a versão do cadastro.
     */
    @OptimisticLock(excluded = true)
    @Column(name = "redes_na_comunidade")
    private boolean redesNaComunidade;

    /** Quando o aluno desligou, só para ele, os lembretes de cobrança por e-mail. Nulo = recebe. */
    @Column(name = "lembretes_cobranca_desligados_em")
    private Instant lembretesCobrancaDesligadosEm;

    /** Quando o aluno autorizou os avisos pelo WhatsApp da consultoria (cobrança e compromisso). Nulo = não recebe. */
    @Column(name = "whatsapp_avisos_autorizado_em")
    private Instant whatsappAvisosAutorizadoEm;

    /** Nulo = não informado. Dado pessoal: nunca em log. */
    @Enumerated(EnumType.STRING)
    private Sexo sexo;

    /** Apelido na comunidade (V069), já normalizado pelo {@code ApelidoDoAlunoService}; nulo = sem apelido. Nunca em log nem auditoria. */
    @OptimisticLock(excluded = true)
    private String apelido;

    /** Como o nome aparece para os outros alunos (V085). Nulo = não escolheu: vale {@code NOME}. Preferência: não sobe a versão do cadastro. */
    @OptimisticLock(excluded = true)
    @Enumerated(EnumType.STRING)
    @Column(name = "exibicao_do_nome")
    private br.com.treinos.api.comunidade.ExibicaoDoNome exibicaoDoNome;

    /** Data de nascimento (V070), opcional; só a equipe a lê. Dado pessoal: nunca em log, auditoria nem DTO que outro aluno recebe. */
    @Column(name = "data_nascimento")
    private java.time.LocalDate dataNascimento;

    /**
     * Escolha do próprio aluno de reservar o perfil na comunidade (V070). Nulo = não escolheu: vale a regra da idade
     * ({@code RegrasDoPerfil.reservadoEfetivo}). Sem default no banco, de propósito. Preferência: não sobe a versão do cadastro.
     */
    @OptimisticLock(excluded = true)
    @Column(name = "perfil_reservado")
    private Boolean perfilReservado;

    @OptimisticLock(excluded = true)
    @Enumerated(EnumType.STRING)
    @Column(name = "perfil_cor")
    private br.com.treinos.api.comunidade.CorDoPerfil perfilCor;

    @OptimisticLock(excluded = true)
    @Enumerated(EnumType.STRING)
    @Column(name = "perfil_moldura")
    private br.com.treinos.api.comunidade.MolduraDoPerfil perfilMoldura;

    /** Até 4 nomes de {@code TipoConquista} separados por vírgula, na ordem escolhida; nulo = nenhum. */
    @OptimisticLock(excluded = true)
    @Column(name = "perfil_destaques")
    private String perfilDestaques;

    /** Até 3 ids de exercício separados por vírgula, na ordem escolhida (V372); nulo = os mais fortes pela carga. */
    @OptimisticLock(excluded = true)
    @Column(name = "perfil_recordes")
    private String perfilRecordes;

    /** Meta do peso do aluno (V052); nulo = vale a da consultoria. Dado sensível: nunca em log nem em auditoria. */
    @Enumerated(EnumType.STRING)
    @Column(name = "meta_do_peso")
    private br.com.treinos.api.consultoria.MetaDoPeso metaDoPeso;

    /** Meta de peso em kg (V367); nulo = sem. Dado sensível, como a direção acima. */
    @Column(name = "meta_do_peso_kg")
    private java.math.BigDecimal metaDoPesoKg;

    // Ciclo menstrual: escolhas só da aluna. Não sobem a versão nem o atualizadoEm, que a equipe lê na ficha e denunciaria quem usa e
    // escolheu não compartilhar; o @DynamicUpdate da classe impede que outro UPDATE em paralelo regrave o nível antigo.
    @OptimisticLock(excluded = true)
    @Column(name = "ciclo_ativado_em")
    private Instant cicloAtivadoEm;

    @OptimisticLock(excluded = true)
    @Column(name = "ciclo_consentimento_versao")
    private Integer cicloConsentimentoVersao;

    @OptimisticLock(excluded = true)
    @Column(name = "ciclo_duracao_habitual")
    private Integer cicloDuracaoHabitual;

    @OptimisticLock(excluded = true)
    @Column(name = "ciclo_mostrar_fases", nullable = false)
    private boolean cicloMostrarFases = true;

    /** O que a equipe vê (V542). Só {@code CicloMenstrualService.nivel} decide o que vale: nulo depende do consentimento. */
    @OptimisticLock(excluded = true)
    @Enumerated(EnumType.STRING)
    @Column(name = "ciclo_compartilhamento")
    private br.com.treinos.api.ciclo.CompartilhamentoDoCiclo cicloCompartilhamento;

    /** Quando ela escolheu o nível acima (V640). Nulo para quem nunca escolheu; só ela lê. */
    @OptimisticLock(excluded = true)
    @Column(name = "ciclo_compartilhamento_em")
    private Instant cicloCompartilhamentoEm;

    /** Quando ela aceitou a versão gravada (V542): com a versão, é a prova do aceite. */
    @OptimisticLock(excluded = true)
    @Column(name = "ciclo_consentimento_em")
    private Instant cicloConsentimentoEm;

    /** "Agora não" no convite do Início (V542); quem já ligou uma vez também não o vê de novo. */
    @OptimisticLock(excluded = true)
    @Column(name = "ciclo_convite_dispensado_em")
    private Instant cicloConviteDispensadoEm;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "convite_hash", length = 64)
    private String conviteHash;

    @Column(name = "convite_expira_em")
    private Instant conviteExpiraEm;

    @Column(name = "usuario_id")
    private UUID usuarioId;

    /**
     * Importação da planilha completa que criou a linha (V049); nulo = criada à mão. O "Desfazer" da importação só olha
     * as linhas com este id. Gravado só na criação.
     */
    @Column(name = "importacao_id", updatable = false)
    private UUID importacaoId;

    public UUID getImportacaoId() {
        return importacaoId;
    }

    /** Antes de gravar a linha nova: liga à importação que a cria. */
    public void marcarImportacao(UUID importacao) {
        this.importacaoId = importacao;
    }

    /**
     * Código do link de indicação (V081), gerado pelo banco ({@code gen_random_uuid()}) e trocado só pela anonimização, por SQL
     * nativo ({@code AnonimizacaoRepositorio}). Identifica quem indicou no link que circula em WhatsApp: nunca em log, auditoria,
     * {@code toString} nem resposta a quem não é o próprio aluno.
     */
    @Column(name = "codigo_indicacao", insertable = false, updatable = false)
    private UUID codigoIndicacao;

    /**
     * Pod da comunidade (V082), nulo = sem pod. Só leitura na JPA: quem grava são as atualizações em lote do
     * {@code AlunoRepository} (atribuir sob a trava do pod, zerar ao inativar e anonimizar), para uma ficha lida antes e salva
     * depois nunca devolver o pod antigo. Decide quem vê o mural do grupo: sempre lido do banco, nunca de token ou corpo.
     */
    @Column(name = "pod_id", insertable = false, updatable = false)
    private UUID podId;

    @Column(name = "criado_em", insertable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm = Instant.now();

    @Version
    private Long versao;

    protected Aluno() {
    }

    public Aluno(String nome, String email, String objetivo, String observacoes) {
        this(nome, email, objetivo, observacoes, null);
    }

    public Aluno(String nome, String email, String objetivo, String observacoes, Integer diasAtualizacao) {
        this.nome = nome;
        this.email = email;
        this.objetivo = objetivo;
        this.observacoes = observacoes;
        this.diasAtualizacao = diasAtualizacao;
    }

    public UUID getResponsavelId() { return responsavelId; }
    public void alterarResponsavel(UUID id) { responsavelId=id; atualizadoEm=Instant.now(); }

    public Integer getDiasAtualizacao() {
        return diasAtualizacao;
    }

    public UUID getId() {
        return id;
    }

    public UUID getConsultoriaId() {
        return consultoriaId;
    }

    public String getNome() {
        return nome;
    }

    public String getEmail() {
        return email;
    }

    public String getObjetivo() {
        return objetivo;
    }

    public String getObservacoes() {
        return observacoes;
    }

    public boolean isAtivo() {
        return ativo;
    }

    public Instant getInativadoEm() {
        return inativadoEm;
    }

    public String getConviteHash() {
        return conviteHash;
    }

    public Instant getConviteExpiraEm() {
        return conviteExpiraEm;
    }

    public UUID getUsuarioId() {
        return usuarioId;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }

    public UUID getCodigoIndicacao() {
        return codigoIndicacao;
    }

    public UUID getPodId() {
        return podId;
    }

    public Instant getAtualizadoEm() {
        return atualizadoEm;
    }

    public Long getVersao() {
        return versao;
    }

    public void alterarDados(String nome, String email, String objetivo, String observacoes, Integer diasAtualizacao) {
        this.nome = nome;
        this.email = email;
        this.objetivo = objetivo;
        this.observacoes = observacoes;
        this.diasAtualizacao = diasAtualizacao;
        this.atualizadoEm = Instant.now();
    }

    /** Objetivo vindo da anamnese (fase C): só ele muda; nome e e-mail nunca saem de uma resposta. */
    public void alterarObjetivo(String objetivo) {
        this.objetivo = objetivo;
        this.atualizadoEm = Instant.now();
    }

    public String getTelefoneSemAcesso() {
        return telefoneSemAcesso;
    }

    /** Guarda (ou apaga, com nulo) o telefone de quem ainda não tem acesso; já vem formatado por {@code Formatos.telefone}. */
    public void guardarTelefoneSemAcesso(String telefone) {
        this.telefoneSemAcesso = telefone;
        this.atualizadoEm = Instant.now();
    }

    /** Devolve o telefone guardado e limpa a coluna: chamado ao criar o usuário do aluno, que passa a guardá-lo. */
    public String tirarTelefoneSemAcesso() {
        String telefone = telefoneSemAcesso;
        telefoneSemAcesso = null;
        return telefone;
    }

    public String getCpf() {
        return cpf;
    }

    /** CPF já validado e formatado por {@code Formatos.cpf} (ou nulo para apagar). */
    public void alterarCpf(String cpf) {
        this.cpf = cpf;
        this.atualizadoEm = Instant.now();
    }

    /** O endereço de hoje, ou nulo se os sete campos estão vazios. */
    public Endereco endereco() {
        Endereco e = new Endereco(cep, logradouro, numero, complemento, bairro, cidade, uf);
        return e.vazio() ? null : e;
    }

    /** Substitui os sete campos (já normalizados); nulo apaga todos. */
    public void alterarEndereco(Endereco e) {
        Endereco novo = e == null ? new Endereco(null, null, null, null, null, null, null) : e;
        this.cep = novo.cep();
        this.logradouro = novo.logradouro();
        this.numero = novo.numero();
        this.complemento = novo.complemento();
        this.bairro = novo.bairro();
        this.cidade = novo.cidade();
        this.uf = novo.uf();
        this.atualizadoEm = Instant.now();
    }

    /** Inativar de novo quem já está inativo mantém a data da primeira vez. */
    public void alterarSituacao(boolean ativo, Instant quando) {
        this.ativo = ativo;
        this.inativadoEm = ativo ? null : this.inativadoEm == null ? quando : this.inativadoEm;
        this.atualizadoEm = quando;
    }

    public boolean isAnonimizado() {
        return anonimizadoEm != null;
    }

    public Instant getAcessoDesativadoEm() {
        return acessoDesativadoEm;
    }

    public boolean isPausaAutomaticaNunca() {
        return pausaAutomaticaNunca;
    }

    public MotivoDoAcessoDesativado getAcessoDesativadoMotivo() {
        return acessoDesativadoMotivo;
    }

    /** Só o espelho em memória do que o update dirigido de {@code AlunoRepository} já gravou (a resposta sai igual à leitura seguinte). */
    void desativarAcesso(Instant quando, MotivoDoAcessoDesativado motivo) {
        this.acessoDesativadoEm = quando;
        this.acessoDesativadoMotivo = motivo;
    }

    /** Espelho em memória de {@code AlunoRepository.limparAcessoDesativado}/{@code reativarAcessoPausadoPorAtraso}. */
    public void reativarAcesso() {
        this.acessoDesativadoEm = null;
        this.acessoDesativadoMotivo = null;
    }

    public String getInstagram() {
        return instagram;
    }

    public String getTiktok() {
        return tiktok;
    }

    public String getYoutube() {
        return youtube;
    }

    public String getFacebook() {
        return facebook;
    }

    public String getLinkedin() {
        return linkedin;
    }

    public String getTelegram() {
        return telegram;
    }

    /** Já normalizados (usuário no Instagram e no TikTok, link nas outras); nulo apaga. */
    public String getProfissao() {
        return profissao;
    }

    /** Já sem as pontas e dentro do limite; nulo apaga. */
    public void alterarProfissao(String profissao) {
        this.profissao = profissao;
        this.atualizadoEm = Instant.now();
    }

    public void alterarRedes(String instagram, String tiktok, String youtube, String facebook, String linkedin, String telegram) {
        this.instagram = instagram;
        this.tiktok = tiktok;
        this.youtube = youtube;
        this.facebook = facebook;
        this.linkedin = linkedin;
        this.telegram = telegram;
        this.atualizadoEm = Instant.now();
    }

    public boolean isRedesNaComunidade() {
        return redesNaComunidade;
    }

    public void definirRedesNaComunidade(boolean mostrar) {
        this.redesNaComunidade = mostrar;
    }

    /** Troca o nome e apaga o que identifica a pessoa; a situação fica inativa. Contagens (pastas, treinos) seguem. */
    public void anonimizar(Instant quando) {
        this.nome = NOME_ANONIMIZADO;
        this.email = null;
        this.objetivo = null;
        this.observacoes = null;
        this.cpf = null;
        this.telefoneSemAcesso = null;
        this.profissao = null;
        this.cep = null;
        this.logradouro = null;
        this.numero = null;
        this.complemento = null;
        this.bairro = null;
        this.cidade = null;
        this.uf = null;
        this.conviteHash = null;
        this.conviteExpiraEm = null;
        this.ativo = false;
        if (this.inativadoEm == null) this.inativadoEm = quando;
        this.anonimizadoEm = quando;
        this.usoDeImagemAutorizadoEm = null;
        this.feedbackEmPostAutorizadoEm = null;
        this.feedbackEmPostVersao = null;
        definirFotosNaPagina(null, false);
        this.lembretesCobrancaDesligadosEm = null;
        this.whatsappAvisosAutorizadoEm = null;
        this.sexo = null;
        this.apelido = null;
        this.exibicaoDoNome = null;
        this.dataNascimento = null;
        this.perfilReservado = null;
        this.perfilCor = null;
        this.perfilMoldura = null;
        this.perfilDestaques = null;
        this.perfilRecordes = null;
        this.metaDoPeso = null;
        this.metaDoPesoKg = null;
        this.instagram = null;
        this.tiktok = null;
        this.youtube = null;
        this.facebook = null;
        this.linkedin = null;
        this.telegram = null;
        this.redesNaComunidade = false;
        this.acessoDesativadoEm = null;
        this.acessoDesativadoMotivo = null;
        limparCiclo();
        this.cicloConviteDispensadoEm = null;
        this.atualizadoEm = quando;
    }

    public br.com.treinos.api.consultoria.MetaDoPeso getMetaDoPeso() {
        return metaDoPeso;
    }

    public void alterarMetaDoPeso(br.com.treinos.api.consultoria.MetaDoPeso meta) {
        this.metaDoPeso = meta;
        this.atualizadoEm = Instant.now();
    }

    public java.math.BigDecimal getMetaDoPesoKg() {
        return metaDoPesoKg;
    }

    public void alterarMetaDoPesoKg(java.math.BigDecimal kg) {
        this.metaDoPesoKg = kg;
        this.atualizadoEm = Instant.now();
    }

    public Sexo getSexo() {
        return sexo;
    }

    /** Nulo apaga. A troca que sai de feminino ou volta a ele desliga o ciclo no serviço, na mesma transação. */
    public void alterarSexo(Sexo sexo) {
        this.sexo = sexo;
        this.atualizadoEm = Instant.now();
    }

    public Instant getCicloAtivadoEm() {
        return cicloAtivadoEm;
    }

    public Integer getCicloConsentimentoVersao() {
        return cicloConsentimentoVersao;
    }

    public Integer getCicloDuracaoHabitual() {
        return cicloDuracaoHabitual;
    }

    public boolean isCicloMostrarFases() {
        return cicloMostrarFases;
    }

    public br.com.treinos.api.ciclo.CompartilhamentoDoCiclo getCicloCompartilhamento() {
        return cicloCompartilhamento;
    }

    public Instant getCicloCompartilhamentoEm() {
        return cicloCompartilhamentoEm;
    }

    public Instant getCicloConsentimentoEm() {
        return cicloConsentimentoEm;
    }

    public Instant getCicloConviteDispensadoEm() {
        return cicloConviteDispensadoEm;
    }

    /** Liga ou, para quem já usava, registra o aceite novo sem mexer na data em que ligou. */
    public void aceitarCiclo(Instant quando, int versaoConsentimento, br.com.treinos.api.ciclo.CompartilhamentoDoCiclo nivel) {
        if (this.cicloAtivadoEm == null) this.cicloAtivadoEm = quando;
        this.cicloConsentimentoVersao = versaoConsentimento;
        this.cicloConsentimentoEm = quando;
        compartilharCiclo(nivel, quando);
        dispensarConviteDoCiclo(quando);
    }

    /** A data é a da escolha que vale: repetir o mesmo nível não a muda. */
    public void compartilharCiclo(br.com.treinos.api.ciclo.CompartilhamentoDoCiclo nivel, Instant quando) {
        if (nivel != this.cicloCompartilhamento || this.cicloCompartilhamentoEm == null) this.cicloCompartilhamentoEm = quando;
        this.cicloCompartilhamento = nivel;
    }

    public void dispensarConviteDoCiclo(Instant quando) {
        if (this.cicloConviteDispensadoEm == null) this.cicloConviteDispensadoEm = quando;
    }

    /** Os registros e o último aceite ficam; o nível volta a nada. */
    public void desligarCiclo() {
        this.cicloAtivadoEm = null;
        this.cicloCompartilhamento = null;
        this.cicloCompartilhamentoEm = null;
    }

    public void configurarCiclo(Integer duracaoHabitual, boolean mostrarFases) {
        this.cicloDuracaoHabitual = duracaoHabitual;
        this.cicloMostrarFases = mostrarFases;
    }

    /** Apagar tudo e anonimizar: nada do ciclo fica no cadastro. O convite dispensado é da preferência dela e sai só na anonimização. */
    public void limparCiclo() {
        desligarCiclo();
        this.cicloConsentimentoVersao = null;
        this.cicloConsentimentoEm = null;
        this.cicloDuracaoHabitual = null;
        this.cicloMostrarFases = true;
    }

    /** Marca o cadastro como alterado (sobe a versão) quando a mudança foi só fora desta linha, como o telefone no usuário. */
    public void tocar() {
        this.atualizadoEm = Instant.now();
    }

    public Instant getTreinoAoVivoDesligadoEm() {
        return treinoAoVivoDesligadoEm;
    }

    public Instant getUsoDeImagemAutorizadoEm() {
        return usoDeImagemAutorizadoEm;
    }

    public Instant getFotosNaPaginaEm() {
        return fotosNaPaginaEm;
    }

    public boolean isRostoNaPagina() {
        return rostoNaPagina;
    }

    /** Só o aluno grava: {@code quando} nulo tira a autorização, e com ela a do rosto. */
    public void definirFotosNaPagina(Instant quando, boolean comRosto) {
        this.fotosNaPaginaEm = quando;
        this.rostoNaPagina = quando != null && comRosto;
    }

    public Instant getFeedbackEmPostAutorizadoEm() {
        return feedbackEmPostAutorizadoEm;
    }

    public Integer getFeedbackEmPostVersao() {
        return feedbackEmPostVersao;
    }

    public void definirFeedbackEmPost(Instant quando, Integer versaoDoTexto) {
        this.feedbackEmPostAutorizadoEm = quando;
        this.feedbackEmPostVersao = versaoDoTexto;
    }

    /** Grava o instante da autorização, ou nulo quando o aluno desliga. */
    public void definirUsoDeImagem(Instant quando) {
        this.usoDeImagemAutorizadoEm = quando;
    }

    public br.com.treinos.api.comunidade.ExibicaoDoNome getExibicaoDoNome() {
        return exibicaoDoNome;
    }

    public void definirExibicaoDoNome(br.com.treinos.api.comunidade.ExibicaoDoNome exibicao) {
        this.exibicaoDoNome = exibicao;
    }

    public String getApelido() {
        return apelido;
    }

    /** Já validado pelo serviço; nulo apaga. */
    public void definirApelido(String apelido) {
        this.apelido = apelido;
    }

    public java.time.LocalDate getDataNascimento() {
        return dataNascimento;
    }

    /** Já conferida na faixa de registro pelo chamador; nulo apaga. */
    public void alterarDataNascimento(java.time.LocalDate data) {
        this.dataNascimento = data;
        this.atualizadoEm = Instant.now();
    }

    public Boolean getPerfilReservado() {
        return perfilReservado;
    }

    public br.com.treinos.api.comunidade.CorDoPerfil getPerfilCor() {
        return perfilCor;
    }

    public br.com.treinos.api.comunidade.MolduraDoPerfil getPerfilMoldura() {
        return perfilMoldura;
    }

    /** Os destaques na ordem escolhida (nomes de {@code TipoConquista}); lista vazia = nenhum. */
    public java.util.List<String> getPerfilDestaques() {
        return perfilDestaques == null || perfilDestaques.isBlank() ? java.util.List.of() : java.util.List.of(perfilDestaques.split(","));
    }

    /** Os recordes em destaque na ordem escolhida (ids de exercício); lista vazia = automático. */
    public java.util.List<UUID> getPerfilRecordes() {
        return perfilRecordes == null || perfilRecordes.isBlank() ? java.util.List.of()
                : java.util.Arrays.stream(perfilRecordes.split(",")).map(UUID::fromString).toList();
    }

    public void definirPerfilRecordes(java.util.List<UUID> exercicios) {
        this.perfilRecordes = exercicios.isEmpty() ? null
                : exercicios.stream().map(UUID::toString).collect(java.util.stream.Collectors.joining(","));
    }

    /** Preferências do perfil, já validadas pelo serviço; {@code reservado} nulo = voltar à regra da idade. */
    public void definirPerfil(Boolean reservado, java.util.List<String> destaques, br.com.treinos.api.comunidade.CorDoPerfil cor,
                              br.com.treinos.api.comunidade.MolduraDoPerfil moldura) {
        this.perfilReservado = reservado;
        this.perfilDestaques = destaques.isEmpty() ? null : String.join(",", destaques);
        this.perfilCor = cor;
        this.perfilMoldura = moldura;
    }

    public Instant getLembretesCobrancaDesligadosEm() {
        return lembretesCobrancaDesligadosEm;
    }

    /** Grava o instante em que o aluno desligou os lembretes de cobrança, ou nulo quando volta a recebê-los. */
    public void definirLembretesCobrancaDesligadosEm(Instant quando) {
        this.lembretesCobrancaDesligadosEm = quando;
    }

    public Instant getWhatsappAvisosAutorizadoEm() {
        return whatsappAvisosAutorizadoEm;
    }

    /** Grava o instante em que o aluno autorizou os avisos pelo WhatsApp, ou nulo quando deixa de recebê-los. */
    public void definirWhatsappAvisosAutorizadoEm(Instant quando) {
        this.whatsappAvisosAutorizadoEm = quando;
    }

    public void novoConvite(String hash, Instant expiraEm) {
        this.conviteHash = hash;
        this.conviteExpiraEm = expiraEm;
    }

    /**
     * Convite aceito (ou acesso definido pela equipe): liga o usuário e consome o código (não serve de novo). O hash fica, sem
     * validade, para a tela do convite dizer "já usado" em vez de "não encontrado".
     */
    public void ligarUsuario(UUID usuarioId) {
        this.usuarioId = usuarioId;
        this.conviteExpiraEm = null;
        this.atualizadoEm = Instant.now();
    }

    /** Acesso liberado pelo e-mail: a conta nasce sem senha e o convite já enviado continua valendo (define a primeira senha, D5). */
    public void ligarContaSemSenha(UUID usuarioId) {
        this.usuarioId = usuarioId;
        this.atualizadoEm = Instant.now();
    }
}
