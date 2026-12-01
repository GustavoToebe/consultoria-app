import { Library, PencilLine, Trash2 } from 'lucide-react-native';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { type AbaDosComplementos, contagemDaAba, LIMITES_DOS_COMPLEMENTOS, problemasDosComplementos } from '../../dominio/complementosDaDieta';
import { abaDoProblema, TITULO_DO_COMPLEMENTO } from '../../dominio/indiceDaDieta';
import { type LugarDaPrevia, lugarDaPrevia, preferenciaDoClique } from '../../dominio/lugarDaPrevia';
import { inteiroComMilhar } from '../../dominio/formatos';
import { remover, substituir } from '../../dominio/editorTreino';
import { linhaDeErgogenico } from '../../dominio/ergogenicos';
import { moverPara } from '../../dominio/reordenar';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { CabecalhoDoItem } from '../plano/CabecalhoDoItem';
import { BotaoDeAbrir } from '../treino/BotaoDeAbrir';
import { CampoDaTabela } from './CampoDaTabela';
import { COLUNA_DA_DOSE, COLUNA_DE_DETALHE, COLUNA_DO_HORARIO, LARGURA_DA_TABELA } from './colunasDosComplementos';
import { ContadorDeCaracteres } from './ContadorDeCaracteres';
import { OrientacoesDaDieta } from './OrientacoesDaDieta';
import { type BotoesDaPrevia, ComPrevia, PreviaDasObservacoes, PreviaDosSuplementos, useBotoesDaPrevia } from './PreviaDosComplementos';
import { SuplementacaoDaDieta } from './SuplementacaoDaDieta';

type Ergogenico = NonNullable<ConteudoDieta['ergogenicos']>[number];

interface Props {
  conteudo: ConteudoDieta;
  aoMudar: (parcial: Partial<ConteudoDieta>) => void;
  /** Remoção com a barra "Desfazer" do editor. */
  comDesfazer: (rotulo: string, mudanca: (a: ConteudoDieta) => ConteudoDieta, onde?: { secao?: 'complementos' }) => void;
  aviso?: ReactNode;
  /** Porção da embalagem do produto escolhido nesta abertura (só referência ao escrever a dose). */
  porcoes: Record<string, string>;
  veBiblioteca: boolean;
  veErgogenicos: boolean;
  editaErgogenicos: boolean;
  /** Abre a escolha da biblioteca (suplemento ou ergogênico). */
  aoEscolherDaBiblioteca: (tipo: 'suplemento' | 'ergogenico') => void;
  /** "Ir ao primeiro" da lista de problemas: os uids do problema; `vez` muda a cada pedido. Abre a aba Suplementação ou Outros se o problema está lá. */
  irPara?: { uids: string[]; vez: number } | null;
}

const SECAO = { secao: 'complementos' } as const;

/** Na coluna do editor, a partir disto (a parte do editor, sem a prévia ao lado) as Orientações ficam lista | editor. */
const ORIENTACOES_LADO_A_LADO = 720;
/** A prévia ao lado ocupa até 420 mais o vão (`ComPrevia`). */
const PREVIA_AO_LADO = 420 + espaco(3);
/**
 * Última largura medida do complemento na coluna do editor: ele monta de novo a cada troca entre refeição e complemento,
 * e sem isto o 1º quadro saía em lista (e a prévia embaixo) antes de pular para o lado (o `EditorSeries` faz o mesmo).
 */
let ultimaLargura: number | null = null;

/**
 * Complementos da dieta empilhados (celular e editor abaixo de duas colunas, 25/11): um cartão com abas depois das
 * refeições. Orientações (lista compacta e reordenável, `OrientacoesDaDieta`) e Observações (com o contador) em largura
 * de leitura (na coluna do editor, na largura dela, 01/12); Suplementação (tabela ou cartões pela largura, `SuplementacaoDaDieta`) e, só com `ERGOGENICO_LER`, Outros
 * (medicação e ergogênicos; sem `ERGOGENICO_ALTERAR`, só leitura). A aba com problema leva o ícone na cor da gravidade
 * (`problemasDosComplementos`). A aba aberta fica neste estado: o editor não remonta o cartão ao salvar, ao recarregar o
 * plano nem ao trocar de refeição (e nada se guarda no aparelho, 4.8). Em duas colunas (30/11) os complementos moram no
 * índice e abrem na coluna do editor (`ComplementoNoEditor`). O modelo de uma refeição só não tem complementos.
 */
