import { Check } from 'lucide-react-native';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../../tema/TemaProvider';
import { ALVO_TOQUE, RAIO_CONTROLE, espaco, fontes } from '../../../tema/tokens';
import { sobre } from '../../../ui/sobre';
import { Texto } from '../../../ui/Texto';

/** Abaixo disto o indicador vira o texto "Etapa N de M · nome" (o celular). */
export const LARGURA_DO_TEXTO = 600;
/** Abaixo disto (e acima do texto) só a etapa atual mostra o nome; as outras ficam no número ou no ✓. */
const LARGURA_DOS_NOMES = 900;

type Situacao = 'feita' | 'atual' | 'futura';
// `aria-current` só na atual (APG, indicador de passos), como em `EtapasDaImportacao`.
const atributosDoPasso = (s: Situacao) => (s === 'atual' ? { 'aria-current': 'step' as const } : {});

/**
 * Etapas da planilha completa na largura toda (30/11), ligadas por um fio: a atual com o número cheio na cor de ação, a feita
 * com ✓ neutro (botão que volta a ela pelo mesmo caminho do Voltar, quando `aoVoltarPara` vem), a futura neutra e sem toque.
 * O fio até a atual é mais forte que o das futuras. Cada etapa se chama "Etapa N de M: nome" (", concluída" na feita) e a
 * atual leva `aria-current="step"`. Abaixo de `LARGURA_DO_TEXTO` é só o texto, como antes; a numeração é a posição na
 * lista (sem a amostra, 1 a 5). Também no "Trazer pronto" dos editores (22/12), com `nomesSempre`: são três nomes curtos.
 */
export function IndicadorDeEtapas<E extends string | number>({ etapas, atual, largura, aoVoltarPara, nomesSempre = false, rotuloDaLista = 'Etapas da importação' }: {
  etapas: readonly { etapa: E; rotulo: string }[];
  atual: E;
  /** A largura medida do conteúdo. */
  largura: number;
  /** Volta a uma etapa feita; `null` quando voltar não vale agora (enviando, ou no resultado). */
  aoVoltarPara: ((etapa: E) => void) | null;
  /** Poucas etapas de nome curto: todos os nomes à vista já a partir de `LARGURA_DO_TEXTO`. */
  nomesSempre?: boolean;
  rotuloDaLista?: string;
}) {
  const { cores } = useTema();
  const total = etapas.length;
  const posicao = Math.max(1, etapas.findIndex((e) => e.etapa === atual) + 1);
  const nome = etapas[posicao - 1].rotulo;
  if (largura < LARGURA_DO_TEXTO) {
    return <Texto variante="secao" accessibilityLabel={`Etapa ${posicao} de ${total}: ${nome}`}>{`Etapa ${posicao} de ${total} · ${nome}`}</Texto>;
  }
  const comNomes = nomesSempre || largura >= LARGURA_DOS_NOMES;
  return (
    <View role="list" aria-label={rotuloDaLista} style={estilos.linha}>
      {etapas.map(({ etapa, rotulo }, i) => {
        const n = i + 1;
        const s: Situacao = n < posicao ? 'feita' : n === posicao ? 'atual' : 'futura';
        const rotuloAcessivel = `Etapa ${n} de ${total}: ${rotulo}${s === 'feita' ? ', concluída' : ''}`;
        const clicavel = s === 'feita' && aoVoltarPara !== null;
        const conteudo = (
          <>
            <Marcador n={n} s={s} />
            {comNomes || s === 'atual' ? (
              <Texto aria-hidden variante={s === 'atual' ? 'rotulo' : 'pequeno'} cor={s === 'futura' ? cores.textoSuave : cores.texto}
                numberOfLines={1} style={[estilos.nome, s === 'atual' && estilos.nomeAtual]}>{rotulo}</Texto>
            ) : null}
          </>
        );
        return (
          <Fragment key={rotulo}>
            {i > 0 ? <View aria-hidden style={[estilos.fio, { backgroundColor: n <= posicao ? cores.bordaCampo : cores.divisor }]} /> : null}
            <View role="listitem" aria-label={clicavel ? undefined : rotuloAcessivel} {...atributosDoPasso(s)} style={estilos.item}>
              {clicavel ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`${rotuloAcessivel}. Abrir esta etapa`} onPress={() => aoVoltarPara?.(etapa)}
                  style={(e) => [estilos.passo, estilos.alvo, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
                  {conteudo}
                </Pressable>
              ) : <View style={[estilos.passo, estilos.alvo]}>{conteudo}</View>}
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

/** Círculo da etapa: a atual cheia na cor de ação; a feita com ✓ neutro; a futura só com o contorno. Só desenho. */
function Marcador({ n, s }: { n: number; s: Situacao }) {
  const { cores, fatorTexto } = useTema();
  const cor = s === 'atual' ? cores.acao : s === 'feita' ? cores.texto : cores.bordaCampo;
  return (
    <View aria-hidden style={[estilos.circulo, { borderColor: cor, backgroundColor: s === 'atual' ? cores.acao : 'transparent' }]}>
      {s === 'feita'
        ? <Check size={14} color={cores.texto} strokeWidth={3} />
        : <Texto style={[estilos.numero, { fontSize: 12 / fatorTexto, lineHeight: 16 / fatorTexto, color: s === 'atual' ? cores.sobreAcao : cores.textoSuave }]}>{String(n)}</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  item: { flexShrink: 0 },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  // 44 × 44 também no arranjo só com números (a feita vira um ✓ de 24 px).
  alvo: { minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, justifyContent: 'center' },
  nome: { flexShrink: 1 },
  nomeAtual: { fontFamily: fontes.semi },
  fio: { flexGrow: 1, flexShrink: 1, height: 1, minWidth: espaco(2), marginHorizontal: espaco(0.5) },
  circulo: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fontes.semi },
});
