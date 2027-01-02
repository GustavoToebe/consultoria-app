package br.com.treinos.api.conversas;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.conversas.ConversasDtos.MensagemResponse;
import br.com.treinos.api.conversas.ConversasDtos.Origem;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoDaMensagem;
import br.com.treinos.api.conversas.ConversasDtos.Tipo;
import br.com.treinos.api.conversas.MidiaDtos.EnviarMidiaRequest;
import br.com.treinos.api.conversas.MidiaDtos.EnvioIniciado;
import br.com.treinos.api.conversas.MidiaDtos.LinkDeMidia;
import br.com.treinos.api.fotos.ArmazenamentoDeFotos;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import br.com.treinos.api.whatsapp.MetaCliente;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * Abrir e enviar arquivo numa conversa. Quem vê é o {@link ConversasService} (404 para quem não vê) e toda escrita trava a
 * consultoria por ele. O app sobe o arquivo direto ao bucket (a API limita o corpo); só o {@code concluir} confere, tira os
 * metadados e põe na fila. Bucket e Meta sempre fora de transação.
 */
@Service
public class MidiaDasConversas {

    private static final Logger LOG = LoggerFactory.getLogger(MidiaDasConversas.class);
    private static final Duration VALIDADE_DO_ENVIO = Duration.ofMinutes(10);
    /** Sem o {@code concluir} até aqui, a mensagem vira "não enviada". */
    static final Duration PRAZO_DO_ENVIO = Duration.ofMinutes(15);
    private static final Duration VALIDADE_DO_LINK = Duration.ofMinutes(5);
    private static final Set<String> CODIGOS_DE_TAXA = Set.of("META_4", "META_80007", "META_130429", "META_131056", "HTTP_429");

    /** Cada conclusão tem o arquivo inteiro (até 25 MB) na memória, e a cópia limpa dele. Público para o teste. */
    public static final Semaphore CONCLUINDO = new Semaphore(2, true);
    private static final int ESPERA_DA_VAGA_EM_SEGUNDOS = 5;
    /** Arquivos iniciados por uma pessoa que ainda não subiram. */
    public static final int ESPERANDO_POR_PESSOA = 10;

    private record Pendente(UUID midiaId, String mime, long bytes) {
    }

    private record Passo(MensagemResponse pronta, Pendente pendente) {
    }

    private final ConversasService conversas;
    private final MensagemRepository mensagens;
    private final MidiaRepository midias;
    private final BucketDeMidia bucket;
    private final CifraDasConversas cifra;
    private final FilaDasConversas fila;
    private final MetaDeMidia metaDeMidia;
    private final MetaCliente meta;
    private final JsonMapper json;
    private final TransactionTemplate transacao;

