package br.com.treinos.api.consultoria;

import br.com.treinos.api.gamificacao.regras.EstiloDoElo;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.OptimisticLock;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Arrays;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Cada treinador é uma consultoria. Tabela raiz do isolamento, por isso sem {@code @TenantId} (exceção registrada no
 * {@code ArquiteturaTest}). Os bytes da logo não são mapeados aqui para não serem carregados em todo login; só o
 * tipo e a versão, que formam a URL pública.
 */
@Entity
@Table(name = "consultoria")
public class Consultoria {

    /** Ids das perguntas da inscrição em destaque (V422), separados por vírgula; gravado só pelo {@code ConsultoriaRepository}. */
    @jakarta.persistence.Column(name = "inscricao_destaques", insertable = false, updatable = false)
    private String inscricaoDestaques;

    public enum Fonte { PADRAO, METAL, ESPORTIVA, CONDENSADA, BLOCO, IMPACTO, VELOCIDADE, TECNICA, MILITAR, GOTICA, PINCEL, UNIVERSITARIA,
        ELEGANTE, ARREDONDADA, FUTURISTA, QUADRINHOS }

    /** Paletas da marca (V055); o modo escuro ou claro de cada uma é decidido no app (`tema/tokens.PALETAS`). */
    public enum Tema { ESCURO, MEIA_NOITE, AMEIXA, OCEANO, CLARO, AREIA, LAVANDA, CEU, ROSA }

    /** Modelos dos PDFs da consultoria (V096, ampliada na V107; lista fechada igual a `pdf/` no app). A coluna segue {@code tema_pdf}. */
    public enum ModeloPdf { CLASSICO, MINIMALISTA, MARCANTE, COMPACTO, ELEGANTE, ESPORTIVO }

    /** Totais de volume e séries: todas as séries feitas ou só as de trabalho (sem aquecimento e preparação). CHECK da V125. */
    public enum TotaisContam { TODAS, SO_TRABALHO }

    /** Modo do editor de treino (V137): o padrão da consultoria e a preferência da conta do treinador ({@code usuario.modo_do_editor}). */
    public enum ModoDoEditor {
        SIMPLES, AVANCADO;

        /** Só o nome exato; texto diferente, número, booleano ou objeto dá vazio, e quem chama responde 422 sem repetir o valor. */
        public static java.util.Optional<ModoDoEditor> doJson(tools.jackson.databind.JsonNode valor) {
            if (valor == null || !valor.isString()) {
                return java.util.Optional.empty();
            }
            return java.util.Arrays.stream(values()).filter(m -> m.name().equals(valor.asString())).findFirst();
        }
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String nome;

    @Column(nullable = false, updatable = false)
    private String slug;

    @Column(name = "cor_primaria", nullable = false)
    private String corPrimaria = "#C62828";

    @Enumerated(EnumType.STRING)
    @Column(name = "fonte_titulo", nullable = false)
    private Fonte fonteTitulo = Fonte.PADRAO;

    @Enumerated(EnumType.STRING)
    @Column(name = "tema_padrao", nullable = false)
    private Tema temaPadrao = Tema.CLARO;

    @Enumerated(EnumType.STRING)
    @Column(name = "tema_pdf", nullable = false)
    private ModeloPdf modeloPdf = ModeloPdf.CLASSICO;

    /** Só as opções sobrescritas do modelo (V107), JSON já validado por {@link OpcoesPdf}; {@code {}} = tudo do modelo. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "opcoes_pdf", nullable = false, columnDefinition = "jsonb")
    private String opcoesPdf = "{}";

    /** Ciclo de atualização padrão (V009): aluno sem valor próprio usa este; nulo = sem padrão. */
    @Column(name = "dias_atualizacao_padrao")
    private Integer diasAtualizacaoPadrao;

    /**
     * Prazo, em dias, para o aluno assinar o contrato digital (V105, 1 a 60); nulo = não trava, só deixa pendente. Fora do bloqueio
     * otimista (como as chaves da comunidade): mudar o prazo não derruba quem edita a marca; quem grava trava a linha antes.
     */
    @OptimisticLock(excluded = true)
    @Column(name = "contrato_prazo_dias")
    private Short contratoPrazoDias;

    /** Chaves da gamificação e do ranking do mês. */
    @Column(name = "gamificacao_ativa", nullable = false)
    private boolean gamificacaoAtiva = true;

    @Column(name = "ranking_ativo", nullable = false)
    private boolean rankingAtivo = true;

    /** Os {@link EstiloDoElo} que a consultoria desligou, separados por vírgula (V614). */
    @Column(name = "elos_desligados", nullable = false)
    private String elosDesligados = "";

