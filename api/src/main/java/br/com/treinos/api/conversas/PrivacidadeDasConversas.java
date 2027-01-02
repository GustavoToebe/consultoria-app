package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.MensagemDoWhatsAppExportada;
import br.com.treinos.api.conversas.ConversasDtos.Origem;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.whatsapp.NumeroDoWhatsApp;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * As conversas de um aluno para a LGPD: as ligadas a ele ou à inscrição dele e, sem aluno, as do telefone dele. Vale com a chave
 * desligada. shortcut: contato que a Meta só identifica pelo id de usuário (sem telefone) e nunca foi ligado não é achado; o
 * vínculo à mão é o PR 5.
 */
@Service
public class PrivacidadeDasConversas {

    private static final UUID NENHUMA = new UUID(0, 0);
    /** Onde o telefone ou o id de usuário do contato aparece nas listas de um {@code value} do webhook. */
    private static final List<String> CAMPOS_DO_CONTATO = List.of("from", "to", "wa_id", "recipient_id", "from_user_id",
            "to_user_id", "user_id", "phone_number");

    /** {@code retidas}: há conversa achada pelo aluno que não sai no arquivo (não se diz de quem). */
    public record Exportadas(List<MensagemDoWhatsAppExportada> mensagens, boolean retidas) {
    }

    private final ConversaRepository conversas;
    private final MensagemRepository mensagens;
    private final CifraDasConversas cifra;
    private final VinculoDasConversas vinculo;
    private final FilaDasConversas fila;
    private final JsonMapper json;
    private final AnexosDasMensagens anexos;
    private final RemovidosDasConversas removidos;

    PrivacidadeDasConversas(ConversaRepository conversas, MensagemRepository mensagens, CifraDasConversas cifra,
                            VinculoDasConversas vinculo, FilaDasConversas fila, JsonMapper json, AnexosDasMensagens anexos,
                            RemovidosDasConversas removidos) {
        this.removidos = removidos;
        this.anexos = anexos;
        this.fila = fila;
        this.json = json;
        this.vinculo = vinculo;
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.cifra = cifra;
    }

    /**
     * Na anonimização, antes de apagar o telefone e a inscrição (é por eles que se acha). As mensagens vão junto pelo banco, e a
     * linha de cada arquivo fica sem mensagem até o {@link MidiaDaFila} tirar o objeto do bucket. Lado
     * conservador: apaga também a sem aluno com o mesmo telefone, mesmo ligada à inscrição de outra pessoa com esse número.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID alunoId) {
        List<Object[]> inscricoes = conversas.inscricaoDoAluno(alunoId);
        List<Conversa> dele = doAluno(alunoId, inscricoes);
        Set<String> contatos = telefones(alunoId, inscricoes);
        dele.forEach(c -> incluirDaConversa(contatos, c));
        conversas.deleteAll(dele);
        conversas.flush();
        tirarDaCaixa(TenantContext.get(), null, contatos);
        // O telefone como está no cadastro também: o histórico é comparado pelo final, seja qual for o formato.
        Set<String> aEsquecer = new HashSet<>(contatos);
        conversas.telefonesDoCadastro(alunoId).forEach(a -> {
            aEsquecer.add((String) a[0]);
            aEsquecer.add((String) a[1]);
        });
        inscricoes.forEach(i -> aEsquecer.add((String) i[1]));
        removidos.guardar(TenantContext.get(), aEsquecer);
    }

    /** No "Apagar conversa": sem isto, o que o job ainda não aplicou daquele contato e número a traria de volta. */
    @Transactional(propagation = Propagation.MANDATORY)
    void tirarDaCaixa(Conversa c) {
        Set<String> contatos = new HashSet<>();
        incluirDaConversa(contatos, c);
        tirarDaCaixa(TenantContext.get(), c.getPhoneNumberId(), contatos);
        removidos.guardar(TenantContext.get(), contatos);
    }

    private static void incluirDaConversa(Set<String> contatos, Conversa c) {
        incluir(contatos, c.getContatoTelefone());
        // Também como a Meta o mandou: número de fora do Brasil chega sem "+" e o `incluir` não o reconhece.
        if (c.getContatoTelefone() != null) {
            contatos.add(c.getContatoTelefone());
        }
        if (c.getContatoUsuarioMeta() != null) {
            contatos.add(c.getContatoUsuarioMeta());
        }
    }

    /** O que o webhook guardou e o job ainda não aplicou: sai o que é dessas pessoas, senão a conversa voltaria. */
    private void tirarDaCaixa(UUID consultoriaId, String phoneNumberId, Set<String> contatos) {
        for (FilaDasConversas.Evento e : fila.eventosDaConsultoria(consultoriaId)) {
            if (phoneNumberId != null && !phoneNumberId.equals(e.phoneNumberId())) {
                continue;
            }
            String corpo = cifra.decifrar(consultoriaId, e.corpoCifrado());
            if (corpo == null) {
                continue; // ilegível: o job também não o aplica, e ele vence em 7 dias
            }
            JsonNode valor = json.readTree(corpo);
            if (!limpar(valor, contatos)) {
                continue;
            }
            // Histórico fica mesmo sem conversas: é ele que diz o andamento.
            if (!valor.has("history") && valor.path("messages").isEmpty() && valor.path("message_echoes").isEmpty()
                    && valor.path("statuses").isEmpty() && valor.path("state_sync").isEmpty()) {
                fila.apagarEvento(consultoriaId, e.id());
            } else {
                fila.trocarCorpo(consultoriaId, e.id(), cifra.cifrar(consultoriaId, json.writeValueAsString(valor)));
            }
        }
    }