export function ComplementosDaDieta(props: Props) {
  const { conteudo: c, aviso, veErgogenicos, irPara } = props;
  const { cores } = useTema();
  const ergogenicos = c.ergogenicos ?? [];
  const [aba, setAba] = useState<AbaDosComplementos>('orientacoes');
  const [vezVista, setVezVista] = useState(irPara?.vez);
  if (irPara && irPara.vez !== vezVista) {
    setVezVista(irPara.vez);
    const alvo = abaDoProblema(c, irPara.uids, veErgogenicos);
    if (alvo) setAba(alvo);
  }
  // Sem ERGOGENICO_LER a aba Outros não existe (nem a lista vem da API).
  const ativa: AbaDosComplementos = aba === 'outros' && !veErgogenicos ? 'orientacoes' : aba;
  const problemas = problemasDosComplementos(c);
  const abas = [
    { valor: 'orientacoes' as const, rotulo: 'Orientações', contagem: contagemDaAba(c.orientacoes.length), problema: problemas.orientacoes },
    { valor: 'observacoes' as const, rotulo: 'Observações', problema: problemas.observacoes },
    { valor: 'suplementacao' as const, rotulo: 'Suplementação', contagem: contagemDaAba(c.suplementacao.length), problema: problemas.suplementacao },
    ...(veErgogenicos ? [{ valor: 'outros' as const, rotulo: 'Outros', contagem: contagemDaAba(ergogenicos.length), problema: problemas.outros }] : []),
  ];

  return (
    <Cartao titulo="Complementos">
      {aviso}
      <Abas abas={abas} ativa={ativa} aoMudar={setAba} fundo={cores.superficie} />
      <View style={estilos.painel}>
        <ConteudoDoComplemento {...props} aba={ativa} arranjo="lista" />
      </View>
    </Cartao>
  );
}

/**
 * Um complemento na coluna do editor (duas colunas, 30/11), escolhido no índice: o cartão com o nome dele e o conteúdo da
 * aba, com "Como o aluno vê" ao lado, embaixo ou minimizada pela preferência `previaNoEditor` e pela largura medida deste
 * cartão (`dominio/lugarDaPrevia`, a régua do editor de séries: na Automática, ao lado só a partir de 1360).
 */
export function ComplementoNoEditor(props: Omit<Props, 'irPara'> & { aba: AbaDosComplementos; preencher?: boolean }) {
  const { aba, aviso, preencher } = props;
  const { preferencias, escolherPreferencia } = useTema();
  const [largura, setLargura] = useState<number | null>(ultimaLargura);
  const lugar = lugarDaPrevia(preferencias?.previaNoEditor ?? 'AUTOMATICA', largura);
  const doEditor = largura === null ? 0 : lugar === 'lado' ? largura - PREVIA_AO_LADO : largura;
  const aoAlternar = (abrir: boolean) => escolherPreferencia({ previaNoEditor: preferenciaDoClique(abrir) });
  const botoes = useBotoesDaPrevia(aoAlternar);
  const previa = { lugar, aoAlternar, botoes };
  // Minimizada, o "Prévia" vai para a faixa do título (30/11, correções), ao lado do nome do complemento.
  return (
    <Cartao titulo={TITULO_DO_COMPLEMENTO[aba]} acoes={lugar === 'minimizada' ? botoes.botao(false) : undefined} style={preencher ? estilos.cresce : undefined}>
      <View onLayout={(e) => { ultimaLargura = Math.round(e.nativeEvent.layout.width); setLargura(ultimaLargura); }} style={estilos.noEditor}>
        {aviso}
        <ConteudoDoComplemento {...props} arranjo={doEditor >= ORIENTACOES_LADO_A_LADO ? 'lado' : 'lista'} previa={previa} />
      </View>
    </Cartao>
  );
}

