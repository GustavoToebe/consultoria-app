package br.com.treinos.api.consultoria;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ApiException;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.PerfilRepository;
import br.com.treinos.api.web.Formatos;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.security.access.AccessDeniedException;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Marca (nome, cor, fonte, tema, logo) e modelo/opções dos PDFs da consultoria da sessão. */
@Service
public class MarcaService {

    public static final int LOGO_MAXIMO_BYTES = 512 * 1024;
    /** Maior lado da logo, em pixels (PNG pelo cabeçalho, JPEG pelo quadro). */
    public static final int LOGO_LADO_MAXIMO = 2048;
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};

    public record MarcaRequest(
            @NotBlank @Size(max = 120) String nome,
            @NotNull @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "use o formato #RRGGBB") String corPrimaria,
            @NotNull Consultoria.Fonte fonteTitulo,
            @NotNull Consultoria.Tema temaPadrao,
            @NotNull Long versao,
            /**
             * Ciclo de atualização padrão da consultoria (inteiro de 1 a 365 dias). Ausente mantém o gravado; {@code null}
             * explícito tira o padrão (é como o app o limpa). {@code JsonNode} para separar os dois (componente nulo = a chave
             * não veio; o {@code Optional} do Jackson 3 chega vazio nos dois casos); conferido no serviço, 422
             * {@code MARCA_INVALIDA} no campo.
             */
            JsonNode diasAtualizacaoPadrao,
            /** Ausente (ou nulo) mantém os quatro textos; o objeto substitui os quatro, e todos em branco limpam. */
            br.com.treinos.api.ciclo.CicloDtos.TextosDasFases textosFasesCiclo,
            /** Meta do peso padrão dos alunos; nulo = não muda a gravada (a coluna nunca é nula). */
            MetaDoPeso metaDoPeso,
            /** Contato (V076): nulo (ausente) mantém o gravado, em branco apaga. Validado no serviço (422 {@code MARCA_INVALIDA} por campo, sem repetir o valor). */
            String whatsapp, String emailRemetenteNome, String emailResponderPara,
            /** Redes sociais (V101): objeto nulo ou campo nulo mantém o gravado, em branco apaga, preenchido valida ({@code @usuario} ou link) e grava o link https. */
            RedesSociaisDto redesSociais,
            /** "via Overtraining" no cartão do aluno (V199): ausente (nulo) mantém o gravado; o padrão de quem nunca mexeu é {@code true}. */
            Boolean mostrarViaOvertraining,
            /**
             * Totais de volume e séries (V125): ausente mantém, {@code null} explícito volta ao padrão {@code TODAS} (a coluna é
             * NOT NULL: limpar = padrão), {@code "TODAS"} ou {@code "SO_TRABALHO"} grava; o resto é 422 {@code MARCA_INVALIDA} no
             * campo, sem repetir o valor. {@code JsonNode} pelo mesmo motivo de {@code diasAtualizacaoPadrao}.
             */
            JsonNode totaisContam,
            /** Troca livre do aluno (V131): ausente (ou nulo) mantém o gravado; o padrão de quem nunca mexeu é {@code true}. */
            Boolean alunoTrocaLivre,
            /**
             * Modo padrão do editor de treino (V137): ausente ou {@code null} mantém (a coluna é NOT NULL e o app instalado não
             * manda o campo), {@code "SIMPLES"} ou {@code "AVANCADO"} grava; o resto é 422 {@code MARCA_INVALIDA} no campo, sem
             * repetir o valor. {@code JsonNode} para recusar número, booleano e objeto com 422 e não 400.
             */
            JsonNode modoDoEditor,
            /**
             * Atualizações de toda pasta nova (V152): ausente ou {@code null} mantém a gravada (o app instalado não manda o campo);
             * a lista substitui a gravada (sem data avulsa, até 10, um "No fim do período" só; 422 {@code ATUALIZACAO_ITEM_INVALIDO}).
             * Não mexe nas pastas que já existem.
             */
            java.util.List<br.com.treinos.api.atualizacoes.AtualizacoesDaPasta.ItemPadrao> atualizacoesPadrao) {

        public MarcaRequest(String nome, String corPrimaria, Consultoria.Fonte fonteTitulo, Consultoria.Tema temaPadrao,
                            Long versao) {
            this(nome, corPrimaria, fonteTitulo, temaPadrao, versao, null, null, null, null, null, null, null, null, null, null, null, null);
        }
    }

    /** Corpo de {@code PUT /consultoria/alunos-anotam-aquecimento}. */
    public record AlunosAnotamAquecimentoRequest(@NotNull Boolean alunosAnotamAquecimento) { }

    /** As oito redes, na entrada (texto livre) e na saída (link https ou nulo). */
    public record RedesSociaisDto(String instagram, String tiktok, String youtube, String x, String site, String facebook,
                                  String linkedin, String telegram) {
        String de(RedesSociais.Rede rede) {
            return switch (rede) {
                case INSTAGRAM -> instagram;
                case TIKTOK -> tiktok;
                case YOUTUBE -> youtube;
                case X -> x;
                case SITE -> site;
                case FACEBOOK -> facebook;
                case LINKEDIN -> linkedin;
                case TELEGRAM -> telegram;
            };
        }

        static RedesSociaisDto de(java.util.Map<RedesSociais.Rede, String> redes) {
            return new RedesSociaisDto(redes.get(RedesSociais.Rede.INSTAGRAM), redes.get(RedesSociais.Rede.TIKTOK),
                    redes.get(RedesSociais.Rede.YOUTUBE), redes.get(RedesSociais.Rede.X), redes.get(RedesSociais.Rede.SITE),
                    redes.get(RedesSociais.Rede.FACEBOOK), redes.get(RedesSociais.Rede.LINKEDIN), redes.get(RedesSociais.Rede.TELEGRAM));
        }
    }

    /** O contato fica fora de {@link MarcaPublica} (pública): só a equipe o lê aqui; o aluno recebe o número em {@code GET /eu}. */
    public record ConsultoriaResponse(MarcaPublica marca, Long versao, Integer diasAtualizacaoPadrao,
                                     br.com.treinos.api.ciclo.CicloDtos.TextosDasFases textosFasesCiclo,
                                     MetaDoPeso metaDoPeso, String whatsapp, String emailRemetenteNome, String emailResponderPara,
                                     RedesSociaisDto redesSociais,
            /** "via Overtraining" (V199, padrão {@code true}); o mesmo valor vai em {@code marca.mostrarViaOvertraining}. */
            boolean mostrarViaOvertraining,
            /** Totais de volume e séries (V125): {@code TODAS} ou {@code SO_TRABALHO}; o aluno recebe o mesmo em {@code GET /eu}. */
            Consultoria.TotaisContam totaisContam,
            /** O aluno pode trocar o exercício do dia por qualquer um da biblioteca (V131, padrão {@code true}); o aluno recebe em {@code GET /eu}. */
            boolean alunoTrocaLivre,
            /** Modo padrão do editor de treino (V137): {@code SIMPLES} ou {@code AVANCADO}; vale para quem nunca escolheu o próprio. */
            Consultoria.ModoDoEditor modoDoEditor,
            /** A lista de atualizações que toda pasta nova recebe (V152). */
            java.util.List<br.com.treinos.api.atualizacoes.AtualizacoesDaPasta.ItemPadrao> atualizacoesPadrao,
            /** "Alunos anotam aquecimento e feeder" (V238, padrão {@code false}); o aluno recebe o mesmo em {@code GET /eu}. */
            boolean alunosAnotamAquecimento) {
    }

    private final ConsultoriaRepository consultorias;
    private final LogoRepositorio logos;
    private final UsuarioRepository usuarios;
    private final PerfilRepository perfis;
    private final br.com.treinos.api.ciclo.CicloMenstrualService ciclo;
    private final br.com.treinos.api.auditoria.Auditoria auditoria;
    private final br.com.treinos.api.atualizacoes.AtualizacoesDaPasta atualizacoes;

    public MarcaService(ConsultoriaRepository consultorias, LogoRepositorio logos, UsuarioRepository usuarios, PerfilRepository perfis,
                        br.com.treinos.api.ciclo.CicloMenstrualService ciclo, br.com.treinos.api.auditoria.Auditoria auditoria,
                        br.com.treinos.api.atualizacoes.AtualizacoesDaPasta atualizacoes) {
        this.atualizacoes = atualizacoes;
        this.auditoria = auditoria;
        this.consultorias = consultorias;
        this.logos = logos;
        this.usuarios = usuarios;
        this.perfis = perfis;
        this.ciclo = ciclo;
    }

    /** A tela e a gravação da marca são do perfil Administrador (acesso total), não de quem só tem a permissão. */
    public void exigirAdministrador(UUID usuarioId) {
        var usuario = usuarios.findById(usuarioId).orElseThrow(() -> new AccessDeniedException("Seu perfil não permite esta ação."));
        var perfil = usuario.getPerfilId() == null ? null : perfis.buscar(usuario.getPerfilId(), usuario.getConsultoriaId()).orElse(null);
        if (perfil == null || !perfil.isAcessoTotal()) {
            throw new AccessDeniedException("Seu perfil não permite esta ação.");
        }
    }

    @Transactional(readOnly = true)
    public ConsultoriaResponse consultoria(UUID consultoriaId) {
        return resposta(buscar(consultoriaId));
    }

    @Transactional(readOnly = true)
    public MarcaPublica marca(UUID consultoriaId) {
        return MarcaPublica.de(buscar(consultoriaId));
    }

    /** A marca numa rota sem login ({@link MarcaPublica#semLogin}). */
    @Transactional(readOnly = true)
    public MarcaPublica marcaSemLogin(UUID consultoriaId) {
        return marca(consultoriaId).semLogin();
    }

    /** Marca da página pública da inscrição: a marca e as redes sociais (só elas; nunca o contato interno). */
    @Transactional(readOnly = true)
    public MarcaComRedes marcaComRedes(UUID consultoriaId) {
        return MarcaComRedes.de(buscar(consultoriaId));
    }

    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="MARCA_ALTERADA",entidade="CONSULTORIA",resumo="Alterou a marca da consultoria.")
    public ConsultoriaResponse alterarMarca(UUID consultoriaId, MarcaRequest r) {
        Consultoria c = buscar(consultoriaId);
        exigirMesmaVersao(c, r.versao());
        Integer dias = diasDoPadrao(c, r.diasAtualizacaoPadrao());
        Consultoria.TotaisContam totais = totaisDoPedido(c, r.totaisContam());
        Consultoria.ModoDoEditor modo = modoDoPedido(c, r.modoDoEditor());
        conferirContato(c, r);
        c.alterarMarca(r.nome().trim(), r.corPrimaria().toUpperCase(java.util.Locale.ROOT),
                r.fonteTitulo(), r.temaPadrao(), dias);
        if (r.textosFasesCiclo() != null) {
            var textosAntes = ciclo.textos(c.getId());
            c.definirTextosFasesCiclo(ciclo.textosParaGravar(r.textosFasesCiclo()));
            var textosDepois = ciclo.textos(c.getId());
            // Um evento por fase que mudou (inclui limpar); o nome da fase é fixo e o texto nunca vai para a auditoria.
            auditarFase("menstrual", textosAntes.menstrual(), textosDepois.menstrual(), c.getId());
            auditarFase("folicular", textosAntes.folicular(), textosDepois.folicular(), c.getId());
            auditarFase("ovulatória", textosAntes.ovulatoria(), textosDepois.ovulatoria(), c.getId());
            auditarFase("lútea", textosAntes.lutea(), textosDepois.lutea(), c.getId());
        }
        if (r.metaDoPeso() != null && r.metaDoPeso() != c.getMetaDoPeso()) {
            c.definirMetaDoPeso(r.metaDoPeso());
            auditoria.registrarEvento("CONSULTORIA_META_DO_PESO_ALTERADA", "CONSULTORIA", c.getId(),
                    "Alterou a meta do peso padrão dos alunos.");
        }
        if (r.mostrarViaOvertraining() != null) {
            c.definirMostrarViaOvertraining(r.mostrarViaOvertraining());
        }
        if (r.alunoTrocaLivre() != null && r.alunoTrocaLivre() != c.isAlunoTrocaLivre()) {
            c.definirAlunoTrocaLivre(r.alunoTrocaLivre());
            auditoria.registrarEvento("TROCA_LIVRE_DO_ALUNO_ALTERADA", "CONSULTORIA", c.getId(),
                    "Ligou ou desligou a troca livre de exercício pelo aluno.");
        }
        if (totais != c.getTotaisContam()) {
            c.definirTotaisContam(totais);
            auditoria.registrarEvento("TOTAIS_DO_TREINO_ALTERADOS", "CONSULTORIA", c.getId(),
                    "Alterou o que entra nos totais de volume e séries do treino.");
        }
        if (modo != c.getModoDoEditor()) {
            c.definirModoDoEditor(modo);
            auditoria.registrarEvento("CONSULTORIA_MODO_DO_EDITOR_ALTERADO", "CONSULTORIA", c.getId(),
                    "Alterou o modo padrão do editor de treino da consultoria.");
        }
        consultorias.saveAndFlush(c);
        if (r.atualizacoesPadrao() != null) {
            // Duas gravações da lista ao mesmo tempo: a segunda espera a primeira (a lista troca tudo, apaga e insere).
            consultorias.travar(c.getId());
            atualizacoes.definirPadrao(r.atualizacoesPadrao());
        }
        return resposta(c);
    }

    /** Opção da tela de Metodologias (V238), fora da Marca: quem a muda é quem edita metodologia, não só o Administrador. */
    @Transactional
    public ConsultoriaResponse alterarAlunosAnotamAquecimento(UUID consultoriaId, boolean anotam) {
        Consultoria c = buscar(consultoriaId);
        if (anotam != c.isAlunosAnotamAquecimento()) {
            c.definirAlunosAnotamAquecimento(anotam);
            auditoria.registrarEvento("ANOTACAO_DO_AQUECIMENTO_ALTERADA", "CONSULTORIA", c.getId(),
                    "Alterou se os alunos anotam aquecimento e feeder.");
            consultorias.saveAndFlush(c);
        }
        return resposta(c);
    }

    /** Ausente e JSON {@code null} mantêm (garantia 3.1: o app instalado não manda o campo); um dos dois nomes exatos grava; o resto é 422 sem repetir o valor. */
    private static Consultoria.ModoDoEditor modoDoPedido(Consultoria c, JsonNode valor) {
        if (valor == null || valor.isNull()) {
            return c.getModoDoEditor();
        }
        return Consultoria.ModoDoEditor.doJson(valor).orElseThrow(() -> new ValidacaoException("Confira o modo padrão do editor de treino.",
                "MARCA_INVALIDA", java.util.List.of(new ApiError.FieldError("modoDoEditor", "Escolha Simples ou Avançado."))));
    }

    /** Ausente mantém, JSON {@code null} volta a {@code TODAS}, um dos dois nomes exatos grava; o resto é 422 sem repetir o valor. */
    private static Consultoria.TotaisContam totaisDoPedido(Consultoria c, JsonNode valor) {
        if (valor == null) {
            return c.getTotaisContam();
        }
        if (valor.isNull()) {
            return Consultoria.TotaisContam.TODAS;
        }
        if (valor.isString()) {
            for (Consultoria.TotaisContam opcao : Consultoria.TotaisContam.values()) {
                if (opcao.name().equals(valor.asString())) {
                    return opcao;
                }
            }
        }
        throw new ValidacaoException("Confira o que entra nos totais do treino.", "MARCA_INVALIDA",
                java.util.List.of(new ApiError.FieldError("totaisContam", "Escolha todas as séries ou só as de trabalho.")));
    }

    /** Ausente mantém o gravado, JSON {@code null} tira o padrão, inteiro de 1 a 365 grava; o resto é 422 sem repetir o valor. */
    private static Integer diasDoPadrao(Consultoria c, JsonNode valor) {
        if (valor == null) {
            return c.getDiasAtualizacaoPadrao();
        }
        if (valor.isNull()) {
            return null;
        }
        if (valor.isIntegralNumber() && valor.canConvertToInt() && valor.intValue() >= 1 && valor.intValue() <= 365) {
            return valor.intValue();
        }
        throw new ValidacaoException("Confira o prazo da atualização.", "MARCA_INVALIDA",
                java.util.List.of(new ApiError.FieldError("diasAtualizacaoPadrao", "Use de 1 a 365 dias.")));
    }

    private void auditarFase(String fase, String antes, String depois, UUID consultoriaId) {
        if (!java.util.Objects.equals(antes, depois)) {
            auditoria.registrarEvento("TEXTO_DA_FASE_DO_CICLO_ALTERADO", "CONSULTORIA", consultoriaId,
                    "Alterou o texto da fase " + fase + " do ciclo.");
        }
    }

    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="MARCA_ALTERADA",entidade="CONSULTORIA",resumo="Alterou o modelo e as opções dos PDFs da consultoria.")
    public ConsultoriaResponse alterarDocumentosPdf(UUID consultoriaId, DocumentosPdfRequest r) {
        Consultoria c = buscar(consultoriaId);
        exigirMesmaVersao(c, r.versao());
        c.definirDocumentosPdf(r.modelo(), OpcoesPdf.validarParaGravar(r.opcoes()));
        consultorias.saveAndFlush(c);
        return resposta(c);
    }

    /**
     * Cada um dos três campos é independente: nulo (ausente) mantém o gravado, em branco apaga e preenchido valida e grava (como
     * telefone e data de nascimento do aluno). Recusa com 422 {@code MARCA_INVALIDA} e o campo em {@code fieldErrors}; nunca
     * repete o valor.
     */
    private static void conferirContato(Consultoria c, MarcaRequest r) {
        var erros = new ArrayList<ApiError.FieldError>();
        String whatsapp = c.getWhatsapp();
        if (r.whatsapp() != null) {
            try {
                whatsapp = Formatos.telefone(r.whatsapp());
            } catch (BadRequestException recusado) {
                erros.add(new ApiError.FieldError("whatsapp", recusado.getMessage()));
            }
        }
        String nome = c.getEmailRemetenteNome();
        if (r.emailRemetenteNome() != null) {
            nome = emBrancoViraNulo(r.emailRemetenteNome());
            if (nome != null && !RemetenteDaConsultoria.nomeValido(nome)) {
                erros.add(new ApiError.FieldError("emailRemetenteNome", "O nome do remetente pode ter até "
                        + EnviadorDeEmail.NOME_REMETENTE_MAXIMO + " caracteres, sem quebra de linha, < >, aspas, barra invertida ou caractere de controle."));
            }
        }
        String responderPara = c.getEmailResponderPara();
        if (r.emailResponderPara() != null) {
            responderPara = emBrancoViraNulo(r.emailResponderPara());
            if (responderPara != null && !RemetenteDaConsultoria.enderecoValido(responderPara)) {
                erros.add(new ApiError.FieldError("emailResponderPara", "E-mail inválido."));
            }
        }
        var redes = c.redesSociais();
        if (r.redesSociais() != null) {
            for (RedesSociais.Rede rede : RedesSociais.Rede.values()) {
                String bruto = r.redesSociais().de(rede);
                if (bruto == null) {
                    continue; // nulo mantém o gravado
                }
                try {
                    redes.put(rede, RedesSociais.link(rede, bruto)); // em branco vira nulo e apaga
                } catch (RedesSociais.RedeInvalidaException recusada) {
                    erros.add(new ApiError.FieldError("redesSociais." + rede.name().toLowerCase(java.util.Locale.ROOT), recusada.getMessage()));
                }
            }
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os campos de contato.", "MARCA_INVALIDA", erros);
        }
        c.definirContato(whatsapp, nome, responderPara);
        c.definirRedes(redes);
    }

    private static String emBrancoViraNulo(String texto) {
        return texto == null || texto.isBlank() ? null : texto.strip();
    }

    /**
     * Aceita só PNG e JPEG conferindo os bytes (o Content-Type declarado não conta). SVG é recusado: pode levar script.
     */
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="LOGO_ALTERADA",entidade="CONSULTORIA",resumo="Alterou a logo da consultoria.")
    public MarcaPublica enviarLogo(UUID consultoriaId, byte[] bytes, boolean escura) {
        if (bytes == null || bytes.length == 0) {
            throw arquivoInvalido("Envie um arquivo PNG ou JPEG.");
        }
        if (bytes.length > LOGO_MAXIMO_BYTES) {
            throw arquivoInvalido("A logo pode ter no máximo 512 KB.");
        }
        String tipo = tipoPelosBytes(bytes).orElseThrow(() -> arquivoInvalido("A logo precisa ser PNG ou JPEG."));
        byte[] guardar = bytes;
        if ("image/png".equals(tipo)) {
            if (!ladosDoPngCabem(bytes)) {
                throw arquivoInvalido("A logo precisa ter no máximo " + LOGO_LADO_MAXIMO + " px de largura e de altura.");
            }
            // Como o JPEG: a logo é pública, então texto, EXIF e o que vier depois do IEND saem.
            try {
                guardar = PngSemMetadados.limpar(bytes);
            } catch (IllegalArgumentException invalido) {
                throw arquivoInvalido("A logo PNG precisa estar inteira.");
            }
        } else {
            // O JPEG é regravado sem EXIF, GPS, miniatura nem comentários: a logo é pública.
            try {
                guardar = br.com.treinos.api.fotos.JpegSemMetadados.limpar(bytes, LOGO_LADO_MAXIMO);
            } catch (IllegalArgumentException invalido) {
                throw arquivoInvalido("A logo JPEG precisa estar inteira e ter no máximo " + LOGO_LADO_MAXIMO + " px de largura e de altura.");
            }
        }
        exigirExiste(consultoriaId);
        logos.gravar(consultoriaId, guardar, tipo, escura);
        return MarcaPublica.de(buscar(consultoriaId));
    }

    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="LOGO_REMOVIDA",entidade="CONSULTORIA",resumo="Removeu a logo da consultoria.")
    public MarcaPublica removerLogo(UUID consultoriaId, boolean escura) {
        exigirExiste(consultoriaId);
        logos.remover(consultoriaId, escura);
        return MarcaPublica.de(buscar(consultoriaId));
    }

    @Transactional(readOnly = true)
    public Optional<LogoRepositorio.Logo> logoPublica(UUID consultoriaId, boolean escura) {
        return escura ? logos.lerEscura(consultoriaId) : logos.ler(consultoriaId);
    }

    /** Largura e altura vêm do chunk IHDR, que a assinatura PNG exige logo depois dela (bytes 16 a 23). Zero ou acima do limite recusa. */
    static boolean ladosDoPngCabem(byte[] b) {
        return ladosDoPngCabem(b, LOGO_LADO_MAXIMO);
    }

    /** Também usada pelas imagens do questionário, com o limite delas. */
    public static boolean ladosDoPngCabem(byte[] b, int ladoMaximo) {
        if (b.length < 24 || b[12] != 'I' || b[13] != 'H' || b[14] != 'D' || b[15] != 'R') {
            return false;
        }
        long largura = inteiro(b, 16);
        long altura = inteiro(b, 20);
        return largura >= 1 && altura >= 1 && largura <= ladoMaximo && altura <= ladoMaximo;
    }

    private static long inteiro(byte[] b, int i) {
        return ((long) (b[i] & 0xFF) << 24) | ((b[i + 1] & 0xFF) << 16) | ((b[i + 2] & 0xFF) << 8) | (b[i + 3] & 0xFF);
    }

    public static Optional<String> tipoPelosBytes(byte[] b) {
        if (b.length >= PNG.length && java.util.Arrays.equals(java.util.Arrays.copyOf(b, PNG.length), PNG)) {
            return Optional.of("image/png");
        }
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return Optional.of("image/jpeg");
        }
        return Optional.empty();
    }

    private static void exigirMesmaVersao(Consultoria c, Long versao) {
        if (!c.getVersao().equals(versao)) {
            throw new ConflictException("Outra pessoa ou aba alterou a marca. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
    }

    private ConsultoriaResponse resposta(Consultoria c) {
        return new ConsultoriaResponse(MarcaPublica.de(c), c.getVersao(), c.getDiasAtualizacaoPadrao(), ciclo.textos(c.getId()),
                c.getMetaDoPeso(), c.getWhatsapp(), c.getEmailRemetenteNome(), c.getEmailResponderPara(),
                RedesSociaisDto.de(c.redesSociais()), c.isMostrarViaOvertraining(), c.getTotaisContam(), c.isAlunoTrocaLivre(), c.getModoDoEditor(),
                atualizacoes.padrao(), c.isAlunosAnotamAquecimento());
    }

    private Consultoria buscar(UUID consultoriaId) {
        return consultorias.findById(consultoriaId)
                .orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
    }

    /**
     * Confere sem carregar a entidade: o SQL da logo roda antes da primeira leitura, então a {@link Consultoria} lida
     * depois já vem com o tipo e a versão novos.
     */
    private void exigirExiste(UUID consultoriaId) {
        if (!consultorias.existsById(consultoriaId)) {
            throw new NaoEncontradoException("Consultoria não encontrada.");
        }
    }

    private static ApiException arquivoInvalido(String mensagem) {
        return new ArquivoInvalidoException(mensagem);
    }

    static final class ArquivoInvalidoException extends ApiException {
        private static final long serialVersionUID = 1L;

        ArquivoInvalidoException(String mensagem) {
            super(HttpStatus.BAD_REQUEST, mensagem, "ARQUIVO_INVALIDO");
        }
    }
}