    /** Tira das listas, em qualquer nível (conversas do histórico, contatos do celular), o que é dessas pessoas. */
    private static boolean limpar(JsonNode no, Set<String> contatos) {
        boolean tirou = false;
        if (no instanceof ArrayNode itens) {
            for (int i = itens.size() - 1; i >= 0; i--) {
                if (eDe(itens.get(i), contatos)) {
                    itens.remove(i);
                    tirou = true;
                } else {
                    tirou |= limpar(itens.get(i), contatos);
                }
            }
        } else if (no.isObject()) {
            for (JsonNode filho : no) {
                tirou |= limpar(filho, contatos);
            }
        }
        return tirou;
    }

    /** Mensagem e status dizem de quem são no próprio item; conversa do histórico, no id e no contexto; contato, em "contact". */
    private static boolean eDe(JsonNode item, Set<String> contatos) {
        return temContato(item, contatos) || temContato(item.path("context"), contatos) || temContato(item.path("contact"), contatos)
                || (item.has("messages") && contatos.contains(item.path("id").asString("")));
    }

    private static boolean temContato(JsonNode no, Set<String> contatos) {
        return CAMPOS_DO_CONTATO.stream().anyMatch(campo -> {
            String valor = no.path(campo).asString("");
            return contatos.contains(valor) || ("phone_number".equals(campo) && contatos.contains(valor.replaceAll("\\D", "")));
        });
    }

    /**
     * Nunca a da inscrição de outra pessoa, ligada ou não; as outras sem cadastro (mesmo telefone em dois cadastros) só saem para o
     * dono do número.
     */
    @Transactional(readOnly = true)
    public Exportadas exportar(UUID alunoId, UUID eu, int limite) {
        List<Object[]> inscricoes = conversas.inscricaoDoAluno(alunoId);
        Set<UUID> dele = inscricoes.stream().map(i -> (UUID) i[0]).collect(Collectors.toSet());
        Map<UUID, Conversa> visiveis = new HashMap<>();
        List<Conversa> achadas = doAluno(alunoId, inscricoes);
        achadas.stream().filter(c -> c.getAlunoId() != null || (c.getInscricaoId() != null ? dele.contains(c.getInscricaoId())
                        : c.getDonoId().equals(eu) && !vinculo.emOutraInscricao(c.getContatoTelefone(), dele)))
                .forEach(c -> visiveis.put(c.getId(), c));
        boolean retidas = visiveis.size() < achadas.size();
        if (visiveis.isEmpty()) {
            return new Exportadas(List.of(), retidas);
        }
        List<Mensagem> achadasMensagens = mensagens.findByConversaIdInOrderByEnviadaEmAsc(visiveis.keySet(), Limit.of(limite));
        Map<UUID, AnexosDasMensagens.Midia> arquivos = anexos.de(achadasMensagens);
        return new Exportadas(achadasMensagens.stream().map(m -> {
            Conversa c = visiveis.get(m.getConversaId());
            return new MensagemDoWhatsAppExportada(c.getContatoTelefone(), m.getOrigem() != Origem.CONTATO, m.getTipo(),
                    comArquivo(cifra.decifrar(c.getConsultoriaId(), m.getTextoCifrado()), arquivos.get(m.getId())), m.getEnviadaEm(),
                    m.getEditadaEm(), m.getApagadaEm());
        }).toList(), retidas);
    }

    /** Como nas fotos, o arquivo exportado leva os dados dele, não os bytes. */
    private static String comArquivo(String texto, AnexosDasMensagens.Midia m) {
        if (m == null) {
            return texto;
        }
        String arquivo = "[arquivo: " + (m.nome() == null ? "sem nome" : m.nome()) + ", " + m.tipoMime() + ", " + m.bytes() + " bytes]";
        return texto == null ? arquivo : texto + " " + arquivo;
    }

    private List<Conversa> doAluno(UUID alunoId, List<Object[]> inscricoes) {
        Set<String> telefones = telefones(alunoId, inscricoes);
        telefones.add("-"); // a consulta não aceita lista vazia
        Set<UUID> ids = new HashSet<>();
        ids.add(NENHUMA);
        inscricoes.forEach(i -> ids.add((UUID) i[0]));
        return conversas.doAluno(alunoId, ids, telefones);
    }

    /** Os do cadastro e os das inscrições dele, com e sem o nono dígito. */
    private Set<String> telefones(UUID alunoId, List<Object[]> inscricoes) {
        Set<String> telefones = new HashSet<>();
        for (Object[] a : conversas.telefonesDoCadastro(alunoId)) {
            incluir(telefones, (String) a[0]);
            incluir(telefones, (String) a[1]);
        }
        inscricoes.forEach(i -> incluir(telefones, (String) i[1]));
        return telefones;
    }

    private static void incluir(Set<String> telefones, String telefone) {
        NumeroDoWhatsApp.de(telefone).ifPresent(n -> telefones.addAll(NumeroDoWhatsApp.variantes(n)));
    }
}