/** O conteúdo de uma aba, o mesmo no cartão empilhado (sem prévia) e na coluna do editor (com ela). */
function ConteudoDoComplemento({ conteudo: c, aoMudar: mudar, comDesfazer, porcoes, veBiblioteca, editaErgogenicos, aoEscolherDaBiblioteca, aba, arranjo, previa }: Omit<Props, 'irPara' | 'aviso'> & {
  aba: AbaDosComplementos;
  arranjo: 'lista' | 'lado';
  previa?: { lugar: LugarDaPrevia; aoAlternar: (abrir: boolean) => void; botoes?: BotoesDaPrevia };
}) {
  const ergogenicos = c.ergogenicos ?? [];
  const comPrevia = (corpo: ReactNode, mostrar: (acao: ReactNode) => ReactNode) =>
    (previa ? <ComPrevia lugar={previa.lugar} aoAlternar={previa.aoAlternar} botoes={previa.botoes} previa={mostrar}>{corpo}</ComPrevia> : corpo);
  if (aba === 'orientacoes') {
    return (
      <OrientacoesDaDieta orientacoes={c.orientacoes} arranjo={arranjo} previa={previa} aoMudar={(orientacoes) => mudar({ orientacoes })}
        aoRemover={(i) => comDesfazer(`Orientação “${c.orientacoes[i]?.titulo.trim() || i + 1}” removida.`, (a) => ({ ...a, orientacoes: remover(a.orientacoes, i) }), SECAO)} />
    );
  }
  if (aba === 'observacoes') {
    const valor = c.observacoes ?? '';
    return comPrevia(<ObservacoesDaDieta valor={valor} cresce={!!previa} aoMudar={(t) => mudar({ observacoes: t || null })} />,
      (acao) => <PreviaDasObservacoes texto={valor} acao={acao} />);
  }
  if (aba === 'suplementacao') {
    return comPrevia(
      <SuplementacaoDaDieta itens={c.suplementacao} porcoes={porcoes} veBiblioteca={veBiblioteca}
        aoMudar={(i, parcial) => mudar({ suplementacao: substituir(c.suplementacao, i, { ...c.suplementacao[i], ...parcial }) })}
        aoMover={(de, para) => mudar({ suplementacao: moverPara(c.suplementacao, de, para) })}
        aoRemover={(i) => comDesfazer(`Suplemento “${c.suplementacao[i]?.nome.trim() || i + 1}” removido.`, (a) => ({ ...a, suplementacao: remover(a.suplementacao, i) }), SECAO)}
        aoAdicionarManual={() => {
          const uid = novoUid();
          mudar({ suplementacao: [...c.suplementacao, { uid, nome: '', dose: '', horario: '', observacao: '', link: null, cupom: null }] });
          return uid;
        }}
        aoEscolherDaBiblioteca={() => aoEscolherDaBiblioteca('suplemento')} />,
      (acao) => <PreviaDosSuplementos suplementacao={c.suplementacao} acao={acao} />,
    );
  }
  return comPrevia(
    <OutrosDaDieta ergogenicos={ergogenicos} editavel={editaErgogenicos} aoEscolherDaBiblioteca={() => aoEscolherDaBiblioteca('ergogenico')}
      aoMudar={(lista) => mudar({ ergogenicos: lista })}
      aoRemover={(ei) => comDesfazer(`Item “${ergogenicos[ei]?.nome || ei + 1}” removido.`, (a) => ({ ...a, ergogenicos: remover(a.ergogenicos ?? [], ei) }), SECAO)} />,
    (acao) => <PreviaDosSuplementos ergogenicos={ergogenicos} acao={acao} />,
  );
}

