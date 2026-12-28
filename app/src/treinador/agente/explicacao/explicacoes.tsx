import { Ban, BookOpen, Check, ClipboardList, Dumbbell, EyeOff, PencilLine, ScanText, Table2, Undo2, UserRound } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  A_RECUSADA_NAO_VOLTA, EXEMPLO_DA_FONTE, FONTE_OU_COMBINADO, O_QUE_ACONTECE_COM_O_ARQUIVO, O_QUE_VALE_ENVIAR, ORIGENS_DAS_SUGESTOES, PASSOS_DAS_FONTES, PASSOS_DAS_SUGESTOES, PASSOS_DO_TRABALHO,
  QUEM_PODE_ADICIONAR, type PassoDoOver,
} from '../../../ajuda/conteudo';
import type { PerguntaRapida } from '../../../api/tipos';
import { combinadosDeExemplo, SUGESTAO_DE_EXEMPLO } from '../../../dominio/comoEuTrabalho';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, RAIO, RAIO_CONTROLE } from '../../../tema/tokens';
import { comIcones, ListaComIcones, type ItemComIcone } from '../../../ui/ListaComIcones';
import { Texto } from '../../../ui/Texto';
import { Disco } from '../Citacoes';
import { CartaoDaSugestao } from '../sugestoes/CartaoDaSugestao';

/** Um pedaço da explicação de uma aba: cartão na página vazia, seção na folha "Como funciona". */
export interface BlocoDaExplicacao {
  titulo: string;
  /** Leva o selo "Exemplo": é desenho, com dado fictício. */
  exemplo?: boolean;
  conteudo: ReactNode;
}

/** O que cada área recebe para se explicar. */
export interface ExplicacaoDaArea {
  blocos: readonly BlocoDaExplicacao[];
  /** O cartão do topo (ou o que o traz de volta) no celular, com a aba vazia: depois do botão e dos passos. */
  noMeio: ReactNode;
  /** Com o cartão do topo recolhido, a contagem fica na lista. */
  contar: boolean;
}

const Forte = ({ children }: { children: string }) => {
  const { cores } = useTema();
  return <Texto variante="pequeno" cor={cores.texto} style={estilos.forte}>{children}</Texto>;
};
const Passos = ({ passos }: { passos: readonly PassoDoOver[] }) => <ListaComIcones itens={passos.map((p, i) => ({ numero: i + 1, ...p }))} />;

export const O_QUE_ACONTECE = 'O que acontece com o arquivo';
const ARQUIVO = comIcones(O_QUE_ACONTECE_COM_O_ARQUIVO, [EyeOff, UserRound, Ban, ScanText]);
/** A mesma na página, na folha e por cima da janela "Adicionar fontes". */
export const OQueAconteceComOArquivo = () => <ListaComIcones itens={ARQUIVO} />;

function PerguntaDeExemplo() {
  const { cores } = useTema();
  const { pergunta, resposta, origem, lugar } = EXEMPLO_DA_FONTE;
  return (
    <View style={estilos.exemplo}>
      <View style={[estilos.fala, estilos.pergunta, { backgroundColor: cores.superficie3 }]}><Texto variante="suave" cor={cores.texto}>{pergunta}</Texto></View>
      <View style={[estilos.fala, estilos.resposta, { borderColor: cores.divisor }]}>
        <Texto variante="suave" cor={cores.texto}>{resposta} <Disco citacao={{ numero: 1, fonteId: 'exemplo', trechoId: 'exemplo', fonte: null, titulo: null, pagina: null }} /></Texto>
      </View>
      <Texto variante="pequeno">{origem} <Forte>{lugar}</Forte></Texto>
    </View>
  );
}

function CombinadosDeExemplo({ frases }: { frases: readonly string[] }) {
  const { cores } = useTema();
  return (
    <View role="list" style={estilos.combinados}>
      {frases.map((f) => <View key={f} role="listitem" style={[estilos.combinado, { borderColor: cores.divisor }]}><Texto variante="suave" cor={cores.texto}>{f}</Texto></View>)}
    </View>
  );
}

export const explicacaoDasFontes = (): BlocoDaExplicacao[] => [
  { titulo: 'Como funciona', conteudo: <Passos passos={PASSOS_DAS_FONTES} /> },
  { titulo: 'O que vale a pena enviar', conteudo: <ListaComIcones itens={comIcones(O_QUE_VALE_ENVIAR, [Dumbbell, BookOpen, Table2, PencilLine])} /> },
  { titulo: O_QUE_ACONTECE, conteudo: <OQueAconteceComOArquivo /> },
  { titulo: 'Na prática', exemplo: true, conteudo: <PerguntaDeExemplo /> },
];

export function explicacaoDoTrabalho(perguntas: readonly PerguntaRapida[]): BlocoDaExplicacao[] {
  const frases = combinadosDeExemplo(perguntas);
  const icones = [BookOpen, Check];
  return [
    { titulo: 'Comece por aqui', conteudo: <Passos passos={PASSOS_DO_TRABALHO} /> },
    { titulo: 'Fonte ou combinado?', conteudo: <ListaComIcones itens={FONTE_OU_COMBINADO.map((f, i): ItemComIcone => ({ icone: icones[i], texto: <><Forte>{f.termo}</Forte> {f.texto}</> }))} /> },
    ...(frases.length ? [{ titulo: 'Combinados que ajudam', exemplo: true, conteudo: <CombinadosDeExemplo frases={frases} /> }] : []),
  ];
}

/** `comLista`: há sugestões na tela, e o cartão delas já diz que a recusada não volta. */
export function explicacaoDasSugestoes({ comLista, altera }: { comLista: boolean; altera: boolean }): BlocoDaExplicacao[] {
  const passos = comLista ? PASSOS_DAS_SUGESTOES : PASSOS_DAS_SUGESTOES.map((p, i, todos) => (i === todos.length - 1 ? { ...p, texto: `${p.texto} ${A_RECUSADA_NAO_VOLTA}` } : p));
  return [
    { titulo: 'Como funciona', conteudo: <Passos passos={passos} /> },
    { titulo: 'De onde vem', conteudo: <ListaComIcones itens={comIcones(ORIGENS_DAS_SUGESTOES, [ClipboardList, PencilLine, Undo2, BookOpen])} /> },
    {
      titulo: 'Como aparece', exemplo: true,
      conteudo: <><CartaoDaSugestao sugestao={SUGESTAO_DE_EXEMPLO} desenho={altera ? 'botoes' : 'semBotoes'} />{altera ? null : <Texto variante="pequeno">{QUEM_PODE_ADICIONAR}</Texto>}</>,
    },
  ];
}

const estilos = StyleSheet.create({
  forte: { fontFamily: fontes.semi },
  exemplo: { gap: espaco(1.5) },
  fala: { maxWidth: '90%', borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.25) },
  pergunta: { alignSelf: 'flex-end' },
  resposta: { alignSelf: 'flex-start', borderWidth: 1 },
  combinados: { gap: espaco(1) },
  combinado: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1.25) },
});
