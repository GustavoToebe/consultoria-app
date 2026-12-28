import { CircleAlert, Contact, ScrollText } from 'lucide-react-native';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { idDoBloco, itemVisivel, secaoDaChave, type ItemDoIndice } from '../../dominio/indiceDoQuestionario';
import { type ProblemaDoIndice, type SeloDaPublicacao, textoDasObrigatorias } from '../../dominio/resumoDoQuestionario';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_FORMULARIO, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { IndiceDeSecoes, type ItemDeSecao } from '../../ui/IndiceDeSecoes';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { ID_DA_BARRA, mostrarAbaixoDaBarra, useFixoAbaixoDaBarra } from '../plano/TelaDoEditor';

/** O item dos campos fixos da Inscrição ("Seu contato · 4 campos fixos"), antes das seções; leva à prévia, não ao editor. */
export interface CamposFixosDoIndice { resumo: string; aoEscolher: () => void }

/** Web: a prévia ao vivo grudada abaixo da barra (`useFixoAbaixoDaBarra`), com a altura da área visível inteira. */
function useColunaCheia(): StyleProp<ViewStyle> {
  const fixo = useFixoAbaixoDaBarra();
  return fixo ? [fixo, { height: fixo.maxHeight }] : null;
}

/** A prévia ao vivo como coluna cheia (o hook só lê a altura da barra dentro da `TelaDoEditor`). */
export function ColunaCheia({ style, ...resto }: ViewProps) {
  const coluna = useColunaCheia();
  return <View {...resto} style={[style, coluna]} />;
}

/**
 * Índice do editor de questionário na tela larga, no cartão "Nesta página" (`ui/IndiceDeSecoes`): na Inscrição, antes de
 * tudo, os campos fixos da página; "Instruções" (ícone) e cada seção (número) com a meta ("6 perguntas · 2
 * obrigatórias") e o que impede publicar, em vermelho com ícone e texto. Parado ao rolar logo abaixo da barra (`fixo` da peça), com a
 * altura do conteúdo e nunca além da base da janela: a lista rola por dentro (correções do lote de 30/11: o cartão
 * esticado deixava um vão sob o último item e cortava o Resumo na base da janela). No rodapé, sem deixar a coluna vazia: o Resumo
 * (14/12: Seções, Perguntas e Obrigatórias em cartões pequenos e neutros, como os do Resumo da mobilidade; a barra fina da
 * proporção de obrigatórias, só informativa; o selo da publicação, o mesmo do cabeçalho) e os problemas que travam a
 * publicação, cada um um link até o lugar.
 */