/** Outros (medicação e ergogênicos): a lista, cada item em colunas a partir de 720 px medidos aqui, e os dois botões. */
function OutrosDaDieta({ ergogenicos, editavel, aoMudar, aoRemover, aoEscolherDaBiblioteca }: {
  ergogenicos: Ergogenico[]; editavel: boolean; aoMudar: (lista: Ergogenico[]) => void; aoRemover: (indice: number) => void; aoEscolherDaBiblioteca: () => void;
}) {
  const [largura, setLargura] = useState(0);
  return (
    <View style={estilos.outros} onLayout={(ev) => setLargura(ev.nativeEvent.layout.width)}>
      <Texto variante="suave">
        {editavel ? 'Medicação e ergogênicos do aluno. Da biblioteca vêm o nome, o princípio ativo e a concentração.' : 'Medicação e ergogênicos do aluno. Seu perfil só pode ler esta lista.'}
      </Texto>
      {ergogenicos.length === 0 ? <Texto variante="suave">Nenhum item ainda.</Texto> : null}
      {ergogenicos.map((e, ei) => (
        <ItemDeErgogenico key={e.uid} item={e} posicao={ei} editavel={editavel} emColunas={largura >= LARGURA_DA_TABELA}
          aoMudar={(parcial) => aoMudar(substituir(ergogenicos, ei, { ...e, ...parcial }))}
          aoRemover={() => aoRemover(ei)} />
      ))}
      {editavel ? (
        <LinhaDeAcoes>
          <Botao rotulo="Ergogênico da biblioteca" rotuloAcessivel="Ergogênico da biblioteca (medicação ou ergogênico)" tipo="acao" Icone={Library} aoTocar={aoEscolherDaBiblioteca} />
          <Botao
            rotulo="Ergogênico manual"
            rotuloAcessivel="Ergogênico manual (medicação ou ergogênico)"
            tipo="secundario"
            Icone={PencilLine}
            aoTocar={() => aoMudar([...ergogenicos, linhaDeErgogenico({ nome: '', principioAtivo: null, concentracao: null }, novoUid())])}
          />
        </LinhaDeAcoes>
      ) : null}
    </View>
  );
}

/**
 * Observações com o contador de caracteres no canto (até 8.000, o limite da API). No cartão empilhado, o campo de 8 linhas
 * com a ajuda, em largura de leitura (~72 caracteres); na coluna do editor (`cresce`), o campo que cresce com o texto, na
 * largura da coluna (01/12, Gustavo: a caixa de ~620 px deixava o resto vazio; a prévia ao lado já mostra que o aluno lê
 * junto com a dieta, então a frase sai).
 */
function ObservacoesDaDieta({ valor, cresce, aoMudar }: { valor: string; cresce: boolean; aoMudar: (t: string) => void }) {
  const max = LIMITES_DOS_COMPLEMENTOS.observacoes;
  const idDoContador = useId();
  const erro = valor.length > max ? `Até ${inteiroComMilhar(max)} caracteres.` : null;
  return (
    <View style={[estilos.observacoes, cresce ? null : estilos.leitura]}>
      {cresce ? (
        <CampoQueCresce rotulo="Observações (opcional)" valor={valor} aoMudar={aoMudar} linhas={8} maximoDeLinhas={30} maxLength={max}
          ajudaForaDoCampo={{ id: idDoContador, texto: `${inteiroComMilhar(valor.length)} de ${inteiroComMilhar(max)} caracteres` }} erro={erro} />
      ) : (
        <Campo rotulo="Observações (opcional)" valor={valor} aoMudar={aoMudar} linhas={8} maxLength={max}
          ajuda="O aluno lê junto com a dieta, com as quebras de linha." erro={erro} />
      )}
      <ContadorDeCaracteres nativeID={cresce ? idDoContador : undefined} usados={valor.length} maximo={max} />
    </View>
  );
}

const MAIS_DETALHES = 'Mais detalhes (princípio ativo, concentração, observação)';

/**
 * Item de "Outros" (nível "item": `superficie2` + borda), com "#N · Nome" e a lixeira no canto; o resto em "Mais
 * detalhes", fechado. A partir de 720 px de lista (26/11), as colunas da Suplementação (`colunasDosComplementos`): Dose e
 * Horário com teto e o Nome com o resto; em "Mais detalhes", princípio ativo, concentração e prescrição com teto e a
 * Observação com o resto. Abaixo disso, a grade que quebra (celular).
 */
