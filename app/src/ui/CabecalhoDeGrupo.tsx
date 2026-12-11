import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL, LINHA_DA_FAIXA, RAIO } from '../tema/tokens';
import { Selo, type TipoSelo } from './Selo';
import { Texto } from './Texto';

interface Props {
  titulo: string;
  /** Linha `suave` com o resumo ("Segunda · Treino · 5 exercícios"). */
  resumo?: string;
  /** Depois do resumo, na mesma linha (quebra para baixo se faltar espaço): os selos de contagem da sessão e da refeição (11/12). */
  contagens?: ReactNode;
  Icone?: LucideIcon;
  selo?: { texto: string; tipo: TipoSelo; Icone?: LucideIcon };
  /** Antes do título (o número da série no editor de treino). */
  inicio?: ReactNode;
  /** Ações em ícone/botão pequeno; no celular descem para uma linha abaixo do título. */
  acoes?: ReactNode;
  /** Com `aoAlternar` o título vira botão que recolhe e abre; `aberto` mostra a seta certa. */
  aoAlternar?: () => void;
  aberto?: boolean;
  /** Ações só em ícone: ficam ao lado da seta também no celular, em vez de descer uma linha. */
  acoesJuntas?: boolean;
  /**
   * Linha embaixo da faixa: `forte` (3 px, `bordaCampo`, o padrão, marca o começo de um bloco) ou `fina` (1 px, para
   * um item dentro de outro bloco, como o grupo de séries aberto).
   */
  linha?: 'forte' | 'fina';
  /** O resumo numa linha só, com reticências no fim (o item de uma lista que mostra o começo de um texto longo). */
  resumoEmUmaLinha?: boolean;
}

/**
 * Faixa de grupo (nível 2): sessão, refeição, pasta, dia. Fundo `superficie3` (o mais forte dos níveis) ocupando a
 * largura do cartão, com divisor embaixo, para o título se destacar do conteúdo. Vai no `cabecalho` do `Cartao`, que então deixa de ter padding em volta dela.
 */
export function CabecalhoDeGrupo({ titulo, resumo, contagens, Icone, selo, inicio, acoes, aoAlternar, aberto = true, acoesJuntas, linha = 'forte', resumoEmUmaLinha }: Props) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const largo = width >= LARGURA_MENU_LATERAL || !!acoesJuntas;
  const Seta = aberto ? ChevronUp : ChevronDown;
  const identificacao = (
    <>
      {inicio ?? null}
      {Icone ? <Icone size={18} color={cores.textoSuave} /> : null}
      <View style={estilos.textos}>
        {/* O selo fica logo depois do título (e quebra para baixo dele se faltar espaço), não solto no canto. */}
        <View style={estilos.tituloESelo}>
          <Texto variante="bloco" style={estilos.titulo}>{titulo}</Texto>
          {selo ? <Selo texto={selo.texto} tipo={selo.tipo} Icone={selo.Icone} /> : null}
        </View>
        {contagens ? (
          <View style={estilos.resumoEContagens}>
            {resumo ? <Texto variante="suave" numerico>{resumo}</Texto> : null}
            {contagens}
          </View>
        ) : resumo ? <Texto variante="suave" numerico numberOfLines={resumoEmUmaLinha ? 1 : undefined}>{resumo}</Texto> : null}
      </View>
    </>
  );
  return (
    <View
      style={[
        estilos.faixa,
        largo ? estilos.faixaLarga : estilos.faixaEstreita,
        linha === 'forte' ? { backgroundColor: cores.superficie3, borderColor: cores.divisor, borderBottomWidth: LINHA_DA_FAIXA } : { backgroundColor: cores.superficie3, borderColor: cores.divisor },
        // Item fechado (`fina`): a faixa é o item inteiro, sem linha embaixo encostando na borda dele.
        linha === 'fina' && aoAlternar && !aberto ? { borderBottomWidth: 0 } : null,
      ]}>
      {aoAlternar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${titulo}, ${aberto ? 'aberto' : 'recolhido'}`}
          accessibilityState={{ expanded: aberto }}
          aria-expanded={aberto}
          onPress={aoAlternar}
          style={({ pressed }) => [estilos.identificacao, { opacity: pressed ? 0.7 : 1 }]}>
          {identificacao}
          <Seta size={18} color={cores.textoSuave} style={estilos.seta} />
        </Pressable>
      ) : (
        <View style={estilos.identificacao}>{identificacao}</View>
      )}
      {acoes ? <View style={[estilos.acoes, !largo && estilos.acoesEstreitas]}>{acoes}</View> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  faixa: { borderBottomWidth: 1, borderTopLeftRadius: RAIO, borderTopRightRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1) },
  faixaLarga: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  faixaEstreita: { gap: espaco(0.5) },
  identificacao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexShrink: 1, flexGrow: 1, minHeight: ALVO_TOQUE },
  textos: { flexShrink: 1, flexGrow: 1, gap: 1 },
  tituloESelo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2 },
  resumoEContagens: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2 },
  titulo: { fontSize: 17, lineHeight: 22, flexShrink: 1 },
  // A seta não encolhe quando o resumo de uma linha só é mais longo que a faixa.
  seta: { flexShrink: 0 },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexWrap: 'wrap', maxWidth: '100%' },
  acoesEstreitas: { paddingBottom: espaco(0.5) },
});
