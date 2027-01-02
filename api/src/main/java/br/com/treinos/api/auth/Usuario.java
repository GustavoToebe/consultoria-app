package br.com.treinos.api.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.DynamicUpdate;

import java.time.Instant;
import java.util.UUID;

/**
 * Login global (e-mail único entre todas as consultorias), por isso sem {@code @TenantId}: o login acontece antes de
 * saber a consultoria. É daqui que o filtro tira a consultoria da sessão.
 *
 * <p>{@code credenciaisVersao} vai no JWT (claim {@code cv}). Trocar senha ou desativar incrementa a versão: o Bearer
 * antigo é recusado na hora, sem esperar os 15 minutos.</p>
 *
 * <p>{@code @DynamicUpdate}: o UPDATE leva só as colunas que mudaram. O login carrega o usuário sem trava e sem versão; com o
 * UPDATE de todas as colunas ele regravaria o {@code limite_de_alunos} (ou o {@code ativo}) lido antes de outra transação mudá-lo.</p>
 */
@Entity
@DynamicUpdate
@Table(name = "usuario")
public class Usuario {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(nullable = false)
    private String email;

    /** Dia (Brasília) em que a janela do fim do teste já saiu para a pessoa (V472); só a reserva condicional escreve. */
    @Column(name = "aviso_do_teste_em", insertable = false, updatable = false)
    private java.time.LocalDate avisoDoTesteEm;

    @Column(nullable = false)
    private String nome;

    /** Nulo só em conta de ALUNO que entra por código no e-mail (V139; o banco exige senha do TREINADOR). Nunca autentica por senha. */
    @Column(name = "senha_hash")
    private String senhaHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Papel papel;

    @Column(name = "aluno_id", updatable = false)
    private UUID alunoId;

    @Column(name="perfil_id")
    private UUID perfilId;

    private String telefone;

    @Column(nullable = false)
    private boolean ativo = true;

    /** Quantos alunos ativos o membro pode ter como responsável; nulo = sem limite (V054). Só o Administrador grava. */
    @Column(name = "limite_de_alunos")
    private Integer limiteDeAlunos;

    /** Porcentagem do repasse no relatório do financeiro (V639); nula = não definida. */
    @Column(name = "repasse_percentual", precision = 5, scale = 2)
    private java.math.BigDecimal repassePercentual;

    @Column(name = "credenciais_versao", nullable = false)
    private long credenciaisVersao;

    /** Senha provisória definida pelo treinador: o login só abre a sessão depois de o aluno escolher a dele. */
    @Column(name = "trocar_senha", nullable = false)
    private boolean trocarSenha;

    /** Aviso no celular quando a atualização de um aluno tem pontos de atenção (V112); o Hibernate insere a coluna: nasce ligado aqui. */
    @Column(name = "push_atencao", nullable = false)
    private boolean pushAtencao = true;

    /** Avisos no celular de interessado novo, pagamento antes do aceite e resumo dos retornos (V411). */
    @Column(name = "push_inscricao", nullable = false)
    private boolean pushInscricao = true;

    @Column(name = "push_inscricao_paga", nullable = false)
    private boolean pushInscricaoPaga = true;

    @Column(name = "push_retornos", nullable = false)
    private boolean pushRetornos = true;

    /** O que o membro quer ver no sino (V624); cada um nasce ligado. */
    @Column(name = "sino_atraso", nullable = false)
    private boolean sinoAtraso = true;

    @Column(name = "sino_mensagem", nullable = false)
    private boolean sinoMensagem = true;

    @Column(name = "sino_contrato", nullable = false)
    private boolean sinoContrato = true;

    @Column(name = "sino_cobranca_paga", nullable = false)
    private boolean sinoCobrancaPaga = true;

    @Column(name = "sino_interessado", nullable = false)
    private boolean sinoInteressado = true;

    /** Lembrete diário de registro (V214): opt-in da própria aluna, nasce desligado. */
    @Column(name = "push_lembrete_diario", nullable = false)
    private boolean pushLembreteDiario;

