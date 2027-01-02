import { Apple, ArrowLeft, ArrowLeftToLine, ArrowRight, ArrowUpDown, Ellipsis, NotebookTabs, Split, Trash2, TriangleAlert, UtensilsCrossed } from 'lucide-react-native';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta, OpcaoRefeicao, Refeicao } from '../../api/tipos';
import {
  anuncioDaOpcaoMovida,
  avisoDaNovaOpcaoA,
  ehRotuloPadrao,
  letraDaPosicao,
  MODO_DE_PREPARO_MAXIMO,
  modoDePreparoValido,
  moverOpcao,
  novaOpcao,
  nomeDaOpcao,
  opcaoNaFrase,
  reletrarOpcoes,
  restaurarOrdemDasOpcoes,
  algumValorParcial,
  itensSemValorNoTotal,
  somar,
  textoDoChipSemValor,
} from '../../dominio/dieta';
import { corDaRefeicao } from '../../dominio/corDaSerie';
import { substituir } from '../../dominio/editorTreino';
import { proximaSelecao } from '../../dominio/inspetorDoTreino';
import { abaComProblema, chaveDosProblemas, tituloDaOpcao } from '../../dominio/opcoesDaRefeicao';
import { inteiroComMilhar, numeroParaTela } from '../../dominio/formatos';
import {
  OBSERVACAO_DA_REFEICAO_MAXIMO,
  observacaoDaRefeicaoValida,
  resumoDaObservacaoEPreparo,
  type ResumoDaObservacaoEPreparo,
  temObservacaoOuPreparo,
} from '../../dominio/observacaoEPreparo';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { AlertaDeAlergeno } from '../../ui/AlertaDeAlergeno';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Cartao } from '../../ui/Cartao';
import { Divisor } from '../../ui/Divisor';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { TotalParaLeitor, ValoresDaDieta } from '../../ui/ValoresDaDieta';
import { acoesDeMover } from '../acoesDeMover';
import { type AcaoDoMenu, FolhaDeAcoes } from '../FolhaDeAcoes';
import { CabecalhoDoItem } from '../plano/CabecalhoDoItem';
import { LinhaDeContagens, type Contagem } from '../plano/SeloContagem';
import { rotuloSalvarComo } from '../planejamento/modelos';
import { AbasDeOpcao, type ReordenarOpcoes } from './AbasDeOpcao';
import { AlimentosDaOpcao, type ParaOutraRefeicao } from './AlimentosDaOpcao';
import { colunasDaComparacao, larguraDaTabela, largurasDasColunas } from './colunasDoAlimento';
import { ComparacaoDasOpcoes } from './ComparacaoDasOpcoes';
import { ContadorDeCaracteres } from '../../ui/ContadorDeCaracteres';

// Quem já lia daqui (editor, testes) continua lendo: as regras da tabela e da grade moram nas peças dos alimentos (30/11).
export { larguraDaTabela } from './colunasDoAlimento';
export { colunasDosValores, larguraDoValor } from './LinhaDoAlimento';

/** Id no DOM (web) do cartão da refeição: `mostrarAbaixoDaBarra` rola até ele ao adicionar uma refeição. */
export const idDaRefeicao = (uid: string) => `refeicao-${uid}`;

/** "Almoço · 12:00" no título do cartão e do item da lista: "12:00 · Almoço" ("Refeição N" sem nome). */
export function tituloDaRefeicao(r: Refeicao, posicao: number): string {
  return `${r.horario ? `${r.horario} · ` : ''}${r.nome || `Refeição ${posicao + 1}`}`;
}

/** "3 itens · 2 opções": os itens são os da opção A. */
export function contagemDaRefeicao(r: Refeicao): string {
  const nItens = r.opcoes[0]?.itens.length ?? 0;
  return `${nItens} ${nItens === 1 ? 'item' : 'itens'}${r.opcoes.length > 1 ? ` · ${r.opcoes.length} opções` : ''}`;
}

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "5 refeições" e "18 itens" (de todas as opções) em selos (10/12): o título "Refeições" do editor e da visualização. */
export function contagensDasRefeicoes(refs: readonly Refeicao[]): Contagem[] {
  const itens = refs.reduce((n, r) => n + r.opcoes.reduce((m, o) => m + o.itens.length, 0), 0);
  return [
    { texto: contar(refs.length, 'refeição', 'refeições'), Icone: UtensilsCrossed, cor: 'AZUL' },
    { texto: contar(itens, 'item', 'itens'), Icone: Apple, cor: 'CIANO' },
  ];
}

