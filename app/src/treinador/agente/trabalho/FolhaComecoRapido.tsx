import { Check, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { guardarCombinado, trocarCombinado } from '../../../api/rotas';
import type { PerguntaRapida } from '../../../api/tipos';
import { recusaDoCombinado } from '../../../dominio/comoEuTrabalho';
import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';
import { elementoDaWeb } from '../../../ui/Balao';
import { Botao } from '../../../ui/Botao';
import { MensagemErro } from '../../../ui/Estados';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { Folha } from '../../../ui/Folha';
import { ItemDeLista } from '../../../ui/ItemDeLista';
import { Texto } from '../../../ui/Texto';

/**
 * Uma pergunta por vez, com respostas prontas: o toque já guarda e passa à próxima. Voltar e escolher outra troca a resposta, não
 * soma. `perguntas` é a lista de quando a folha abriu: responder não pode tirar a pergunta da frente de quem está nela.
 */
export function FolhaComecoRapido({ perguntas, aoFechar, desligou }: {
  perguntas: readonly PerguntaRapida[];
  /** Quantas respostas foram guardadas. */
  aoFechar: (guardadas: number) => void;
  desligou: (e: unknown) => boolean;
}) {
  const { cores } = useTema();
  const [i, setI] = useState(0);
  const [guardadas, setGuardadas] = useState<Readonly<Record<number, { id: string; texto: string }>>>({});
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const titulo = useRef<View>(null);
  const pergunta = perguntas[i];
  const respondida = guardadas[i];
  const ultima = i === perguntas.length - 1;

  const ir = (n: number, total = Object.keys(guardadas).length) => {
    setErro(null);
    if (n >= perguntas.length) { aoFechar(total); return; }
    setI(n);
    // As opções trocam embaixo do foco: quem usa teclado ou leitor de tela recomeça na pergunta.
    if (Platform.OS === 'web') setTimeout(() => elementoDaWeb(titulo.current)?.focus(), 0);
  };
  const responder = async (texto: string) => {
    if (enviando) return;
    if (respondida?.texto === texto) { ir(i + 1); return; }
    setEnviando(texto);
    setErro(null);
    try {
      const corpo = { secao: pergunta.secao, texto };
      const { id } = await (respondida ? trocarCombinado(respondida.id, corpo) : guardarCombinado(corpo));
      const novas = { ...guardadas, [i]: { id, texto } };
      setGuardadas(novas);
      ir(i + 1, Object.keys(novas).length);
    } catch (e) {
      if (!desligou(e)) setErro(e);
    } finally {
      setEnviando(null);
    }
  };

  return (
    <Folha visivel titulo="Começo rápido" subtitulo={`Pergunta ${i + 1} de ${perguntas.length}`} aoFechar={() => aoFechar(Object.keys(guardadas).length)}
      statusDoRodape={erro ? <MensagemErro texto={recusaDoCombinado(codigoApi(erro), textoDoErro(erro))} erro={erro} /> : undefined}
      rodape={<>
        {i > 0 ? <Botao rotulo="Voltar" tipo="fantasma" desabilitado={!!enviando} aoTocar={() => ir(i - 1)} /> : null}
        <Botao rotulo={ultima ? 'Concluir' : respondida ? 'Continuar' : 'Pular'} tipo="secundario" desabilitado={!!enviando} aoTocar={() => ir(i + 1)} />
      </>}>
      <View ref={titulo} tabIndex={Platform.OS === 'web' ? -1 : undefined} role="group" aria-label={pergunta.pergunta} style={estilos.pergunta}>
        <Texto variante="subtitulo" nivel={3}>{pergunta.pergunta}</Texto>
        <Texto variante="suave">Toque na que mais parece com o seu jeito. Dá para ajustar o texto depois, na seção.</Texto>
      </View>
      <View role="list" style={estilos.opcoes}>
        {pergunta.opcoes.map((o) => {
          const guardada = respondida?.texto === o;
          return (
            <View key={o} role="listitem">
              <ItemDeLista titulo={o} rotulo={guardada ? `${o}, guardada` : o} aoTocar={() => void responder(o)}
                direita={enviando === o ? <ActivityIndicator size="small" color={cores.textoSuave} />
                  : guardada ? <Check size={20} color={cores.texto} aria-hidden /> : <Plus size={20} color={cores.textoSuave} aria-hidden />} />
            </View>
          );
        })}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  pergunta: { gap: espaco(0.5) },
  opcoes: { gap: espaco(1) },
});
