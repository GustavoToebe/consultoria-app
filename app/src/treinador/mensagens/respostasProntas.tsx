import { MessageSquareText, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alterarRespostaPronta, apagarRespostaPronta, criarRespostaPronta, respostasProntas } from '../../api/rotas';
import type { RespostaPronta } from '../../api/tipos';
import { TEXTO_MAXIMO_DA_MENSAGEM } from '../../dominio/mensagens';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** O botão "Respostas prontas" do topo das Mensagens, para quem responde. Para usar uma, o botão + da conversa. */
export function useBotaoDasRespostas(): { botao: ReactNode; folha: ReactNode } {
  const { pode } = useSessao();
  const [aberta, setAberta] = useState(false);
  const responde = pode('WHATSAPP_CONVERSAS_RESPONDER');
  return {
    botao: responde ? <Botao rotulo="Respostas prontas" tipo="secundario" cheio={false} Icone={MessageSquareText} aoTocar={() => setAberta(true)} /> : null,
    folha: responde && aberta ? <FolhaDasRespostas aoFechar={() => setAberta(false)} /> : null,
  };
}

/** Em edição: `id` nulo = nova. */
interface Rascunho { id: string | null; titulo: string; texto: string; versao?: number }

function FolhaDasRespostas({ aoFechar }: { aoFechar: () => void }) {
  const { cores } = useTema();
  const lista = useCarregar('respostas-prontas', respostasProntas);
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [apagar, setApagar] = useState<RespostaPronta | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const fazer = (acao: Promise<unknown>, depois: () => void) => {
    setOcupado(true);
    setErro(null);
    acao.then(() => { depois(); lista.recarregar(); }, (e: unknown) => setErro(textoDoErro(e))).finally(() => setOcupado(false));
  };
  const salvar = (r: Rascunho) => {
    const dados = { titulo: r.titulo.trim(), texto: r.texto.trim(), versao: r.versao };
    fazer(r.id ? alterarRespostaPronta(r.id, dados) : criarRespostaPronta(dados), () => setEditando(null));
  };
  const nova = () => { setErro(null); setEditando({ id: null, titulo: '', texto: '' }); };

  const rodape = editando ? (
    <>
      <Botao rotulo="Voltar" tipo="secundario" aoTocar={() => { setErro(null); setEditando(null); }} />
      <Botao rotulo="Salvar" carregando={ocupado} desabilitado={!editando.titulo.trim() || !editando.texto.trim()} motivo="Preencha o nome e o texto" aoTocar={() => salvar(editando)} />
    </>
  ) : <Botao rotulo="Nova resposta" tipo="acao" Icone={Plus} aoTocar={nova} />;

  return (
    <Folha visivel titulo={editando ? (editando.id ? 'Editar resposta' : 'Nova resposta') : 'Respostas prontas'} aoFechar={aoFechar} rodape={rodape}>
      {editando ? (
        <View style={estilos.bloco}>
          <Campo rotulo="Nome" valor={editando.titulo} aoMudar={(titulo) => setEditando({ ...editando, titulo })} maxLength={60} />
          <Campo rotulo="Texto" valor={editando.texto} aoMudar={(texto) => setEditando({ ...editando, texto })} linhas={5} maxLength={TEXTO_MAXIMO_DA_MENSAGEM}
            ajuda="{primeiro_nome} e {consultoria} são preenchidos ao usar. O resto que estiver entre chaves você completa antes de enviar." />
        </View>
      ) : !lista.dados ? (
        lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : <Carregando texto="Carregando" />
      ) : lista.dados.length === 0 ? (
        <Vazio Icone={MessageSquareText} titulo="Nenhuma resposta pronta" texto="Salve os textos que você repete e use pelo botão + da conversa." />
      ) : lista.dados.map((r) => (
        <View key={r.id} style={[estilos.item, { borderBottomColor: cores.divisor }]}>
          <View style={estilos.textos}>
            <Texto variante="subtitulo">{r.titulo}</Texto>
            <Texto variante="pequeno" numberOfLines={2}>{r.texto}</Texto>
          </View>
          <IconeBotao Icone={Pencil} rotulo={`Editar ${r.titulo}`} aoTocar={() => { setErro(null); setEditando(r); }} />
          <IconeBotao Icone={Trash2} rotulo={`Apagar ${r.titulo}`} aoTocar={() => { setErro(null); setApagar(r); }} />
        </View>
      ))}
      {erro ? <MensagemDeErro erro={erro} /> : null}
      <PainelConfirmacao visivel={!!apagar} titulo="Apagar a resposta pronta?" mensagem={apagar?.titulo} perigo rotuloConfirmar="Apagar" carregando={ocupado}
        aoConfirmar={() => { if (apagar) fazer(apagarRespostaPronta(apagar.id), () => setApagar(null)); }} aoCancelar={() => setApagar(null)} />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), borderBottomWidth: 1, paddingBottom: espaco(1) },
  textos: { flex: 1, minWidth: 0 },
});