/**
 * "3 itens" e "2 opções" da refeição fechada em selos (12/12): o texto e a ordem de `contagemDaRefeicao`. Os itens com o
 * ícone e a cor do título "Refeições"; as opções (alternativas, o aluno escolhe uma) em violeta, que a linha não usa.
 */
export function contagensDaRefeicao(r: Refeicao): Contagem[] {
  const [itens, opcoes] = contagemDaRefeicao(r).split(' · ');
  return [
    { texto: itens, Icone: Apple, cor: 'CIANO' },
    ...(opcoes ? [{ texto: opcoes, Icone: Split, cor: 'VIOLETA' as const }] : []),
  ];
}

/** "540 kcal · 3 itens · 2 opções" (lista do inspetor, que é estreita): o total e os itens são os da opção A ("—" sem valor, "(parcial)" com só parte). */
export function resumoDaRefeicao(r: Refeicao): string {
  const totalA = somar(r.opcoes[0]?.itens ?? []);
  return `${totalA.kcal === null ? '—' : numeroParaTela(totalA.kcal, 0)} kcal${totalA.parcial.kcal ? ' (parcial)' : ''} · ${contagemDaRefeicao(r)}`;
}

/** Barra lateral do cartão na cor da refeição (C63), a mesma largura da dieta do aluno; o resto do cartão fica neutro (Dose de cor). */
const BARRA_DA_REFEICAO = 6;

interface Props {
  refeicao: Refeicao;
  posicao: number;
  total: number;
  aberta: boolean;
  comProblema: Set<string>;
  /** A pendência clicada: abre o alimento dela (`AlimentosDaOpcao`), na opção em que ele está. */
  irPara?: { uids: string[]; vez: number; saidas?: boolean } | null;
  /** O chip "parcial · N itens sem valor" do subtotal: leva ao primeiro item sem valor da opção A e o abre. */
  aoIrAoItemSemValor?: (itemUid: string) => void;
  alimentos: Map<string, Alimento>;
  podeSalvarNaBiblioteca?: boolean;
  /** Sem ele, a refeição fica sempre aberta (inspetor do editor em duas colunas, modelo de uma refeição só). */
  aoAbrir?: () => void;
  aoMudar: (r: Refeicao) => void;
  /** Ao sair do campo Nome: o editor preenche "Refeição N" se ele ficou vazio. */
  aoSairDoNome?: () => void;
  /** Remove a opção com "Desfazer" (leva os itens dela junto). */
  aoRemoverOpcao: (indice: number) => void;
  aoRemoverItem?: (opcaoIndice: number, itemIndice: number, nomeItem: string) => void;
  /**
   * O "Desfazer" da opção ou do alimento removido (empilhado, para ficar à vista): o da opção logo acima da opção aberta,
   * embaixo das abas, onde ficava o "Excluir opção" tocado; o do alimento depois da lista (`avisoDoAlimento`).
   */
  aviso?: ReactNode;
  /** O aviso é do alimento removido: fica depois da opção aberta, perto da lista (o da opção fica acima dela). */
  avisoDoAlimento?: boolean;
  aoMover: (delta: -1 | 1) => void;
  /** "Mover para…" do ⋯: o mesmo soltar do arraste; `nomes` diz quem está em cada posição. */
  aoMoverPara?: (para: number) => void;
  nomes?: readonly string[];
  /** Lixeira no cabeçalho; sem ele, a refeição não se remove (modelo de uma refeição só). */
  aoRemover?: () => void;
  aoSalvarModelo?: () => void;
  /** Abre a escolha de alimento; o item entra na opção indicada. */
  aoEscolherAlimento: (opcao: number) => void;
  /** "Trocar alimento" de um item da biblioteca (C56): abre a escolha para o item `uid`. */
  aoTrocarAlimento?: (uid: string) => void;
  /** Alça de arrastar (`ui/ArrasteDaLista`) no começo do cabeçalho, no cartão empilhado. */
  alca?: ReactNode;
  /** Para onde um alimento desta refeição pode ir (arraste e ⋯). */
  paraOutraRefeicao?: ParaOutraRefeicao;
  /** Na coluna do editor (duas colunas): o cartão estica até a base da linha, como o "Total do dia" ao lado. */
  preencher?: boolean;
}

