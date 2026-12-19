import { GripVertical, Plus, TriangleAlert, X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import type { Alimento, ItemDieta, SubstitutoDieta } from '../../api/tipos';
import { origemDoAlimento } from '../../dominio/escolhaDoAlimento';
import { numeroParaTela, SEM_DADO } from '../../dominio/formatos';
import {
  ALCA, ALTURA_DO_NOME, type ArranjoDoCartao, arranjoDosSubstitutos, KCAL, LARGURA_AO_LADO, NOME_MINIMO, QUANTIDADE, RESPIRO, VALORES, VAO, VAO_DA_GRADE,
} from '../../dominio/gradeDosSubstitutos';
import { moverPara } from '../../dominio/reordenar';
import {
  algumForaDoPadrao, avisoDeParecido, comQuantidadeDoSubstituto, LIMITE_DE_SUBSTITUTOS, recalcularPelasCalorias, SUBSTITUTOS_MAXIMO, textoDaDiferencaDoSubstituto,
  tituloDosSubstitutos,
} from '../../dominio/substitutos';
import { chaveDoItemDaTaco } from '../../dominio/taco';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { type ArrasteDaLista, ItemArrastavel, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { Grade } from '../../ui/Grade';
import { lerDaSessao } from '../../ui/cacheDaSessao';
import { MensagemDeErro } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { IconeBotao } from '../../ui/IconeBotao';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { ValoresDaDieta } from '../../ui/ValoresDaDieta';
import { acoesDeMover } from '../acoesDeMover';
import { FolhaDeAcoes } from '../FolhaDeAcoes';

/** A partir desta largura o editor do alimento (`LinhaDoAlimento`) põe os substitutos ao lado de "Quanto". */
export const LARGURA_EM_UMA_LINHA = LARGURA_AO_LADO;
const colunasDaGrade = (largura: number) => arranjoDosSubstitutos(largura).colunas;

const WEB = Platform.OS === 'web';

/**
 * Os substitutos do alimento aberto (D3; 18/12, `docs/planos/substitutos-multiselect-18-12.md`; grade de 19/12):
 * "Substitutos · N de 6" e, na largura toda do bloco, uma grade de cartões (`ui/Grade`): 2 colunas quando cabem dois cartões
 * de `CARTAO_MINIMO`, senão 1, pela largura medida do próprio bloco; vão fixo e cartões da mesma altura
 * (`dominio/gradeDosSubstitutos`). Cada cartão: a alça, o nome com o selo da origem e, logo embaixo, o aviso âmbar de parecido
 * e os chips P, C e G com as cores dos macros (`ValoresDaDieta`, a mesma peça da lista de alimentos; o chip inteiro desce,
 * nunca corta); à direita a quantidade com o "g" dentro, a kcal com o que sobra contra o item e o ✕. O nome quebra em até 2
 * linhas (1 com o aviso). Pela largura da célula, o cartão é uma linha só, tem a quantidade e a kcal empilhadas ao lado do
 * nome ou, estreito, as desce para uma segunda linha (sem vão de mais de ~120 px entre as peças). A próxima célula é "Adicionar
 * substituto" (tracejada, da altura dos cartões); cheio, ela sai e fica "Limite de 6 substitutos" embaixo. Arrastar pela
 * alça reordena na ordem de leitura (esquerda para a direita, de cima para baixo; "Ordem alterada." com Desfazer); tocar na
 * alça abre "Mover para cima/baixo" (o caminho sem arrastar, WCAG 2.5.7). O ✕ remove sem perguntar (quem chama avisa com
 * Desfazer). Os substitutos nunca somam no total.
 */
export function ListaDeSubstitutos({ item, nome, biblioteca, aoMudar, aoRemover, aoAdicionar }: {
  item: ItemDieta;
  nome: string;
  /** Para o selo da origem e o "Recalcular pelas calorias" acharem o alimento de cada substituto. */
  biblioteca?: Alimento[];
  aoMudar: (parcial: Partial<ItemDieta>) => void;
  aoRemover: (indice: number) => void;
  /** Sem ela (sem biblioteca), não há "Adicionar substituto". */
  aoAdicionar?: () => void;
}) {
  const { cores } = useTema();
  const substitutos = item.substitutos ?? [];
  const { largura, aoMedir } = useFaixaDeLargura();
  const { colunas, cartao, altura } = arranjoDosSubstitutos(largura);
  const [mover, setMover] = useState<number | null>(null);
  const reordenar = (de: number, para: number) => aoMudar({ substitutos: moverPara(substitutos, de, para) });
  // Em duas colunas a ordem é a de leitura (`linhas`: as linhas de cima e, na do ponteiro, os da esquerda dele).
  const arraste = useArrasteDaLista({ total: substitutos.length, eixo: colunas > 1 ? 'linhas' : 'vertical', folga: VAO_DA_GRADE / 2, aoSoltar: reordenar });
  const alimentoDe = (s: SubstitutoDieta): Alimento | undefined => (s.alimentoId
    ? biblioteca?.find((a) => a.id === s.alimentoId) ?? lerDaSessao<Alimento>(chaveDoItemDaTaco(s.alimentoId)) ?? undefined
    : undefined);
  const recalcular = biblioteca && algumForaDoPadrao(item, biblioteca);
  const emMovimento = mover !== null ? substitutos[mover] : undefined;
  const podeAdicionar = aoAdicionar && substitutos.length < SUBSTITUTOS_MAXIMO;
  return (
    <View style={estilos.lista}>
      <Texto variante="secao" nivel={3}>{tituloDosSubstitutos(substitutos.length)}</Texto>
      {substitutos.length === 0 ? <Texto cor="suave">Nenhum</Texto> : null}
      {substitutos.length > 0 || podeAdicionar ? (
        <View testID="linhas-dos-substitutos" onLayout={aoMedir}>
          <Grade gap={VAO_DA_GRADE} colunas={colunasDaGrade}>
            {substitutos.map((s, i) => {
              const alimento = alimentoDe(s);
              return (
                <LinhaDoSubstituto key={`${s.alimentoId ?? s.nome}-${i}`} s={s} indice={i} cartao={cartao} altura={altura} arraste={arraste}
                  origem={alimento ? origemDoAlimento(alimento) : null} diferenca={textoDaDiferencaDoSubstituto(item, s)} aviso={avisoDeParecido(item, substitutos, i)}
                  aoMudarQuantidade={(q) => aoMudar({ substitutos: substitutos.map((x, j) => (j === i ? comQuantidadeDoSubstituto(x, q) : x)) })}
                  aoMover={() => setMover(i)} aoRemover={() => aoRemover(i)} />
              );
            })}
            {podeAdicionar ? (
              <Pressable key="adicionar" testID="adicionar-substituto" accessibilityRole="button" accessibilityLabel={`Adicionar substituto de ${nome}`} onPress={aoAdicionar}
                style={(st) => [estilos.adicionar, { minHeight: altura, borderColor: cores.bordaCampo, backgroundColor: sobre(st) ? cores.superficie2 : 'transparent' }]}>
                <Plus size={18} color={cores.textoSuave} strokeWidth={2} aria-hidden />
                <Texto style={[estilos.textoDoAdicionar, { color: cores.textoSuave }]}>Adicionar substituto</Texto>
              </Pressable>
            ) : null}
          </Grade>
        </View>
      ) : null}
      {recalcular ? (
        <View style={estilos.recalcular}>
          <Botao tipo="secundario" rotulo="Recalcular pelas calorias" rotuloAcessivel={`Recalcular os substitutos de ${nome} pelas calorias`}
            aoTocar={() => { if (biblioteca) aoMudar({ substitutos: recalcularPelasCalorias(item, biblioteca) }); }} />
        </View>
      ) : null}
      {aoAdicionar && !podeAdicionar ? <Texto testID="limite-de-substitutos" variante="pequeno" cor="suave">{LIMITE_DE_SUBSTITUTOS}</Texto> : null}
      {mover !== null && emMovimento ? (
        <FolhaDeAcoes titulo={emMovimento.nome} aoFechar={() => setMover(null)}
          acoes={acoesDeMover({ nome: emMovimento.nome, posicao: mover, total: substitutos.length, aoMover: (d) => reordenar(mover, mover + d) })} />
      ) : null}
    </View>
  );
}

function LinhaDoSubstituto({ s, indice, cartao, altura, arraste, origem, diferenca, aviso, aoMudarQuantidade, aoMover, aoRemover }: {
  s: SubstitutoDieta; indice: number; cartao: ArranjoDoCartao; altura: number; arraste: ArrasteDaLista;
  origem: string | null; diferenca: string | null; aviso: string | null;
  aoMudarQuantidade: (q: number | null) => void; aoMover: () => void; aoRemover: () => void;
}) {
  const { cores } = useTema();
  // O texto do erro fica embaixo do cartão inteiro (no campo estreito quebraria em várias linhas), não só a cor.
  const erro = s.quantidade !== null && s.quantidade <= 0 ? 'Use um número maior que zero.' : null;
  const comNome = (el: View | null) => {
    if (WEB && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', s.nome);
  };
  // Os macros da quantidade, gravados com ela (o substituto antigo, sem eles, mostra "—" em cada um); sem fibra, que o substituto não grava.
  const totais = { kcal: null, proteina: s.proteina ?? null, carboidrato: s.carboidrato ?? null, gordura: s.gordura ?? null };
  const nome = (
    <View testID="bloco-do-nome" style={[estilos.celulaDoNome, cartao === 'umaLinha' ? estilos.nomeNaLinha : estilos.nomeFlexivel]}>
      <View testID="nome-do-substituto" style={estilos.nomeESelo}>
        <View ref={comNome} style={estilos.nome}>
          <Texto numberOfLines={aviso ? 1 : 2} style={estilos.textoDoNome}>{s.nome}</Texto>
        </View>
        {origem ? <Selo texto={origem} tipo="neutro" /> : null}
      </View>
      {aviso ? (
        <View role="note" style={estilos.aviso}>
          <TriangleAlert size={14} color={cores.atencao} strokeWidth={2.25} aria-hidden />
          <Texto variante="pequeno" cor={cores.atencao} numberOfLines={1} style={estilos.textoDoAviso}>{aviso}</Texto>
        </View>
      ) : null}
      <View testID="macros-do-substituto"><ValoresDaDieta totais={totais} inicio semKcal /></View>
    </View>
  );
  const quantidade = (
    <View testID="quantidade-do-substituto" style={estilos.quantidade}>
      <CampoNumerico rotulo={`Quantidade de ${s.nome} (${s.unidade})`} rotuloOculto sufixo={s.unidade} sufixoNaCaixa valor={s.quantidade}
        aoMudar={aoMudarQuantidade} erro={erro} erroSemTexto />
    </View>
  );
  const kcal = (
    // Na linha só, a kcal e a diferença ficam lado a lado quando cabem (`flexWrap`).
    <View testID="kcal-do-substituto" style={cartao === 'umaLinha' ? estilos.kcal : estilos.kcalEmbaixo}>
      <Texto numerico numberOfLines={1}>{s.kcal != null ? `${numeroParaTela(s.kcal, 0)} kcal` : SEM_DADO}</Texto>
      {diferenca ? <Texto variante="pequeno" numerico cor="suave">{diferenca}</Texto> : null}
    </View>
  );
  const remover = <IconeBotao Icone={X} rotulo={`Tirar o substituto ${s.nome}`} aoTocar={aoRemover} />;
  return (
    <ItemArrastavel arraste={arraste} indice={indice} style={[estilos.cartao, { minHeight: altura, backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
      <View testID="linha-do-substituto" role="group" aria-label={s.nome} style={cartao === 'duasLinhas' ? estilos.duasLinhas : estilos.umaLinha}>
        {cartao === 'umaLinha' ? (
          <>
            <AlcaDoSubstituto arraste={arraste} indice={indice} nome={s.nome} aoTocar={aoMover} />
            {nome}
            {quantidade}
            {kcal}
            {remover}
          </>
        ) : cartao === 'valoresAoLado' ? (
          <>
            <AlcaDoSubstituto arraste={arraste} indice={indice} nome={s.nome} aoTocar={aoMover} />
            {nome}
            <View testID="valores-do-substituto" style={estilos.valores}>
              {quantidade}
              {kcal}
            </View>
            {remover}
          </>
        ) : (
          <>
            <View style={estilos.linhaDeCima}>
              <AlcaDoSubstituto arraste={arraste} indice={indice} nome={s.nome} aoTocar={aoMover} />
              {nome}
              {remover}
            </View>
            <View style={estilos.linhaDeBaixo}>
              {quantidade}
              {kcal}
            </View>
          </>
        )}
      </View>
      {erro ? <MensagemDeErro erro={`${s.nome}: ${erro}`} /> : null}
    </ItemArrastavel>
  );
}

/**
 * A alça ⋮⋮ do substituto: arrastar (mouse depois de 4 px, toque longo no aparelho) reordena, e tocar nela abre "Mover para
 * cima/baixo" (o clique que vem logo depois de soltar um arraste não abre). Com um substituto só, fica o lugar vazio.
 */
function AlcaDoSubstituto({ arraste, indice, nome, aoTocar }: { arraste: ArrasteDaLista; indice: number; nome: string; aoTocar: () => void }) {
  const { cores } = useTema();
  if (!arraste.ativo) return <View style={estilos.alca} />;
  return (
    // O detector num `View` (como o cartão do Kanban): direto no `Pressable`, o gesto engolia o toque.
    <GestureDetector gesture={arraste.gesto(indice)}>
      <View collapsable={false} style={[estilos.alca, WEB ? estilos.agarrar : null]}>
        <Pressable testID="alca-do-substituto" accessibilityRole="button" accessibilityLabel={`Mover ${nome}`}
          onPress={() => { if (!arraste.arrastouHaPouco()) aoTocar(); }}
          style={(st) => [estilos.alvoDaAlca, { backgroundColor: sobre(st) ? cores.sobre : 'transparent' }]}>
          <GripVertical size={18} color={cores.textoSuave} strokeWidth={2} />
        </Pressable>
      </View>
    </GestureDetector>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1.5) },
  // O cartão enche a célula da grade (a mesma altura dos vizinhos da linha).
  cartao: { flex: 1, borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: RESPIRO, justifyContent: 'center' },
  umaLinha: { flexDirection: 'row', alignItems: 'center', gap: VAO },
  duasLinhas: { gap: espaco(0.5) },
  linhaDeCima: { flexDirection: 'row', alignItems: 'center', gap: VAO },
  linhaDeBaixo: { flexDirection: 'row', alignItems: 'center', gap: VAO, minHeight: 48, paddingLeft: ALCA + VAO },
  celulaDoNome: { minHeight: ALTURA_DO_NOME, gap: espaco(0.5), justifyContent: 'center' },
  nomeFlexivel: { flex: 1, minWidth: 0 },
  // Na linha só, o que sobra vai em parte ao nome e em dobro à kcal (ver `dominio/gradeDosSubstitutos`).
  nomeNaLinha: { flexGrow: 1, flexShrink: 1, flexBasis: NOME_MINIMO, minWidth: 0 },
  nomeESelo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minWidth: 0 },
  nome: { flexShrink: 1, minWidth: 0 },
  textoDoNome: { fontSize: 15, lineHeight: 20 },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minWidth: 0 },
  textoDoAviso: { flexShrink: 1, minWidth: 0 },
  quantidade: { width: QUANTIDADE, flexShrink: 0 },
  kcal: { flexGrow: 2, flexBasis: KCAL, minWidth: KCAL, flexShrink: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: VAO },
  valores: { width: VALORES, flexShrink: 0, gap: espaco(0.5) },
  kcalEmbaixo: { flex: 1, minWidth: 0, justifyContent: 'center' },
  alca: { width: ALCA, minHeight: ALVO_TOQUE, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', flexShrink: 0, borderRadius: RAIO_CONTROLE },
  alvoDaAlca: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  agarrar: { cursor: 'grab', userSelect: 'none', touchAction: 'none' } as never,
  recalcular: { alignItems: 'flex-start' },
  adicionar: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75),
    borderWidth: 1.5, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5),
  },
  textoDoAdicionar: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21 },
});
