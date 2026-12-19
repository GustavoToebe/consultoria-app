import { GripVertical, Plus, TriangleAlert, X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import type { Alimento, ItemDieta, SubstitutoDieta } from '../../api/tipos';
import { origemDoAlimento } from '../../dominio/escolhaDoAlimento';
import { numeroParaTela, SEM_DADO } from '../../dominio/formatos';
import { moverPara } from '../../dominio/reordenar';
import {
  algumForaDoPadrao, avisoDeParecido, comQuantidadeDoSubstituto, LIMITE_DE_SUBSTITUTOS, recalcularPelasCalorias, SUBSTITUTOS_MAXIMO, textoDaDiferencaDoSubstituto,
  tituloDosSubstitutos,
} from '../../dominio/substitutos';
import { chaveDoItemDaTaco } from '../../dominio/taco';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { type ArrasteDaLista, ItemArrastavel, LARGURA_DA_ALCA, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { lerDaSessao } from '../../ui/cacheDaSessao';
import { MensagemDeErro } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { IconeBotao } from '../../ui/IconeBotao';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { macroPorExtenso } from '../../ui/ValoresDaDieta';
import { acoesDeMover } from '../acoesDeMover';
import { FolhaDeAcoes } from '../FolhaDeAcoes';

/** Larguras fixas das colunas: a quantidade (cabe "1.000" e o "g" dentro), a kcal com a diferença e o P/C/G. */
const QUANTIDADE = 96;
const KCAL = 136;
const MACROS = 120;
const VAO = espaco(1);
/** Nome com ao menos ~160 px: abaixo disso a linha vira duas (nome e ✕ em cima; quantidade, kcal e P/C/G embaixo). */
export const LARGURA_EM_UMA_LINHA = LARGURA_DA_ALCA + 160 + QUANTIDADE + KCAL + MACROS + ALVO_TOQUE + 5 * VAO;

const WEB = Platform.OS === 'web';

/**
 * Os substitutos do alimento aberto (D3; 18/12, `docs/planos/substitutos-multiselect-18-12.md`): "Substitutos · N de 6" e uma
 * linha por substituto em colunas de largura fixa (nome com o selo da origem, quantidade com o "g" dentro, kcal com o que
 * sobra contra o item, P/C/G e ✕), com divisória fina e a mesma altura; o nome quebra em até 2 linhas (1 com o aviso âmbar de
 * parecido). Medida a lista, abaixo de `LARGURA_EM_UMA_LINHA` cada substituto ocupa duas linhas nas mesmas colunas. Arrastar
 * pela alça reordena (a ordem que o aluno vê, com o "Ordem alterada." e Desfazer); tocar na alça abre "Mover para cima/baixo"
 * (o caminho sem arrastar, WCAG 2.5.7). O ✕ remove sem perguntar (quem chama avisa com Desfazer). No fim, "Adicionar
 * substituto" na largura das linhas ou, cheio, "Limite de 6 substitutos". Os substitutos nunca somam no total.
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
  const emUmaLinha = largura >= LARGURA_EM_UMA_LINHA;
  const [mover, setMover] = useState<number | null>(null);
  const reordenar = (de: number, para: number) => aoMudar({ substitutos: moverPara(substitutos, de, para) });
  const arraste = useArrasteDaLista({ total: substitutos.length, folga: 0, aoSoltar: reordenar });
  const alimentoDe = (s: SubstitutoDieta): Alimento | undefined => (s.alimentoId
    ? biblioteca?.find((a) => a.id === s.alimentoId) ?? lerDaSessao<Alimento>(chaveDoItemDaTaco(s.alimentoId)) ?? undefined
    : undefined);
  const recalcular = biblioteca && algumForaDoPadrao(item, biblioteca);
  const emMovimento = mover !== null ? substitutos[mover] : undefined;
  return (
    <View style={estilos.lista}>
      <Texto variante="secao" nivel={3}>{tituloDosSubstitutos(substitutos.length)}</Texto>
      {substitutos.length === 0 ? <Texto cor="suave">Nenhum</Texto> : (
        <View testID="linhas-dos-substitutos" onLayout={aoMedir} style={[estilos.linhas, { borderTopColor: cores.divisor }]}>
          {substitutos.map((s, i) => {
            const alimento = alimentoDe(s);
            return (
              <LinhaDoSubstituto key={`${s.alimentoId ?? s.nome}-${i}`} s={s} indice={i} emUmaLinha={emUmaLinha} arraste={arraste}
                origem={alimento ? origemDoAlimento(alimento) : null} diferenca={textoDaDiferencaDoSubstituto(item, s)} aviso={avisoDeParecido(item, substitutos, i)}
                aoMudarQuantidade={(q) => aoMudar({ substitutos: substitutos.map((x, j) => (j === i ? comQuantidadeDoSubstituto(x, q) : x)) })}
                aoMover={() => setMover(i)} aoRemover={() => aoRemover(i)} />
            );
          })}
        </View>
      )}
      {recalcular ? (
        <View style={estilos.recalcular}>
          <Botao tipo="secundario" rotulo="Recalcular pelas calorias" rotuloAcessivel={`Recalcular os substitutos de ${nome} pelas calorias`}
            aoTocar={() => { if (biblioteca) aoMudar({ substitutos: recalcularPelasCalorias(item, biblioteca) }); }} />
        </View>
      ) : null}
      {aoAdicionar ? (substitutos.length < SUBSTITUTOS_MAXIMO
        ? <Botao tipo="secundario" cheio rotulo="Adicionar substituto" rotuloAcessivel={`Adicionar substituto de ${nome}`} Icone={Plus} aoTocar={aoAdicionar} />
        : (
          <View testID="limite-de-substitutos" style={[estilos.limite, { borderColor: cores.divisor }]}>
            <Texto variante="pequeno" cor="suave">{LIMITE_DE_SUBSTITUTOS}</Texto>
          </View>
        )) : null}
      {mover !== null && emMovimento ? (
        <FolhaDeAcoes titulo={emMovimento.nome} aoFechar={() => setMover(null)}
          acoes={acoesDeMover({ nome: emMovimento.nome, posicao: mover, total: substitutos.length, aoMover: (d) => reordenar(mover, mover + d) })} />
      ) : null}
    </View>
  );
}

/** "P 5 · C 28 · G 0,2" (os macros da quantidade, gravados com ela); o substituto antigo, sem eles, "—". */
const textoDosMacros = (s: SubstitutoDieta) =>
  (s.proteina == null && s.carboidrato == null && s.gordura == null ? SEM_DADO
    : [`P ${numeroParaTela(s.proteina, 1)}`, `C ${numeroParaTela(s.carboidrato, 1)}`, `G ${numeroParaTela(s.gordura, 1)}`].join(' · '));
const macrosPorExtenso = (s: SubstitutoDieta) =>
  [macroPorExtenso('proteína', s.proteina ?? null), macroPorExtenso('carboidrato', s.carboidrato ?? null), macroPorExtenso('gordura', s.gordura ?? null)].join(', ');

function LinhaDoSubstituto({ s, indice, emUmaLinha, arraste, origem, diferenca, aviso, aoMudarQuantidade, aoMover, aoRemover }: {
  s: SubstitutoDieta; indice: number; emUmaLinha: boolean; arraste: ArrasteDaLista;
  origem: string | null; diferenca: string | null; aviso: string | null;
  aoMudarQuantidade: (q: number | null) => void; aoMover: () => void; aoRemover: () => void;
}) {
  const { cores } = useTema();
  // O texto do erro fica embaixo da linha inteira (no campo estreito quebraria em várias linhas), não só a cor.
  const erro = s.quantidade !== null && s.quantidade <= 0 ? 'Use um número maior que zero.' : null;
  const comNome = (el: View | null) => {
    if (WEB && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', s.nome);
  };
  const nome = (
    <View testID="nome-do-substituto" style={estilos.celulaDoNome}>
      <View style={estilos.nomeESelo}>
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
    </View>
  );
  const quantidade = (
    <View testID="quantidade-do-substituto" style={estilos.quantidade}>
      <CampoNumerico rotulo={`Quantidade de ${s.nome} (${s.unidade})`} rotuloOculto sufixo={s.unidade} sufixoNaCaixa valor={s.quantidade}
        aoMudar={aoMudarQuantidade} erro={erro} erroSemTexto />
    </View>
  );
  const kcal = s.kcal != null ? `${numeroParaTela(s.kcal, 0)} kcal` : SEM_DADO;
  // A letra é só visual: o leitor ouve o nome inteiro num texto que não aparece (como em `ValoresDaDieta`).
  const macros = (
    <View>
      <Texto variante="pequeno" numerico numberOfLines={1} aria-hidden>{textoDosMacros(s)}</Texto>
      <Texto style={estilos.soParaLeitor}>{macrosPorExtenso(s)}</Texto>
    </View>
  );
  const remover = <IconeBotao Icone={X} rotulo={`Tirar o substituto ${s.nome}`} aoTocar={aoRemover} />;
  return (
    <ItemArrastavel arraste={arraste} indice={indice} style={[estilos.substituto, { borderBottomColor: cores.divisor }]}>
      <View testID="linha-do-substituto" role="group" aria-label={s.nome} style={emUmaLinha ? estilos.umaLinha : estilos.duasLinhas}>
        {emUmaLinha ? (
          <>
            <AlcaDoSubstituto arraste={arraste} indice={indice} nome={s.nome} aoTocar={aoMover} />
            {nome}
            {quantidade}
            <View testID="kcal-do-substituto" style={estilos.kcal}>
              <Texto numerico numberOfLines={1}>{kcal}</Texto>
              {diferenca ? <Texto variante="pequeno" numerico cor="suave" numberOfLines={1}>{diferenca}</Texto> : null}
            </View>
            <View testID="macros-do-substituto" style={estilos.macros}>{macros}</View>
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
              <View testID="kcal-do-substituto" style={estilos.valoresEmpilhados}>
                <Texto variante="pequeno" numerico numberOfLines={2}>{[kcal, diferenca].filter(Boolean).join(' · ')}</Texto>
                {macros}
              </View>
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
  linhas: { borderTopWidth: 1 },
  substituto: { borderBottomWidth: 1 },
  // Mesma altura em todas: o nome em até 2 linhas (40) e o campo (44) cabem.
  umaLinha: { flexDirection: 'row', alignItems: 'center', gap: VAO, minHeight: 56, paddingVertical: espaco(0.75) },
  duasLinhas: { gap: espaco(0.5), paddingVertical: espaco(0.75) },
  linhaDeCima: { flexDirection: 'row', alignItems: 'center', gap: VAO, minHeight: ALVO_TOQUE },
  linhaDeBaixo: { flexDirection: 'row', alignItems: 'center', gap: VAO, minHeight: 48, paddingLeft: LARGURA_DA_ALCA + VAO },
  celulaDoNome: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center' },
  nomeESelo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minWidth: 0 },
  nome: { flexShrink: 1, minWidth: 0 },
  textoDoNome: { fontSize: 15, lineHeight: 20 },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minWidth: 0 },
  textoDoAviso: { flexShrink: 1, minWidth: 0 },
  quantidade: { width: QUANTIDADE, flexShrink: 0 },
  kcal: { width: KCAL, flexShrink: 0, justifyContent: 'center' },
  macros: { width: MACROS, flexShrink: 0, justifyContent: 'center' },
  valoresEmpilhados: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center' },
  alca: { width: LARGURA_DA_ALCA, minHeight: ALVO_TOQUE, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', flexShrink: 0, borderRadius: RAIO_CONTROLE },
  alvoDaAlca: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  agarrar: { cursor: 'grab', userSelect: 'none', touchAction: 'none' } as never,
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  recalcular: { alignItems: 'flex-start' },
  limite: { minHeight: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE },
});
