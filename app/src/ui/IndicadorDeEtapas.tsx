import { Check } from 'lucide-react-native';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, RAIO_CONTROLE, espaco, fontes, textoSobre } from '../tema/tokens';
import { Selo } from './Selo';
import { sobre } from './sobre';
import { Texto } from './Texto';

/** Abaixo disto o indicador vira o texto "Etapa N de M · nome" (o celular). */
export const LARGURA_DO_TEXTO = 600;
/** Abaixo disto (e acima do texto) só a etapa atual mostra o nome; as outras ficam no número ou no ✓. */
const LARGURA_DOS_NOMES = 900;

type Situacao = 'feita' | 'atual' | 'futura';
type Modo = 'texto' | 'numeros' | 'nomes';

/** O modo pela largura do conteúdo. `poucas`: etapas de nome curto, com todos os nomes já a partir de `LARGURA_DO_TEXTO`. */
export const modoDasEtapas = (largura: number, poucas = false): Modo =>
  largura < LARGURA_DO_TEXTO ? 'texto' : poucas || largura >= LARGURA_DOS_NOMES ? 'nomes' : 'numeros';

export interface EtapaDoIndicador<E> {
  etapa: E;
  rotulo: string;
  /** Padrão: pela posição (antes da atual, feita; depois, futura). Só para fluxo em que as etapas não seguem a ordem. */
  situacao?: Situacao;
  /** Selo âmbar com a contagem, ao lado do nome. */
  pendencias?: number;
  /** Padrão: "Etapa N de M: nome" (", concluída" na feita). */
  nomeAcessivel?: string;
}

// `aria-current` só na atual (APG, indicador de passos).
const atributosDoPasso = (s: Situacao) => (s === 'atual' ? { 'aria-current': 'step' as const } : {});

/**
 * O indicador de etapas do app (28/12, uma peça só no lugar de seis desenhos): a atual com o número cheio na cor de ação e
 * o nome em semibold, a feita com ✓ neutro, a futura neutra; o fio até a atual é mais forte que o das próximas. `modo`:
 * `nomes` (todos à vista), `numeros` (o nome só na atual) ou `texto` (só "Etapa N de M · nome", no celular); quem mede a
 * largura escolhe por `modoDasEtapas`. Com `aoAbrir` as etapas feitas viram botão (todas, com `abreTodas`); `null` = o
 * fluxo deixa voltar, mas não agora. `pintura` só nas telas públicas, com a marca da consultoria.
 */
