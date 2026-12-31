package br.com.treinos.api.comunidade.dto;

import br.com.treinos.api.gamificacao.GamificacaoDtos.PatenteDto;
import br.com.treinos.api.gamificacao.regras.Emblema;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.Page;

import br.com.treinos.api.fotos.SessaoMidiaDtos.PedidoDeVideo;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public final class ComunidadeDtos {
    private ComunidadeDtos() {}

    /**
     * {@code playlistId} (V088): a playlist do aulão ("coleção" na tela); nulo = sem playlist. Id que não é da consultoria é 422 no
     * campo. A posição na playlist não vem do corpo: o aulão novo ou movido vai para o fim, e editar sem trocar de playlist a mantém.
     */
    public record CriarAulaRequest(
            @NotBlank @Size(max = 120) String titulo,
            @Size(max = 4000) String descricao,
            @NotBlank @Size(max = 500) String videoUrl,
            UUID playlistId,
            Boolean publicada,
            UUID capaId) {}

    /** {@code capaId}: a capa enviada pela equipe (bytes em {@code .../capas/{id}}); nulo = sem capa. {@code ordem}: posição na playlist. */
    public record AulaResumo(
            UUID id,
            String titulo,
            String descricao,
            String videoUrl,
            UUID capaId,
            UUID playlistId,
            int ordem,
            boolean publicada,
            Instant criadaEm,
            long totalComentarios) {}

    /** Corpo do {@code POST}/{@code PUT /comunidade/playlists}; 1 a 60 caracteres depois do strip (o serviço confere). */
    public record PlaylistRequest(@NotNull @Size(max = 200) String nome) {}

    /** Playlist ("coleção" na tela); {@code totalAulas} conta todos os aulões para a equipe e só os publicados para o aluno. */
    public record PlaylistResumo(UUID id, String nome, int ordem, long totalAulas) {}

    /** Nova ordem, do primeiro ao último: tem de trazer todos os ids da lista, sem repetir (senão 409 {@code CONFLITO_EDICAO}). */
    public record OrdemRequest(@NotNull @Size(min = 1, max = 500) List<@NotNull UUID> ids) {}

    /** Põe de 1 a 100 aulões na playlist (no fim, na ordem enviada); {@code playlistId} nulo tira todos da playlist. */
    public record AulasEmLoteRequest(@NotNull @Size(min = 1, max = 100) List<@NotNull UUID> aulaIds, UUID playlistId) {}

    /** Limite do comentário (aula e mural), em unidades UTF-16 ({@code String.length()}: o emoji vale 2) depois do strip. */
    public static final int LIMITE_DO_COMENTARIO = 280;

    public record ComentarioRequest(@NotBlank @Size(max = LIMITE_DO_COMENTARIO) String texto) {
        /** O strip vem antes da validação: o limite vale para o texto que fica gravado. A coluna segue em 2000 (comentário antigo não é cortado). */
        public ComentarioRequest {
            texto = texto == null ? null : texto.strip();
        }
    }

    /** Uma página de comentários (mesmo formato de /atualizacoes/pagina); total conta só os visíveis. */
    public record PaginaDeComentarios(List<ComentarioResponse> itens, long total) {}

    public record ApelidoRequest(String apelido) {

        /** O apelido é dado do aluno: o {@code toString} não o mostra. */
        @Override
        public String toString() {
            return "ApelidoRequest[...]";
        }
    }

    /**
     * {@code autorNome} já vem montado pelo servidor (V085): para outro ALUNO, o nome pela escolha do autor ({@code exibicaoDoNome}:
     * só o primeiro nome por padrão) e {@code autorApelido} nulo, porque o apelido já entrou no nome; para a EQUIPE, o nome completo.
     * {@code autorApelido} (só para a equipe) é o apelido atual do aluno autor (lido na hora, não é cópia); nulo se não houver ou se o autor é da equipe.
     * {@code autorEhAluno}: aluno ativo, não anonimizado, da consultoria (o perfil dele abre); equipe e conta encerrada, falso.
     * {@code daEquipe}: o autor comentou como equipe (gravado na hora; não muda se o autor deixar a equipe).
     */
    public record ComentarioResponse(
            UUID id,
            UUID autorId,
            String autorNome,
            String autorApelido,
            boolean autorEhAluno,
            String autorFotoUrl,
            String texto,
            Instant criadoEm,
            boolean daEquipe) {}

    /**
     * {@code tipo} ausente = {@code CONVERSA}. {@code videoUrl} só no tipo {@code VIDEO} (equipe); {@code fotoIds} só do aluno
     * (0 a 4, enviadas antes por {@code POST /aluno/comunidade/mural/fotos}); {@code capaId} só no {@code VIDEO} (enviada por
     * {@code POST /comunidade/capas}); {@code opcoes}, {@code variasRespostas} e {@code encerraEm} só na {@code ENQUETE}, que é
     * da equipe. Os limites e as regras por tipo e papel são do serviço (422 {@code POST_INVALIDO} no campo); aqui só um teto
     * para não ler corpo enorme.
     */
    public record CriarPostRequest(
            @Size(max = 20) String tipo,
            @NotBlank @Size(max = 2000) String texto,
            @Size(max = 500) String videoUrl,
            @Size(max = 20) List<UUID> fotoIds,
            UUID capaId,
            @Size(max = 20) List<@Size(max = 500) String> opcoes,
            Boolean variasRespostas,
            Instant encerraEm,
            UUID podId) {}

    /**
     * Pod (V082): grupo pequeno com mural próprio. {@code membros} é a contagem; {@code temMenor} só diz se algum membro nasceu
     * depois de 18 anos atrás (sem nome nem idade; quem não tem data de nascimento não conta). Nunca lista de membros.
     * {@code publicacoes} é quantos posts o grupo tem (inclusive ocultos), todos apagados junto se o grupo for excluído.
     */
    public record PodResumo(UUID id, String nome, long membros, boolean temMenor, long publicacoes, Instant criadoEm) {}

    /** Corpo do {@code POST}/{@code PUT /comunidade/pods}; 2 a 40 caracteres depois do strip (o serviço confere). */
    public record PodRequest(@NotNull @Size(max = 200) String nome) {}

    /** Corpo do {@code PUT /alunos/{id}/pod}: {@code podId} nulo tira o aluno do pod. */
    public record AtribuirPodRequest(UUID podId) {}

    /** O pod do próprio aluno, como a tela dele precisa: só id e nome, nunca os colegas. */
    public record PodDoAluno(UUID id, String nome) {}

    /** O pod do aluno na exportação: só o nome, nunca a lista de membros (dado de terceiros). */
    public record PodExportado(String nome) {}

    /** Id da foto pendente que acabou de ser enviada. */
    public record FotoCriada(UUID id) {}

    /** Id da capa pendente que acabou de ser enviada; vai em {@code capaId} do aulão ou do post de vídeo. */
    public record CapaCriada(UUID id) {}

    public record DenunciaRequest(@NotBlank @Size(max = 20) String motivo) {}

    /** As duas chaves do treinador (C9). */
    public record ConfiguracaoRequest(@NotNull Boolean alunosPublicam, @NotNull Boolean alunosAnexamFotos) {}

    public record ConfiguracaoResponse(boolean alunosPublicam, boolean alunosAnexamFotos) {}

    /**
     * O que o aluno precisa saber: se publica, se pode anexar foto (sem dizer o motivo, que pode ser a idade) e o pod dele
     * ({@code pod} nulo = sem pod; lido do banco a cada requisição).
     */
    public record ConfiguracaoDoAluno(boolean alunosPublicam, boolean podeAnexarFoto, PodDoAluno pod) {}

    /** Corpo do {@code PUT .../votos}: o conjunto de opções escolhidas (vazio retira o voto). */
    public record VotoRequest(List<UUID> opcaoIds) {}

    /**
     * A enquete no mural. {@code encerrada} já considera {@code encerraEm}; {@code meusVotos} são as opções que o próprio usuário
     * escolheu; {@code participantes} são os usuários distintos que votaram (não a soma dos votos das opções).
     */
    public record EnqueteResponse(
            boolean variasRespostas,
            boolean encerrada,
            Instant encerraEm,
            List<OpcaoDaEnquete> opcoes,
            List<UUID> meusVotos,
            long participantes) {}

    /** {@code votantesAmostra}: até 3 votantes, os mais recentes da opção (para as mini-fotos). */
    public record OpcaoDaEnquete(UUID id, String texto, long votos, List<VotanteDaAmostra> votantesAmostra) {}

    /**
     * {@code nome} já montado pelo servidor (para aluno, pela escolha do votante e com {@code apelido} sempre nulo; para a equipe,
     * nome completo e apelido). {@code temFoto} segue a mesma regra de {@code GET .../perfis/{autorId}/foto}; sem foto o app mostra as iniciais.
     */
    public record VotanteDaAmostra(UUID autorId, String nome, @JsonInclude(JsonInclude.Include.NON_NULL) String apelido, boolean temFoto) {}

    /** O painel "Mostrar votos": a pergunta, os participantes únicos, a contagem por opção e a página de votantes. */
    public record VotosDaEnquete(String pergunta, long participantes, List<OpcaoComVotos> opcoes, PaginaDeVotantes votantes) {}

    public record OpcaoComVotos(UUID opcaoId, String texto, long votos) {}

    /** Uma linha por voto (ordem {@code votadoEm desc, id}); {@code total} conta os votos do filtro, não os participantes. */
    public record PaginaDeVotantes(List<Votante> itens, long total) {}

    /**
     * Voto identificado: {@code nome} já montado pelo servidor (aluno visto por aluno: pela escolha do votante e {@code apelido}
     * sempre ausente; equipe vendo aluno: nome completo e o {@code apelido} atual à parte, que some se não há ou se o aluno é inativo); {@code votadoEm} é o horário em que ESTA opção foi escolhida (o do voto vigente).
     */
    public record Votante(
            UUID autorId,
            UUID opcaoId,
            String nome,
            @JsonInclude(JsonInclude.Include.NON_NULL) String apelido,
            boolean temFoto,
            Instant votadoEm,
            boolean ehVoce) {}

    /**
     * {@code autorEhAluno} como em {@link ComentarioResponse}: só aluno ativo abre o perfil. {@code fotos} são ids, na ordem
     * (os bytes vêm de {@code .../mural/fotos/{id}}) e {@code medidasDasFotos} traz a medida de cada uma. {@code capaId} (só no {@code VIDEO}; nulo sem capa) abre em
     * {@code .../comunidade/capas/{id}}. {@code enquete} só vem no tipo {@code ENQUETE} (nulo nos outros). {@code reacoes} conta
     * por código ({@code CURTIR}, {@code FORCA}, {@code FOGO}, {@code PALMAS}, {@code RISO}) e {@code minhasReacoes} lista os
     * códigos que o próprio usuário deu. {@code respondida} só vale em {@code DUVIDA}: existe comentário visível
     * da equipe. {@code denuncias} é a contagem e só sai na rota da equipe (o aluno nunca a vê: o campo some do JSON).
     */
    public record MuralPostResponse(
            UUID id,
            UUID autorId,
            String autorNome,
            String autorApelido,
            boolean autorEhAluno,
            String autorFotoUrl,
            String texto,
            String tipo,
            String videoUrl,
            UUID capaId,
            List<UUID> fotos,
            List<MedidaDaFoto> medidasDasFotos,
            EnqueteResponse enquete,
            boolean respondida,
            boolean fixado,
            Instant criadoEm,
            UUID podId,
            String podNome,
            Map<String, Long> reacoes,
            List<String> minhasReacoes,
            long totalComentarios,
            @JsonInclude(JsonInclude.Include.NON_NULL) Long denuncias) {}

    /** A página do mural da equipe: os campos da página do Spring ({@code content}, {@code totalElements}…) e {@code lidoEm}. */
    public record PaginaDoMural(@JsonUnwrapped Page<MuralPostResponse> pagina, Instant lidoEm) {}

    /** Medida em px de uma foto do post (mesma ordem de {@code fotos}); nulas em foto antiga. */
    public record MedidaDaFoto(UUID id, Integer largura, Integer altura) {}

    /** Conquista no perfil: a do próprio aluno ({@link ConquistaResponse}) ou a que um colega vê ({@link ConquistaDoColega}). */
    public sealed interface ConquistaDoPerfil permits ConquistaResponse, ConquistaDoColega {}

    public record ConquistaResponse(
            UUID id,
            String tipo,
            String titulo,
            String descricao,
            String familia,
            int grau,
            String raridade,
            Instant conquistadaEm) implements ConquistaDoPerfil {

        public static ConquistaResponse de(UUID id, Emblema e, Instant conquistadaEm) {
            return new ConquistaResponse(id, e.name(), e.titulo(), e.descricao(), e.familia().name(), e.grau(), e.raridade().name(),
                    conquistadaEm);
        }
    }

    /** A conquista vista por outro aluno: sem id e sem horário (o instante exato mostraria quando o colega abriu o app). */
    public record ConquistaDoColega(String tipo, String titulo, String descricao, String familia, int grau, String raridade)
            implements ConquistaDoPerfil {

        public static ConquistaDoColega de(Emblema e) {
            return new ConquistaDoColega(e.name(), e.titulo(), e.descricao(), e.familia().name(), e.grau(), e.raridade().name());
        }
    }

    /**
     * Perfil de um colega (só aluno ativo da mesma consultoria). Reservado ({@code reservado = true}) e visto por outro aluno, só
     * saem {@code autorId}, {@code nome}, {@code apelido}, {@code ehVoce} e {@code reservado}: o resto fica nulo e sai do JSON
     * (patente, conquistas, destaques, cor, moldura, foto, atividade e recordes; decisão 3). {@code nome} já vem montado pela escolha do
     * aluno ({@code exibicaoDoNome}, V085) e {@code apelido} é sempre nulo (entrou no nome). Visível, ou o próprio aluno, traz tudo.
     * {@code redes} (V129) só sai a outro aluno quando o dono ligou "Mostrar minhas redes no meu perfil da Comunidade" e o perfil
     * não está reservado (o próprio aluno sempre as vê); sem rede preenchida, ou sem a opção, o campo fica AUSENTE (nunca {@code {}}).
     * Nunca telefone, e-mail, data de nascimento, medidas, dieta ou dado de saúde.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PerfilResponse(
            UUID autorId,
            String nome,
            @JsonInclude(JsonInclude.Include.ALWAYS) String apelido,
            boolean ehVoce,
            boolean reservado,
            Integer treinosConcluidos,
            PatenteDto patente,
            List<ConquistaDoPerfil> conquistas,
            List<DestaqueDoPerfil> destaques,
            String cor,
            String moldura,
            Boolean temFoto,
            AtividadeRecente atividade,
            List<RecordeDoColega> recordes,
            RedesDoColega redes,
            List<br.com.treinos.api.gamificacao.GamificacaoDtos.TemporadaDoColega> temporadas,
            br.com.treinos.api.gamificacao.GamificacaoDtos.MolduraDoColega molduraDaTemporada,
            List<MedalhaResponse> medalhas,
            Integer semanasSeguidas,
            br.com.treinos.api.gamificacao.GamificacaoDtos.RankingNoPerfil ranking,
            List<RecordeDoColega> maisFortes,
            br.com.treinos.api.gamificacao.regras.EstiloDoElo estiloDoElo) {

        /** A resposta de quem não pode ver mais que o nome e o apelido. */
        public static PerfilResponse soONome(UUID autorId, String nome, String apelido) {
            return new PerfilResponse(autorId, nome, apelido, false, true, null, null, null, null, null, null, null, null, null, null,
                    null, null, null, null, null, null, null);
        }
    }

    /**
     * Redes do aluno no perfil da Comunidade, no formato de Meus dados: {@code instagram} e {@code tiktok} só o usuário, as outras
     * o link https normalizado; só as preenchidas saem. Dado pessoal: o {@code toString} não mostra nada.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record RedesDoColega(String instagram, String tiktok, String youtube, String facebook, String linkedin, String telegram) {

        /** Nulo quando nenhuma rede está preenchida (o campo some do JSON). */
        public static RedesDoColega de(br.com.treinos.api.alunos.Aluno a) {
            var redes = new RedesDoColega(a.getInstagram(), a.getTiktok(), a.getYoutube(), a.getFacebook(), a.getLinkedin(), a.getTelegram());
            return redes.equals(new RedesDoColega(null, null, null, null, null, null)) ? null : redes;
        }

        @Override
        public String toString() {
            return "RedesDoColega[...]";
        }
    }

    /** Emblema fixado no topo do perfil: o que a tela precisa para desenhar. */
    public record DestaqueDoPerfil(String tipo, String titulo, String familia, int grau, String raridade) {}

    /** Última conquista: o emblema e o dia (Brasília), nunca a hora. */
    public record ConquistaRecente(String tipo, String titulo, String familia, int grau, String raridade, java.time.LocalDate data) {}

    /** Atividade recente (decisão 8): só datas. Nada de nome do treino, exercício, carga, duração, horário ou plano. */
    public record AtividadeRecente(List<java.time.LocalDate> diasTreinadosUltimos30, List<ConquistaRecente> ultimasConquistas) {}

    /** Maior carga levantada num exercício (kg, como o {@code RecordesService} calcula): sem data, série nem treino. */
    public record RecordeDoColega(String exercicio, java.math.BigDecimal carga) {}

    /** Um recorde do próprio aluno que pode ir para o destaque. */
    public record RecordeDisponivel(UUID exercicioId, String nome, java.math.BigDecimal carga) {}

    /** {@code escolhidos}: os destacados que ainda têm recorde; vazio = automático. {@code opcoes}: da maior carga para a menor. */
    public record PerfilRecordesResponse(List<UUID> escolhidos, List<RecordeDisponivel> opcoes) {}

    /** Até 3, sem repetir, cada um com recorde; vazio ou ausente volta ao automático. */
    public record PerfilRecordesRequest(List<UUID> exercicios) {}

    /**
     * Item da lista de colegas visíveis (decisão 12). {@code autorId} é o id de usuário que o mural expõe; {@code nome} já montado
     * pela escolha do colega ({@code exibicaoDoNome}) e {@code apelido} sempre nulo.
     */
    public record ColegaDaLista(UUID autorId, String nome, String apelido, PatenteDto patente, boolean temFoto,
                                br.com.treinos.api.gamificacao.regras.EstiloDoElo estiloDoElo) {}

    public record PaginaDeColegas(List<ColegaDaLista> itens, long total) {}

    /**
     * Preferências do próprio perfil ({@code GET}/{@code PUT /aluno/comunidade/perfil}). {@code perfilReservado} é a escolha
     * explícita (nulo = não escolheu); {@code reservadoEfetivo} já aplica a regra da idade; {@code destaques} são nomes de
     * {@code TipoConquista} na ordem escolhida (até 4); {@code cor} e {@code moldura} saem sempre preenchidas (o padrão quando
     * o aluno não escolheu); {@code opcoesDeDestaque} são as conquistas que o aluno já ganhou.
     */
    public record PerfilPreferenciasResponse(
            Boolean perfilReservado,
            boolean reservadoEfetivo,
            List<String> destaques,
            String cor,
            String moldura,
            List<ConquistaResponse> opcoesDeDestaque,
            String exibicaoDoNome) {}

    /**
     * Substitui as quatro preferências de uma vez: {@code perfilReservado} é obrigatório e vem como {@code true}, {@code false}
     * ou {@code null} explícito (volta à regra da idade); campo ausente = 422, para um corpo incompleto não devolver sem querer
     * um perfil reservado à regra da idade (que pode mostrá-lo). Por isso é um {@code JsonNode}: ausente chega como Java nulo e o
     * {@code null} do JSON como {@code NullNode}. {@code destaques} nulo ou vazio limpa, {@code cor} e {@code moldura} nulos voltam
     * ao padrão. {@code exibicaoDoNome} também é um {@code JsonNode}: AUSENTE = não muda a escolha gravada (um corpo sem o campo não
     * apaga a escolha em silêncio); {@code null} explícito ou texto em branco = volta a {@code NOME}; fora de {@code NOME},
     * {@code NOME_COMPLETO}, {@code APELIDO} e {@code NOME_E_APELIDO} (ou de outro tipo que texto) = 422 {@code PERFIL_INVALIDO}.
     * Nunca traz data de nascimento.
     */
    public record PerfilPreferenciasRequest(
            JsonNode perfilReservado,
            @Size(max = 10) List<@Size(max = 40) String> destaques,
            @Size(max = 20) String cor,
            @Size(max = 20) String moldura,
            JsonNode exibicaoDoNome) {}

    /**
     * Preferências do perfil na exportação LGPD (sem a data de nascimento, que sai no cadastro); {@code exibicaoDoNome} nulo = não escolheu;
     * {@code mostrarRedesNaComunidade} é a opção de Meus dados (V129; as redes em si saem no cadastro).
     */
    public record PerfilExportado(Boolean perfilReservado, List<String> destaques, String cor, String moldura, String exibicaoDoNome,
                                  boolean mostrarRedesNaComunidade, List<UUID> recordesEmDestaque) {}

    /** Tudo o que o aluno escreveu ou marcou na comunidade (exportação LGPD). Inclui o que a moderação ocultou. */
    public record ComunidadeExportada(
            String apelido,
            PerfilExportado perfil,
            PodExportado pod,
            List<PostExportado> posts,
            List<ComentarioExportado> comentariosDeAulas,
            List<ComentarioExportado> comentariosDoMural,
            List<ReacaoExportada> reacoes,
            List<VotoExportado> votos,
            List<FotoExportada> fotos,
            List<DenunciaExportada> denuncias,
            List<ConquistaResponse> conquistas,
            boolean truncado,
            List<DesafioExportado> desafios,
            List<TentativaExportada> tentativasDeCampeonato,
            List<MedalhaResponse> medalhas) {}

    /**
     * Desafio a que o aluno aderiu; {@code treinos} (Constância) e {@code posicao} nulos até o resultado ser fechado;
     * {@code mostrarVideo} é a opção dele no campeonato de marca.
     */
    public record DesafioExportado(String titulo, Instant aderiuEm, Integer treinos, Integer posicao, String tipo, boolean mostrarVideo) {}

    /** Uma tentativa do aluno na exportação LGPD; o vídeo não sai. */
    public record TentativaExportada(String campeonato, BigDecimal cargaKg, int repeticoes, BigDecimal cargaValidadaKg,
                                     Integer repeticoesValidadas, String situacao, String motivo, String observacao, Instant enviadaEm,
                                     Instant decididaEm) {}

    // ---- Desafios (V218) ----

    /**
     * Validado no serviço (422 {@code DESAFIO_INVALIDO} por campo); {@code podId} nulo = todos os alunos. {@code tipo} nulo =
     * {@code CONSTANCIA}, que ignora os campos de marca. Na {@code MARCA}, {@code descricao} são as regras de execução (obrigatórias),
     * {@code empate} é opcional e {@code tentativasMaximas} nulo = 3.
     */
    public record DesafioRequest(String titulo, String descricao, String premio, String empate, java.time.LocalDate inicio,
                                 java.time.LocalDate fim, UUID podId, String tipo, UUID exercicioId, String criterio,
                                 BigDecimal cargaDefinidaKg, Integer tentativasMaximas, Boolean placarEscondido, Boolean separaPorSexo) {}

    public record RevisaoDoDesafioRequest(String texto) {}

    /**
     * {@code voce}: a linha é do aluno que pediu (sempre falso para a equipe). Constância traz {@code treinos}; Marca, a marca, a
     * categoria (só quando separa por sexo e o cadastro tem) e {@code videoTentativaId} quando quem pede pode ver o vídeo.
     */
    public record Colocado(int posicao, String nome, @JsonInclude(JsonInclude.Include.NON_NULL) Integer treinos, boolean voce,
                           @JsonInclude(JsonInclude.Include.NON_NULL) BigDecimal cargaKg,
                           @JsonInclude(JsonInclude.Include.NON_NULL) Integer repeticoes,
                           @JsonInclude(JsonInclude.Include.NON_NULL) String categoria,
                           @JsonInclude(JsonInclude.Include.NON_NULL) Integer posicaoCategoria,
                           @JsonInclude(JsonInclude.Include.NON_NULL) UUID videoTentativaId) {}

    /** As regras do campeonato de marca; {@code criterio}: {@code CARGA} ou {@code REPETICOES} (com {@code cargaDefinidaKg}). */
    public record MarcaDoDesafio(UUID exercicioId, String exercicioNome, String criterio, BigDecimal cargaDefinidaKg,
                                 int tentativasMaximas, boolean placarEscondido, boolean separaPorSexo) {}

    /** Treino fora do placar por não haver o horário da conclusão (gravado sem transição ou anterior à V260), para a equipe conferir. */
    public record ParaConferir(String nome, java.time.LocalDate data) {}

    /**
     * {@code situacao}: {@code RASCUNHO, AGENDADO, EM_ANDAMENTO, PROVISORIO} (Constância) ou {@code EM_VALIDACAO} (Marca),
     * {@code ENCERRADO, CANCELADO}. Datas no horário de Brasília; treino sincronizado ou tentativa que chega depois de
     * {@code sincronizaAte} não conta. {@code placar} vazio para o aluno que não aderiu e, no placar escondido, até o resultado.
     * {@code marca}, {@code podeParticipar}, {@code mostrarVideo} e {@code minhasTentativas} só na Marca (os três últimos, para o
     * aluno); {@code paraValidar} e {@code semSexo} só na Marca, para a equipe. {@code paraConferir} sempre vazio para o aluno.
     */
    public record DesafioResponse(UUID id, String titulo, String descricao, String premio, String empate, java.time.LocalDate inicio,
                                  java.time.LocalDate fim, Instant sincronizaAte, UUID podId, String podNome, String situacao,
                                  int participantes, boolean participando, List<Colocado> placar, Instant premioEntregueEm,
                                  String revisao, List<ParaConferir> paraConferir, String tipo,
                                  @JsonInclude(JsonInclude.Include.NON_NULL) MarcaDoDesafio marca,
                                  @JsonInclude(JsonInclude.Include.NON_NULL) Boolean podeParticipar,
                                  @JsonInclude(JsonInclude.Include.NON_NULL) Boolean mostrarVideo,
                                  @JsonInclude(JsonInclude.Include.NON_NULL) List<TentativaResponse> minhasTentativas,
                                  @JsonInclude(JsonInclude.Include.NON_NULL) Integer paraValidar,
                                  @JsonInclude(JsonInclude.Include.NON_NULL) Integer semSexo) {}

    // ---- Campeonato de marca (V245) ----

    public record ParticipacaoRequest(Boolean aceitouRegras) {}

    public record MostrarVideoRequest(Boolean mostrar) {}

    /** O vídeo vai depois, direto ao bucket, como o do treino. */
    public record EnvioDeTentativaRequest(BigDecimal cargaKg, Integer repeticoes, PedidoDeVideo video) {}

    /** Nulo = como o aluno enviou; diferente = corrigir e validar (o enviado fica). */
    public record ValidarTentativaRequest(BigDecimal cargaKg, Integer repeticoes) {}

    public record RecusarTentativaRequest(String motivo, String observacao) {}

    /** {@code situacao}: {@code ENVIANDO, AGUARDANDO, VALIDADA, RECUSADA}; o que se envia fica, e a correção vem nas validadas. */
    public record TentativaResponse(UUID id, String situacao, BigDecimal cargaKg, int repeticoes, BigDecimal cargaValidadaKg,
                                    Integer repeticoesValidadas, String motivo, String observacao, Instant enviadaEm, Instant decididaEm,
                                    boolean temVideo) {}

    /**
     * Uma tentativa na fila "Para validar", com o que o treinador precisa ao lado do vídeo. {@code lesaoAtiva} só para quem lê dado
     * sensível (ausente para os demais); {@code anteriores} são as outras tentativas do aluno no campeonato.
     */
    public record TentativaParaValidar(UUID id, UUID desafioId, String titulo, String regras, String exercicioNome, String criterio,
                                       BigDecimal cargaDefinidaKg, UUID alunoId, String alunoNome, BigDecimal cargaKg, int repeticoes,
                                       Instant enviadaEm, @JsonInclude(JsonInclude.Include.NON_NULL) Boolean lesaoAtiva,
                                       List<TentativaResponse> anteriores) {}

    public record FilaDeValidacao(int total, List<TentativaParaValidar> itens) {}

    /** Medalha de campeonato; {@code categoria}: {@code GERAL, MASCULINO, FEMININO}. */
    public record MedalhaResponse(String titulo, java.time.LocalDate data, int posicao, String categoria) {}

    /** {@code podId} nulo = mural geral. */
    public record PostExportado(UUID id, String tipo, String texto, String videoUrl, boolean fixado, boolean oculto, Instant criadoEm,
                                UUID podId) {}

    /** Foto enviada pelo aluno, só metadados (a imagem não sai); {@code postId} nulo = ainda pendente. */
    public record FotoExportada(UUID id, UUID postId, int tamanho, Instant criadoEm) {}

    /** Denúncia que o próprio aluno fez. */
    public record DenunciaExportada(UUID postId, String motivo, Instant criadoEm) {}

    /** {@code alvoId} é a aula ou o post comentado. */
    public record ComentarioExportado(UUID id, UUID alvoId, String texto, boolean oculto, Instant criadoEm) {}

    public record ReacaoExportada(UUID postId, String codigo, Instant criadoEm) {}

    /** Voto do próprio aluno numa enquete: a opção escolhida e o horário em que a escolheu. */
    public record VotoExportado(UUID postId, UUID opcaoId, String opcaoTexto, Instant votadoEm) {}
}
