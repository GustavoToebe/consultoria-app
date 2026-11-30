import { ChevronRight, Ellipsis, NotebookTabs, Plus, Trash2 } from 'lucide-react-native';
import { type ReactNode, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { secaoEmEdicao } from '../../dominio/colunasDaMobilidade';
import { LARGURA_DO_INDICE_DO_EDITOR, LARGURA_DO_RESUMO_DO_TREINO } from '../../dominio/colunasDoEditor';
import { remover, substituir } from '../../dominio/editorTreino';
import { proximaSelecao } from '../../dominio/inspetorDoTreino';
import {
  adicionarItem, type ConteudoMobilidade, excluirSecaoPedeConfirmacao, moverItem, moverSecao, novaSecaoMobilidade, removerItem,
  resumoDaSecao, type SecaoMobilidade, secaoValida,
} from '../../dominio/mobilidade';
import { metaDaSecao, type PendenciaDaMobilidade, resumoDoSobre } from '../../dominio/resumoDaMobilidade';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { AlcaDeArraste, type ArrasteDaLista, ItemArrastavel, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Selo } from '../../ui/Selo';
import { sobre as sobOPonteiro } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { acoesDeMover } from '../acoesDeMover';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';
import { LinhaComPrevia, useDuasColunas, useTresColunas } from '../plano/ColunasDoEditor';
import { ItemDaListaDoEditor } from '../plano/ItemDaListaDoEditor';
import { FixoAbaixoDaBarra, mostrarAbaixoDaBarra, useFixoAbaixoDaBarra } from '../plano/TelaDoEditor';
import { ESPERA_DA_SELECAO } from '../treino/ContadoresDoTreino';
import { ItensDaSecao } from './ItemDeMobilidade';
import { PreviaDaMobilidade } from './PreviaDaMobilidade';
import { ResumoDaMobilidade } from './ResumoDaMobilidade';
import { LinhaDoSobreOModelo, type PropsDoSobre } from './SobreAMobilidade';

const MAXIMO_DE_SECOES = 10;
const MAXIMO_DE_ITENS = 40;

/**
 * Largura da faixa de ação do painel em edição: a mesma 6 do exercício aberto (`CartaoExercicio`) e da refeição
 * (`CartaoRefeicao`). shortcut: valor repetido nos três editores; se mudar, extrair um token e usar nos três.
 */
const FAIXA_DO_PAINEL = 6;

/** Id no DOM (web) do cartão da seção: `mostrarAbaixoDaBarra` rola até ele ao adicionar ou escolher uma seção. */
const idDaSecao = (uid: string) => `secao-${uid}`;
/** Id no DOM (web) e chave da rolagem (nativo) da linha "Sobre o modelo", destino do 1º item do índice e do lápis do título. */
const ID_DO_SOBRE = 'sobre-do-modelo';

/** "Sobre o modelo" (só o modelo do Planejamento passa): os campos e o pedido do lápis do título. */
export interface SobreDasSecoes {
  campos: PropsDoSobre;
  /** Muda a cada toque no lápis do título: abre a linha e leva o foco ao Nome. */
  pedidoDoNome: number;
}

type DesfazerDaTela = Desfazer<ConteudoMobilidade> & { voltarPara?: string; secaoDoItem?: string; indiceDaSecao?: number };

/**
 * Seções e itens da mobilidade na receita do editor de treino (30/11), para o plano do aluno e o modelo do Planejamento (o
 * topo de cada um fica com o editor dele). Em duas colunas: o índice à esquerda (260 px, grudado ao rolar: "Sobre o modelo",
 * as seções com a alça de arrastar e, embaixo, "Adicionar próxima seção"), o editor no meio (flexível: a linha "Sobre o
 * modelo" e o cartão da seção com a faixa de ação) e, da faixa larga em diante, o Resumo fixo à direita (320 px, o do
 * treino); abaixo dela o Resumo vira a faixa compacta acima das colunas. Empilhado (celular), cada seção é um cartão, com a
 * alça no cabeçalho. Mover fica na alça e no ⋯; excluir seção com itens confirma num painel; remover tem "Desfazer". A
 * prévia do modelo inteiro saiu da coluna: é o "Ver como o aluno vê" do Resumo. Nada salva sozinho.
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
  // Web: o índice gruda abaixo da barra ao rolar e rola por dentro se passar da janela, como o do questionário.
  const fixo = useFixoAbaixoDaBarra();
  const { rolarAte } = useRolagem();
  const web = Platform.OS === 'web';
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
  // Ajustes durante o render (estado derivado): um pedido novo de "ir ao primeiro" escolhe a seção e abre o item do problema;
  // um toque novo no lápis abre o "Sobre o modelo".
  const [vezVista, setVezVista] = useState(irPara?.vez);
  if (irPara && irPara.vez !== vezVista) {
    setVezVista(irPara.vez);
    const alvo = mob.secoes.find((x) => irPara.uids.includes(x.uid) || x.itens.some((i) => irPara.uids.includes(i.uid)));
    if (alvo) {
      setEscolhidaUid(alvo.uid);
      const item = alvo.itens.find((i) => irPara.uids.includes(i.uid));
      if (item) setItemAberto(item.uid);
    }
  }
  const [lapisVisto, setLapisVisto] = useState(sobre?.pedidoDoNome ?? 0);
  if (sobre && sobre.pedidoDoNome !== lapisVisto) {
    setLapisVisto(sobre.pedidoDoNome);
    setSobreAberto(true);
    setFocoNoSobre({ alvo: 'nome', vez: sobre.pedidoDoNome });
  }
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
      // Empilhado a alça fica no cabeçalho do cartão; em duas colunas ela é do item do índice.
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

  // O único lugar de adicionar seção: no fim do índice (PC) ou dos cartões (celular), como "Adicionar próxima refeição".
  const adicionar = (
    <BlocoAdicionar titulo="Adicionar próxima seção" descricao="Um bloco do plano, como Aquecimento ou Alongamento.">
      <BotaoDoBloco rotulo="Adicionar seção" tipo="acao" Icone={Plus} desabilitado={mob.secoes.length >= MAXIMO_DE_SECOES}
        motivo={`No máximo ${MAXIMO_DE_SECOES} seções.`} aoTocar={adicionarSecao} />
    </BlocoAdicionar>
  );
  const resumo = (compacto: boolean) => (
    <ResumoDaMobilidade conteudo={mob} situacao={situacao} compacto={compacto} aoAbrirPendencia={abrirPendencia} aoVerComoAluno={() => setVerComoAluno(true)} />
  );
  const linhaDoSobre = sobre ? (
    <AlvoDeRolagem chave={ID_DO_SOBRE}><View nativeID={ID_DO_SOBRE}>
      <LinhaDoSobreOModelo {...sobre.campos} aberta={sobreAberto || !!sobre.campos.erroDoNome} aoMudarAberta={setSobreAberto}
        resumo={resumoDoSobre(sobre.campos.nome, sobre.campos.orientacoes?.valor ?? '')} />
    </View></AlvoDeRolagem>
  ) : null;
  const aExcluir = mob.secoes.find((x) => x.uid === excluir);
  const nItens = aExcluir?.itens.length ?? 0;

  return <>
    {duas && escolhida ? null : linhaDoSobre}
    {/* Sem a 3ª coluna, o Resumo é a faixa compacta acima das seções (como o Resumo da sessão do treino abaixo de 1600). */}
    {tres && duas && escolhida ? null : <Cartao faixa titulo="Resumo">{resumo(true)}</Cartao>}
    <View style={estilos.cabecalhoSecoes}>
      <Texto variante="bloco" nivel={2}>Seções ({mob.secoes.length})</Texto>
      {acoes ? <View style={estilos.linha}>{acoes}</View> : null}
    </View>
    {avisoNaSecao || avisoNoLugar !== null ? null : barra}
    {duas && escolhida ? <LinhaComPrevia>
      <View role="navigation" aria-label="Índice da mobilidade"
        style={[estilos.indice, fixo ? [fixo, estilos.folgaDoAnel, { overflowY: 'auto' } as unknown as ViewStyle] : null]}>
        {/* Fora do grupo das seções: não é seção, não se arrasta e não entra na ordem. */}
        {sobre ? <ItemDoSobre comProblema={!!sobre.campos.erroDoNome} aoTocar={() => { setSobreAberto(true); setFocoNoSobre((f) => ({ alvo: 'titulo', vez: (f?.vez ?? 0) + 1 })); }} /> : null}
        <View style={estilos.itensDoIndice} role="group" accessibilityLabel="Seções da mobilidade">
          {/* Com o índice grudado, escolher com a página rolada deixava o topo da seção nova acima da janela. */}
          {mob.secoes.map((sec, si) => <ItemDoIndice key={sec.uid} secao={sec} posicao={si} total={mob.secoes.length} arraste={arraste}
            escolhida={sec.uid === escolhida.uid} aoEscolher={() => {
              setEscolhidaUid(sec.uid); setItemNovo(null);
              if (web) setTimeout(() => mostrarAbaixoDaBarra(idDaSecao(sec.uid)), ESPERA_DA_SELECAO);
            }} />)}
        </View>
        {adicionar}
      </View>
      <View style={estilos.editor}>
        {linhaDoSobre}
        {painel(escolhida, mob.secoes.indexOf(escolhida), true)}
      </View>
      {tres ? (
        <FixoAbaixoDaBarra rola style={estilos.colunaDoResumo} testID="coluna-resumo-mobilidade">
          <Cartao faixa titulo="Resumo">{resumo(false)}</Cartao>
        </FixoAbaixoDaBarra>
      ) : null}
    </LinhaComPrevia> : <>
      {mob.secoes.flatMap((sec, si) => {
        const cartao = <ItemArrastavel key={sec.uid} arraste={arraste} indice={si}>{painel(sec, si, false)}</ItemArrastavel>;
        return si === avisoNoLugar ? [barra, cartao] : [cartao];
      })}
      {avisoNoLugar === mob.secoes.length ? barra : null}
      {adicionar}
    </>}
    {verComoAluno ? <PreviaDaMobilidade conteudo={mob} aoFechar={() => setVerComoAluno(false)} /> : null}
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