export function IndicadorDeEtapas<E extends string | number>({ etapas, atual, modo, aoAbrir, abreTodas = false, rotuloDaLista, pintura }: {
  etapas: readonly EtapaDoIndicador<E>[];
  atual: E;
  modo: Modo;
  aoAbrir?: ((etapa: E) => void) | null;
  abreTodas?: boolean;
  rotuloDaLista: string;
  /** `atual`: o círculo da atual; `feita`: também o da concluída e o fio até a atual (sem ela, neutros). */
  pintura?: { atual: string; feita?: string | null };
}) {
  const { cores } = useTema();
  const total = etapas.length;
  const posicao = Math.max(1, etapas.findIndex((e) => e.etapa === atual) + 1);
  if (modo === 'texto') {
    const nome = etapas[posicao - 1].rotulo;
    return <Texto variante="secao" accessibilityLabel={`Etapa ${posicao} de ${total}: ${nome}`}>{`Etapa ${posicao} de ${total} · ${nome}`}</Texto>;
  }
  // Só o fluxo com botões ganha o alvo de 44 e o recuo do hover; o recuo sai pela margem das pontas, para o círculo alinhar com o conteúdo.
  const comBotoes = aoAbrir !== undefined;
  return (
    <View role="list" aria-label={rotuloDaLista} style={estilos.linha}>
      {etapas.map((e, i) => {
        const n = i + 1;
        const s = e.situacao ?? (n < posicao ? 'feita' : n === posicao ? 'atual' : 'futura');
        const rotuloAcessivel = e.nomeAcessivel ?? `Etapa ${n} de ${total}: ${e.rotulo}${s === 'feita' ? ', concluída' : ''}`;
        const clicavel = !!aoAbrir && (abreTodas || s === 'feita');
        const comNome = modo === 'nomes' || s === 'atual';
        const passo = [estilos.passo, comBotoes ? estilos.alvo : null];
        const conteudo = (
          <>
            <Marcador n={n} s={s} pintura={pintura} />
            {comNome ? (
              <Texto aria-hidden variante={s === 'atual' ? 'rotulo' : 'pequeno'} cor={s === 'futura' ? cores.textoSuave : cores.texto}
                numberOfLines={modo === 'numeros' ? 2 : 1} style={[estilos.nome, s === 'atual' && estilos.nomeAtual]}>{e.rotulo}</Texto>
            ) : null}
            {modo === 'nomes' && e.pendencias ? <View aria-hidden><Selo texto={String(e.pendencias)} tipo="atencao" /></View> : null}
          </>
        );
        return (
          <Fragment key={e.rotulo}>
            {i > 0 ? <View aria-hidden style={[estilos.fio, modo === 'nomes' ? estilos.fioMinimo : null, { backgroundColor: n <= posicao ? pintura?.feita ?? cores.bordaCampo : cores.divisor }]} /> : null}
            <View role="listitem" aria-label={clicavel ? undefined : rotuloAcessivel} {...atributosDoPasso(s)} style={[comNome ? estilos.itemComNome : estilos.item, comBotoes && i === 0 && estilos.primeiro, comBotoes && n === total && estilos.ultimo]}>
              {clicavel ? (
                <Pressable accessibilityRole="button" accessibilityLabel={e.nomeAcessivel ?? `${rotuloAcessivel}. Abrir esta etapa`} onPress={() => aoAbrir(e.etapa)}
                  style={(estado) => [passo, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
                  {conteudo}
                </Pressable>
              ) : <View style={passo}>{conteudo}</View>}
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

/** Círculo da etapa: a atual cheia; a feita com ✓; a futura só com o contorno. Só desenho. */
function Marcador({ n, s, pintura }: { n: number; s: Situacao; pintura?: { atual: string; feita?: string | null } }) {
  const { cores, fatorTexto } = useTema();
  const cheio = s === 'atual' ? pintura?.atual ?? cores.acao : s === 'feita' ? pintura?.feita ?? null : null;
  const sobreCheio = !cheio ? null : pintura ? textoSobre(cheio) : cores.sobreAcao;
  return (
    <View aria-hidden style={[estilos.circulo, { borderColor: cheio ?? (s === 'feita' ? cores.texto : cores.bordaCampo), backgroundColor: cheio ?? 'transparent' }]}>
      {s === 'feita'
        ? <Check size={14} color={sobreCheio ?? cores.texto} strokeWidth={3} />
        : <Texto style={[estilos.numero, { fontSize: 12 / fatorTexto, lineHeight: 16 / fatorTexto, color: sobreCheio ?? cores.textoSuave }]}>{String(n)}</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center' },
  primeiro: { marginLeft: -espaco(1) },
  ultimo: { marginRight: -espaco(1) },
  item: { flexShrink: 0 },
  // Na largura apertada é o nome que encolhe com reticências (ele inteiro está no nome acessível), nunca a linha quebra.
  itemComNome: { flexShrink: 1, minWidth: 0 },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexShrink: 1, minWidth: 0 },
  // 44 × 44 também no arranjo só com números (a feita vira um ✓ de 24 px).
  alvo: { minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  nome: { flexShrink: 1 },
  nomeAtual: { fontFamily: fontes.semi },
  fio: { flexGrow: 1, flexShrink: 1, height: 1, marginHorizontal: espaco(0.5) },
  fioMinimo: { minWidth: espaco(1.5) },
  circulo: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fontes.semi },
});
