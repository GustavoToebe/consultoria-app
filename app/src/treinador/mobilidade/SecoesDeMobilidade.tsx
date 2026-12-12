import { ClipboardList, Ellipsis, Eye, LayoutList, NotebookTabs, PersonStanding, Plus, Trash2, type LucideIcon } from 'lucide-react-native';
import { type ReactNode, useEffect, useState } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { LARGURA_DA_PREVIA_AO_VIVO, LARGURA_DO_INDICE_COM_RESUMO, previaAoVivoNaLinha, secaoEmEdicao } from '../../dominio/colunasDaMobilidade';
import { LARGURA_DO_INDICE_DO_EDITOR, LARGURA_DO_RESUMO_DO_TREINO } from '../../dominio/colunasDoEditor';
import { remover, substituir } from '../../dominio/editorTreino';
import { proximaSelecao } from '../../dominio/inspetorDoTreino';
import {
  adicionarItem, type ConteudoMobilidade, excluirSecaoPedeConfirmacao, moverItem, moverSecao, novaSecaoMobilidade, removerItem,
  resumoDaSecao, type SecaoMobilidade, secaoValida,
} from '../../dominio/mobilidade';
import { correcaoDaSecao, metaDaSecao, type PendenciaDaMobilidade, pendenciasDoItem, resumoDoSobre, textoDosTotais, type TipoDePendencia, tituloDaSecao } from '../../dominio/resumoDaMobilidade';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { AlcaDeArraste, ItemArrastavel, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { IndiceDeSecoes, type ItemDeSecao } from '../../ui/IndiceDeSecoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { acoesDeMover } from '../acoesDeMover';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';
import { LinhaComPrevia, useDuasColunas, useTresColunas } from '../plano/ColunasDoEditor';
import { PainelRecolhivel, usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { TituloComContagens } from '../plano/SeloContagem';
import { mostrarAbaixoDaBarra, useFixoAbaixoDaBarra } from '../plano/TelaDoEditor';
import { TrilhoDoPainel } from '../plano/TrilhoDoPainel';
import { ESPERA_DA_SELECAO } from '../treino/ContadoresDoTreino';
import { ItensDaSecao } from './ItemDeMobilidade';
import { PreviaAoVivoDaMobilidade, PreviaDaMobilidade } from './PreviaDaMobilidade';
import { ResumoDaMobilidade } from './ResumoDaMobilidade';
import { LinhaDoSobreOModelo, type PropsDoSobre } from './SobreAMobilidade';

const MAXIMO_DE_SECOES = 10;
const MAXIMO_DE_ITENS = 40;

/**
 * Largura da faixa de ação do painel em edição: a mesma 6 do exercício aberto (`CartaoExercicio`) e da refeição
 * (`CartaoRefeicao`). shortcut: valor repetido nos três editores; se mudar, extrair um token e usar nos três.
 */
const FAIXA_DO_PAINEL = 6;

/** A coluna do Resumo rola por dentro quando passa da janela, por cima do conteúdo que passa embaixo (web). */
const ROLA_POR_DENTRO = { zIndex: 1, overflowY: 'auto' } as unknown as ViewStyle;

/** Id no DOM (web) do cartão da seção: `mostrarAbaixoDaBarra` rola até ele ao adicionar ou escolher uma seção. */
const idDaSecao = (uid: string) => `secao-${uid}`;
/** Id no DOM (web) e chave da rolagem (nativo) da linha "Sobre o modelo", destino do 1º item do índice e do lápis do título. */
const ID_DO_SOBRE = 'sobre-do-modelo';
/** O campo de cada pendência do item (o nome acessível começa assim, `ItemDeMobilidade`); a seção sem item não tem campo. */
const CAMPO_DA_PENDENCIA: Partial<Record<TipoDePendencia, string>> = { semNome: 'Nome do item', semPrescricao: 'Prescrição do item', linkInvalido: 'Vídeo do item' };

/** "Sobre o modelo" (só o modelo do Planejamento passa): os campos e o pedido do lápis do título. */
export interface SobreDasSecoes {
  campos: PropsDoSobre;
  /** Muda a cada toque no lápis do título: abre a linha e leva o foco ao Nome. */
  pedidoDoNome: number;
}

type DesfazerDaTela = Desfazer<ConteudoMobilidade> & { voltarPara?: string; secaoDoItem?: string; indiceDaSecao?: number };

/**
 * Seções e itens da mobilidade na receita do editor de treino (30/11), para o plano do aluno e o modelo do Planejamento (o
 * topo de cada um fica com o editor dele). Em duas colunas: à esquerda o cartão "Nesta página" (`ui/IndiceDeSecoes`, o
 * mesmo do editor de questionário; 260 px, grudado ao rolar com a altura da área visível: "Sobre o modelo", as seções com o
 * ponto de pendência), o editor no meio (flexível: a linha "Sobre o modelo", o cabeçalho "Seções (N)" com as ações, o cartão
 * da seção com a faixa de ação e, embaixo dele, o bloco "Adicionar próxima seção" na largura da coluna, 01/12) e, da faixa
 * larga em diante, o Resumo à direita (320 px, o do treino; grudado ao rolar, com a altura do conteúdo e rolagem própria só
 * quando passa da janela, 01/12: antes tinha a altura da área e sobrava uma caixa vazia embaixo); abaixo dela o Resumo vira a
 * faixa compacta acima das colunas. Na ultralarga (08/12, `previaAoVivoNaLinha`) o Resumo desce para baixo do índice, na
 * coluna da esquerda, e a direita mostra a prévia do aluno ao vivo (o que o "Ver como o aluno vê" abre no painel). Empilhado
 * (celular), cada seção é um cartão, com a alça no cabeçalho. Na tela larga mover a seção fica no ⋯ do cartão (o índice
 * compartilhado não tem alça); no celular, na alça e no ⋯. Excluir seção com itens confirma num painel; remover tem
 * "Desfazer". A prévia do modelo inteiro é o "Ver como o aluno vê" do Resumo. Nada salva sozinho.
 */
export function SecoesDeMobilidade({ conteudo: mob, aoMudar, irPara, acoes, situacao, sobre }: {
  conteudo: ConteudoMobilidade;
  sobre?: SobreDasSecoes;
  aoMudar: (c: ConteudoMobilidade) => void;
  /** "Ir ao primeiro" da lista de problemas: os uids do primeiro problema; `vez` muda a cada pedido. */
  irPara?: { uids: string[]; vez: number } | null;
  /** Botões ao lado de "Seções (N)": o "Modelos" do plano do aluno (o modelo do Planejamento não passa). */
  acoes?: ReactNode;
  /** No Resumo: "Publicado v1 · sem alterações" (o plano do aluno passa; o modelo não tem versão). */
  situacao?: string;
}) {
  const [desfazer, setDesfazer] = useState<DesfazerDaTela | null>(null);
  const duas = useDuasColunas();
  const tres = useTresColunas();
  // Web: o índice, o Resumo e a prévia grudam abaixo da barra ao rolar, com a altura do conteúdo, e rolam por dentro.
  const fixo = useFixoAbaixoDaBarra();
  // Sem faixa vazia (09/12): a coluna do editor manda na altura da linha. Antes o índice tinha a altura da janela inteira
  // (e a prévia do celular, alta, também), e com uma seção curta o editor acabava centenas de px antes deles. Agora cada
  // coluna que gruda vai no máximo até a altura do editor (ou da janela, o que for menor) e rola por dentro.
  const [alturaDoEditor, setAlturaDoEditor] = useState<number | null>(null);
  const teto = fixo && typeof fixo.maxHeight === 'number' && alturaDoEditor ? { maxHeight: Math.min(fixo.maxHeight, alturaDoEditor) } : null;
  const { rolarAte } = useRolagem();
  const web = Platform.OS === 'web';
  // Ultralarga: índice + Resumo | seção | prévia do aluno ao vivo (`previaAoVivoNaLinha`), pela largura medida da linha.
  // Medida da própria linha (nunca a janela): antes dela, as três colunas de sempre.
  const [larguraDaLinha, setLarguraDaLinha] = useState<number | null>(null);
  const aoVivo = previaAoVivoNaLinha(larguraDaLinha, tres);
  // A coluna que gruda abaixo da barra e rola por dentro quando passa da janela (o Resumo, o índice com o Resumo, a prévia).
  const colunaQueRola = [fixo, fixo ? ROLA_POR_DENTRO : null, teto];
  // Seção do editor; a que sumiu (removida, modelo recarregado) cai na primeira.
  const [escolhidaUid, setEscolhidaUid] = useState<string | null>(null);
  // Seção que espera o "Excluir seção" confirmado (só a que tem itens pergunta).
  const [excluir, setExcluir] = useState<string | null>(null);
  // Item recém-adicionado: o Nome dele nasce com o foco (trocar de seção esquece, para voltar não roubar o foco).
  const [itemNovo, setItemNovo] = useState<string | null>(null);
  // O item aberto: um por vez na tela, como a série do treino.
  const [itemAberto, setItemAberto] = useState<string | null>(null);
  const [verComoAluno, setVerComoAluno] = useState(false);
  // "Sobre o modelo": nasce aberta sem nome (o campo é obrigatório) e fica aberta enquanto ele faltar.
  const [sobreAberto, setSobreAberto] = useState(!!sobre?.campos.erroDoNome);
  // Pedido de levar o foco ao "Sobre o modelo" (item do índice: o título; lápis do cabeçalho: o Nome), cumprido depois de abrir.
  const [focoNoSobre, setFocoNoSobre] = useState<{ alvo: 'titulo' | 'nome'; vez: number } | null>(null);
  // Pendência clicada (11/12): o item abre com o foco no campo dela, depois da rolagem do clique (mesma espera).
  const [focoNaPendencia, setFocoNaPendencia] = useState<{ uid: string; tipo: TipoDePendencia | undefined } | null>(null);
  // Ajustes durante o render (estado derivado): um pedido novo de "ir ao primeiro" escolhe a seção e abre o item do problema;
  // um toque novo no lápis abre o "Sobre o modelo".
  const [vezVista, setVezVista] = useState(irPara?.vez);
  if (irPara && irPara.vez !== vezVista) {
    setVezVista(irPara.vez);
    const alvo = mob.secoes.find((x) => irPara.uids.includes(x.uid) || x.itens.some((i) => irPara.uids.includes(i.uid)));
    if (alvo) {
      setEscolhidaUid(alvo.uid);
      const item = alvo.itens.find((i) => irPara.uids.includes(i.uid));
      if (item) { setItemAberto(item.uid); setFocoNaPendencia({ uid: item.uid, tipo: pendenciasDoItem(item)[0] }); }
    }
  }
  const [lapisVisto, setLapisVisto] = useState(sobre?.pedidoDoNome ?? 0);
  if (sobre && sobre.pedidoDoNome !== lapisVisto) {
    setLapisVisto(sobre.pedidoDoNome);
    setSobreAberto(true);
    setFocoNoSobre({ alvo: 'nome', vez: sobre.pedidoDoNome });
  }
  useEffect(() => {
    if (!focoNaPendencia || !web) return undefined;
    const espera = setTimeout(() => {
      const item = document.getElementById(`item-${focoNaPendencia.uid}`);
      const rotulo = focoNaPendencia.tipo ? CAMPO_DA_PENDENCIA[focoNaPendencia.tipo] : undefined;
      const campo = (rotulo ? item?.querySelector<HTMLElement>(`[aria-label^="${rotulo}"]`) : null) ?? item?.querySelector<HTMLElement>('input, textarea');
      campo?.focus({ preventScroll: true });
    }, ESPERA_DA_SELECAO);
    return () => clearTimeout(espera);
  }, [focoNaPendencia, web]);
  // Rolar e focar depois do render em que a linha abriu (sincroniza com o DOM e a rolagem, fora do React).
  useEffect(() => {
    if (!focoNoSobre) return undefined;
    if (!web) { rolarAte([ID_DO_SOBRE]); return undefined; }
    mostrarAbaixoDaBarra(ID_DO_SOBRE, true);
    // O foco no quadro seguinte ao da rolagem (antes dela, o alvo sob a barra faria a tela centralizá-lo).
    const quadro = requestAnimationFrame(() => requestAnimationFrame(() => {
      const bloco = document.getElementById(ID_DO_SOBRE);
      const alvo = focoNoSobre.alvo === 'nome' ? bloco?.querySelector<HTMLElement>('input') : bloco?.querySelector<HTMLElement>('[aria-expanded]');
      alvo?.focus({ preventScroll: true });
    }));
    return () => cancelAnimationFrame(quadro);
  }, [focoNoSobre, web, rolarAte]);

  const escolhida = secaoEmEdicao(mob.secoes, escolhidaUid);
  // Arrastar a seção pela alça (na lista ou no cartão empilhado): a mesma regra do ⋯; o Desfazer devolve a ordem.
  // A escolhida segue a seção, não a posição: mover a primeira não troca o que está no editor.
  const moverA = (de: number, para: number) => { setEscolhidaUid(escolhida?.uid ?? null); aoMudar(moverSecao(mob, de, para)); };
  const arraste = useArrasteDaLista({ total: mob.secoes.length, aoSoltar: moverA });

  const alterarSecao = (si: number, mudanca: (x: SecaoMobilidade) => SecaoMobilidade) =>
    aoMudar({ ...mob, secoes: substituir(mob.secoes, si, mudanca(mob.secoes[si])) });
  const comDesfazer = (rotulo: string, depois: ConteudoMobilidade, onde: Omit<DesfazerDaTela, 'rotulo' | 'conteudo'>) => {
    setDesfazer({ rotulo, conteudo: mob, ...onde });
    aoMudar(depois);
  };
  const removerSecao = (si: number) => {
    const sec = mob.secoes[si];
    const secoes = remover(mob.secoes, si);
    setEscolhidaUid(proximaSelecao(mob.secoes.map((x) => x.uid), secoes.map((x) => x.uid), escolhida?.uid ?? null));
    comDesfazer(`Seção “${sec.titulo.trim() || si + 1}” removida${sec.itens.length ? `, com ${sec.itens.length} ${sec.itens.length === 1 ? 'item' : 'itens'}` : ''}.`, { ...mob, secoes }, { voltarPara: sec.uid, indiceDaSecao: si });
  };
  const pedirExclusao = (si: number) => (excluirSecaoPedeConfirmacao(mob.secoes[si]) ? setExcluir(mob.secoes[si].uid) : removerSecao(si));
  const tirarItem = (si: number, ii: number) => {
    const it = mob.secoes[si].itens[ii];
    if (itemAberto === it.uid) setItemAberto(null);
    comDesfazer(`Item “${it.nome.trim() || ii + 1}” removido.`, removerItem(mob, si, ii), { secaoDoItem: mob.secoes[si].uid });
  };
  const adicionarSecao = () => {
    const nova = novaSecaoMobilidade();
    aoMudar({ ...mob, secoes: [...mob.secoes, nova] });
    setEscolhidaUid(nova.uid);
    // C61: o cartão novo nasce abaixo do botão; sem rolar, o título ficava cortado na borda (web: a barra grudada é da rolagem).
    if (web) setTimeout(() => mostrarAbaixoDaBarra(idDaSecao(nova.uid), true), ESPERA_DA_SELECAO);
    else rolarAte([nova.uid]);
  };
  /** Pendência do Resumo: escolhe a seção, abre o item (se houver) e leva a tela até ele. */
  const abrirPendencia = (p: PendenciaDaMobilidade) => {
    setEscolhidaUid(p.secaoUid);
    setItemAberto(p.itemUid);
    if (p.itemUid) setFocoNaPendencia({ uid: p.itemUid, tipo: p.tipo });
    if (web) setTimeout(() => mostrarAbaixoDaBarra(p.itemUid ? `item-${p.itemUid}` : idDaSecao(p.secaoUid), true), ESPERA_DA_SELECAO);
    else rolarAte([p.secaoUid]);
  };

  const barra = desfazer ? (
    <BarraDesfazer key="desfazer" desfazer={desfazer}
      aoDesfazer={() => { const anterior = desfazer; setDesfazer(null); aoMudar(anterior.conteudo); if (anterior.voltarPara) setEscolhidaUid(anterior.voltarPara); }}
      aoFechar={() => setDesfazer(null)} />
  ) : null;
  // No celular as seções são cartões um embaixo do outro: o aviso no topo ficava longe do que saiu. Item removido: o aviso
  // fica na seção dele (se ela está à vista); seção removida, empilhado: no lugar dela. O resto, no topo.
  const avisoNaSecao = desfazer?.secaoDoItem !== undefined
    && (duas ? escolhida?.uid === desfazer.secaoDoItem : mob.secoes.some((x) => x.uid === desfazer.secaoDoItem));
  const avisoNoLugar = !duas && desfazer?.indiceDaSecao !== undefined ? Math.min(desfazer.indiceDaSecao, mob.secoes.length) : null;

  const painel = (sec: SecaoMobilidade, si: number, noEditor: boolean) => (
    <PainelDaSecao key={sec.uid} secao={sec} posicao={si} total={mob.secoes.length} noEditor={noEditor} itemNovo={itemNovo}
      itemAberto={itemAberto} aoAbrirItem={(uid) => { setItemAberto(uid); if (uid !== itemNovo) setItemNovo(null); }}
      // Empilhado a alça fica no cabeçalho do cartão; em duas colunas mover é pelo ⋯ (o índice compartilhado não tem alça).
      alca={noEditor || mob.secoes.length < 2 ? null : <AlcaDeArraste arraste={arraste} indice={si} />}
      aviso={avisoNaSecao && desfazer?.secaoDoItem === sec.uid ? barra : null}
      aoMudarTitulo={(titulo) => alterarSecao(si, (x) => ({ ...x, titulo }))}
      aoMover={(d) => moverA(si, si + d)}
      aoExcluir={mob.secoes.length > 1 ? () => pedirExclusao(si) : undefined}
      aoMudarItem={(ii, parcial) => alterarSecao(si, (x) => ({ ...x, itens: substituir(x.itens, ii, { ...x.itens[ii], ...parcial }) }))}
      aoMoverItem={(de, para) => aoMudar(moverItem(mob, si, de, para))}
      aoRemoverItem={(ii) => tirarItem(si, ii)}
      aoAdicionarItem={() => { const { conteudo, uid } = adicionarItem(mob, si); aoMudar(conteudo); setItemNovo(uid); setItemAberto(uid); }} />
  );

  // O único lugar de adicionar seção, o bloco tracejado "Adicionar próxima seção" (como "Adicionar próxima refeição"): no PC
  // embaixo do cartão da seção, na largura da coluna do editor (01/12: antes, um cartão de 260 solto; o índice "Nesta página" é
  // navegação, não lugar de ação); no celular, no fim dos cartões. Na coluna larga o botão fica do tamanho do texto (cheio, em
  // 3440, ia a 2500 px); no celular, cheio, como nos outros editores.
  const propsDoAdicionar = { rotulo: 'Adicionar seção', tipo: 'acao', Icone: Plus, desabilitado: mob.secoes.length >= MAXIMO_DE_SECOES,
    motivo: `No máximo ${MAXIMO_DE_SECOES} seções.`, aoTocar: adicionarSecao } as const;
  const adicionar = (
    <View testID="adicionar-secao">
      <BlocoAdicionar titulo="Adicionar próxima seção" descricao="Um bloco do plano, como Aquecimento ou Alongamento.">
        {duas ? <Botao {...propsDoAdicionar} style={estilos.botaoDoAdicionar} /> : <BotaoDoBloco {...propsDoAdicionar} />}
      </BlocoAdicionar>
    </View>
  );
  // "Nesta página": "Sobre o modelo" (ícone, fora da numeração) e as seções na ordem, com o que trava o salvar no ponto âmbar.
  const antesDasSecoes = sobre ? 1 : 0;
  const itensDoIndice: ItemDeSecao[] = [
    ...(sobre ? [{ chave: ID_DO_SOBRE, icone: NotebookTabs, titulo: 'Sobre o modelo', meta: 'Nome, descrição e orientações',
      pendencia: sobre.campos.erroDoNome ? 'falta o nome do modelo' : null, dica: 'Abre a linha no topo do editor.' }] : []),
    ...mob.secoes.map((sec, si) => ({ chave: sec.uid, numero: si + 1, titulo: tituloDaSecao(sec, si), meta: resumoDaSecao(sec), pendencia: correcaoDaSecao(sec) })),
  ];
  const escolherNoIndice = (i: number) => {
    if (sobre && i === 0) { setSobreAberto(true); setFocoNoSobre((f) => ({ alvo: 'titulo', vez: (f?.vez ?? 0) + 1 })); return; }
    const sec = mob.secoes[i - antesDasSecoes];
    if (!sec) return;
    // Trocar de seção deixa os itens recolhidos (11/12): voltar não reabre o que estava aberto.
    if (sec.uid !== escolhida?.uid) setItemAberto(null);
    setEscolhidaUid(sec.uid); setItemNovo(null);
    // Com o índice grudado, escolher com a página rolada deixava o topo da seção nova acima da janela.
    if (web) setTimeout(() => mostrarAbaixoDaBarra(idDaSecao(sec.uid)), ESPERA_DA_SELECAO);
  };
  // Com a prévia ao vivo ao lado, o Resumo não tem o "Ver como o aluno vê" (seria o mesmo conteúdo num painel por cima).
  const resumo = (compacto: boolean) => (
    <ResumoDaMobilidade conteudo={mob} situacao={situacao} compacto={compacto} aoAbrirPendencia={abrirPendencia}
      aoVerComoAluno={aoVivo && !compacto ? undefined : () => setVerComoAluno(true)} />
  );
  const linhaDoSobre = sobre ? (
    <AlvoDeRolagem chave={ID_DO_SOBRE}><View nativeID={ID_DO_SOBRE}>
      <LinhaDoSobreOModelo {...sobre.campos} aberta={sobreAberto || !!sobre.campos.erroDoNome} aoMudarAberta={setSobreAberto}
        resumo={resumoDoSobre(sobre.campos.nome, sobre.campos.orientacoes?.valor ?? '')} />
    </View></AlvoDeRolagem>
  ) : null;
  const aExcluir = mob.secoes.find((x) => x.uid === excluir);
  const nItens = aExcluir?.itens.length ?? 0;

  // "Seções (N)" com as ações (o "Modelos" do plano do aluno) é o cabeçalho da lista: em duas colunas, no topo da coluna do
  // editor, logo acima do cartão da seção (01/12: antes, solto acima das colunas, longe da lista); empilhado, acima dos cartões.
  const cabecalhoDaLista = <>
    <View style={estilos.cabecalhoSecoes}>
      {/* Selos de contagem (10/12, como "Sessões" no treino): seções e itens, o texto do Resumo (`textoDosTotais`). */}
      <View testID="titulo-das-secoes" style={estilos.tituloDasSecoes}>
        <TituloComContagens titulo="Seções" contagens={contagensDaMobilidade(mob)} />
      </View>
      {acoes ? <View style={estilos.linha}>{acoes}</View> : null}
    </View>
    {avisoNaSecao || avisoNoLugar !== null ? null : barra}
  </>;

  return <>
    {duas && escolhida ? null : linhaDoSobre}
    {/* Sem a 3ª coluna, o Resumo é a faixa compacta acima das seções (como o Resumo da sessão do treino abaixo de 1600). */}
    {tres && duas && escolhida ? null : <Cartao faixa titulo="Resumo">{resumo(true)}</Cartao>}
    {duas && escolhida ? <LinhaComPrevia onLayout={(e) => setLarguraDaLinha(e.nativeEvent.layout.width)}>
      {aoVivo ? (
        // O índice e o Resumo empilhados à esquerda, na altura do conteúdo: a coluna gruda e rola por dentro se passar da janela.
        <View key="indice" style={[estilos.indiceComResumo, colunaQueRola]} testID="coluna-indice-e-resumo">
          <IndiceDeSecoes itens={itensDoIndice} atual={mob.secoes.indexOf(escolhida) + antesDasSecoes} aoEscolher={escolherNoIndice}
            aria="Índice da mobilidade" testID="indice-da-mobilidade" style={estilos.indiceNaColuna} />
          <Cartao faixa titulo="Resumo">{resumo(false)}</Cartao>
        </View>
      ) : (
        <IndiceDeSecoes key="indice" itens={itensDoIndice} atual={mob.secoes.indexOf(escolhida) + antesDasSecoes} aoEscolher={escolherNoIndice}
          aria="Índice da mobilidade" testID="indice-da-mobilidade" style={[estilos.indice, fixo, teto]} />
      )}
      <View key="editor" style={estilos.editor} onLayout={(e) => setAlturaDoEditor(Math.round(e.nativeEvent.layout.height))}>
        {linhaDoSobre}
        <View style={estilos.listaNoEditor}>
          {cabecalhoDaLista}
          {painel(escolhida, mob.secoes.indexOf(escolhida), true)}
        </View>
        {adicionar}
      </View>
      {aoVivo ? (
        <ColunaRecolhivel key="direita" chave={PAINEL_DA_PREVIA} nome="prévia do aluno" Icone={Eye} recolhida={fixo}
          style={[estilos.colunaDaPrevia, colunaQueRola]} testID="coluna-previa-mobilidade">
          {(recolher) => <PreviaAoVivoDaMobilidade conteudo={mob} acao={recolher} />}
        </ColunaRecolhivel>
      ) : tres ? (
        // Grudado abaixo da barra, na altura do conteúdo; rola por dentro só quando passa da janela (`maxHeight` do `fixo`).
        <ColunaRecolhivel key="direita" chave={PAINEL_DO_RESUMO} nome="resumo" Icone={ClipboardList} recolhida={fixo}
          style={[estilos.colunaDoResumo, colunaQueRola]} testID="coluna-resumo-mobilidade">
          {(recolher) => <Cartao faixa titulo="Resumo" acoes={recolher}>{resumo(false)}</Cartao>}
        </ColunaRecolhivel>
      ) : null}
    </LinhaComPrevia> : <>
      {cabecalhoDaLista}
      {mob.secoes.flatMap((sec, si) => {
        const cartao = <ItemArrastavel key={sec.uid} arraste={arraste} indice={si}>{painel(sec, si, false)}</ItemArrastavel>;
        return si === avisoNoLugar ? [barra, cartao] : [cartao];
      })}
      {avisoNoLugar === mob.secoes.length ? barra : null}
      {adicionar}
    </>}
    {verComoAluno && !(aoVivo && duas && escolhida) ? <PreviaDaMobilidade conteudo={mob} aoFechar={() => setVerComoAluno(false)} /> : null}
    <PainelConfirmacao
      visivel={!!aExcluir}
      titulo={`Excluir a seção “${aExcluir ? aExcluir.titulo.trim() || `Seção ${mob.secoes.indexOf(aExcluir) + 1}` : ''}”?`}
      mensagem={`${nItens === 1 ? 'O item dela sai' : `Os ${nItens} itens dela saem`} junto. Dá para desfazer logo depois.`}
      rotuloConfirmar="Excluir seção"
      perigo
      aoConfirmar={() => { const si = aExcluir ? mob.secoes.indexOf(aExcluir) : -1; setExcluir(null); if (si >= 0) removerSecao(si); }}
      aoCancelar={() => setExcluir(null)}
    />
  </>;
}

/** Chaves dos painéis recolhíveis da coluna da direita (preferência `paineisRecolhidos`, por aparelho; 10/12). */
export const PAINEL_DO_RESUMO = 'editor:resumo-da-mobilidade';
export const PAINEL_DA_PREVIA = 'editor:previa-da-mobilidade';

/** "3 seções" e "10 itens" em dois selos: o texto e a ordem do `textoDosTotais` do Resumo. */
function contagensDaMobilidade(mob: ConteudoMobilidade) {
  const [secoes, itens] = textoDosTotais(mob.secoes.length, mob.secoes.reduce((n, s) => n + s.itens.length, 0)).split(' · ');
  return [
    { texto: secoes, Icone: LayoutList, cor: 'AZUL' as const },
    { texto: itens, Icone: PersonStanding, cor: 'CIANO' as const },
  ];
}

/**
 * A coluna da direita na tela larga (o Resumo, ou a prévia do aluno ao vivo na ultralarga) que recolhe num trilho estreito,
 * com o botão de expandir e o ícone do painel, como o "Resumo da sessão" do treino (10/12); lembrado no aparelho. O editor
 * da seção fica com o espaço. `recolhida`: o estilo da coluna recolhida (o grudar abaixo da barra, sem largura nem teto).
 */
function ColunaRecolhivel({ chave, nome, Icone, style, recolhida, testID, children }: {
  chave: string; nome: string; Icone: LucideIcon; style: StyleProp<ViewStyle>;
  recolhida: ViewStyle | undefined; testID: string; children: (recolher: ReactNode) => ReactNode;
}) {
  const { cores } = useTema();
  const painel = usePainelRecolhivel(chave, true);
  return (
    <View style={painel.recolhido ? [estilos.colunaRecolhida, recolhida] : style} testID={testID}>
      <PainelRecolhivel painel={painel} nome={nome} lado="direita"
        trilho={(expandir) => (
          <TrilhoDoPainel rotulo={`${nome.charAt(0).toUpperCase()}${nome.slice(1)} recolhido`}>
            {expandir}
            <View aria-hidden style={estilos.iconeDoTrilho}><Icone size={20} color={cores.textoSuave} strokeWidth={2} /></View>
          </TrilhoDoPainel>
        )}>
        {children}
      </PainelRecolhivel>
    </View>
  );
}

/**
 * A seção aberta (o cartão do exercício do treino): no cabeçalho (faixa `superficie3`), "Seção N de M · K itens", o título
 * editável ali mesmo, o ⋯ (mover) e "Excluir seção" (perigo tonal); no corpo, os itens em linhas e o "Novo item". No editor
 * ganha a faixa de ação à esquerda (o único destaque do painel: a seção em edição fica marcada no índice) e o problema fica
 * só no selo "Corrigir" do cabeçalho: faixa azul com contorno vermelho eram dois estados ao mesmo tempo. Empilhado (sem a
 * faixa), o problema contorna o cartão de vermelho.
 */
function PainelDaSecao({ secao: sec, posicao, total, noEditor, itemNovo, itemAberto, aoAbrirItem, alca, aviso, aoMudarTitulo, aoMover, aoExcluir, aoMudarItem, aoMoverItem, aoRemoverItem, aoAdicionarItem }: {
  secao: SecaoMobilidade;
  posicao: number;
  total: number;
  noEditor: boolean;
  itemNovo: string | null;
  itemAberto: string | null;
  aoAbrirItem: (uid: string | null) => void;
  alca: ReactNode;
  aviso: ReactNode;
  aoMudarTitulo: (titulo: string) => void;
  aoMover: (delta: -1 | 1) => void;
  /** Sem ele (a única seção), não há "Excluir seção": o plano precisa de ao menos uma. */
  aoExcluir?: () => void;
  aoMudarItem: Parameters<typeof ItensDaSecao>[0]['aoMudar'];
  aoMoverItem: (de: number, para: number) => void;
  aoRemoverItem: (indice: number) => void;
  aoAdicionarItem: () => void;
}) {
  const { cores, bordas } = useTema();
  const [menu, setMenu] = useState(false);
  const n = posicao + 1;
  const titulo = sec.titulo.trim() || `Seção ${n}`;
  const problema = !secaoValida(sec);
  const acoesDoMenu = acoesDeMover({ nome: titulo, posicao, total, aoMover });
  return (
    <AlvoDeRolagem chave={sec.uid}><View nativeID={idDaSecao(sec.uid)}><Cartao
      style={noEditor ? { borderLeftWidth: FAIXA_DO_PAINEL, borderLeftColor: cores.acao } : problema ? { borderColor: cores.perigo } : null}
      cabecalho={
        <View style={[estilos.cabecalho, alca ? estilos.cabecalhoComAlca : null, { backgroundColor: cores.superficie3, borderBottomColor: cores.divisor, borderBottomWidth: bordas.bloco }]}>
          {alca}
          <View style={estilos.tituloDaSecao}>
            {/* Em cima, a posição e as ações (no celular não roubam a largura do título); embaixo, o título na largura toda. */}
            <View style={estilos.linhaDoContexto}>
              <View style={estilos.contexto}>
                <Texto variante="pequeno" numerico>{`Seção ${n} de ${total} · ${metaDaSecao(sec)}`}</Texto>
                {problema ? <Selo texto="Corrigir" tipo="perigo" /> : null}
              </View>
              {acoesDoMenu.length || aoExcluir ? (
                <View style={estilos.acoesDaSecao}>
                  {acoesDoMenu.length ? <IconeBotao moldura Icone={Ellipsis} rotulo={`Mais ações de ${titulo}`} aoTocar={() => setMenu(true)} /> : null}
                  {aoExcluir ? <Botao tipo="perigo" rotulo="Excluir seção" rotuloAcessivel={`Excluir seção: ${titulo}`} Icone={Trash2} aoTocar={aoExcluir} /> : null}
                </View>
              ) : null}
            </View>
            <Campo rotulo="Título da seção" rotuloOculto rotuloAcessivel={`Título da seção ${n}`} valor={sec.titulo} maxLength={80}
              placeholder="Ex.: Aquecimento" aoMudar={aoMudarTitulo} />
          </View>
        </View>
      }>
      <View style={estilos.corpo}>
        {sec.itens.length === 0 ? <Texto variante="suave">Seção sem item. Adicione ao menos um.</Texto> : null}
        <ItensDaSecao secao={sec} abertoUid={itemAberto} aoAbrir={aoAbrirItem} focarUid={itemNovo} aoMudar={aoMudarItem} aoMover={aoMoverItem}
          aoRemover={aoRemoverItem} aoNovo={aoAdicionarItem} motivoSemNovo={sec.itens.length >= MAXIMO_DE_ITENS ? `No máximo ${MAXIMO_DE_ITENS} itens por seção.` : undefined} />
        {aviso}
      </View>
    </Cartao>
    {menu ? <FolhaDeAcoes titulo={titulo} aoFechar={() => setMenu(false)} acoes={acoesDoMenu} /> : null}
    </View></AlvoDeRolagem>
  );
}

const estilos = StyleSheet.create({
  // As ações (Modelos, Colar mobilidade) quebram de linha dentro da largura, sem passar da borda no celular.
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), maxWidth: '100%' },
  // Índice de 260 px (o do questionário, 28/11).
  indice: { width: LARGURA_DO_INDICE_DO_EDITOR },
  // Ultralarga: o índice e o Resumo na mesma coluna, com a largura do Resumo; a prévia, com a de um celular.
  indiceComResumo: { width: LARGURA_DO_INDICE_COM_RESUMO, flexShrink: 0, alignSelf: 'flex-start', gap: espaco(3) },
  indiceNaColuna: { width: '100%' },
  colunaDaPrevia: { width: LARGURA_DA_PREVIA_AO_VIVO, flexShrink: 0, alignSelf: 'flex-start' },
  // O editor fica com o resto da linha (sem teto: as três colunas enchem a área, receita do treino de 30/11).
  editor: { flex: 1, minWidth: 0, gap: espaco(3) },
  // O cabeçalho "Seções (N)" fica junto do cartão da seção (metade do vão entre os blocos da coluna).
  listaNoEditor: { gap: espaco(1.5) },
  botaoDoAdicionar: { alignSelf: 'flex-start' },
  colunaDoResumo: { width: LARGURA_DO_RESUMO_DO_TREINO, flexShrink: 0, alignSelf: 'flex-start' },
  tituloDasSecoes: { flexShrink: 1 },
  colunaRecolhida: { flexShrink: 0, alignSelf: 'flex-start' },
  iconeDoTrilho: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  cabecalhoSecoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  cabecalho: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(0.5), paddingHorizontal: espaco(2), paddingVertical: espaco(1.25) },
  // Com a alça, o recuo da esquerda fica com ela (a alça já tem a largura do vão), como no exercício.
  cabecalhoComAlca: { paddingLeft: espaco(0.5) },
  // O título e as ações da seção vão até a borda do cartão, como a lista dos itens: o ⋯ e o "Excluir seção" ficam acima da ponta dela.
  tituloDaSecao: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  linhaDoContexto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1) },
  contexto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), flexGrow: 1, flexShrink: 1 },
  acoesDaSecao: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), marginLeft: 'auto' },
  corpo: { gap: espaco(1.5) },
});