    /** Modo do editor de treino escolhido pelo treinador (V137); nulo = nunca escolheu (segue o padrão da consultoria). Aluno fica nulo. */
    @Enumerated(EnumType.STRING)
    @Column(name = "modo_do_editor")
    private br.com.treinos.api.consultoria.Consultoria.ModoDoEditor modoDoEditor;

    /** "Ver amanhã" das novidades do painel (V150): adiado enquanto hoje (Brasília) for menor que esta data; nula = nunca adiou. */
    @Column(name = "novidades_adiadas_ate")
    private java.time.LocalDate novidadesAdiadasAte;

    @Column(name = "criado_em", insertable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "ultimo_login_em")
    private Instant ultimoLoginEm;

    /** Usuário técnico "Suporte da Central" (V149): só o {@code SuporteRepositorio} o cria; nunca tem senha nem aparece na equipe. */
    @Column(insertable = false, updatable = false)
    private boolean tecnico;

    protected Usuario() {
    }

    private Usuario(UUID consultoriaId, String email, String nome, String senhaHash, Papel papel, UUID alunoId) {
        this.consultoriaId = consultoriaId;
        this.email = email;
        this.nome = nome;
        this.senhaHash = senhaHash;
        this.papel = papel;
        this.alunoId = alunoId;
    }

    public static Usuario treinador(UUID consultoriaId, String email, String nome, String senhaHash) {
        return new Usuario(consultoriaId, email, nome, senhaHash, Papel.TREINADOR, null);
    }

    public static Usuario aluno(UUID consultoriaId, UUID alunoId, String email, String nome, String senhaHash) {
        return new Usuario(consultoriaId, email, nome, senhaHash, Papel.ALUNO, alunoId);
    }

    /** Conta de aluno liberada pelo e-mail, sem senha: entra pelo código de 6 dígitos (D4) e pode criar uma senha depois. */
    public static Usuario alunoSemSenha(UUID consultoriaId, UUID alunoId, String email, String nome) {
        return new Usuario(consultoriaId, email, nome, null, Papel.ALUNO, alunoId);
    }

    public UUID getId() {
        return id;
    }

    public UUID getConsultoriaId() {
        return consultoriaId;
    }

    public String getEmail() {
        return email;
    }

    public String getNome() {
        return nome;
    }

    public String getSenhaHash() {
        return senhaHash;
    }

    /** Há senha para conferir (conta só com código no e-mail não tem). */
    public boolean temSenha() {
        return senhaHash != null;
    }

    public Papel getPapel() {
        return papel;
    }

    public java.math.BigDecimal getRepassePercentual() { return repassePercentual; }
    public void alterarRepassePercentual(java.math.BigDecimal percentual) { this.repassePercentual=percentual; }
    public Integer getLimiteDeAlunos() { return limiteDeAlunos; }
    public void alterarLimiteDeAlunos(Integer limite) { this.limiteDeAlunos=limite; }
    public void alterarNome(String nome) { this.nome=nome; }
    public void alterarTelefone(String telefone) { this.telefone=telefone; }
    public void alterarPerfil(UUID perfilId) {
        if (!java.util.Objects.equals(this.perfilId,perfilId)) { this.perfilId=perfilId; this.credenciaisVersao++; }
    }

    /** Sobe a versão das credenciais: os tokens de acesso já emitidos deixam de valer (quem chama também encerra as sessões de refresh). */
    public void invalidarCredenciais() { this.credenciaisVersao++; }
    public UUID getPerfilId() { return perfilId; }
    public String getTelefone() { return telefone; }

    public UUID getAlunoId() {
        return alunoId;
    }

    public boolean isTecnico() {
        return tecnico;
    }

    public boolean isAtivo() {
        return ativo;
    }

    public long getCredenciaisVersao() {
        return credenciaisVersao;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }

    public Instant getUltimoLoginEm() {
        return ultimoLoginEm;
    }

    public void registrarLogin(Instant quando) {
        this.ultimoLoginEm = quando;
    }

    /** Ativar ou desativar o MFA: os tokens de acesso emitidos antes deixam de valer. */
    public void subirVersaoDeCredenciais() {
        this.credenciaisVersao++;
    }

    public boolean isTrocarSenha() {
        return trocarSenha;
    }

    public boolean isPushAtencao() {
        return pushAtencao;
    }