    public Set<EstiloDoElo> getElosDesligados() {
        return elosDesligados.isEmpty() ? Set.of()
                : Arrays.stream(elosDesligados.split(",")).map(EstiloDoElo::valueOf).collect(Collectors.toSet());
    }

    public void liberarEstilosDoElo(Collection<EstiloDoElo> liberados) {
        elosDesligados = EstiloDoElo.desligados(liberados).stream().map(Enum::name).collect(Collectors.joining(","));
    }

    public boolean isGamificacaoAtiva() { return gamificacaoAtiva; }
    public boolean isRankingAtivo() { return rankingAtivo; }

    public void alterarGamificacao(boolean ativa, boolean ranking) {
        this.gamificacaoAtiva = ativa;
        this.rankingAtivo = ranking;
    }

    /** Meta do peso padrão dos alunos (V052); o aluno pode ter a sua. */
    @Enumerated(EnumType.STRING)
    @Column(name = "meta_do_peso", nullable = false)
    private MetaDoPeso metaDoPeso = MetaDoPeso.REDUZIR;

    /** Textos das fases do ciclo, escritos pelo treinador. Nulo = nenhum. Nunca vai a log. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "textos_fases_ciclo", columnDefinition = "jsonb")
    private String textosFasesCiclo;

    /**
     * Chaves da comunidade (V071, C9). Fora do bloqueio otimista: ligar ou desligar não deve derrubar quem edita a marca.
     */
    @OptimisticLock(excluded = true)
    @Column(name = "comunidade_alunos_publicam", nullable = false)
    private boolean comunidadeAlunosPublicam = true;

    @OptimisticLock(excluded = true)
    @Column(name = "comunidade_alunos_anexam_fotos", nullable = false)
    private boolean comunidadeAlunosAnexamFotos = true;

    /**
     * Aviso do Financeiro (V073): parte do histórico foi removida numa limpeza. Só leitura (a migration liga; ninguém grava) e só
     * informativo: não muda valor nem permissão.
     */
    @Column(name = "historico_financeiro_parcial", nullable = false, insertable = false, updatable = false)
    private boolean historicoFinanceiroParcial;

    /**
     * "via Overtraining" no cartão de compartilhar do aluno (V199, D8); padrão ligado. O padrão Java tem de ser {@code true}: o
     * Hibernate grava todas as colunas, então um {@code false} aqui valeria no lugar do padrão do banco.
     */
    @Column(name = "mostrar_via_overtraining", nullable = false)
    private boolean mostrarViaOvertraining = true;

    /** Estilo em que os posts novos começam (V482). O padrão Java é o do banco: o Hibernate grava todas as colunas. */
    @Column(name = "estilo_dos_posts", nullable = false)
    private String estiloDosPosts = "MINIMALISTA";

    /**
     * O que entra nos totais de volume e séries do treino (V125); a conta é do app. Padrão Java igual ao do banco: o Hibernate
     * grava todas as colunas.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "totais_contam", nullable = false)
    private TotaisContam totaisContam = TotaisContam.TODAS;

    /**
     * "Alunos anotam aquecimento e feeder" (V238), padrão desligado: só mostra os campos no app; anotar nunca é obrigatório.
     */
    @Column(name = "alunos_anotam_aquecimento", nullable = false)
    private boolean alunosAnotamAquecimento;

    /**
     * O aluno pode trocar o exercício do dia por qualquer um da biblioteca da consultoria (V131, "Trocar por outro
     * exercício"); desligada, só pelas alternativas do plano. Padrão Java igual ao do banco (ligada): o Hibernate grava todas
     * as colunas.
     */
    @Column(name = "aluno_troca_livre", nullable = false)
    private boolean alunoTrocaLivre = true;

    /**
     * Modo padrão do editor de treino para quem nunca escolheu o próprio (V137). Padrão Java igual ao do banco (AVANCADO): o
     * Hibernate grava todas as colunas. A consultoria nova nasce SIMPLES pela {@code CriacaoDeConta}; só o PUT da marca altera.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "modo_do_editor", nullable = false)
    private ModoDoEditor modoDoEditor = ModoDoEditor.AVANCADO;

    /** Contato (V076), tudo opcional: WhatsApp já em {@code Formatos.telefone}; nome e responder-para só para o e-mail da consultoria. */
    @Column(name = "whatsapp")
    private String whatsapp;

    /**
     * Consultoria em teste criada antes do cadastro com dados de cobrança obrigatórios (V159): o administrador vê o modal
     * bloqueante até preencher os dados em {@code PUT /minha-conta/dados-cobranca}. Fora do bloqueio otimista para não conflitar
     * com edição de marca.
     */
    @OptimisticLock(excluded = true)
    @Column(name = "dados_cobranca_pendentes", nullable = false)
    private boolean dadosCobrancaPendentes = false;

    @Column(name = "email_remetente_nome")
    private String emailRemetenteNome;