export function IndiceDoQuestionario({ itens, atual, largura, aoEscolher, camposFixos, contagens: n, publicacao, problemas, aoIrAoProblema }: {
  itens: readonly ItemDoIndice[]; atual: number; largura: number; aoEscolher: (indice: number) => void;
  camposFixos?: CamposFixosDoIndice | null;
  contagens: { secoes: number; perguntas: number; obrigatorias: number }; publicacao: SeloDaPublicacao;
  problemas: readonly ProblemaDoIndice[]; aoIrAoProblema: (problema: ProblemaDoIndice) => void;
}) {
  const { cores } = useTema();
  const topo = useFixoAbaixoDaBarra()?.top;
  const antes = camposFixos ? 1 : 0;
  const secoes: ItemDeSecao[] = [
    ...(camposFixos ? [{ chave: 'campos-fixos', icone: Contact, titulo: 'Seu contato', meta: camposFixos.resumo, dica: 'Mostra na prévia; os campos fixos não se editam aqui.' }] : []),
    ...itens.map((x) => {
      const secao = secaoDaChave(x.chave);
      return { chave: x.chave, titulo: x.titulo, meta: x.meta, pendencia: x.pendencia, ...(secao === null ? { icone: ScrollText } : { numero: secao + 1 }) };
    }),
  ];
  const rodape = <>
    <View style={estilos.resumo}>
      <Texto variante="secao">Resumo</Texto>
      {/* `flexBasis` 80: três numa linha quando cabem; senão dois em cima e o terceiro cresce até a linha toda (sem buraco). */}
      <View style={estilos.numeros} testID="resumo-do-questionario">
        {([['Seções', n.secoes], ['Perguntas', n.perguntas], ['Obrigatórias', n.obrigatorias]] as const).map(([nome, valor]) => (
          <View key={nome} accessible accessibilityLabel={`${nome}: ${valor}`}
            style={[estilos.numero, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
            <Texto variante="pequeno" numberOfLines={1}>{nome}</Texto>
            <Texto numerico style={estilos.valorGrande}>{valor}</Texto>
          </View>
        ))}
      </View>
      {n.perguntas ? <View style={estilos.proporcao}>
        <BarraProgresso feitas={n.obrigatorias} total={n.perguntas} cor={cores.acao} trilho={cores.acaoSuave}
          rotulo="Perguntas obrigatórias" valorEmTexto={textoDasObrigatorias(n.obrigatorias, n.perguntas)} />
        <Texto variante="pequeno" numerico aria-hidden>{textoDasObrigatorias(n.obrigatorias, n.perguntas)}</Texto>
      </View> : null}
      <View style={estilos.publicacao} testID="situacao-do-questionario">
        <Selo texto={publicacao.texto} tipo={publicacao.tipo} ponto={publicacao.ponto} />
        {publicacao.detalhe ? <Texto variante="pequeno" numerico>{publicacao.detalhe}</Texto> : null}
      </View>
    </View>
    {problemas.length ? <View style={estilos.bloco}>
      <Texto variante="secao">Para publicar</Texto>
      <View role="list">
        {problemas.map((p) => (
          <View key={p.rotulo} role="listitem">
            <Pressable accessibilityRole="link" accessibilityLabel={`${p.rotulo}. Ir até o problema`}
              onPress={() => aoIrAoProblema(p)}
              style={(estado) => [estilos.problema, sobre(estado) && { backgroundColor: cores.sobre }]}>
              <CircleAlert aria-hidden size={16} color={cores.perigo} />
              <Texto numerico style={[estilos.textoDoProblema, { color: cores.texto }]}>{p.rotulo}</Texto>
            </Pressable>
          </View>
        ))}
      </View>
    </View> : null}
  </>;
  return <IndiceDeSecoes itens={secoes} atual={atual + antes} aria="Seções do questionário" testID="indice-do-questionario" rodape={rodape}
    aoEscolher={(i) => (camposFixos && i === 0 ? camposFixos.aoEscolher() : aoEscolher(i - antes))}
    fixo={typeof topo === 'number' ? topo : undefined} style={{ width: largura }} />;
}

/**
 * O índice abaixo de 1280 px de área (07/12): a lista suspensa "Nesta página" no topo do editor, com a seção à vista e as
 * mesmas seções do cartão (título, contagem e o que corrigir). Escolher faz o mesmo que tocar no item do cartão.
 */
export function IndiceSuspenso({ itens, atual, aoEscolher }: { itens: readonly ItemDoIndice[]; atual: number; aoEscolher: (indice: number) => void }) {
  const opcoes = itens.map((x) => ({ valor: x.chave, rotulo: x.titulo, detalhe: x.pendencia ? `${x.meta} · A corrigir: ${x.pendencia}` : x.meta }));
  return <View style={estilos.suspenso}>
    <EscolhaSuspensa rotulo="Nesta página" titulo="Seções do questionário" valor={itens[atual]?.chave ?? itens[0]?.chave ?? ''}
      opcoes={opcoes} rotuloDaBusca="Buscar seção" textoVazio="Nenhuma seção encontrada."
      aoMudar={(chave) => aoEscolher(itens.findIndex((x) => x.chave === chave))} />
  </View>;
}

/**
 * Web: qual item do índice está à vista, lido na rolagem da página (ancestral rolável de `ancora`) a cada quadro de
 * rolagem. `marcar` vale para o clique: a rolagem que ele mesmo provoca não tira a marca do item escolhido (seção curta
 * no fim nunca chega à linha da barra).
 */
export function useItemVisivel(chaves: readonly string[], ativo: boolean, ancora: RefObject<View | null>) {
  const [atual, setAtual] = useState(0);
  const ignorarAte = useRef(0);
  const ids = chaves.map(idDoBloco).join('|');
  useEffect(() => {
    if (!ativo || Platform.OS !== 'web') return undefined;
    let rolagem = (ancora.current as unknown as HTMLElement | null)?.parentElement ?? null;
    while (rolagem && !/(auto|scroll)/.test(getComputedStyle(rolagem).overflowY)) rolagem = rolagem.parentElement;
    const el = rolagem;
    if (!el) return undefined;
    let quadro = 0;
    const ler = () => {
      quadro = 0;
      if (performance.now() < ignorarAte.current) return;
      const linha = (document.getElementById(ID_DA_BARRA)?.getBoundingClientRect().bottom ?? el.getBoundingClientRect().top) + espaco(3);
      const topos = ids.split('|').map((id) => document.getElementById(id)?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY);
      const noFim = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      setAtual(itemVisivel(topos, linha, noFim));
    };
    const aoRolar = () => { if (!quadro) quadro = requestAnimationFrame(ler); };
    el.addEventListener('scroll', aoRolar, { passive: true });
    ler();
    return () => {
      el.removeEventListener('scroll', aoRolar);
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [ativo, ids, ancora]);
  const marcar = (i: number) => {
    ignorarAte.current = performance.now() + 500;
    setAtual(i);
  };
  return { atual, marcar };
}

/**
 * Web: leva o bloco (`idDoBloco`) para logo abaixo da barra fixa (`mostrarAbaixoDaBarra`, sempre, mesmo à vista) e depois
 * põe o foco no título dele, sem rolar de novo, para quem usa teclado ou leitor de tela continuar dali. O foco vem no
 * quadro seguinte ao da rolagem: antes dela, o título sob a barra faria o `TelaDoEditor` centralizá-lo (pulo duplo).
 */
export function irParaBloco(chave: string): void {
  if (Platform.OS !== 'web') return;
  const id = idDoBloco(chave);
  mostrarAbaixoDaBarra(id, true);
  requestAnimationFrame(() => {
    const bloco = document.getElementById(id);
    if (!bloco) return;
    const alvo = bloco.querySelector<HTMLElement>('[role="heading"]') ?? bloco;
    if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
    alvo.focus({ preventScroll: true });
  });
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.5) },
  resumo: { gap: espaco(1) },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  numero: { flexGrow: 1, flexBasis: 80, minWidth: 72, borderWidth: 1, borderRadius: 12, paddingVertical: espaco(1), paddingHorizontal: espaco(1.25), gap: 2 },
  valorGrande: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 28 },
  proporcao: { gap: espaco(0.5) },
  publicacao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2 },
  // Um seletor não estica com a coluna (4.10: espaço extra não vira campo largo).
  suspenso: { width: '100%', maxWidth: LARGURA_FORMULARIO },
  problema: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginHorizontal: -espaco(1), paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  textoDoProblema: { flex: 1, minWidth: 0 },
});