    public boolean isPushInscricao() {
        return pushInscricao;
    }

    public boolean isPushInscricaoPaga() {
        return pushInscricaoPaga;
    }

    public boolean isPushRetornos() {
        return pushRetornos;
    }

    public void alterarPushDeInteressados(boolean nova, boolean paga, boolean retornos) {
        this.pushInscricao = nova;
        this.pushInscricaoPaga = paga;
        this.pushRetornos = retornos;
    }

    public boolean isSinoAtraso() {
        return sinoAtraso;
    }

    public boolean isSinoMensagem() {
        return sinoMensagem;
    }

    public boolean isSinoContrato() {
        return sinoContrato;
    }

    public boolean isSinoCobrancaPaga() {
        return sinoCobrancaPaga;
    }

    public boolean isSinoInteressado() {
        return sinoInteressado;
    }

    public void alterarSino(boolean atraso, boolean mensagem, boolean contrato, boolean cobrancaPaga, boolean interessado) {
        this.sinoAtraso = atraso;
        this.sinoMensagem = mensagem;
        this.sinoContrato = contrato;
        this.sinoCobrancaPaga = cobrancaPaga;
        this.sinoInteressado = interessado;
    }

    public void alterarPushAtencao(boolean ligado) {
        this.pushAtencao = ligado;
    }

    public boolean isPushLembreteDiario() {
        return pushLembreteDiario;
    }

    public void alterarPushLembreteDiario(boolean ligado) {
        this.pushLembreteDiario = ligado;
    }

    public br.com.treinos.api.consultoria.Consultoria.ModoDoEditor getModoDoEditor() {
        return modoDoEditor;
    }

    public void alterarModoDoEditor(br.com.treinos.api.consultoria.Consultoria.ModoDoEditor modo) {
        this.modoDoEditor = modo;
    }

    public java.time.LocalDate getNovidadesAdiadasAte() {
        return novidadesAdiadasAte;
    }

    public void adiarNovidadesAte(java.time.LocalDate ate) {
        this.novidadesAdiadasAte = ate;
    }

    /** Toda troca de senha (a própria, pelo link do e-mail ou no primeiro acesso) desliga a senha provisória. */
    public void trocarSenha(String novoHash) {
        this.senhaHash = novoHash;
        this.trocarSenha = false;
        this.credenciaisVersao++;
    }

    /**
     * Entrada pelo código do e-mail enquanto valia a senha provisória do treinador: o código prova o e-mail, então a provisória
     * (que o treinador conhece) é descartada e a conta fica só com código, até o aluno criar a senha dele.
     */
    public void descartarSenhaProvisoria() {
        this.senhaHash = null;
        this.trocarSenha = false;
        this.credenciaisVersao++;
    }

    /** Senha que o treinador definiu: vale só para o próximo login, que pede uma senha nova antes de abrir a sessão. */
    public void definirSenhaProvisoria(String hash) {
        this.senhaHash = hash;
        this.trocarSenha = true;
        this.credenciaisVersao++;
    }

    /** E-mail de login (o do cadastro do aluno é outro campo e não muda aqui). */
    public void alterarEmail(String email) {
        this.email = email;
        this.credenciaisVersao++;
    }

    /**
     * Anonimização do aluno (LGPD): troca nome, e-mail e senha, apaga o telefone e desativa. O e-mail é um marcador
     * único que não recebe mensagem; a senha é um hash de segredo aleatório que ninguém conhece.
     */
    public void anonimizar(String nome, String emailMarcador, String senhaHashInutil) { // a senha vira um hash inútil (nunca nulo: conta sem senha só entra por código)
        this.nome = nome;
        this.email = emailMarcador;
        this.telefone = null;
        this.senhaHash = senhaHashInutil;
        this.trocarSenha = false;
        this.pushLembreteDiario = false;
        this.ativo = false;
        this.credenciaisVersao++;
    }

    /** Desativar derruba o Bearer em uso (versão nova); reativar não devolve sessões antigas. */
    public void alterarAtivo(boolean ativo) {
        if (this.ativo != ativo) {
            this.ativo = ativo;
            this.credenciaisVersao++;
        }
    }
}