    @Column(name = "email_responder_para")
    private String emailResponderPara;

    /** Redes sociais (V101): links https já normalizados por {@link RedesSociais}; nulo = não informada. */
    @Column(name = "rede_instagram")
    private String redeInstagram;

    @Column(name = "rede_tiktok")
    private String redeTiktok;

    @Column(name = "rede_youtube")
    private String redeYoutube;

    @Column(name = "rede_x")
    private String redeX;

    @Column(name = "rede_site")
    private String redeSite;

    /** Facebook, LinkedIn e Telegram (V103), como as de cima. */
    @Column(name = "rede_facebook")
    private String redeFacebook;

    @Column(name = "rede_linkedin")
    private String redeLinkedin;

    @Column(name = "rede_telegram")
    private String redeTelegram;

    @Column(name = "logo_escura_tipo", insertable = false, updatable = false)
    private String logoEscuraTipo;

    @Column(name = "logo_tipo", insertable = false, updatable = false)
    private String logoTipo;

    @Column(name = "logo_versao", insertable = false, updatable = false)
    private int logoVersao;

    @Column(name = "criado_em", insertable = false, updatable = false)
    private Instant criadoEm;

    @Version
    private Long versao;

    protected Consultoria() {
    }

    public Consultoria(String nome, String slug) {
        this.nome = nome;
        this.slug = slug;
    }

    public UUID getId() {
        return id;
    }

    public String getNome() {
        return nome;
    }

    public String getSlug() {
        return slug;
    }

    public String getCorPrimaria() {
        return corPrimaria;
    }

    public Fonte getFonteTitulo() {
        return fonteTitulo;
    }

    public Tema getTemaPadrao() {
        return temaPadrao;
    }

    public ModeloPdf getModeloPdf() {
        return modeloPdf;
    }

    public String getOpcoesPdf() {
        return opcoesPdf;
    }

    public void definirDocumentosPdf(ModeloPdf modelo, String opcoesValidadas) {
        this.modeloPdf = modelo;
        this.opcoesPdf = opcoesValidadas;
    }

    public Short getContratoPrazoDias() {
        return contratoPrazoDias;
    }

    /** Quem chama já conferiu 1 a 60 (ou nulo); o CHECK da V105 é a segunda barreira. */
    public void definirContratoPrazoDias(Short dias) {
        this.contratoPrazoDias = dias;
    }

    public Integer getDiasAtualizacaoPadrao() {
        return diasAtualizacaoPadrao;
    }

    public MetaDoPeso getMetaDoPeso() {
        return metaDoPeso;
    }

    public void definirMetaDoPeso(MetaDoPeso metaDoPeso) {
        this.metaDoPeso = metaDoPeso;
    }

    public String getTextosFasesCiclo() {
        return textosFasesCiclo;
    }

    public void definirTextosFasesCiclo(String textosFasesCiclo) {
        this.textosFasesCiclo = textosFasesCiclo;
    }

    public boolean isComunidadeAlunosPublicam() {
        return comunidadeAlunosPublicam;
    }

    public boolean isComunidadeAlunosAnexamFotos() {
        return comunidadeAlunosAnexamFotos;
    }

    public void definirChavesDaComunidade(boolean alunosPublicam, boolean alunosAnexamFotos) {
        this.comunidadeAlunosPublicam = alunosPublicam;
        this.comunidadeAlunosAnexamFotos = alunosAnexamFotos;
    }

    public boolean isHistoricoFinanceiroParcial() {
        return historicoFinanceiroParcial;
    }

    public String getWhatsapp() {
        return whatsapp;
    }

    public String getEmailRemetenteNome() {
        return emailRemetenteNome;
    }

    public String getEmailResponderPara() {
        return emailResponderPara;
    }

    /**
     * Brasileiro: só dígitos (DDD + número, sem o 55), o app monta {@code https://wa.me/55<dígitos>}. De outro país: como
     * gravado ({@code +351 912345678}); o app decide pelo "+" e não põe o 55. Nulo = sem número.
     */
    public String whatsappParaLink() {
        return whatsapp == null || whatsapp.startsWith("+") ? whatsapp : whatsapp.replaceAll("\\D", "");
    }

    public void definirContato(String whatsapp, String emailRemetenteNome, String emailResponderPara) {
        this.whatsapp = whatsapp;
        this.emailRemetenteNome = emailRemetenteNome;
        this.emailResponderPara = emailResponderPara;
    }

    /** Preenche o WhatsApp da consultoria apenas se ainda não houver um salvo. */
    public void preencherWhatsappSeVazio(String whatsapp) {
        if ((this.whatsapp == null || this.whatsapp.isBlank()) && whatsapp != null && !whatsapp.isBlank()) {
            this.whatsapp = whatsapp;
        }
    }