    MidiaDasConversas(ConversasService conversas, MensagemRepository mensagens, MidiaRepository midias, BucketDeMidia bucket,
                      CifraDasConversas cifra, FilaDasConversas fila, MetaDeMidia metaDeMidia, MetaCliente meta, JsonMapper json,
                      PlatformTransactionManager transacoes) {
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.midias = midias;
        this.bucket = bucket;
        this.cifra = cifra;
        this.fila = fila;
        this.metaDeMidia = metaDeMidia;
        this.meta = meta;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Endereço curto do bucket, pedido no toque. Documento sai como anexo com nome genérico: o da pessoa não vai no endereço. */
    @Transactional(readOnly = true)
    public LinkDeMidia link(UUID eu, UUID conversaId, UUID mensagemId) {
        Conversa conversa = conversas.visivel(eu, conversaId);
        Mensagem m = mensagens.findByIdAndConversaId(mensagemId, conversa.getId()).orElseThrow(MidiaDasConversas::naoEncontrado);
        MidiaDoWhatsApp midia = midias.findByMensagemId(m.getId()).filter(x -> x.getSituacao() == MidiaDoWhatsApp.Situacao.PRONTA)
                .orElseThrow(MidiaDasConversas::naoEncontrado);
        ArmazenamentoDeFotos armazenamento = bucket.exigir();
        String chave = BucketDeMidia.chave(midia.getConsultoriaId(), midia.getId());
        ArmazenamentoDeFotos.LinkAssinado link = m.getTipo() == Tipo.DOCUMENTO
                ? armazenamento.urlParaBaixar(chave, "documento." + TiposDeMidia.extensao(midia.getTipoMime()), VALIDADE_DO_LINK)
                : armazenamento.urlParaLer(chave, VALIDADE_DO_LINK);
        return new LinkDeMidia(link.url(), link.expiraEm());
    }

    /** Idempotente pelo id do aparelho: repetir antes de concluir devolve a mesma mensagem e um endereço novo. */
    @Transactional
    public EnvioIniciado iniciar(UUID eu, UUID conversaId, EnviarMidiaRequest r) {
        Conversa conversa = conversas.paraAlterar(eu, conversaId);
        String mime = TiposDeMidia.limpo(r.tipoMime());
        TiposDeMidia.Aceito aceito = TiposDeMidia.paraEnviar(mime);
        if (aceito == null) {
            throw invalido("tipoMime", "O WhatsApp não aceita este tipo de arquivo.");
        }
        long bytes = r.bytes();
        if (bytes <= 0) {
            throw invalido("bytes", "O arquivo está vazio.");
        }
        if (bytes > aceito.limite()) {
            throw invalido("bytes", "O arquivo é grande demais: até " + aceito.limite() / (1024 * 1024) + " MB.");
        }
        String legenda = r.legenda() == null ? "" : r.legenda().replace("\u0000", "").strip();
        if (!legenda.isEmpty() && aceito.tipo() == Tipo.AUDIO) {
            throw invalido("legenda", "Áudio vai sem legenda.");
        }
        ArmazenamentoDeFotos armazenamento = bucket.exigir();
        UUID consultoriaId = TenantContext.get();
        Instant prazo = Instant.now().plus(PRAZO_DO_ENVIO);
        Mensagem m = mensagens.findByIdAparelho(r.idDoAparelho()).orElse(null);
        MidiaDoWhatsApp midia;
        if (m != null) {
            midia = midias.findByMensagemId(m.getId()).orElse(null);
            if (midia == null || !m.getConversaId().equals(conversa.getId())) {
                throw ConversasException.envioRepetido();
            }
            if (midia.getSituacao() != MidiaDoWhatsApp.Situacao.ENVIAR) {
                return new EnvioIniciado(m.getId(), null);
            }
            if (!midia.getTipoMime().equals(mime) || midia.getBytes() != bytes) {
                throw ConversasException.envioRepetido();
            }
            exigirPodeResponder(conversa);
            if (m.getSituacao() == SituacaoDaMensagem.NAO_ENVIADA) {
                exigirPoucasEsperando(eu);
                m.reenviar();
            }
            midia.adiar(prazo);
        } else {
            exigirPodeResponder(conversa);
            exigirPoucasEsperando(eu);
            String nome = AnexosDasMensagens.nomeLimpo(r.nome());
            m = mensagens.saveAndFlush(Mensagem.doApp(conversa.getId(), eu, r.idDoAparelho(), aceito.tipo(),
                    legenda.isEmpty() ? null : cifra.cifrar(consultoriaId, legenda), null));
            midia = midias.save(MidiaDoWhatsApp.aEnviar(m.getId(), mime, bytes,
                    nome == null ? null : cifra.cifrar(consultoriaId, nome), prazo));
        }
        return new EnvioIniciado(m.getId(), armazenamento.urlParaGravar(BucketDeMidia.chaveDoEnvio(consultoriaId, midia.getId()), mime,
                bytes, VALIDADE_DO_ENVIO).url());
    }

    /** Confere o que chegou ao bucket, guarda sem metadados e põe na fila. Repetir devolve a mensagem como está. */
    public MensagemResponse concluir(UUID eu, UUID conversaId, UUID mensagemId) {
        UUID consultoriaId = TenantContext.get();
        Passo passo = transacao.execute(s -> {
            Conversa conversa = conversas.paraAlterar(eu, conversaId);
            Mensagem m = doApp(conversa, mensagemId);
            MidiaDoWhatsApp midia = midiaDe(m);
            if (midia.getSituacao() != MidiaDoWhatsApp.Situacao.ENVIAR) {
                return new Passo(resposta(conversa, m), null);
            }
            exigirPodeResponder(conversa);
            return new Passo(null, new Pendente(midia.getId(), midia.getTipoMime(), midia.getBytes()));
        });
        if (passo.pronta() != null) {
            return passo.pronta();
        }
        if (!vagaParaConcluir()) {
            throw MidiaException.ocupada();
        }
        try {
            return concluir(eu, conversaId, mensagemId, consultoriaId, passo.pendente());
        } finally {
            CONCLUINDO.release();
        }
    }

    private static boolean vagaParaConcluir() {
        try {
            return CONCLUINDO.tryAcquire(ESPERA_DA_VAGA_EM_SEGUNDOS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    private MensagemResponse concluir(UUID eu, UUID conversaId, UUID mensagemId, UUID consultoriaId, Pendente p) {
        ArmazenamentoDeFotos armazenamento = bucket.exigir();
        String envio = BucketDeMidia.chaveDoEnvio(consultoriaId, p.midiaId());
        byte[] limpo = null;
        MidiaException recusa = null;
        try {
            OptionalLong tamanho = armazenamento.tamanhoDoObjeto(envio);
            if (tamanho.isEmpty()) {
                recusa = MidiaException.naoChegou();
            } else if (tamanho.getAsLong() != p.bytes()) {
                recusa = MidiaException.invalida();
            } else {
                limpo = TiposDeMidia.conferirEnvio(p.mime(), armazenamento.ler(envio));
            }
        } catch (IllegalArgumentException e) {
            recusa = MidiaException.invalida();
        } catch (NaoEncontradoException e) {
            recusa = MidiaException.naoChegou();
        }
        if (recusa != null) {
            return recusar(eu, conversaId, mensagemId, recusa, envio);
        }
        String chave = BucketDeMidia.chave(consultoriaId, p.midiaId());
        armazenamento.gravar(chave, limpo, p.mime());
        long bytes = limpo.length;
        MensagemResponse pronta;
        try {
            pronta = transacao.execute(s -> publicar(eu, conversaId, mensagemId, bytes));
        } catch (NaoEncontradoException e) {
            // Apagada ou anonimizada enquanto gravava: o job pode já ter passado, então quem gravou apaga.
            apagarSemFalhar(armazenamento, chave);
            apagarSemFalhar(armazenamento, envio);
            throw e;
        }
        apagarSemFalhar(armazenamento, envio);
        return pronta;
    }

    /** O arquivo já está no bucket: marca pronto e põe na fila, se outro {@code concluir} não fez antes. */
    private MensagemResponse publicar(UUID eu, UUID conversaId, UUID mensagemId, long bytes) {
        Conversa conversa = conversas.paraAlterar(eu, conversaId);
        Mensagem m = doApp(conversa, mensagemId);
        MidiaDoWhatsApp midia = midiaDe(m);
        if (midia.getSituacao() != MidiaDoWhatsApp.Situacao.ENVIAR) {
            return resposta(conversa, m);
        }
        exigirPodeResponder(conversa);
        midia.pronta(bytes);
        if (m.getSituacao() == SituacaoDaMensagem.NAO_ENVIADA) {
            m.reenviar();
        } else {
            m.mudar(m.getSituacao(), null); // o "?depois=" da tela precisa ver o arquivo pronto
        }
        conversa.enviou(Conversa.agora());
        mensagens.saveAndFlush(m);
        fila.enfileirarEnvio(TenantContext.get(), m.getId());
        return resposta(conversa, m);
    }

    /** Se outro {@code concluir} ao mesmo tempo já terminou, vale o dele. Arquivo errado marca a mensagem na hora. */
    private MensagemResponse recusar(UUID eu, UUID conversaId, UUID mensagemId, MidiaException recusa, String envio) {
        boolean errado = "WHATSAPP_MIDIA_INVALIDA".equals(recusa.getCodigo());
        MensagemResponse feita = transacao.execute(s -> {
            Conversa conversa = conversas.paraAlterar(eu, conversaId);
            Mensagem m = doApp(conversa, mensagemId);
            if (midiaDe(m).getSituacao() != MidiaDoWhatsApp.Situacao.ENVIAR) {
                return resposta(conversa, m);
            }
            if (errado) {
                m.mudar(SituacaoDaMensagem.NAO_ENVIADA, "ARQUIVO_INVALIDO");
            }
            return null;
        });
        if (feita != null) {
            return feita;
        }
        if (errado) {
            apagarSemFalhar(bucket.exigir(), envio);
        }
        throw recusa;
    }

    /** Como a fila manda cada tipo de arquivo. Sem o arquivo pronto, não há o que enviar. */
    EnvioPorTipo envio(Tipo tipo) {
        String campo = switch (tipo) {
            case IMAGEM -> "image";
            case VIDEO -> "video";
            case AUDIO -> "audio";
            case DOCUMENTO -> "document";
            default -> throw new IllegalArgumentException("sem envio para " + tipo);
        };
        return new EnvioPorTipo() {
            @Override
            public Tipo tipo() {
                return tipo;
            }

            @Override
            public Optional<Supplier<MetaCliente.EnvioDeTexto>> preparar(Mensagem m, String token, String numero, String para) {
                if (!bucket.ligado()) {
                    return Optional.empty();
                }
                return midias.findByMensagemId(m.getId()).filter(x -> x.getSituacao() == MidiaDoWhatsApp.Situacao.PRONTA).map(midia -> {
                    String chave = BucketDeMidia.chave(midia.getConsultoriaId(), midia.getId());
                    String mime = midia.getTipoMime();
                    String nome = cifra.decifrar(midia.getConsultoriaId(), midia.getNomeCifrado());
                    String legenda = cifra.decifrar(m.getConsultoriaId(), m.getTextoCifrado());

                    ObjectNode corpo = json.createObjectNode();
                    corpo.put("messaging_product", "whatsapp");
                    corpo.put("recipient_type", "individual");
                    corpo.put("to", para);
                    corpo.put("type", campo);
                    ObjectNode arquivo = corpo.putObject(campo);
                    if (legenda != null) {
                        arquivo.put("caption", legenda);
                    }
                    if (tipo == Tipo.DOCUMENTO) {
                        arquivo.put("filename", nome != null ? nome : "documento." + TiposDeMidia.extensao(mime));
                    }
                    if ("audio/ogg".equals(mime)) {
                        arquivo.put("voice", true); // OPUS mono, conferido no envio: chega como mensagem de voz
                    }
                    return () -> mandar(token, numero, chave, mime, corpo, arquivo);
                });
            }
        };
    }

    /** Enquanto o arquivo não subiu, nada saiu: nunca é incerto. Depois do {@code /messages}, só o 4xx dá certeza. */
    private MetaCliente.EnvioDeTexto mandar(String token, String numero, String chave, String mime, ObjectNode corpo,
                                            ObjectNode arquivo) {
        try {
            arquivo.put("id", metaDeMidia.subir(token, numero, bucket.exigir().ler(chave), mime));
        } catch (MetaDeMidia.Falha e) {
            return new MetaCliente.EnvioDeTexto(e.definitiva() ? MetaCliente.Desfecho.RECUSADA : MetaCliente.Desfecho.ESPERAR, null,
                    e.codigo());
        } catch (RuntimeException e) {
            return new MetaCliente.EnvioDeTexto(MetaCliente.Desfecho.ESPERAR, null, "ARQUIVO_INDISPONIVEL");
        }
        try {
            JsonNode resposta = meta.graph(token, "/" + numero + "/messages", json.writeValueAsString(corpo));
            String id = resposta.path("messages").path(0).path("id").asString("");
            return id.isBlank() || id.length() > 255
                    ? new MetaCliente.EnvioDeTexto(MetaCliente.Desfecho.INCERTA, null, "RESPOSTA_INVALIDA")
                    : new MetaCliente.EnvioDeTexto(MetaCliente.Desfecho.ENVIADA, id, null);
        } catch (MetaCliente.FalhaNaMeta e) {
            MetaCliente.Desfecho desfecho = CODIGOS_DE_TAXA.contains(e.codigo()) ? MetaCliente.Desfecho.ESPERAR
                    : e.definitiva() ? MetaCliente.Desfecho.RECUSADA : MetaCliente.Desfecho.INCERTA;
            return new MetaCliente.EnvioDeTexto(desfecho, null, e.codigo());
        } catch (RuntimeException e) {
            return new MetaCliente.EnvioDeTexto(MetaCliente.Desfecho.INCERTA, null, "FALHA");
        }
    }

    /** A consultoria já está travada por quem chama: dois pedidos ao mesmo tempo não passam do teto. */
    private void exigirPoucasEsperando(UUID eu) {
        if (midias.esperandoArquivo(eu, MidiaDoWhatsApp.Situacao.ENVIAR, SituacaoDaMensagem.ENVIANDO) >= ESPERANDO_POR_PESSOA) {
            throw MidiaException.muitasEsperando();
        }
    }

    /** As mesmas recusas do texto: suspensa, desconectada, sem telefone ou fora das 24 horas. */
    private void exigirPodeResponder(Conversa c) {
        conversas.exigirConexao(c);
        if (!c.janelaAberta()) {
            throw ConversasException.foraDaJanela();
        }
    }

    private Mensagem doApp(Conversa c, UUID mensagemId) {
        return mensagens.findByIdAndConversaId(mensagemId, c.getId()).filter(m -> m.getOrigem() == Origem.APP)
                .orElseThrow(MidiaDasConversas::naoEncontrado);
    }

    private MidiaDoWhatsApp midiaDe(Mensagem m) {
        return midias.findByMensagemId(m.getId()).orElseThrow(MidiaDasConversas::naoEncontrado);
    }

    private MensagemResponse resposta(Conversa c, Mensagem m) {
        return conversas.respostas(c, List.of(m)).getFirst();
    }

    /** O provisório: se não sair agora, sai junto com o arquivo quando a mensagem for apagada. */
    private static void apagarSemFalhar(ArmazenamentoDeFotos armazenamento, String chave) {
        try {
            armazenamento.apagar(chave);
        } catch (RuntimeException e) {
            LOG.warn("Arquivo provisório das conversas não saiu ({}).", e.getClass().getSimpleName());
        }
    }

    private static NaoEncontradoException naoEncontrado() {
        return new NaoEncontradoException("Arquivo não encontrado.");
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira o arquivo.", "WHATSAPP_INVALIDO", List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
