import { Eye } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { CartaoDaSecaoDaMobilidade, CartaoDasOrientacoesDaMobilidade } from '../../aluno/PecasDaMobilidade';
import { type ConteudoMobilidade, type ItemMobilidade, mobilidadeParaApi, type SecaoMobilidade } from '../../dominio/mobilidade';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { elementoDaWeb } from '../painel/edicao/tipos';

const nada = () => undefined;

/**
 * Só olha: os cartões do aluno ficam fora do toque, do Tab (`inert` na web) e do leitor de tela, como na prévia de antes.
 * O conteúdo passa por `mobilidadeParaApi`, para mostrar o que a publicação entrega ("—" sem prescrição, sem "Ver vídeo" com
 * link inválido).
 */
function Inerte({ children, testID }: { children: ReactNode; testID?: string }) {
  const caixa = useRef<View>(null);
  useEffect(() => { elementoDaWeb(caixa.current)?.setAttribute('inert', ''); }, []);
  return (
    <View ref={caixa} testID={testID} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={estilos.pilha}>
      {children}
    </View>
  );
}

/**
 * "Ver como o aluno vê" (receita do treino, 30/11): o modelo ou plano inteiro no painel lateral (`Folha lateral`, 460 px no PC: a largura de um
 * celular; no celular, a folha de baixo), com os cartões da tela do aluno
 * (`aluno/PecasDaMobilidade`), sobre o estado atual do editor (salvo ou não). Saiu da 3ª coluna fixa: a coluna da direita
 * agora é o Resumo, e o botão que abre esta folha mora nele. Os cartões ficam direto no painel (30/11: a caixa de fundo com
 * contorno em volta deles fazia moldura dupla e terminava no meio do painel, deixando uma faixa vazia embaixo).
 */
export function PreviaDaMobilidade({ conteudo, aoFechar }: { conteudo: ConteudoMobilidade; aoFechar: () => void }) {
  const api = mobilidadeParaApi(conteudo);
  return (
    <Folha visivel lateral titulo={TITULO_DA_PREVIA} aoFechar={aoFechar}
      faixa={<Texto variante="suave">{AVISO_DA_PREVIA}</Texto>}>
      <View testID="previa-da-mobilidade">
        <Inerte>
          <CartaoDasOrientacoesDaMobilidade texto={api.orientacoes} />
          {api.secoes.map((s) => <View key={s.uid} testID={`previa-secao-${s.uid}`}><CartaoDaSecaoDaMobilidade secao={s} aoVerVideo={nada} /></View>)}
        </Inerte>
      </View>
    </Folha>
  );
}

const TITULO_DA_PREVIA = 'Como o aluno vê';
const AVISO_DA_PREVIA = 'Prévia do rascunho, com o que ainda não foi salvo nem publicado. Nada aqui é tocável.';

/**
 * A mesma prévia, ao vivo numa coluna ao lado do editor (ultralarga, `dominio/colunasDaMobilidade.previaAoVivoNaLinha`,
 * 08/12): o título, o aviso e os cartões do aluno direto na coluna (sem caixa em volta, como no painel), sobre o estado atual
 * do editor. Quem monta dá a largura de celular e a rolagem própria da coluna.
 */
export function PreviaAoVivoDaMobilidade({ conteudo, acao }: { conteudo: ConteudoMobilidade; /** À direita do título: o botão de recolher a coluna (10/12). */ acao?: ReactNode }) {
  const { cores } = useTema();
  const api = mobilidadeParaApi(conteudo);
  return (
    <View role="region" aria-label={TITULO_DA_PREVIA} testID="previa-ao-vivo-da-mobilidade" style={estilos.aoVivo}>
      <View style={estilos.textosDaPrevia}>
        <View style={estilos.cabecalho}>
          <View aria-hidden><Eye size={16} color={cores.textoSuave} /></View>
          <Texto variante="bloco" nivel={2} style={estilos.titulo}>{TITULO_DA_PREVIA}</Texto>
          {acao}
        </View>
        <Texto variante="suave">{AVISO_DA_PREVIA}</Texto>
      </View>
      <Inerte>
        <CartaoDasOrientacoesDaMobilidade texto={api.orientacoes} />
        {api.secoes.map((s) => <View key={s.uid} testID={`previa-ao-vivo-secao-${s.uid}`}><CartaoDaSecaoDaMobilidade secao={s} aoVerVideo={nada} /></View>)}
      </Inerte>
    </View>
  );
}

/**
 * "PRÉVIA PARA O ALUNO" do item aberto: o cartão da seção como o aluno vê, só com este item (o título da seção em cima,
 * nome, prescrição, a observação e "Ver vídeo"). `acao` = o "Minimizar prévia", à direita do título, como na série do treino.
 */
export function PreviaDoItem({ secao, item, acao }: { secao: SecaoMobilidade; item: ItemMobilidade; acao?: ReactNode }) {
  const { cores } = useTema();
  const [s] = mobilidadeParaApi({ orientacoes: '', secoes: [{ ...secao, itens: [item] }] }).secoes;
  return (
    <View style={estilos.previaDoItem}>
      <View style={estilos.cabecalho}>
        <View aria-hidden><Eye size={14} color={cores.textoSuave} /></View>
        <Texto variante="secao" style={estilos.titulo}>Prévia para o aluno</Texto>
        {acao ? <View style={estilos.acao}>{acao}</View> : null}
      </View>
      <Inerte testID="previa-do-item"><CartaoDaSecaoDaMobilidade secao={s} aoVerVideo={nada} /></Inerte>
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  aoVivo: { gap: espaco(2) },
  textosDaPrevia: { gap: espaco(0.5) },
  previaDoItem: { width: '100%', gap: espaco(1.5) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  titulo: { flex: 1, minWidth: 0 },
  // O alvo de 44 do botão centrado na linha do título sem empurrar o cartão.
  acao: { marginVertical: -espaco(1.5) },
});