    public boolean isDadosCobrancaPendentes() {
        return dadosCobrancaPendentes;
    }

    public void definirDadosCobrancaPendentes(boolean dadosCobrancaPendentes) {
        this.dadosCobrancaPendentes = dadosCobrancaPendentes;
    }

    /** As oito redes, sempre com as oito chaves (valor nulo = não informada). */
    public java.util.Map<RedesSociais.Rede, String> redesSociais() {
        var redes = new java.util.EnumMap<RedesSociais.Rede, String>(RedesSociais.Rede.class);
        redes.put(RedesSociais.Rede.INSTAGRAM, redeInstagram);
        redes.put(RedesSociais.Rede.TIKTOK, redeTiktok);
        redes.put(RedesSociais.Rede.YOUTUBE, redeYoutube);
        redes.put(RedesSociais.Rede.X, redeX);
        redes.put(RedesSociais.Rede.SITE, redeSite);
        redes.put(RedesSociais.Rede.FACEBOOK, redeFacebook);
        redes.put(RedesSociais.Rede.LINKEDIN, redeLinkedin);
        redes.put(RedesSociais.Rede.TELEGRAM, redeTelegram);
        return redes;
    }

    /** Só as redes preenchidas, por chave em minúsculas ({@code instagram}, {@code tiktok}, {@code youtube}, {@code x}, {@code site}, {@code facebook}, {@code linkedin}, {@code telegram}); nulo se nenhuma. Para o {@code GET /eu} do aluno. */
    public java.util.Map<String, String> redesPreenchidas() {
        var preenchidas = new java.util.LinkedHashMap<String, String>();
        redesSociais().forEach((rede, link) -> {
            if (link != null) {
                preenchidas.put(rede.name().toLowerCase(java.util.Locale.ROOT), link);
            }
        });
        return preenchidas.isEmpty() ? null : preenchidas;
    }

    /** Substitui as oito (já normalizadas); chave ausente ou nula apaga. */
    public void definirRedes(java.util.Map<RedesSociais.Rede, String> redes) {
        this.redeInstagram = redes.get(RedesSociais.Rede.INSTAGRAM);
        this.redeTiktok = redes.get(RedesSociais.Rede.TIKTOK);
        this.redeYoutube = redes.get(RedesSociais.Rede.YOUTUBE);
        this.redeX = redes.get(RedesSociais.Rede.X);
        this.redeSite = redes.get(RedesSociais.Rede.SITE);
        this.redeFacebook = redes.get(RedesSociais.Rede.FACEBOOK);
        this.redeLinkedin = redes.get(RedesSociais.Rede.LINKEDIN);
        this.redeTelegram = redes.get(RedesSociais.Rede.TELEGRAM);
    }

    public boolean isMostrarViaOvertraining() {
        return mostrarViaOvertraining;
    }

    public void definirMostrarViaOvertraining(boolean mostrar) {
        this.mostrarViaOvertraining = mostrar;
    }

    public String getEstiloDosPosts() {
        return estiloDosPosts;
    }

    public void definirEstiloDosPosts(String estilo) {
        this.estiloDosPosts = estilo;
    }

    public TotaisContam getTotaisContam() {
        return totaisContam;
    }

    public void definirTotaisContam(TotaisContam totaisContam) {
        this.totaisContam = totaisContam;
    }

    public boolean isAlunosAnotamAquecimento() {
        return alunosAnotamAquecimento;
    }

    public void definirAlunosAnotamAquecimento(boolean alunosAnotamAquecimento) {
        this.alunosAnotamAquecimento = alunosAnotamAquecimento;
    }

    public boolean isAlunoTrocaLivre() {
        return alunoTrocaLivre;
    }

    public ModoDoEditor getModoDoEditor() {
        return modoDoEditor;
    }

    public void definirModoDoEditor(ModoDoEditor modoDoEditor) {
        this.modoDoEditor = java.util.Objects.requireNonNull(modoDoEditor);
    }

    public void definirAlunoTrocaLivre(boolean alunoTrocaLivre) {
        this.alunoTrocaLivre = alunoTrocaLivre;
    }

    public String getLogoEscuraTipo() {
        return logoEscuraTipo;
    }

    public String getLogoTipo() {
        return logoTipo;
    }

    public int getLogoVersao() {
        return logoVersao;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }

    public Long getVersao() {
        return versao;
    }

    public void alterarMarca(String nome, String corPrimaria, Fonte fonteTitulo, Tema temaPadrao,
                             Integer diasAtualizacaoPadrao) {
        this.nome = nome;
        this.corPrimaria = corPrimaria;
        this.fonteTitulo = fonteTitulo;
        this.temaPadrao = temaPadrao;
        this.diasAtualizacaoPadrao = diasAtualizacaoPadrao;
    }
}