function ItemDeErgogenico({ item: e, posicao, editavel, emColunas, aoMudar, aoRemover }: {
  item: Ergogenico; posicao: number; editavel: boolean; emColunas: boolean; aoMudar: (parcial: Partial<Ergogenico>) => void; aoRemover: () => void;
}) {
  const { cores } = useTema();
  // Nasce fechado, mesmo com texto nos quatro campos secundários (regra de 18/11; o item que veio da biblioteca também).
  const [detalhes, setDetalhes] = useState(false);
  const L = LIMITES_DOS_COMPLEMENTOS;
  const grade = emColunas ? estilos.linha : estilos.grade;
  const coluna = (larga: ViewStyle) => (emColunas ? larga : estilos.campo);
  return (
    <View style={[estilos.subCartao, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
      <CabecalhoDoItem titulo={`#${posicao + 1} · ${e.nome.trim() || 'Sem nome'}`} aberto nomeDoItem="item"
        remover={editavel ? <IconeBotao Icone={Trash2} rotulo={`Remover ${e.nome || 'item'}`} cor={cores.perigo} aoTocar={aoRemover} /> : undefined} />
      <View style={grade}>
        <View style={coluna(estilos.resto)}><CampoDaColuna rotulo="Nome" valor={e.nome} aoMudar={(nome) => aoMudar({ nome })} maxLength={L.campoCurto} editable={editavel} /></View>
        <View style={coluna(COLUNA_DA_DOSE)}><CampoDaColuna rotulo="Dose prescrita" valor={e.dose} aoMudar={(dose) => aoMudar({ dose })} maxLength={L.campoCurto} editable={editavel} /></View>
        <View style={coluna(COLUNA_DO_HORARIO)}><CampoDaColuna rotulo="Horário" valor={e.horario} aoMudar={(horario) => aoMudar({ horario })} maxLength={L.campoCurto} editable={editavel} /></View>
      </View>
      <BotaoDeAbrir texto={MAIS_DETALHES} aberto={detalhes} aoAlternar={() => setDetalhes(!detalhes)} />
      {detalhes ? (
        <View style={grade}>
          <View style={coluna(COLUNA_DE_DETALHE)}>
            <CampoDaColuna rotulo="Princípio ativo" valor={e.principioAtivo} aoMudar={(principioAtivo) => aoMudar({ principioAtivo })} maxLength={L.principioAtivo} editable={editavel} />
          </View>
          <View style={coluna(COLUNA_DA_DOSE)}>
            <CampoDaColuna rotulo="Concentração" valor={e.concentracao} aoMudar={(concentracao) => aoMudar({ concentracao })} maxLength={L.concentracao} editable={editavel} />
          </View>
          <View style={coluna(COLUNA_DE_DETALHE)}>
            <CampoDaColuna rotulo="Prescrição (opcional)" valor={e.prescricao} aoMudar={(prescricao) => aoMudar({ prescricao })} maxLength={L.prescricao} editable={editavel} />
          </View>
          <View style={emColunas ? estilos.resto : estilos.campoLargo}>
            <CampoDaColuna rotulo="Observação" valor={e.observacao} aoMudar={(observacao) => aoMudar({ observacao })} maxLength={L.observacao} editable={editavel} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * O campo da tabela com o rótulo à vista (Outros não tem cabeçalho de colunas: cada item tem o título "#N · Nome"). Cresce
 * até 6 linhas (26/11): a observação de ~120 caracteres pede 5 na coluna mais estreita (~206 px, lista de 720) e o nome
 * de 120, 6 na grade de 654 px; daí em diante rola dentro do campo.
 */
function CampoDaColuna(props: Omit<ComponentProps<typeof Campo>, 'linhas' | 'ref'>) {
  return <CampoDaTabela {...props} rotuloOculto={false} maximoDeLinhas={6} />;
}

const estilos = StyleSheet.create({
  painel: { paddingTop: espaco(1) },
  cresce: { flexGrow: 1 },
  noEditor: { gap: espaco(1.5) },
  observacoes: { gap: espaco(0.5) },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  outros: { gap: espaco(1.5) },
  subCartao: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  campo: { minWidth: 190, flex: 1 },
  campoLargo: { minWidth: 190, flexBasis: '100%' },
  // Em colunas: uma linha sem quebra, alinhada pelo topo (rótulos na mesma altura).
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  resto: { flex: 1, minWidth: 0 },
});