/**
 * Refeição: o cabeçalho (posição, título, um selo, ↑↓ e a lixeira com o nome), os dados dela (nome, horário, observação,
 * modo de preparo) e as opções (A, B...) com os itens e o total de cada uma. As opções são alternativas (o aluno escolhe
 * uma; o total do dia usa só a primeira). Opções em abas (19/11; 25/11 à noite: sempre, também com uma opção): as abas
 * (`AbasDeOpcao`, com o "+ Nova opção" tracejado no fim e o ⋯ da aberta, que exclui) e a opção aberta na largura toda;
 * com duas ou mais, também a comparação dos totais. Duas molduras no máximo (S4 de `editor-treino-inspetor.md`): a
 * refeição e o item; a opção é o painel da aba, sem caixa. Nada é calculado entre as opções: cada uma mostra o próprio total.
 */
export function CartaoRefeicao(p: Props) {
  const { cores, identificacao } = useTema();
  // A cor diz qual refeição é (pela posição na seção aberta: na dieta por dia, dentro da variação), nunca status.
  const corDaBarra = identificacao?.[corDaRefeicao(p.posicao)]?.cor;
  const r = p.refeicao;
  const [largura, setLargura] = useState(0);
  const mudar = (parcial: Partial<Refeicao>) => p.aoMudar({ ...r, ...parcial });
  // A aba aberta é estado da tela; a que sumiu (excluída, desfeita, modelo aplicado) cai na primeira.
  const [abertaUid, setAbertaUid] = useState<string | null>(null);
  const aberta = r.opcoes.find((o) => o.uid === abertaUid) ?? r.opcoes[0];
  // Link para um item (o chip, o aviso do Total do dia, a pendência): abre a aba da opção que o tem (14/12).
  const [irVisto, setIrVisto] = useState<number | null>(null);
  if (p.irPara && p.irPara.vez !== irVisto) {
    const alvo = p.irPara.uids;
    setIrVisto(p.irPara.vez);
    const dona = r.opcoes.find((o) => o.itens.some((i) => alvo.includes(i.uid)));
    if (dona) setAbertaUid(dona.uid);
  }
  // Problemas novos da validação: a opção com erro abre sozinha, para ele não ficar escondido atrás de uma aba fechada.
  // Pela chave (o conjunto chega outro a cada desenho), então digitar ou validar de novo com os mesmos erros não muda a aba.
  // Começa vazia: a refeição que abre já com erro (o "Ir ao primeiro" monta o cartão no inspetor) também vai à opção dele.
  // Em ordem de uid: reordenar as opções não é problema novo (a aba aberta fica).
  const chaveDeProblemas = chaveDosProblemas(r.opcoes, p.comProblema).split(',').sort().join(',');
  const [problemasVistos, setProblemasVistos] = useState('');
  if (chaveDeProblemas !== problemasVistos) {
    setProblemasVistos(chaveDeProblemas);
    if (aberta) setAbertaUid(abaComProblema(r.opcoes, aberta.uid, p.comProblema));
  }
  // Foco depois de criar ou excluir uma opção: na aba dela (a nova, ou a vizinha da excluída). O botão que a pessoa
  // tocou muda de lugar ou some, e sem isto o foco cairia no fim da página. Na web, depois do diálogo devolver o foco.
  const alvosDoFoco = useRef(new Map<string, View | null>());
  const focoPendente = useRef<string | null>(null);
  useEffect(() => {
    const alvo = focoPendente.current;
    if (!alvo || Platform.OS !== 'web') return;
    const espera = setTimeout(() => { focoPendente.current = null; alvosDoFoco.current.get(alvo)?.focus(); }, 0);
    return () => clearTimeout(espera);
  });
  const [confirmarExclusao, setConfirmarExclusao] = useState<OpcaoRefeicao | null>(null);
  const [menuDaOpcao, setMenuDaOpcao] = useState(false);
  const mudarItens = (indice: number, fn: (itens: ItemDieta[]) => ItemDieta[]) =>
    mudar({ opcoes: substituir(r.opcoes, indice, { ...r.opcoes[indice], itens: fn(r.opcoes[indice].itens) }) });
  const modoDePreparo = r.modoDePreparo ?? '';
  const observacao = r.observacao ?? '';
  // Observação e modo de preparo numa seção que abre e fecha pelo título (27/11, no lugar do link de 18/11 que só abria):
  // nasce aberta com texto gravado e fechada sem nada; um texto acima do limite (erro apontado por "ir ao primeiro") a
  // abre sozinha, na hora em que o erro aparece, e a pessoa ainda pode fechá-la.
  const extrasComErro = !modoDePreparoValido(modoDePreparo) || !observacaoDaRefeicaoValida(observacao);
  const [extrasAbertos, setExtrasAbertos] = useState(() => temObservacaoOuPreparo(observacao, modoDePreparo) || extrasComErro);
  const [erroDosExtrasVisto, setErroDosExtrasVisto] = useState(extrasComErro);
  if (extrasComErro !== erroDosExtrasVisto) {
    setErroDosExtrasVisto(extrasComErro);
    if (extrasComErro) setExtrasAbertos(true);
  }
  const idDosContadores = useId();
  const titulo = tituloDaRefeicao(r, p.posicao);
  const problema = p.comProblema.has(r.uid);
  const varias = r.opcoes.length > 1;
  const opcaoA = r.opcoes[0];
  // Arrastar (18/11): subir e descer a refeição saíram da faixa e foram para o ⋯ ("Mover para cima/baixo").
  const [menu, setMenu] = useState(false);
  const acoesDaRefeicao = acoesDeMover({ nome: titulo, posicao: p.posicao, total: p.total, aoMover: p.aoMover, aoMoverPara: p.aoMoverPara, nomes: p.nomes });
  // Subtotal da refeição (C66): a opção A, a que entra no "Total do dia", também com a refeição aberta.
  const rotuloDoSubtotal = varias && opcaoA ? `Subtotal da refeição, ${opcaoNaFrase(opcaoA.rotulo)}` : 'Subtotal da refeição';
  // O leitor ouve uma frase só (rótulo e os quatro valores por extenso); o que se vê fica escondido dele.
  // Com item sem valor na opção A, o "(parcial)" vira o chip âmbar (14/12): a linha visível sai sem ele (o leitor segue
  // ouvindo "parcial" em cada valor) e o chip leva ao primeiro item.
  const totalA = opcaoA ? somar(opcaoA.itens) : null;
  const semValorA = itensSemValorNoTotal([r]);
  const subtotal = opcaoA && totalA ? (
    <View style={estilos.subtotalComChip}>
      {/* Encolhe na linha do chip: estreito (390), os valores quebram dentro dela em vez de vazar do cabeçalho. */}
      <View role="group" aria-label={rotuloDoSubtotal} style={estilos.encolhe}>
        <TotalParaLeitor rotulo={rotuloDoSubtotal} totais={totalA} />
        <View aria-hidden style={estilos.subtotal}>
          {varias ? <Texto variante="pequeno">{nomeDaOpcao(opcaoA.rotulo)}:</Texto> : null}
          <ValoresDaDieta totais={semValorA.length ? { ...totalA, parcial: {} } : totalA} inicio />
        </View>
      </View>
      {semValorA.length ? (
        <ChipSemValor texto={textoDoChipSemValor(semValorA.length, algumValorParcial(totalA))}
          aoTocar={p.aoIrAoItemSemValor ? () => p.aoIrAoItemSemValor!(semValorA[0].itemUid) : undefined} />
      ) : null}
    </View>
  ) : undefined;

  // A opção nova abre selecionada, com o foco na aba dela.
  const adicionarOpcao = () => {
    const nova = novaOpcao(r.opcoes);
    mudar({ opcoes: reletrarOpcoes([...r.opcoes, nova]) });
    setAbertaUid(nova.uid);
    focoPendente.current = nova.uid;
  };
  // Excluir a aberta abre a vizinha (a da direita; sendo a última, a da esquerda), como a refeição removida no inspetor.
  const excluirOpcao = (o: OpcaoRefeicao) => {
    const depois = r.opcoes.filter((x) => x.uid !== o.uid);
    const proxima = proximaSelecao(r.opcoes.map((x) => x.uid), depois.map((x) => x.uid), o.uid);
    setAbertaUid(proxima);
    focoPendente.current = proxima;
    p.aoRemoverOpcao(r.opcoes.indexOf(o));
  };
  const indiceAberto = aberta ? r.opcoes.indexOf(aberta) : -1;

  // Reordenar as opções (26/11): arrastar a aba ou a linha da comparação e o ⋯ da aberta mexem na mesma lista (a da
  // refeição), e a letra segue a posição (`moverOpcao`). O Desfazer chega até 10 s depois: lê a refeição e o `aoMudar` de
  // agora, para não apagar o que foi digitado nesse meio, e não faz nada se o cartão saiu da tela.
  const { avisar } = useAviso();
  const atual = useRef({ r, aoMudar: p.aoMudar });
  const montado = useRef(false);
  useEffect(() => { atual.current = { r, aoMudar: p.aoMudar }; });
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  const [anuncio, setAnuncio] = useState({ texto: '', vez: 0 });
  const anunciar = (texto: string) => {
    setAnuncio((a) => ({ texto, vez: a.vez + 1 }));
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
  };
  // A aberta continua a mesma opção (pelo uid), também quando ainda não se tocou em aba nenhuma.
  const moverAOpcao = (de: number, para: number) => {
    const m = moverOpcao(r.opcoes, de, para);
    if (!m) return null;
    const antes = r.opcoes.map(({ uid, rotulo }) => ({ uid, rotulo }));
    if (aberta) setAbertaUid(aberta.uid);
    mudar({ opcoes: m.opcoes });
    const desfazer = () => {
      if (!montado.current) return;
      const { r: agora, aoMudar } = atual.current;
      aoMudar({ ...agora, opcoes: restaurarOrdemDasOpcoes(agora.opcoes, antes) });
    };
    return { m, desfazer };
  };
  const reordenar: ReordenarOpcoes = {
    aoSoltar: (de, para) => moverAOpcao(de, para)?.desfazer,
    mensagem: (de, para) => {
      const nova = moverOpcao(r.opcoes, de, para)?.novaPrimeira;
      return nova ? avisoDaNovaOpcaoA(nova) : 'Ordem alterada.';
    },
  };
  // Pelo ⋯: o foco volta à aba da opção movida. Mudou a que conta no total: o aviso com Desfazer (o `alert` dele já é
  // lido); senão, a posição nova na região viva.
  const moverPeloMenu = (o: OpcaoRefeicao, para: number) => {
    const feito = moverAOpcao(r.opcoes.indexOf(o), para);
    if (!feito) return;
    focoPendente.current = o.uid;
    if (feito.m.novaPrimeira) avisar(avisoDaNovaOpcaoA(feito.m.novaPrimeira), 'neutro', { rotulo: 'Desfazer', aoTocar: feito.desfazer });
    else anunciar(anuncioDaOpcaoMovida(feito.m));
  };
  // O ⋯ da aba aberta (25/11): mover (26/11; o que não se aplica fica apagado, com o motivo) e "Excluir opção", com o
  // mesmo Desfazer; com itens, confirma antes. A única opção não se exclui nem se move (não há ⋯).
  const primeira = indiceAberto === 0;
  const ultima = indiceAberto === r.opcoes.length - 1;
  // O rótulo personalizado ("Opção Principal") não vira letra: o detalhe diz a posição, e "Opção A" só vale para o padrão.
  const padrao = !!aberta && ehRotuloPadrao(aberta.rotulo);
  const passaPara = (posicao: number) => (padrao ? `Passa a ser a Opção ${letraDaPosicao(posicao)}.`
    : `Passa para a posição ${posicao + 1}${posicao === 0 ? ' e conta no total do dia' : ''}.`);
  const acoesDaOpcao: AcaoDoMenu[] = aberta && varias ? [
    { rotulo: 'Mover para a esquerda', detalhe: primeira ? 'Já é a primeira opção.' : passaPara(indiceAberto - 1),
      Icone: ArrowLeft, desabilitado: primeira, aoTocar: () => moverPeloMenu(aberta, indiceAberto - 1) },
    { rotulo: 'Mover para a direita', detalhe: ultima ? 'Já é a última opção.' : passaPara(indiceAberto + 1),
      Icone: ArrowRight, desabilitado: ultima, aoTocar: () => moverPeloMenu(aberta, indiceAberto + 1) },
    { rotulo: padrao ? 'Tornar Opção A' : 'Tornar a primeira opção', detalhe: primeira ? (padrao ? 'Já é a Opção A.' : 'Já é a primeira opção.') : 'Vai para o primeiro lugar e conta no total do dia.',
      Icone: ArrowLeftToLine, desabilitado: primeira, aoTocar: () => moverPeloMenu(aberta, 0) },
    // Montada aqui, e não pelo `acaoMoverPara`: o `moverPeloMenu` usa refs, que o lint não deixa passar a uma função no render.
    { rotulo: 'Mover para…', detalhe: 'Escolher a posição na lista.', Icone: ArrowUpDown, aoTocar: () => undefined,
      opcoes: r.opcoes.map((o, i) => ({ rotulo: `Posição ${i + 1}`, detalhe: o === aberta ? 'Posição atual' : `Agora: ${tituloDaOpcao(o)}`, desabilitado: o === aberta, aoTocar: () => moverPeloMenu(aberta, i) })) },
    { rotulo: 'Excluir opção', detalhe: 'Dá para desfazer logo depois.', Icone: Trash2, perigo: true,
      aoTocar: () => (aberta.itens.length ? setConfirmarExclusao(aberta) : excluirOpcao(aberta)) },
  ] : [];
  const menuDaAberta = aberta && varias ? (
    <IconeBotao compacto Icone={Ellipsis} rotulo={`Mais ações da ${opcaoNaFrase(aberta.rotulo)}`} aoTocar={() => setMenuDaOpcao(true)} />
  ) : undefined;
  // Colunas da tabela de alimentos e da comparação na largura do conteúdo (empilhado, ele para na medida do editor).
  const larguras = largurasDasColunas(largura);
  // `key`: o arraste, o ⋯ e a confirmação de cada opção não passam para a outra ao trocar de aba.
  const opcaoAberta = aberta ? (
    <>
    {/* O prato (a opção): com um item só, o aviso dele já diz tudo. */}
    {aberta.itens.length > 1 ? <AlertaDeAlergeno itens={aberta.itens} /> : null}
    <AlimentosDaOpcao podeSalvarNaBiblioteca={p.podeSalvarNaBiblioteca}
      key={aberta.uid}
      opcao={aberta}
      larguraDisponivel={largura}
      larguras={larguras}
      varias={varias}
      comProblema={p.comProblema}
      irPara={p.irPara}
      alimentos={p.alimentos}
      aoMudarItens={(fn) => mudarItens(indiceAberto, fn)}
      aoEscolherAlimento={() => p.aoEscolherAlimento(indiceAberto)}
      aoTrocarAlimento={p.aoTrocarAlimento}
      paraOutraRefeicao={p.paraOutraRefeicao}
      aoRemoverItem={p.aoRemoverItem ? (ii, nome) => p.aoRemoverItem!(indiceAberto, ii, nome) : undefined}
    />
    </>
  ) : null;
  const itensDaExclusao = confirmarExclusao?.itens.length ?? 0;
  const avisoAcima = p.avisoDoAlimento ? null : p.aviso;

  return (
    <AlvoDeRolagem chave={r.uid} style={p.preencher ? estilos.cresce : undefined}><View nativeID={idDaRefeicao(r.uid)} style={p.preencher ? estilos.cresce : undefined}><Cartao
      style={[p.preencher ? estilos.cresce : null, corDaBarra ? { borderLeftWidth: BARRA_DA_REFEICAO, borderLeftColor: corDaBarra } : null, problema ? { borderColor: cores.perigo } : null]}
      cabecalho={
        <CabecalhoDoItem
          faixa
          alca={p.alca}
          // A posição por extenso só no inspetor: empilhadas, a ordem já está à vista.
          contexto={p.aoAbrir ? undefined : `Refeição ${p.posicao + 1} de ${p.total}`}
          titulo={titulo}
          // Fechada, a contagem em selos (12/12); os valores (kcal e P/C/G da opção A) ficam embaixo, aberta ou fechada.
          contagens={p.aberta ? undefined : <LinhaDeContagens contagens={contagensDaRefeicao(r)} />}
          detalhe={subtotal}
          selo={problema ? { texto: 'Corrigir', tipo: 'perigo' } : undefined}
          aberto={p.aberta}
          aoAlternar={p.aoAbrir}
          nomeDoItem={titulo}
          remover={p.aoRemover || acoesDaRefeicao.length ? <>
            {p.aoRemover ? <Botao tipo="perigo" rotulo="Excluir refeição" rotuloAcessivel={`Excluir refeição: ${titulo}`} Icone={Trash2} aoTocar={p.aoRemover} /> : null}
            {acoesDaRefeicao.length ? <IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${titulo}`} aoTocar={() => setMenu(true)} /> : null}
          </> : undefined}
        />
      }>
      {p.aberta ? (
        // A largura das opções (tabela ou empilhado, lugar da prévia) é medida aqui. Dados, opções e rodapé têm a mesma borda
        // direita (30/11). Na coluna do editor (`preencher`, 01/12) o conteúdo usa a coluna inteira, sem a medida do editor:
        // a tabela de alimentos reparte a sobra (`largurasDasColunas`: o nome primeiro, os números até o teto). Sem a medida do
        // editor em nenhum caso (07/12, "sem faixa vazia").
        <View testID="medida-da-refeicao" onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        <View style={estilos.corpo}>
          <View style={estilos.dados}>
            <View style={estilos.linha}>
              <View style={estilos.nome}>
                <Campo rotulo="Nome" valor={r.nome} aoMudar={(nome) => mudar({ nome })} onBlur={p.aoSairDoNome} maxLength={80} placeholder="Ex.: Café da manhã" />
              </View>
              <View style={estilos.horario}>
                <Campo rotulo="Horário" valor={r.horario ?? ''} aoMudar={(t) => mudar({ horario: t || null })} maxLength={5} placeholder="07:00" />
              </View>
            </View>
            <SecaoRecolhivel titulo="Observação e modo de preparo" nivel={4} aberta={extrasAbertos} aoMudar={setExtrasAbertos}
              ajuda="O aluno vê como você escrever, com as quebras de linha. Os dois campos são opcionais."
              resumo={<ResumoDosExtras resumo={resumoDaObservacaoEPreparo(observacao, modoDePreparo)} />}>
              <View style={estilos.extras}>
                <CampoDosExtras rotulo="Observação" valor={observacao} maximo={OBSERVACAO_DA_REFEICAO_MAXIMO} idDoContador={`${idDosContadores}-obs`}
                  aoMudar={(t) => mudar({ observacao: t || null })} />
                <CampoDosExtras rotulo="Modo de preparo" valor={modoDePreparo} maximo={MODO_DE_PREPARO_MAXIMO} idDoContador={`${idDosContadores}-preparo`}
                  aoMudar={(t) => mudar({ modoDePreparo: t || null })} />
              </View>
            </SecaoRecolhivel>
          </View>
          <Divisor />
          <View testID="opcoes-da-refeicao" style={estilos.opcoes}>
            {varias && aberta ? (
              <ComparacaoDasOpcoes opcoes={r.opcoes} aberta={aberta.uid} aoAbrir={setAbertaUid} reordenar={reordenar}
                colunas={largura >= larguraDaTabela() ? colunasDaComparacao(larguras) : undefined} />
            ) : null}
            {/* A barra aparece também com uma opção só ("Opção A" e "+ Nova opção"), acima da tabela, à esquerda. */}
            {aberta ? (
              <AbasDeOpcao rotulo={`Opções de ${titulo}`} refeicao={titulo} opcoes={r.opcoes} aberta={aberta.uid} comProblema={p.comProblema}
                aoAbrir={setAbertaUid} aoAdicionar={adicionarOpcao} menuDaAberta={menuDaAberta} reordenar={reordenar}
                registrar={(uid, aba) => alvosDoFoco.current.set(uid, aba)}
                apoio={varias || avisoAcima ? <>
                  {varias ? <Texto variante="suave">Cada opção substitui a refeição inteira: o aluno escolhe uma.</Texto> : null}
                  {avisoAcima}
                </> : undefined}>
                {opcaoAberta}
              </AbasDeOpcao>
            ) : avisoAcima}
            {/* Só para o leitor de tela: a posição nova da opção movida pelo ⋯. */}
            <View role="status" aria-live="polite" accessibilityLiveRegion="polite" style={estilos.soLeitor}>
              {anuncio.texto ? <Texto key={anuncio.vez}>{anuncio.texto}</Texto> : null}
            </View>
          </View>
          {p.avisoDoAlimento ? p.aviso : null}
          {p.aoSalvarModelo ? (
            <>
              <Divisor />
              <LinhaDeAcoes>
                {/* Secundário, como o "Item manual" (30/11, correções): o fantasma lia como título em negrito. */}
                <Botao rotulo={rotuloSalvarComo('REFEICAO')} rotuloAcessivel={`${rotuloSalvarComo('REFEICAO')}: ${titulo}`} tipo="secundario" Icone={NotebookTabs} aoTocar={p.aoSalvarModelo} />
              </LinhaDeAcoes>
            </>
          ) : null}
        </View>
        </View>
      ) : null}
    </Cartao>
    {menu ? <FolhaDeAcoes titulo={titulo} aoFechar={() => setMenu(false)} acoes={acoesDaRefeicao} /> : null}
    {menuDaOpcao && aberta ? <FolhaDeAcoes titulo={`Opção ${aberta.rotulo} · ${titulo}`} aoFechar={() => setMenuDaOpcao(false)} acoes={acoesDaOpcao} /> : null}
    <PainelConfirmacao
      visivel={!!confirmarExclusao}
      titulo={`Excluir a opção ${confirmarExclusao?.rotulo ?? ''}?`}
      mensagem={`${itensDaExclusao === 1 ? 'O alimento dela sai' : `Os ${itensDaExclusao} alimentos dela saem`} junto. Dá para desfazer logo depois.`}
      rotuloConfirmar="Excluir opção"
      perigo
      aoConfirmar={() => {
        const o = confirmarExclusao;
        setConfirmarExclusao(null);
        if (o) excluirOpcao(o);
      }}
      aoCancelar={() => setConfirmarExclusao(null)}
    />
    </View></AlvoDeRolagem>
  );
}

/**
 * Fechada, ao lado do título: o começo da observação numa linha (reticências) e "Modo de preparo: N linhas", que nunca
 * corta; nada escrito, "Nenhuma".
 */
function ResumoDosExtras({ resumo }: { resumo: ResumoDaObservacaoEPreparo }) {
  if (resumo.vazio) return <Texto variante="suave" numberOfLines={1}>Nenhuma</Texto>;
  return (
    <View style={estilos.resumoDosExtras}>
      {resumo.observacao ? <Texto variante="suave" numberOfLines={1} style={estilos.encolhe}>{resumo.observacao}</Texto> : null}
      {resumo.observacao && resumo.preparo ? <Texto variante="suave" aria-hidden>·</Texto> : null}
      {resumo.preparo ? <Texto variante="suave" numerico numberOfLines={1} style={estilos.naoEncolhe}>{resumo.preparo}</Texto> : null}
    </View>
  );
}

/**
 * Observação ou modo de preparo: nasce com 3 linhas e cresce com o texto (sem a alça), com o contador no canto de baixo,
 * que o campo aponta como descrição (o leitor ouve "120 de 1.000 caracteres" ao entrar nele). Acima do limite (texto que
 * veio de fora), o erro no campo.
 */
function CampoDosExtras({ rotulo, valor, maximo, idDoContador, aoMudar }: {
  rotulo: string; valor: string; maximo: number; idDoContador: string; aoMudar: (t: string) => void;
}) {
  const contagem = `${inteiroComMilhar(valor.length)} de ${inteiroComMilhar(maximo)} caracteres`;
  return (
    <View style={estilos.extra}>
      <CampoQueCresce rotulo={rotulo} valor={valor} aoMudar={aoMudar} linhas={3} maximoDeLinhas={16} maxLength={maximo}
        ajudaForaDoCampo={{ id: idDoContador, texto: contagem }}
        erro={valor.length > maximo ? `Passou do limite: use até ${inteiroComMilhar(maximo)} caracteres.` : null} />
      <ContadorDeCaracteres nativeID={idDoContador} usados={valor.length} maximo={maximo} />
    </View>
  );
}

/**
 * "parcial · 1 item sem valor" (14/12): chip âmbar pequeno ao lado do subtotal; tocar leva ao primeiro item sem valor da
 * opção A e o abre (desenho de 24 px, alvo de 44). Sem destino (leitura), só o selo.
 */
function ChipSemValor({ texto, aoTocar }: { texto: string; aoTocar?: () => void }) {
  const { cores } = useTema();
  const desenho = (
    <View style={[estilos.chip, { backgroundColor: cores.atencaoSuave, borderColor: cores.atencao }]}>
      <TriangleAlert size={12} color={cores.atencao} strokeWidth={2.25} aria-hidden />
      <Texto variante="pequeno" cor={cores.atencao}>{texto}</Texto>
    </View>
  );
  if (!aoTocar) return desenho;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${texto}: mostrar o item`} testID="chip-sem-valor" onPress={aoTocar} style={estilos.alvoDoChip}>
      {desenho}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: 999 },
  alvoDoChip: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  subtotalComChip: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1) },
  soLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  // Observação e Modo de preparo lado a lado, na mesma largura, a partir de ~900 px de seção (2 × 442 + o vão); abaixo, empilhados.
  extras: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(2) },
  extra: { flexGrow: 1, flexShrink: 1, flexBasis: 442, minWidth: 0, gap: espaco(0.5) },
  resumoDosExtras: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minWidth: 0 },
  encolhe: { flexShrink: 1, minWidth: 0 },
  naoEncolhe: { flexShrink: 0 },
  cresce: { flexGrow: 1 },
  corpo: { width: '100%', gap: espaco(1.5) },
  dados: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5), alignItems: 'flex-end' },
  nome: { flex: 1, minWidth: 200 },
  horario: { width: 100 },
  // Comparação, abas e a opção aberta: 16 entre os blocos, o dobro do que há dentro deles.
  opcoes: { gap: espaco(2) },
  subtotal: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2, marginTop: 2 },
});
