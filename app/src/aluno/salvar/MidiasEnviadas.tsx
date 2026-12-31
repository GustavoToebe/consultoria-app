import { Film, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { arquivoDaFotoDaSessao, midiasDaSessaoDoAlunoLogado } from '../../api/rotas';
import { midiasEnviadas, SEM_FOTO } from '../../dominio/midiaDoTreino';
import { duracaoDoVideo } from '../../dominio/treinoConcluidoNaFicha';
import { useAluno } from '../../offline/AlunoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { Esqueleto } from '../../ui/Esqueleto';
import { textoDoErro } from '../../ui/erros';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { TEXTO_DA_MIDIA } from './MidiaDoTreino';

const MINIATURA = 72;
export const SEM_CONEXAO_PARA_APAGAR = 'Para apagar, conecte à internet.';
const MENSAGEM = 'O arquivo é apagado e o seu treinador deixa de ver. Não dá para desfazer.';
/** A publicação leva uma cópia da foto: apagar a do treino não mexe no mural. */
const COPIA_NO_MURAL = ' Se você publicou uma cópia na comunidade, ela continua lá.';

interface Alvo {
  id: string;
  tipo: 'FOTO' | 'VIDEO';
  nome: string;
}

/**
 * Fotos e vídeo do treino salvo que já estão no servidor, com o "Apagar" de cada um (só o aluno apaga). Precisa de
 * internet: nada é enfileirado. O que ainda não subiu fica com a `FilaDeMidiaDoTreino`, na lista do dia.
 */
export function MidiasEnviadas({ sessaoId, noServidor, aoApagar }: {
  sessaoId: string;
  /** Quantas o servidor contou na última busca das conclusões: mudou, a lista é lida de novo. */
  noServidor: number;
  /** Só para foto: o cartão de compartilhar pode estar com ela. */
  aoApagar: () => void;
}) {
  const { online, midias, apagarMidiaEnviada } = useAluno();
  const { avisar } = useAviso();
  const { cores } = useTema();
  const fila = midias.filter((m) => m.sessaoConcluidaId === sessaoId);
  const lista = useCarregar(online ? `minhas-midias:${sessaoId}:${noServidor}:${fila.filter((m) => m.estado === 'enviada').length}` : null, () =>
    midiasDaSessaoDoAlunoLogado(sessaoId));
  const [apagados, setApagados] = useState<readonly string[]>([]);
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // O `carregando` do botão só vale no desenho seguinte: a trava segura o toque duplo.
  const travado = useRef(false);

  const itens = midiasEnviadas(lista.dados?.midias ?? [], fila).filter((m) => !apagados.includes(m.id));
  // 404 = o treino ainda está na fila (o servidor não o conhece): não há o que mostrar.
  if (lista.erro instanceof ErroApi && lista.erro.status === 404) return null;
  if (lista.dados && !itens.length) return null;

  const fechar = () => {
    if (travado.current) return;
    setAlvo(null);
    setErro(null);
  };
  const apagar = async () => {
    if (!alvo || travado.current) return;
    travado.current = true;
    setApagando(true);
    setErro(null);
    try {
      await apagarMidiaEnviada(sessaoId, alvo.id);
      setApagados((antes) => [...antes, alvo.id]);
      setAlvo(null);
      if (alvo.tipo === 'FOTO') aoApagar();
      avisar(alvo.tipo === 'FOTO' ? 'Foto apagada.' : 'Vídeo apagado.', 'sucesso');
    } catch (falha) {
      setErro(textoDoErro(falha));
    } finally {
      travado.current = false;
      setApagando(false);
    }
  };

  return (
    <Cartao>
      <View style={estilos.bloco}>
        <Texto variante="bloco" nivel={2}>Fotos e vídeo enviados</Texto>
        <Texto variante="pequeno">{TEXTO_DA_MIDIA}</Texto>
        {!online ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{lista.dados ? SEM_CONEXAO_PARA_APAGAR : 'Para ver e apagar o que já foi enviado, conecte à internet.'}</Texto> : null}
        {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : null}
        {online && !lista.dados && !lista.erro ? <Esqueleto texto="Carregando fotos e vídeo" cartoes={1} /> : null}
        {itens.map((m) => {
          const duracao = m.tipo === 'VIDEO' ? duracaoDoVideo(m.duracaoSegundos) : null;
          return (
            <View key={m.id} style={estilos.linha}>
              {m.tipo === 'FOTO' ? (
                <ImagemProtegida chave={`minha-foto:${m.id}`} carregar={() => arquivoDaFotoDaSessao(sessaoId, m.id)} descricao={m.nome}
                  tamanho={MINIATURA} textoSemArquivo={SEM_FOTO} />
              ) : (
                <View style={[estilos.video, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
                  <Film size={24} color={cores.textoSuave} aria-hidden />
                </View>
              )}
              <Texto numerico style={estilos.nome}>{duracao ? `${m.nome} · ${duracao}` : m.nome}</Texto>
              <Botao rotulo="Apagar" rotuloAcessivel={`Apagar ${m.nome.toLowerCase()}`} tipo="secundario" Icone={Trash2}
                desabilitado={!online} aoTocar={() => setAlvo(m)} style={estilos.botao} />
            </View>
          );
        })}
      </View>
      <PainelConfirmacao visivel={alvo !== null} titulo={`Apagar ${alvo?.nome.toLowerCase() ?? 'mídia'}?`}
        mensagem={alvo?.tipo === 'FOTO' ? MENSAGEM + COPIA_NO_MURAL : MENSAGEM} rotuloConfirmar="Apagar" perigo carregando={apagando}
        desabilitado={!online} motivo={online ? undefined : SEM_CONEXAO_PARA_APAGAR} aoCancelar={fechar} aoConfirmar={() => void apagar()}>
        {erro ? <MensagemDeErro erro={erro} /> : null}
      </PainelConfirmacao>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  video: { width: MINIATURA, height: MINIATURA, borderWidth: 1, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
  nome: { flex: 1, minWidth: 0 },
  botao: { alignSelf: 'center' },
});
