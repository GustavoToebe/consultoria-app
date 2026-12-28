import { CalendarClock, Send, Users } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { previaDaMensagem, resumoDoRascunho, type Rascunho } from '../../dominio/automacoes';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';

/**
 * "Como o aluno recebe": a mensagem com o aluno fictício, no balão da tela Mensagens do aluno. `aoLado` (PC): a tela desenhada
 * cresce até a base da coluna, com o lugar da resposta no pé, como no app; no celular tem a altura do texto.
 */
export function PreviaDaMensagem({ r, consultoria, aoLado = false }: { r: Rascunho; consultoria: string | null | undefined; aoLado?: boolean }) {
  const { cores } = useTema();
  const texto = previaDaMensagem(r.texto, consultoria, r.dias);
  const balao = (
    <View style={[estilos.balao, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="pequeno">{consultoria?.trim() || 'Sua consultoria'}</Texto>
      <Texto cor={texto ? undefined : 'suave'}>{texto || 'Escreva a mensagem para ver a prévia.'}</Texto>
    </View>
  );
  return (
    <View role="group" aria-label="Como o aluno recebe" style={[estilos.previa, aoLado && estilos.cresce]}>
      <Texto variante="rotulo" cor={cores.texto}>Como o aluno recebe</Texto>
      <View style={[estilos.tela, aoLado && estilos.cresce, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        {aoLado ? (
          <>
            <ScrollView style={estilos.cresce} contentContainerStyle={[estilos.conversa, estilos.junto]}>{balao}</ScrollView>
            <View aria-hidden style={[estilos.resposta, { borderColor: cores.divisor, backgroundColor: cores.superficie }]}>
              <Texto variante="pequeno">Sua resposta</Texto>
            </View>
          </>
        ) : <View style={estilos.conversa}>{balao}</View>}
      </View>
      <Texto variante="pequeno">Exemplo. Nada é enviado.</Texto>
    </View>
  );
}

export function ResumoDaRegra({ r, turma }: { r: Rascunho; turma: string | undefined }) {
  return <ListaComIcones titulo="Resumo" compacta itens={comIcones(resumoDoRascunho(r, turma), [CalendarClock, Users, Send])} />;
}

const estilos = StyleSheet.create({
  previa: { gap: espaco(1) },
  // `minHeight: 0`: em janela baixa quem cede é a conversa, que rola; o resumo continua à vista.
  cresce: { flexGrow: 1, flexShrink: 1, minHeight: 0 },
  tela: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  conversa: { padding: espaco(1.5) },
  // Janela alta: a conversa fica junto da resposta, e a sobra vai para cima, como num chat.
  junto: { flexGrow: 1, justifyContent: 'flex-end' },
  balao: { borderWidth: 1, borderRadius: RAIO, borderBottomLeftRadius: 4, padding: espaco(1.5), gap: espaco(0.5) },
  resposta: { margin: espaco(1.5), marginTop: 0, padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
});
