import { ClipboardList, Ellipsis, Import, LayoutList, NotebookTabs, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useEstadoDaAba } from '../plano/sessaoDaPasta';

import { LARGURA_DA_LISTA_DO_TREINO, LARGURA_DO_RESUMO_DO_TREINO } from '../../dominio/colunasDoEditor';
import { modoDeTrazer } from '../../dominio/importarMobilidadeDeTexto';
import { proximaSelecao } from '../../dominio/inspetorDoTreino';
import {
  adicionarItem, type ConteudoMobilidade, estadoDoVideo, excluirSecaoPedeConfirmacao, type ItemMobilidade, mobilidadeSemItens, moverItem, moverSecao, novaSecaoMobilidade, removerItem,
} from '../../dominio/mobilidade';
import { metaDaSecao, nomeDoItem, type PendenciaDaMobilidade, problemasDaMobilidade, resumoDaMobilidade, tituloDaSecao } from '../../dominio/resumoDaMobilidade';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { AlcaDeArraste, ItemArrastavel, ListaArrastavel } from '../../ui/ArrasteDaLista';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CabecalhoDeGrupo } from '../../ui/CabecalhoDeGrupo';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Vazio } from '../../ui/Estados';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { acoesDeMover } from '../acoesDeMover';
import { FolhaDeAcoes, type AcaoDoMenu } from '../FolhaDeAcoes';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';
import { useDuasColunas, useTresColunas } from '../plano/ColunasDoEditor';
import { ItemDaListaDoEditor } from '../plano/ItemDaListaDoEditor';
import { BotaoQuadrado, PainelRecolhivel, usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { LinhaDeContagens, TituloComContagens } from '../plano/SeloContagem';
import { FixoAbaixoDaBarra, mostrarAbaixoDaBarra } from '../plano/TelaDoEditor';
import { NumerosDoTrilho, TrilhoDoPainel } from '../plano/TrilhoDoPainel';
import { AbasDasSecoes } from './AbasDasSecoes';
import { focarCampoDaMobilidade } from './irAoCampoDaMobilidade';
import { CamposDoItem } from './ItemDeMobilidade';
import { AlertaDeMovimento, useAvisoDeMovimento } from '../../ui/AlertaDeCuidado';
import { PreviaAoVivoDaMobilidade, PreviaDaMobilidade } from './PreviaDaMobilidade';
import { contagensDaMobilidade, ResumoDaMobilidade } from './ResumoDaMobilidade';

const MAXIMO_DE_SECOES = 10;
const MAXIMO_DE_ITENS = 40;
/** Chaves dos painéis recolhíveis (preferência `paineisRecolhidos`, por aparelho), como as do treino. */
const PAINEL_DA_LISTA = 'editor:lista-de-itens';
const PAINEL_DO_ADICIONAR = 'editor:adicionar-item';
const PAINEL_DO_RESUMO = 'editor:resumo-da-mobilidade';
const PAINEL_DO_PLANO = 'editor:resumo-do-plano-mobilidade';
/** O anel de foco do `global.css` (a coluna rola por dentro e cortaria o que passa da borda), como na lista do treino. */
const FOLGA_DO_FOCO = 4;
/** A faixa de ação do painel em edição (a mesma 6 do exercício aberto e da refeição). */
const FAIXA_DO_PAINEL = 6;

/** Id no DOM (web) da área da seção e do item: o "ir ao problema" (`focarCampoDaMobilidade`) procura o campo dentro dela. */
const idDaSecao = (uid: string) => `secao-${uid}`;
const idDoItem = (uid: string) => `item-${uid}`;
const ID_DO_ITEM_ABERTO = 'item-aberto-da-mobilidade';

type DesfazerDaTela = Desfazer<ConteudoMobilidade>;

interface Props {
  conteudo: ConteudoMobilidade;
  /** Sem ele (`leitura`) nada muda. `rotulo` dá nome à alteração (o "Desfazer: …" do editor do aluno). */
  aoMudar?: (c: ConteudoMobilidade) => void;
  /** "Ir ao problema" (topo do editor): os uids do primeiro problema; `vez` muda a cada pedido. */
  irPara?: { uids: string[]; vez: number } | null;
  /** "Publicado v1 · sem alterações" no Resumo (o plano do aluno passa; o modelo não tem versão). */
  situacao?: string;
  /** "Modelos" do bloco "Adicionar próximo item" (só o plano do aluno tem). */
  aoAbrirModelos?: () => void;
  /** "Trazer pronto": na linha "Seções" e, com o editor vazio, também no bloco de começar. */
  aoTrazer?: () => void;
  /** Visualização (o editor em leitura, 14/12): o mesmo layout, sem campos nem ações de escrita. */
  leitura?: boolean;
}

/**
 * A mobilidade na estrutura do editor de treino (14/12, `docs/planos/leitura-pelo-editor-e-mobilidade-14-12.md`), para o
 * plano do aluno, o modelo do Planejamento e a visualização (`leitura`). Sessão → seção, exercício → item:
 * - "Resumo do plano" (seções, itens, com vídeo) no lugar do Resumo da semana;
 * - as seções em abas ("+ Seção") e o cabeçalho da seção aberta (nome, contagem, "Editar seção", ⋯ e "Excluir seção");
 * - à esquerda a lista dos itens (número, alça, nome, prescrição, "Editando"), que recolhe num trilho, e o bloco
 *   "Adicionar próximo item" (Novo item, Modelos e, vazio, Trazer pronto), que também recolhe;
 * - no centro o item aberto ("Item 1 de 3 · seção" e o nome, ⋯ e "Excluir item"), com os campos na grade de duas colunas;
 * - à direita (faixa larga) o painel "Resumo | Como o aluno vê", que recolhe.
 * Numa coluna (celular), a lista e o item escolhido logo embaixo dele. Nada abre sozinho: o item novo abre com o foco no Nome.
 * O formato dos dados não muda (seções e itens).
 */
export function EditorDaMobilidade({ conteudo: mob, aoMudar, irPara, situacao, aoAbrirModelos, aoTrazer, leitura = false }: Props) {
  const duas = useDuasColunas();
  const tres = useTresColunas();
  const { cores, bordas } = useTema();
  const { avisar } = useAviso();
  const avisoDe = useAvisoDeMovimento();
  const mudar = (c: ConteudoMobilidade) => { if (!leitura) aoMudar?.(c); };
  const [secaoUid, setSecaoUid] = useEstadoDaAba<string | null>('secao', null);
  const [itemUid, setItemUid] = useEstadoDaAba<string | null>('item', null);
  // Item recém-adicionado: o Nome dele nasce com o foco.
  const [itemNovo, setItemNovo] = useState<string | null>(null);
  const [editandoSecao, setEditandoSecao] = useState<Record<string, boolean>>({});
  const [excluir, setExcluir] = useState<string | null>(null);
  const [desfazer, setDesfazer] = useState<DesfazerDaTela | null>(null);
  const [menu, setMenu] = useState<'secao' | 'item' | null>(null);
  const [verComoAluno, setVerComoAluno] = useState(false);
  const [aba, setAba] = useState<'resumo' | 'aluno'>('resumo');
  // A largura do item aberto, medida: decide se os campos ficam em grade de duas metades (`itemAbertoEmGrade`).
  const [larguraDoItem, setLarguraDoItem] = useState<number | null>(null);
  const painelDoPlano = usePainelRecolhivel(PAINEL_DO_PLANO, true);
  // Um pedido novo de "ir ao problema": a seção e o item dele (estado derivado no render, como antes).
  const [vezVista, setVezVista] = useState(irPara?.vez);
  if (irPara && irPara.vez !== vezVista) {
    setVezVista(irPara.vez);
    const alvo = mob.secoes.find((x) => irPara.uids.includes(x.uid) || x.itens.some((i) => irPara.uids.includes(i.uid)));
    if (alvo) {
      setSecaoUid(alvo.uid);
      const item = alvo.itens.find((i) => irPara.uids.includes(i.uid));
      setItemUid(item?.uid ?? null);
      if (!item && !alvo.titulo.trim()) setEditandoSecao((e) => ({ ...e, [alvo.uid]: true }));
    }
  }

  const si = Math.max(0, mob.secoes.findIndex((s) => s.uid === secaoUid));
  const secao = mob.secoes[si] ?? null;
  const uids = secao?.itens.map((i) => i.uid) ?? [];
  // Duas colunas: sempre um item no centro (o primeiro, se nada foi escolhido); uma coluna: nada aberto até o toque.
  const escolhido = duas || itemUid !== null ? proximaSelecao(uids, uids, itemUid) : null;
  const ii = secao ? secao.itens.findIndex((i) => i.uid === escolhido) : -1;
  const item = secao && ii >= 0 ? secao.itens[ii] : null;
  const problemas = leitura ? [] : problemasDaMobilidade(mob);
  const comErro = new Set(problemas.filter((p) => p.erro).flatMap((p) => [p.secaoUid, p.itemUid ?? '']));
  const resumo = resumoDaMobilidade(mob);

  // A pendência do Resumo: a seção e o item dela, e o foco no campo (o mesmo caminho do "ir ao problema").
  const abrirPendencia = (p: PendenciaDaMobilidade) => {
    setSecaoUid(p.secaoUid);
    setItemUid(p.itemUid);
    setItemNovo(null);
    if (!p.itemUid) setEditandoSecao((e) => ({ ...e, [p.secaoUid]: true }));
    focarCampoDaMobilidade(mob.secoes, p.caminho);
  };
  const lembrarDesfazer = (rotulo: string) => setDesfazer({ rotulo, conteudo: mob });
  const escolherSecao = (uid: string) => { setSecaoUid(uid); setItemUid(null); setItemNovo(null); setMenu(null); };
  const adicionarSecao = () => {
    const nova = novaSecaoMobilidade();
    mudar({ ...mob, secoes: [...mob.secoes, nova] });
    setSecaoUid(nova.uid);
    setItemUid(nova.itens[0].uid);
    setEditandoSecao((e) => ({ ...e, [nova.uid]: true }));
  };
  const novoItem = () => {
    if (!secao) return;
    const r = adicionarItem(mob, si);
    mudar(r.conteudo);
    setItemUid(r.uid);
    setItemNovo(r.uid);
    if (Platform.OS === 'web') setTimeout(() => mostrarAbaixoDaBarra(duas ? ID_DO_ITEM_ABERTO : idDoItem(r.uid), true), 0);
  };
  const removerOItem = (indice: number) => {
    if (!secao) return;
    const alvo = secao.itens[indice];
    lembrarDesfazer(`Item “${nomeDoItem(alvo, indice)}” removido.`);
    setItemUid(proximaSelecao(uids, uids.filter((u) => u !== alvo.uid), alvo.uid));
    mudar(removerItem(mob, si, indice));
  };
  const removerASecao = (uid: string) => {
    const i = mob.secoes.findIndex((s) => s.uid === uid);
    if (i < 0) return;
    lembrarDesfazer(`Seção “${tituloDaSecao(mob.secoes[i], i)}” removida.`);
    const resto = mob.secoes.filter((s) => s.uid !== uid);
    setSecaoUid(resto[Math.min(i, resto.length - 1)]?.uid ?? null);
    setItemUid(null);
    mudar({ ...mob, secoes: resto });
  };
  const mudarItem = (indice: number, parcial: Partial<ItemMobilidade>) => {
    if (!secao) return;
    mudar({ ...mob, secoes: mob.secoes.map((s, k) => (k !== si ? s : { ...s, itens: s.itens.map((x, j) => (j === indice ? { ...x, ...parcial } : x)) })) });
  };
  const escolherItem = (uid: string) => {
    setItemNovo(null);
    if (duas) { setItemUid(uid); if (Platform.OS === 'web') mostrarAbaixoDaBarra(ID_DO_ITEM_ABERTO); return; }
    setItemUid(escolhido === uid ? null : uid);
  };

  const cheia = (secao?.itens.length ?? 0) >= MAXIMO_DE_ITENS;
  // Com o editor vazio, trazer também é um jeito de começar (o botão da linha "Seções" fica sempre).
  const trazerNoVazio = aoTrazer && modoDeTrazer(mob) === 'SUBSTITUIR'
    ? <BotaoDoBloco rotulo="Trazer pronto" tipo="secundario" Icone={Import} aoTocar={aoTrazer} /> : null;
  const adicionarProximo = (acao?: ReactNode) => (
    <BlocoAdicionar titulo="Adicionar próximo item" descricao={trazerNoVazio ? 'Um item novo, um modelo pronto ou o que vem de um arquivo ou texto.' : 'Um item novo ou um modelo pronto.'} acao={acao}>
      <BotaoDoBloco rotulo="Novo item" tipo="acao" Icone={Plus} aoTocar={novoItem} desabilitado={cheia} motivo={cheia ? `No máximo ${MAXIMO_DE_ITENS} itens por seção.` : undefined} />
      {aoAbrirModelos ? <BotaoDoBloco rotulo="Modelos" tipo="secundario" Icone={NotebookTabs} aoTocar={aoAbrirModelos} /> : null}
      {trazerNoVazio}
    </BlocoAdicionar>
  );

  // Um item da lista, igual ao do exercício: número, alça, nome, a prescrição embaixo e "Editando" no escolhido.
  const linhaDoItem = (it: ItemMobilidade, indice: number, alca: ReactNode) => (
    <ItemDaListaDoEditor numero={indice + 1} titulo={nomeDoItem(it, indice)} linha={it.prescricao.trim() || '—'} escolhido={it.uid === escolhido}
      comProblema={comErro.has(it.uid)} selo={comErro.has(it.uid) ? { texto: 'Corrigir', tipo: 'perigo' } : undefined} alca={alca} leitura={leitura}
      aviso={<AlertaDeMovimento nome={it.nome} />}
      rotulo={[`Item ${indice + 1} de ${secao?.itens.length ?? 0}: ${nomeDoItem(it, indice)}`, it.prescricao.trim() || 'sem prescrição',
        estadoDoVideo(it.videoUrl) === 'valido' ? 'com vídeo' : estadoDoVideo(it.videoUrl) === 'invalido' ? 'link de vídeo inválido' : null,
        it.observacao.trim() ? 'com observação' : null, avisoDe(it.nome)?.texto ?? null, comErro.has(it.uid) ? 'corrigir' : null].filter(Boolean).join(', ')}
      aoEscolher={() => escolherItem(it.uid)} />
  );

  const itemAberto = item && secao ? (
    <View style={[estilos.itemAberto, { borderWidth: bordas.bloco, borderColor: comErro.has(item.uid) ? cores.perigo : cores.borda, backgroundColor: cores.superficie },
      leitura ? null : { borderLeftWidth: FAIXA_DO_PAINEL, borderLeftColor: cores.acao }]}
      nativeID={duas ? ID_DO_ITEM_ABERTO : undefined} testID="item-aberto" onLayout={(e) => setLarguraDoItem(e.nativeEvent.layout.width)}>
      <View style={[estilos.topoDoItem, { backgroundColor: cores.faixaForte, borderBottomWidth: LINHA_DA_FAIXA, borderBottomColor: cores.bordaCampo }]}>
        <View style={estilos.tituloDoItem}>
          <Texto variante="pequeno" numerico>{`Item ${ii + 1} de ${secao.itens.length} · ${tituloDaSecao(secao, si)}`}</Texto>
          <Texto variante="bloco" nivel={3}>{nomeDoItem(item, ii)}</Texto>
        </View>
        {leitura ? null : (
          <View style={estilos.acoes}>
            {secao.itens.length > 1 ? <IconeBotao moldura Icone={Ellipsis} rotulo={`Mais ações de ${nomeDoItem(item, ii)}`} aoTocar={() => setMenu('item')} /> : null}
            <Botao tipo="perigo" rotulo="Excluir item" rotuloAcessivel={`Excluir item: ${nomeDoItem(item, ii)}`} Icone={Trash2} aoTocar={() => removerOItem(ii)} />
          </View>
        )}
      </View>
      <CamposDoItem key={item.uid} item={item} numero={ii + 1} focar={item.uid === itemNovo} larguraDaLista={larguraDoItem} leitura={leitura}
        aoMudar={(parcial) => mudarItem(ii, parcial)} />
    </View>
  ) : null;

  // Pelo "Mover para…": o mesmo aviso do arraste, com o Desfazer (o conteúdo de antes).
  const avisarOrdem = () => avisar('Ordem alterada.', 'neutro', { rotulo: 'Desfazer', aoTocar: () => mudar(mob) });
  const acoesDoMenu: AcaoDoMenu[] = menu === 'secao' && secao
    ? acoesDeMover({ nome: tituloDaSecao(secao, si), posicao: si, total: mob.secoes.length, aoMover: (d) => { mudar(moverSecao(mob, si, si + d)); setSecaoUid(secao.uid); },
      aoMoverPara: (para) => { mudar(moverSecao(mob, si, para)); setSecaoUid(secao.uid); avisarOrdem(); }, nomes: mob.secoes.map(tituloDaSecao) })
      .map((a) => ({ ...a, rotulo: a.rotulo.replace('para cima', 'para antes').replace('para baixo', 'para depois') }))
    : menu === 'item' && item && secao
      ? acoesDeMover({ nome: nomeDoItem(item, ii), posicao: ii, total: secao.itens.length, aoMover: (d) => mudar(moverItem(mob, si, ii, ii + d)),
        aoMoverPara: (para) => { mudar(moverItem(mob, si, ii, para)); avisarOrdem(); }, nomes: secao.itens.map(nomeDoItem) })
      : [];

  const painelDaDireita = tres && secao
    ? <PainelDaDireita conteudo={mob} situacao={situacao} aba={aba} aoMudarAba={setAba} aoAbrirPendencia={leitura ? undefined : abrirPendencia} />
    : null;
  // Só o que o título "Seções" não diz (15/12: as contagens de seções e itens ficam uma vez só, no título): quantos têm vídeo.
  const extraDoPlano = <LinhaDeContagens rotulo="Vídeos do plano" contagens={[{ texto: `${resumo.comVideo} de ${resumo.itens} com vídeo`, Icone: ClipboardList, cor: 'VIOLETA' }]} />;

  // Visualização de um plano sem nada: o vazio, nunca a seção em branco que o editor cria para começar (`normalizarMobilidade`).
  if (leitura && mobilidadeSemItens(mob)) return <Vazio titulo="Sem itens" texto="Ainda não há seções nem itens de mobilidade." />;

  return (
    <View style={estilos.raiz}>
      {/* O Resumo do plano (o "Resumo da semana" do treino), só com o que o título "Seções" não diz: os vídeos na faixa e, aberto,
          as pendências e os itens por seção. Sem item, nada a mais: o cartão sai. */}
      {resumo.itens === 0 ? null : tres ? (
        // Três colunas: o Resumo inteiro está no painel da direita; aqui só a faixa, para as colunas começarem na 1ª tela.
        <Cartao faixa titulo="Resumo do plano" resumo={extraDoPlano}>{null}</Cartao>
      ) : (
        <Cartao faixa titulo="Resumo do plano" recolhivel recolhido={painelDoPlano.recolhido} aoAlternar={painelDoPlano.alternar} resumo={extraDoPlano}>
          <ResumoDaMobilidade conteudo={mob} situacao={situacao} semTotais aoAbrirPendencia={leitura ? undefined : abrirPendencia} aoVerComoAluno={() => setVerComoAluno(true)} />
        </Cartao>
      )}

      <View style={estilos.grupo}>
        <View style={estilos.cabecalhoDasSecoes}>
          <View testID="titulo-das-secoes"><TituloComContagens titulo="Seções" nivel={2} contagens={contagensDaMobilidade(mob.secoes.length, resumo.itens)} /></View>
          {aoTrazer && !leitura ? <Botao rotulo="Trazer pronto" tipo="secundario" Icone={Import} aoTocar={aoTrazer} /> : null}
        </View>
        <AbasDasSecoes secoes={mob.secoes} selecionada={secao?.uid ?? null} comProblema={comErro} aoSelecionar={escolherSecao}
          aoAdicionar={leitura || mob.secoes.length >= MAXIMO_DE_SECOES ? undefined : adicionarSecao}
          aoMover={leitura ? undefined : (de, para) => { if (secao) setSecaoUid(secao.uid); mudar(moverSecao(mob, de, para)); }} />
      </View>

      {desfazer && !leitura ? (
        <BarraDesfazer desfazer={desfazer} aoDesfazer={() => { const anterior = desfazer.conteudo; setDesfazer(null); mudar(anterior); }} aoFechar={() => setDesfazer(null)} />
      ) : null}

      {!secao ? (leitura
        ? <Vazio titulo="Sem seções" texto="Esta mobilidade ainda não tem seções." />
        : (
          <BlocoAdicionar titulo="O plano ainda não tem seções" descricao="Adicione uma seção ou comece de um modelo pronto." crescer={{}}>
            <BotaoDoBloco rotulo="Nova seção" tipo="acao" Icone={Plus} aoTocar={adicionarSecao} />
            {aoAbrirModelos ? <BotaoDoBloco rotulo="Modelos" tipo="secundario" Icone={NotebookTabs} aoTocar={aoAbrirModelos} /> : null}
            {trazerNoVazio}
          </BlocoAdicionar>
        )) : (
        <View style={estilos.secao} nativeID={idDaSecao(secao.uid)} role="region" aria-label={`Seção ${tituloDaSecao(secao, si)}`}>
          <View style={[estilos.faixaDaSecao, { borderWidth: bordas.bloco, borderColor: comErro.has(secao.uid) ? cores.perigo : cores.borda }]}>
            <CabecalhoDeGrupo titulo={tituloDaSecao(secao, si)} resumo={metaDaSecao(secao)}
              acoes={leitura ? undefined : <>
                <Botao rotulo="Editar seção" tipo="secundario" Icone={Pencil}
                  rotuloAcessivel={`Editar seção: ${tituloDaSecao(secao, si)}`}
                  aoTocar={() => setEditandoSecao((e) => ({ ...e, [secao.uid]: !(e[secao.uid] ?? false) }))} />
                {mob.secoes.length > 1 ? <IconeBotao moldura Icone={Ellipsis} rotulo={`Mais ações da seção ${tituloDaSecao(secao, si)}`} aoTocar={() => setMenu('secao')} /> : null}
                <Botao tipo="perigo" rotulo="Excluir seção" rotuloAcessivel={`Excluir seção: ${tituloDaSecao(secao, si)}`} Icone={Trash2}
                  aoTocar={() => (excluirSecaoPedeConfirmacao(secao) ? setExcluir(secao.uid) : removerASecao(secao.uid))} />
              </>} />
          </View>
          {!leitura && (editandoSecao[secao.uid] || !secao.titulo.trim()) ? (
            <View style={[estilos.dadosDaSecao, { borderColor: cores.borda }]}>
              <Campo rotulo="Título da seção" rotuloAcessivel={`Título da seção ${si + 1}`} valor={secao.titulo} maxLength={80} placeholder="Ex.: Mobilidade de quadril"
                autoFocus={secao.itens.length === 1 && !secao.titulo && secao.itens[0].uid === escolhido && !itemNovo}
                aoMudar={(titulo) => mudar({ ...mob, secoes: mob.secoes.map((s, k) => (k === si ? { ...s, titulo } : s)) })} />
            </View>
          ) : null}

          {secao.itens.length === 0 ? (
            leitura ? <Texto variante="suave">Nenhum item nesta seção.</Texto> : <View testID="novo-item">{adicionarProximo()}</View>
          ) : (
            <ListaArrastavel total={secao.itens.length} aoSoltar={(de, para) => {
              if (leitura) return null;
              const anterior = mob;
              mudar(moverItem(mob, si, de, para));
              return () => mudar(anterior);
            }}>
              {(arraste) => {
                const itens = secao.itens.map((it, k) => (
                  <ItemArrastavel key={it.uid} arraste={arraste} indice={k}>
                    <View nativeID={idDoItem(it.uid)} style={estilos.itemDaLista}>
                      {linhaDoItem(it, k, leitura ? undefined : <AlcaDeArraste arraste={arraste} indice={k} />)}
                      {!duas && it.uid === escolhido ? itemAberto : null}
                    </View>
                  </ItemArrastavel>
                ));
                if (!duas) {
                  return <View style={estilos.empilhado} role="group" accessibilityLabel="Itens da seção">
                    {itens}
                    {leitura ? null : <View testID="novo-item">{adicionarProximo()}</View>}
                  </View>;
                }
                return (
                  // `colunasLivres` (15/12): o item aberto fica com a altura do conteúdo e a diferença fica no fim da coluna.
                  <View style={estilos.colunas} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
                    <ListaDosItens leitura={leitura} adicionar={adicionarProximo} aoNovoItem={novoItem} total={secao.itens.length}
                      numeros={secao.itens.map((it, k) => ({
                        chave: it.uid, numero: k + 1, rotulo: `Item ${k + 1} de ${secao.itens.length}: ${nomeDoItem(it, k)}`,
                        escolhido: it.uid === escolhido, comProblema: comErro.has(it.uid), aoEscolher: () => escolherItem(it.uid),
                      }))}>
                      {itens}
                    </ListaDosItens>
                    <View style={estilos.centro}>{itemAberto ?? <Vazio texto="Escolha um item na lista." />}</View>
                    {painelDaDireita}
                  </View>
                );
              }}
            </ListaArrastavel>
          )}
        </View>
      )}

      {menu && acoesDoMenu.length ? <FolhaDeAcoes titulo={menu === 'secao' ? 'Mover seção' : 'Mover item'} acoes={acoesDoMenu} aoFechar={() => setMenu(null)} /> : null}
      <PainelConfirmacao visivel={excluir !== null} titulo="Excluir a seção?" perigo rotuloConfirmar="Excluir seção"
        mensagem="A seção e os itens dela saem do rascunho. Dá para desfazer logo depois."
        aoCancelar={() => setExcluir(null)} aoConfirmar={() => { const uid = excluir; setExcluir(null); if (uid) removerASecao(uid); }} />
      {verComoAluno ? <PreviaDaMobilidade conteudo={mob} aoFechar={() => setVerComoAluno(false)} /> : null}
    </View>
  );
}

/**
 * A coluna da esquerda (a `ListaDeExercicios` do treino): título "Itens" com a contagem, os itens e o bloco "Adicionar
 * próximo item"; a lista recolhe num trilho com os números (e o "+" no editor) e o bloco, numa linha "+ Adicionar".
 */
function ListaDosItens({ children, total, numeros, adicionar, aoNovoItem, leitura }: {
  children: ReactNode; total: number; numeros: Parameters<typeof NumerosDoTrilho>[0]['itens'];
  adicionar: (acao?: ReactNode) => ReactNode; aoNovoItem: () => void; leitura: boolean;
}) {
  const lista = usePainelRecolhivel(PAINEL_DA_LISTA, true);
  const bloco = usePainelRecolhivel(PAINEL_DO_ADICIONAR, true);
  return (
    <FixoAbaixoDaBarra rola style={lista.recolhido ? estilos.colunaRecolhida : estilos.coluna} testID="lista-de-itens">
      <PainelRecolhivel painel={lista} nome="lista de itens" lado="esquerda"
        cabecalho={<TituloComContagens titulo="Itens" nivel={3} variante="rotulo" contagens={[{ texto: String(total), Icone: LayoutList, cor: 'CIANO' }]} />}
        trilho={(expandir) => (
          <TrilhoDoPainel rotulo="Lista de itens recolhida">
            {expandir}
            {leitura ? null : <BotaoQuadrado Icone={Plus} rotulo="Novo item" aoTocar={aoNovoItem} />}
            <NumerosDoTrilho itens={numeros} />
          </TrilhoDoPainel>
        )}>
        <View style={estilos.itens} role="group" accessibilityLabel="Itens da seção">{children}</View>
        {leitura ? null : (
          <PainelRecolhivel painel={bloco} nome="opções de adicionar" lado="vertical"
            trilho={(expandir) => (
              <View style={estilos.linhaAdicionar}>
                <Botao rotulo="Adicionar" tipo="secundario" Icone={Plus} aoTocar={aoNovoItem} style={estilos.adicionar} />
                {expandir}
              </View>
            )}>
            {(recolher) => <View testID="novo-item">{adicionar(recolher)}</View>}
          </PainelRecolhivel>
        )}
      </PainelRecolhivel>
    </FixoAbaixoDaBarra>
  );
}

/** A coluna da direita (o `ColunaDoResumo` do treino): "Resumo | Como o aluno vê", que recolhe num trilho. */
function PainelDaDireita({ conteudo, situacao, aba, aoMudarAba, aoAbrirPendencia }: {
  conteudo: ConteudoMobilidade; situacao?: string; aba: 'resumo' | 'aluno'; aoMudarAba: (a: 'resumo' | 'aluno') => void;
  aoAbrirPendencia?: (p: PendenciaDaMobilidade) => void;
}) {
  const { cores } = useTema();
  const painel = usePainelRecolhivel(PAINEL_DO_RESUMO, true);
  return (
    <FixoAbaixoDaBarra rola style={painel.recolhido ? estilos.colunaRecolhida : estilos.direita} testID="coluna-resumo-mobilidade">
      <PainelRecolhivel painel={painel} nome="resumo da mobilidade" lado="direita"
        trilho={(expandir) => (
          <TrilhoDoPainel rotulo="Resumo da mobilidade recolhido">
            {expandir}
            <View aria-hidden style={estilos.icone}><ClipboardList size={20} color={cores.textoSuave} strokeWidth={2} /></View>
          </TrilhoDoPainel>
        )}>
        {(recolher) => (
          <Cartao faixa titulo="Resumo da mobilidade" acoes={recolher}>
            <Abas ativa={aba} aoMudar={(v) => aoMudarAba(v as 'resumo' | 'aluno')} abas={[{ valor: 'resumo', rotulo: 'Resumo' }, { valor: 'aluno', rotulo: 'Como o aluno vê' }]} />
            {aba === 'resumo' ? <ResumoDaMobilidade conteudo={conteudo} situacao={situacao} aoAbrirPendencia={aoAbrirPendencia} semTotais naColuna /> : <PreviaAoVivoDaMobilidade conteudo={conteudo} />}
          </Cartao>
        )}
      </PainelRecolhivel>
    </FixoAbaixoDaBarra>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(3), flexGrow: 1 },
  grupo: { gap: espaco(1.5) },
  cabecalhoDasSecoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  secao: { gap: espaco(2), flexGrow: 1 },
  faixaDaSecao: { borderRadius: RAIO, overflow: 'hidden' },
  dadosDaSecao: { paddingLeft: espaco(1.5), borderLeftWidth: 2 },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2), flexGrow: 1 },
  coluna: {
    flexBasis: '30%', minWidth: espaco(30) + 2 * FOLGA_DO_FOCO, maxWidth: LARGURA_DA_LISTA_DO_TREINO + 2 * FOLGA_DO_FOCO, flexShrink: 0, alignSelf: 'flex-start',
    gap: espaco(1.5), padding: FOLGA_DO_FOCO, margin: -FOLGA_DO_FOCO,
  },
  colunaRecolhida: { flexShrink: 0, alignSelf: 'flex-start', padding: FOLGA_DO_FOCO, margin: -FOLGA_DO_FOCO },
  direita: { width: LARGURA_DO_RESUMO_DO_TREINO, flexShrink: 0, alignSelf: 'flex-start' },
  centro: { flex: 1, minWidth: 0, alignSelf: 'stretch' },
  itens: { gap: espaco(1) },
  itemDaLista: { gap: espaco(1) },
  empilhado: { gap: espaco(1) },
  linhaAdicionar: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  adicionar: { flex: 1, justifyContent: 'flex-start' },
  // Altura do conteúdo (15/12): o que sobra da coluna fica embaixo dele, nunca dentro do painel.
  itemAberto: { borderRadius: RAIO, overflow: 'hidden' },
  topoDoItem: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1.25) },
  tituloDoItem: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2, minHeight: ALVO_TOQUE, justifyContent: 'center' },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), marginLeft: 'auto' },
  icone: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
});