/**
 * O 1º item do índice, "Sobre o modelo": não é seção (sem número, sem alça, sem "Editando"); leva até a linha recolhível no
 * topo do editor e a abre. A mesma caixa do item da lista (cantos 12, 44 de alvo, fundo só no hover), com o ícone no lugar
 * do número, para as bordas do índice ficarem alinhadas.
 */
function ItemDoSobre({ comProblema, aoTocar }: { comProblema: boolean; aoTocar: () => void }) {
  const { cores, bordas } = useTema();
  const linha = 'Nome, descrição e orientações';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Sobre o modelo${comProblema ? ', corrigir' : ''}. ${linha}`}
      accessibilityHint="Abre a linha no topo do editor." onPress={aoTocar}
      style={(estado) => [estilos.itemDoSobre, {
        borderWidth: bordas.bloco, borderLeftWidth: 4, borderColor: 'transparent',
        borderLeftColor: comProblema ? cores.perigo : 'transparent',
        backgroundColor: sobOPonteiro(estado) ? cores.sobre : 'transparent',
      }]}>
      <View aria-hidden style={estilos.iconeDoSobre}><NotebookTabs size={18} color={cores.textoSuave} strokeWidth={2} /></View>
      <View style={estilos.textosDoSobre}>
        <Texto style={estilos.tituloDoSobre} numberOfLines={2}>Sobre o modelo</Texto>
        {comProblema ? <View style={estilos.linha}><Selo texto="Corrigir" tipo="perigo" /></View> : null}
        <Texto variante="pequeno" numberOfLines={2}>{linha}</Texto>
      </View>
      <ChevronRight size={18} color={cores.textoSuave} strokeWidth={2} />
    </Pressable>
  );
}

/** A seção no índice: o `ItemDaListaDoEditor` com a alça, o "Corrigir" e o resumo dos itens. */
function ItemDoIndice({ secao: sec, posicao, total, arraste, escolhida, aoEscolher }: {
  secao: SecaoMobilidade; posicao: number; total: number; arraste: ArrasteDaLista; escolhida: boolean; aoEscolher: () => void;
}) {
  const titulo = sec.titulo.trim() || `Seção ${posicao + 1}`;
  const linha = resumoDaSecao(sec);
  const problema = !secaoValida(sec);
  return (
    <ItemArrastavel arraste={arraste} indice={posicao}>
      <ItemDaListaDoEditor numero={posicao + 1} titulo={titulo} linha={linha} escolhido={escolhida}
        comProblema={problema} selo={problema ? { texto: 'Corrigir', tipo: 'perigo' } : undefined}
        rotulo={`Seção ${posicao + 1} de ${total}: ${titulo}${problema ? ', corrigir' : ''}. ${linha}`}
        alca={<AlcaDeArraste arraste={arraste} indice={posicao} />} aoEscolher={aoEscolher} />
    </ItemArrastavel>
  );
}

/**
 * A seção aberta (o cartão do exercício do treino): no cabeçalho (faixa `superficie3`), "Seção N de M · K itens", o título
 * editável ali mesmo, o ⋯ (mover) e "Excluir seção" (perigo tonal); no corpo, os itens em linhas e o "Novo item". No editor
 * ganha a faixa de ação à esquerda (o único destaque de ação do painel: o "Editando" fica no índice). Com problema, o
 * contorno fica vermelho.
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
      style={[noEditor ? { borderLeftWidth: FAIXA_DO_PAINEL, borderLeftColor: cores.acao } : null, problema ? { borderColor: cores.perigo } : null]}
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
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  // Índice de 260 px (o do questionário, 28/11).
  indice: { width: LARGURA_DO_INDICE_DO_EDITOR, flexShrink: 0, gap: espaco(2) },
  // Grudado e rolando por dentro (web), o índice cortaria o halo de 4 px do item em edição e o anel de foco: a folga de 4
  // devolve o espaço e a margem negativa a desconta, para a coluna seguir com 260 e no mesmo lugar.
  folgaDoAnel: { width: LARGURA_DO_INDICE_DO_EDITOR + 8, margin: -4, padding: 4 },
  itensDoIndice: { gap: espaco(1) },
  // O editor fica com o resto da linha (sem teto: as três colunas enchem a área, receita do treino de 30/11).
  editor: { flex: 1, minWidth: 0, gap: espaco(3) },
  colunaDoResumo: { width: LARGURA_DO_RESUMO_DO_TREINO, flexShrink: 0, alignSelf: 'flex-start' },
  // A caixa do `ItemDaListaDoEditor` (cantos 12, recuos 8 e 10, 44 de alvo), com o ícone no lugar do número.
  itemDoSobre: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), minHeight: ALVO_TOQUE, borderRadius: 12, paddingVertical: espaco(1), paddingHorizontal: espaco(1.25) },
  iconeDoSobre: { width: 28, alignItems: 'center' },
  textosDoSobre: { flex: 1, gap: 4 },
  tituloDoSobre: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 20 },
  cabecalhoSecoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  cabecalho: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(0.5), paddingHorizontal: espaco(2), paddingVertical: espaco(1.25) },
  // Com a alça, o recuo da esquerda fica com ela (a alça já tem a largura do vão), como no exercício.
  cabecalhoComAlca: { paddingLeft: espaco(0.5) },
  tituloDaSecao: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  linhaDoContexto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1) },
  contexto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), flexGrow: 1, flexShrink: 1 },
  acoesDaSecao: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), marginLeft: 'auto' },
  corpo: { gap: espaco(1.5) },
});
