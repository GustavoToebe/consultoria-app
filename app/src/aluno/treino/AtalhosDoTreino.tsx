import { router, type Href } from 'expo-router';
import { Check, ChevronRight, HeartPulse } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { semanaDoCardio } from '../../dominio/evolucaoDoCardio';
import { contornoDoCartao } from '../../dominio/preferencias';
import { useAluno } from '../../offline/AlunoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { useEmPrevia } from '../../ui/emPrevia';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { CAMINHO_DO_CARDIO } from '../cardio/alvoDoCardio';
import { useHojeEmBrasilia } from '../useDiaDeHoje';

/**
 * Topo da aba Treino no celular: mobilidade e cardio num cartão só, uma linha cada, para as divisões da semana continuarem na
 * primeira tela. `mobilidade` é o `CartaoDaMobilidade consulta`, que desenha a própria linha.
 */
export function AtalhosDoTreino({ mobilidade }: { mobilidade: ReactNode }) {
  const hoje = useHojeEmBrasilia();
  const { cores, preferencias } = useTema();
  const { cardios } = useAluno();
  const semCardio = useEmPrevia();
  const semana = semanaDoCardio(cardios, hoje);
  const detalhe = semana ? `${semana.quantos} · ${semana.minutos} min nesta semana` : 'Cronômetro, registro e evolução';
  return (
    <View style={[estilos.cartao, { backgroundColor: cores.superficie, borderColor: contornoDoCartao(cores, preferencias.contraste) }]}>
      {mobilidade}
      {semCardio ? null : <LinhaDeAtalho titulo="Cardio" detalhe={detalhe} rotulo={`Cardio, ${detalhe}`} href={CAMINHO_DO_CARDIO} icone={<HeartPulse size={22} color={cores.texto} />} />}
    </View>
  );
}

/** Uma linha que é um link só: ícone, nome, situação e a seta. */
export function LinhaDeAtalho({ titulo, detalhe, rotulo, href, icone, feito = false, testID }: {
  titulo: string; detalhe: string; rotulo: string; href: Href; icone: ReactNode; feito?: boolean; testID?: string;
}) {
  const { cores } = useTema();
  return (
    <Pressable testID={testID} accessibilityRole="link" accessibilityLabel={rotulo} {...propsDeLink(href, () => router.navigate(href))}
      style={(estado) => [estilos.linha, sobre(estado) && { backgroundColor: cores.sobre }]}>
      <View aria-hidden style={[estilos.icone, feito ? { backgroundColor: cores.sucessoSuave, borderColor: cores.sucessoSuave } : { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        {feito ? <Check size={18} color={cores.sucesso} strokeWidth={3} /> : icone}
      </View>
      <View style={estilos.textos}>
        <Texto style={estilos.nome}>{titulo}</Texto>
        <Texto variante="suave" numerico numberOfLines={1}>{detalhe}</Texto>
      </View>
      <ChevronRight size={20} color={cores.textoSuave} aria-hidden />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1.5), paddingVertical: espaco(0.75), paddingHorizontal: espaco(1.5) },
  icone: { width: 36, height: 36, borderRadius: RAIO, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.negrito, fontSize: 15, lineHeight: 20 },
});
