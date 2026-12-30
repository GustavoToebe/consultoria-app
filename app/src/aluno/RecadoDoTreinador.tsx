import { MessageSquare } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO_CONTROLE } from '../tema/tokens';
import { LARGURA_DA_FAIXA_DA_SERIE } from '../ui/pinturaDaSerie';
import { superficiePintada } from '../ui/superficiePintada';
import { Texto } from '../ui/Texto';

export const TITULO_DO_RECADO = 'Do seu treinador';

/**
 * O recado do treinador na tela do aluno (30/12, retorno do Saraiva: o aluno não percebia a observação pequena e cinza): fundo
 * próprio, faixa lateral, ícone, título "Do seu treinador" e o texto em 15 px na cor principal, em peso normal. Peça única:
 * toda observação que o treinador escreve (alimento, refeição, dieta, suplemento, exercício, série, treino, mobilidade) passa
 * por aqui. Na leitura do próprio treinador, `titulo` diz só "Observação". `texto` sai como foi escrito; `children` é para quem já tem o texto pronto (o `TextoFormatado` da dieta).
 */
export function RecadoDoTreinador({ texto, children, testID, titulo = TITULO_DO_RECADO }: { texto?: string | null; children?: ReactNode; testID?: string; titulo?: string }) {
  const { cores, variante } = useTema();
  const limpo = texto?.trim();
  if (!limpo && !children) return null;
  return (
    // Fundo opaco: o par de contraste não depende de onde o recado está (cartão, série pintada, item feito em verde).
    <View style={[estilos.recado, { backgroundColor: superficiePintada(cores.informacao, cores.superficie, variante, cores).forte }]}>
      <View style={[estilos.faixa, { backgroundColor: cores.informacao }]} />
      <View style={estilos.corpo}>
        <View style={estilos.titulo}>
          <MessageSquare size={16} color={cores.informacao} strokeWidth={2.25} aria-hidden />
          <Texto style={estilos.nome}>{titulo}</Texto>
        </View>
        {limpo ? <Texto numerico style={estilos.corrido} testID={testID}>{limpo}</Texto> : null}
        {children}
      </View>
    </View>
  );
}

/**
 * O começo do recado (até duas linhas) para o que está recolhido: a observação nunca nasce escondida. Tocar no texto cortado
 * abre (`aoAbrir`); fica fora do botão e do Tab, então o nome acessível do botão não muda e não há dois controles iguais.
 */
export function ComecoDoRecado({ texto, aoAbrir }: { texto: string | null | undefined; aoAbrir?: () => void }) {
  const { cores } = useTema();
  const limpo = texto?.replace(/\s+/g, ' ').trim();
  if (!limpo) return null;
  const conteudo = (
    <>
      <View style={estilos.icone}><MessageSquare size={16} color={cores.informacao} strokeWidth={2.25} aria-hidden /></View>
      <Texto numerico numberOfLines={2} style={estilos.linha}>{limpo}</Texto>
    </>
  );
  if (!aoAbrir) return <View style={estilos.comeco}>{conteudo}</View>;
  return <Pressable accessible={false} tabIndex={-1} onPress={aoAbrir} style={estilos.comeco}>{conteudo}</Pressable>;
}

const estilos = StyleSheet.create({
  recado: { alignSelf: 'stretch', flexDirection: 'row', borderRadius: RAIO_CONTROLE, overflow: 'hidden' },
  faixa: { width: LARGURA_DA_FAIXA_DA_SERIE },
  corpo: { flex: 1, minWidth: 0, gap: espaco(0.25), paddingVertical: espaco(1), paddingHorizontal: espaco(1.25) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  nome: { flexShrink: 1, fontFamily: fontes.semi },
  corrido: { maxWidth: LARGURA_TEXTO_CORRIDO },
  comeco: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  icone: { paddingTop: 3 },
  linha: { flex: 1, minWidth: 0, maxWidth: LARGURA_TEXTO_CORRIDO },
});
