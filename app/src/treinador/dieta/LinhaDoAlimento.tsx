import { ArrowLeftRight, ChevronDown, ChevronUp, Ellipsis, GripVertical, Trash2, TriangleAlert, X } from 'lucide-react-native';
import { type ReactNode, useId, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta, UnidadeAlimento } from '../../api/tipos';
import { erroDaFibra, erroDaObservacaoDoItem, normalizarObservacaoDoItem, OBSERVACAO_DO_ITEM_MAXIMO, semConversao, somar } from '../../dominio/dieta';
import { inteiroComMilhar, numeroParaTela } from '../../dominio/formatos';
import type { LugarDaPrevia } from '../../dominio/lugarDaPrevia';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { type ArrasteDoItem, ItemArrastavel, LARGURA_DA_ALCA } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { CampoNumerico } from '../../ui/Campos';
import { Divisor } from '../../ui/Divisor';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { NumeroInvertido } from '../../ui/NumeroInvertido';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { CampoDoMacro, valoresPorExtenso, ValoresDaDieta } from '../../ui/ValoresDaDieta';
import { UNIDADES } from '../biblioteca/AbaAlimentos';
import { acoesDeMover } from '../acoesDeMover';
import { type AcaoDoMenu, FolhaDeAcoes } from '../FolhaDeAcoes';
// Só leitura: o mesmo botão da prévia das séries do treino (disclosure com `aria-expanded`/`aria-controls` e o foco).
import { BotaoDaPreviaDaSerie } from '../treino/BotaoDaPreviaDaSerie';
import { CampoDaQuantidade } from './CampoDaQuantidade';
import { ContadorDeCaracteres } from './ContadorDeCaracteres';
import { CHEVRON, COLUNAS, COLUNAS_DE_VALOR, type ColunaDoItem, CONTORNO_DA_FAIXA, type LargurasDasColunas, macroDa, type ModoDoItem, RECUO_DA_FAIXA, VAO_DA_TABELA, valorNaTela } from './colunasDoAlimento';
import { PreviaDoAlimento } from './PreviaDoAlimento';

export interface PreviaDaLinha {
  /** Onde fica a prévia do alimento aberto (`dominio/lugarDaPrevia`, a mesma preferência e o mesmo limiar das séries). */
  lugar: LugarDaPrevia;
  /** "Minimizar prévia" (`false`) e "Prévia" (`true`): grava a preferência `previaNoEditor`, que vale também para o treino. */
  aoAlternar: (abrir: boolean) => void;
  nomeDaRefeicao: string;
  cor?: { cor: string; fundo: string };
  comFibra: boolean;
}

interface Props {
  modo: ModoDoItem;
  /** Larguras das colunas na largura da opção (`largurasDasColunas`), as mesmas do cabeçalho e do total. */
  larguras: LargurasDasColunas;
  item: ItemDieta;
  posicao: number;
  total: number;
  aberta: boolean;
  /** Tocar na linha: abre a recolhida, fecha a aberta. */
  aoAlternar: () => void;
  /** "Fechar edição" (o foco volta à linha, quem usa cuida). */
  aoFechar: () => void;
  comProblema: boolean;
  alimento: Alimento | undefined;
  aoMudar: (i: ItemDieta) => void;
  aoRemover: () => void;
  aoMover: (d: -1 | 1) => void;
  /** Só item da biblioteca: o manual troca pelo campo de nome. */
  aoTrocar?: () => void;
  /** A alça de arrastar (ou a desativada, com um item só), fora do botão da linha. */
  alca: ReactNode;
  arraste: ArrasteDoItem<number>;
  /** O nó do botão da linha, para as setas, o Home e o End moverem o foco entre os alimentos e o "Fechar edição" devolvê-lo. */
  registrar: (no: View | null) => void;
  /** `onKeyDown` da linha na web (setas, Home e End). */
  teclado: object;
  previa: PreviaDaLinha;
}

/**
 * Um alimento da opção como linha expansível (30/11, no padrão das séries do treino, `TabelaDeBlocos` e `EditorGrupo`):
 * recolhida, uma faixa (`superficie2`, cantos de 12) com a alça, o botão da linha (o número, o nome com os selos, a
 * quantidade, os números nas colunas do cabeçalho e o chevron) e o ⋯ (mover e "Excluir alimento"); estreita, o mesmo
 * botão com o texto corrido. Aberta (uma por opção), embaixo da linha: o formulário em linhas (rótulo à esquerda, controle
 * à direita: Alimento com o "Trocar alimento" ou o nome do item manual, Quantidade e, no manual, os valores) e a prévia
 * do alimento para o aluno ao lado, embaixo ou minimizada; no rodapé, "Excluir alimento" e "Fechar edição". O botão da
 * linha é um disclosure (APG): `aria-expanded` e, na web, `aria-controls` para o editor. Sinais que não se confundem: a
 * aberta tem a borda de ação e o chevron ⌃; a pendência tem o contorno na cor dela (âmbar falta, vermelho erro) e o selo.
 */
export function LinhaDoAlimento(p: Props) {
  const { cores } = useTema();
  const { item, modo, aberta, registrar } = p;
  const emTabela = modo === 'tabela';
  const nome = item.nome || 'item';
  const mudar = (parcial: Partial<ItemDieta>) => p.aoMudar({ ...item, ...parcial });
  // Quantidade vazia ou zero, a condição que a publicação recusa (`ValidadorDieta`). Vazia é pendência: "Falta a
  // quantidade" em âmbar com o ícone; zero ou negativa é valor errado: a mensagem no campo, em vermelho (D12).
  const semQuantidade = !(item.quantidade && item.quantidade > 0);
  const faltaQuantidade = item.quantidade == null;
  const tom = faltaQuantidade ? 'atencao' : 'perigo';
  const erroDaQuantidade = semQuantidade && !faltaQuantidade ? 'Quantidade precisa ser maior que zero.' : null;
  const totais = somar([item]);
  const semGramas = semConversao(item, p.alimento);
  const quantidadeNaTela = item.quantidade === null ? '—' : `${numeroParaTela(item.quantidade, 3)} ${item.unidade}`;
  const [menu, setMenu] = useState(false);
  const idDoEditor = `editor-do-alimento-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const excluir: AcaoDoMenu = { rotulo: 'Excluir alimento', detalhe: 'Dá para desfazer logo depois.', Icone: Trash2, perigo: true, aoTocar: p.aoRemover };
  const acoesDoMenu = [...acoesDeMover({ nome, posicao: p.posicao, total: p.total, aoMover: p.aoMover }), excluir];
  // O leitor ouve a linha numa frase só (o que se vê dentro do botão não é lido de novo).
  const rotuloDaLinha = [
    item.nome || 'Item sem nome',
    faltaQuantidade ? 'falta a quantidade' : `quantidade ${quantidadeNaTela}`,
    valoresPorExtenso(totais),
    semGramas ? 'informe gramas por unidade no alimento' : null,
    erroDaQuantidade ? 'quantidade precisa ser maior que zero' : null,
    normalizarObservacaoDoItem(item.observacao) ? 'com observação' : null,
  ].filter(Boolean).join(', ');

  const selos = faltaQuantidade || semGramas || item.manual ? (
    <View style={estilos.selos}>
      {faltaQuantidade ? <Selo texto="Falta a quantidade" tipo="atencao" Icone={TriangleAlert} /> : null}
      {/* A unidade escolhida não converte para a base do alimento: o valor fica "—" e não se inventa gramatura. */}
      {semGramas ? <Selo texto="Informe gramas por unidade no alimento" tipo="atencao" Icone={TriangleAlert} /> : null}
      {item.manual ? <Selo texto="Item manual" tipo="neutro" /> : null}
    </View>
  ) : null;
  const corDaQuantidade = erroDaQuantidade ? cores.perigo : faltaQuantidade ? cores.textoSuave : cores.texto;
  const Seta = aberta ? ChevronUp : ChevronDown;
  const chevron = <View style={estilos.chevron} aria-hidden><Seta size={18} color={aberta ? cores.acao : cores.textoSuave} strokeWidth={2} /></View>;
  const numero = <NumeroInvertido numero={p.posicao + 1} invertido={false} emEdicao={aberta} />;
  const nomeVisivel = item.nome ? <NomeNaTabela nome={item.nome} linhas={emTabela ? 1 : 2} /> : <Texto cor="suave" style={estilos.nomeDoItem}>Item sem nome</Texto>;

  const celula = (c: ColunaDoItem): ReactNode => {
    if (c.chave === 'numero') return numero;
    if (c.chave === 'nome') return <>{nomeVisivel}{selos}</>;
    if (c.chave === 'quantidade') return <Texto numerico cor={corDaQuantidade} numberOfLines={1}>{quantidadeNaTela}</Texto>;
    if (!c.valor) return null;
    return <Texto numerico cor={cores.texto} style={estilos.textoADireita}>{valorNaTela(c.valor, totais[c.valor])}</Texto>;
  };
  const conteudo = emTabela ? (
    <View style={estilos.linhaDaTabela}>
      {COLUNAS.filter((c) => c.chave !== 'alca').map((c) => (
        <View key={c.chave} style={[estiloDaColuna(c, p.larguras), c.chave === 'nome' ? estilos.celulaDoNome : null, c.valor ? estilos.aDireita : null]}>
          {celula(c)}
        </View>
      ))}
      {chevron}
    </View>
  ) : (
    <View style={estilos.linhaEmpilhada}>
      <View style={estilos.numeroEmpilhado}>{numero}</View>
      <View style={estilos.textosEmpilhados}>
        {nomeVisivel}
        {selos}
        {/* Sem quantidade, o selo "Falta a quantidade" já diz; não se repete em texto. */}
        {faltaQuantidade ? null : <Texto variante="pequeno" numerico cor={corDaQuantidade}>{quantidadeNaTela}</Texto>}
        <ValoresDaDieta totais={totais} inicio />
      </View>
      {chevron}
    </View>
  );
  const web = Platform.OS === 'web';
  // A observação acima do limite (texto que veio de fora) é erro local, como o da quantidade zero.
  const erroDaObservacao = erroDaObservacaoDoItem(item.observacao);
  const borda = p.comProblema ? cores[tom] : erroDaObservacao ? cores.perigo : aberta ? cores.acao : 'transparent';

  return (
    <View testID={aberta ? 'alimento-aberto' : undefined} style={[estilos.faixa, { backgroundColor: cores.superficie2, borderColor: borda }]}>
      <ItemArrastavel arraste={p.arraste} indice={p.posicao} style={estilos.linha}>
        <View style={estilos.alca}>{p.alca}</View>
        <Pressable ref={registrar} {...p.teclado} accessibilityRole="button" accessibilityLabel={rotuloDaLinha} aria-expanded={aberta}
          accessibilityState={{ expanded: aberta }} {...(web && aberta ? ({ 'aria-controls': idDoEditor } as object) : {})}
          onPress={p.aoAlternar} style={(st) => [estilos.botao, { backgroundColor: sobre(st) ? cores.sobre : 'transparent' }]}>
          {conteudo}
        </Pressable>
        <IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${nome}`} aoTocar={() => setMenu(true)} />
      </ItemArrastavel>
      {aberta ? (
        <View nativeID={idDoEditor} role="region" aria-label={`Editando ${item.nome || 'item sem nome'}`}>
          <EditorDoAlimento item={item} nome={nome} emTabela={emTabela} erroDaQuantidade={erroDaQuantidade} previa={p.previa}
            aoMudar={mudar} aoTrocar={p.aoTrocar} aoRemover={p.aoRemover} aoFechar={p.aoFechar} />
        </View>
      ) : null}
      {menu ? <FolhaDeAcoes titulo={item.nome || 'Item sem nome'} aoFechar={() => setMenu(false)} acoes={acoesDoMenu} /> : null}
    </View>
  );
}

/**
 * O corpo do alimento aberto: o formulário em linhas à esquerda e a prévia do aluno à direita (a partir do limiar da
 * preferência), embaixo (Sempre aberta, opção estreita) ou minimizada, com o "Prévia" no canto de cima; o rodapé embaixo.
 * O nome não se repete aqui: a linha acima já é o título (o item manual digita o nome na linha "Alimento").
 */
function EditorDoAlimento({ item, nome, emTabela, erroDaQuantidade, previa, aoMudar, aoTrocar, aoRemover, aoFechar }: {
  item: ItemDieta; nome: string; emTabela: boolean; erroDaQuantidade: string | null; previa: PreviaDaLinha;
  aoMudar: (parcial: Partial<ItemDieta>) => void; aoTrocar?: () => void; aoRemover: () => void; aoFechar: () => void;
}) {
  const idDaPrevia = `previa-do-alimento-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  // O botão clicado some (a prévia abre ou fecha): o foco vai para o outro assim que ele aparece (WCAG 2.4.3).
  const [focarEm, setFocarEm] = useState<'minimizar' | 'mostrar' | null>(null);
  const botaoDaPrevia = (aberta: boolean) => (
    <BotaoDaPreviaDaSerie aberta={aberta} controla={idDaPrevia} focar={focarEm === (aberta ? 'minimizar' : 'mostrar')} aoFocar={() => setFocarEm(null)}
      aoTocar={() => { setFocarEm(aberta ? 'mostrar' : 'minimizar'); previa.aoAlternar(!aberta); }} />
  );
  const mudarValor = (chave: NonNullable<ColunaDoItem['valor']>, v: number | null) => aoMudar({ ...item, [chave]: v });
  const campoDoValor = (c: ColunaDoItem) => {
    const macro = macroDa(c.valor);
    const chave = c.valor;
    if (!chave) return null;
    return macro ? (
      <CampoDoMacro macro={macro} rotulo={c.rotulo} valor={item[chave] ?? null} aoMudar={(v) => mudarValor(chave, v)}
        erro={chave === 'fibra' ? erroDaFibra(item.fibra) : undefined} />
    ) : (
      <CampoNumerico rotulo={c.rotulo} valor={item[chave] ?? null} aoMudar={(v) => mudarValor(chave, v)} />
    );
  };
  const lado = previa.lugar === 'lado';
  const minimizada = previa.lugar === 'minimizada';
  const formulario = (
    <View>
      <LinhaDoEditor nome="Alimento">
        {item.manual ? (
          <View style={estilos.campoDoNome}>
            <Campo rotulo="Item" rotuloOculto valor={item.nome} aoMudar={(n) => aoMudar({ nome: n })} maxLength={160} />
          </View>
        ) : aoTrocar ? <BotaoTrocar nome={nome} aoTocar={aoTrocar} /> : <Texto cor="suave">Da biblioteca</Texto>}
      </LinhaDoEditor>
      <LinhaDoEditor nome="Quantidade"
        dica={erroDaQuantidade ? <MensagemDeErro erro={erroDaQuantidade} /> : undefined}>
        {/* Na tabela, quantidade e unidade num campo só ("50 g ▾"); empilhado, o número e a lista suspensa da unidade lado
            a lado, alinhados embaixo, como sempre foi no celular. */}
        {emTabela ? (
          <View style={estilos.campoDaQuantidade}>
            <CampoDaQuantidade quantidade={item.quantidade} unidade={item.unidade} erro={erroDaQuantidade}
              aoMudarQuantidade={(q) => aoMudar({ quantidade: q })} aoMudarUnidade={(u) => aoMudar({ unidade: u })} />
          </View>
        ) : (
          <View style={estilos.quantidadeEUnidade}>
            <View style={estilos.numeroDaQuantidade}>
              <CampoNumerico rotulo="Quantidade" rotuloOculto valor={item.quantidade} aoMudar={(q) => aoMudar({ quantidade: q })} erro={erroDaQuantidade} erroSemTexto />
            </View>
            <EscolhaSuspensa<UnidadeAlimento> rotulo="Unidade" titulo={`Unidade de ${nome}`} opcoes={UNIDADES} valor={item.unidade}
              aoMudar={(u) => aoMudar({ unidade: u })} style={estilos.unidade} />
          </View>
        )}
      </LinhaDoEditor>
      {/* Os valores do item manual são campos (o da biblioteca vem calculado, nas colunas da linha). */}
      {item.manual ? (
        <LinhaDoEditor nome="Valores">
          <GradeDosValores>{COLUNAS_DE_VALOR.map((c) => ({ chave: c.chave, campo: campoDoValor(c) }))}</GradeDosValores>
        </LinhaDoEditor>
      ) : null}
      <LinhaDoEditor nome="Observação" ultima>
        <ObservacaoDoAlimento uid={item.uid} nome={nome} valor={item.observacao ?? ''}
          aoMudar={(t) => aoMudar({ observacao: t || null })} aoSair={() => {
            const aparada = normalizarObservacaoDoItem(item.observacao);
            // Só grava quando aparar muda algo: sair do campo sem mexer não marca o rascunho como alterado.
            if (aparada !== (item.observacao ?? null)) aoMudar({ observacao: aparada });
          }} />
      </LinhaDoEditor>
    </View>
  );
  return (
    <View style={[estilos.corpo, emTabela ? estilos.corpoNaTabela : null]}>
      {minimizada ? <View style={estilos.linhaDoMostrar}>{botaoDaPrevia(false)}</View> : null}
      <View style={lado ? estilos.lado : estilos.empilhado}>
        <View style={lado ? estilos.formulario : null}>{formulario}</View>
        {/* A caixa fica montada também minimizada (vazia e oculta): o `aria-controls` dos dois botões sempre acha a prévia. */}
        <View nativeID={idDaPrevia} style={minimizada ? estilos.oculta : lado ? estilos.previaAoLado : estilos.previaEmbaixo}>
          {minimizada ? null : <PreviaDoAlimento item={item} nomeDaRefeicao={previa.nomeDaRefeicao} cor={previa.cor} comFibra={previa.comFibra}
            acao={<View style={estilos.minimizar}>{botaoDaPrevia(true)}</View>} />}
        </View>
      </View>
      <View style={estilos.rodape}>
        <Divisor />
        <LinhaDeAcoes alinhar="fim">
          <Botao tipo="perigoTexto" rotulo="Excluir alimento" rotuloAcessivel={`Remover ${nome}`} Icone={Trash2} aoTocar={aoRemover} />
          <Botao tipo="secundario" rotulo="Fechar edição" rotuloAcessivel={`Fechar edição de ${nome}`} Icone={X} aoTocar={aoFechar} />
        </LinhaDeAcoes>
      </View>
    </View>
  );
}

/**
 * Observação do alimento (opcional, até 300; lote 30/11, como a do item da mobilidade): campo de 2 a 4 linhas que cresce com
 * o texto, com o contador embaixo à direita, que o campo aponta como descrição. Não é a observação da refeição. Ao sair do
 * campo, apara (vazio vira nulo), como a API grava; enquanto digita, nada é aparado. O aluno a lê abaixo do alimento.
 */
function ObservacaoDoAlimento({ uid, nome, valor, aoMudar, aoSair }: { uid: string; nome: string; valor: string; aoMudar: (t: string) => void; aoSair: () => void }) {
  const idDoContador = `contador-da-observacao-${uid}`;
  // Conta o texto cru, como o `maxLength`; a regra da API (depois de aparar) nunca fica acima disso.
  const usados = valor.length;
  return (
    <View style={estilos.observacao}>
      <CampoQueCresce rotulo="Observação (opcional)" rotuloOculto rotuloAcessivel={`Observação de ${nome} (opcional)`} valor={valor}
        linhas={2} maximoDeLinhas={4} maxLength={OBSERVACAO_DO_ITEM_MAXIMO} placeholder="Ex.: sem casca, pode trocar por tapioca"
        ajudaForaDoCampo={{ id: idDoContador, texto: `${inteiroComMilhar(usados)} de ${inteiroComMilhar(OBSERVACAO_DO_ITEM_MAXIMO)} caracteres` }}
        erro={erroDaObservacaoDoItem(valor)} aoMudar={aoMudar} onBlur={aoSair} />
      <ContadorDeCaracteres nativeID={idDoContador} usados={usados} maximo={OBSERVACAO_DO_ITEM_MAXIMO} />
    </View>
  );
}

/** Abaixo disto (largura medida da própria linha), o rótulo sobe para cima do controle, como no formulário das séries. */
const LARGURA_PARA_EMPILHAR = 520;
const LARGURA_DO_ROTULO = 124;

/**
 * Uma linha do formulário do alimento aberto (cópia da `LinhaDoFormulario` das séries, sem o grupo nomeado): o rótulo à
 * esquerda (texto suave) e o controle à direita, com a dica embaixo; estreita, o rótulo em cima. O rótulo visível fica
 * fora do leitor de tela: cada controle já tem o nome inteiro ("Quantidade", "Trocar alimento: X", "Kcal"…), e um grupo com
 * o mesmo nome o faria ser lido duas vezes. `ultima` tira a divisória de baixo.
 */
function LinhaDoEditor({ nome, dica, ultima, children }: { nome: string; dica?: ReactNode; ultima?: boolean; children: ReactNode }) {
  const { cores, fatorTexto } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const empilhada = largura > 0 && largura < LARGURA_PARA_EMPILHAR;
  return (
    <View onLayout={aoMedir} style={[estilos.linhaDoEditor, empilhada ? estilos.linhaEmpilhadaDoEditor : estilos.linhaAoLado,
      ultima ? null : { borderBottomWidth: 1, borderBottomColor: cores.divisor }]}>
      <View aria-hidden style={empilhada ? null : [estilos.rotulo, { width: escalar(LARGURA_DO_ROTULO, fatorTexto) }]}>
        <Texto cor="suave">{nome}</Texto>
      </View>
      <View style={[estilos.coluna, empilhada ? null : estilos.colunaAoLado]}>
        <View style={estilos.controles}>{children}</View>
        {dica ?? null}
      </View>
    </View>
  );
}

/** O nome estica a partir do mínimo dele; as outras colunas têm a largura da conta (as mesmas no cabeçalho, nas linhas e no total). */
export const estiloDaColuna = (c: ColunaDoItem, larguras: LargurasDasColunas) => (c.chave === 'nome' ? [estilos.colunaDoNome, { minWidth: c.largura }] : { width: larguras[c.chave] ?? c.largura });

/** A alça com um item só: o mesmo ícone, apagado e sem gesto (não há para onde arrastar), no mesmo lugar da de verdade. */
export function AlcaDesativada() {
  const { cores } = useTema();
  return (
    <View aria-hidden style={estilos.alcaDesativada}>
      <GripVertical size={18} color={cores.borda} strokeWidth={2} />
    </View>
  );
}

/**
 * "Trocar alimento" do item da biblioteca: compacto e secundário neutro (`superficie2`, contorno `borda` / `bordaCampo`
 * ao passar o mouse, rótulo e ícone `texto`), para não multiplicar a cor de ação. O desenho tem 32 px e o alvo, 44.
 */
function BotaoTrocar({ nome, aoTocar }: { nome: string; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Trocar alimento: ${nome}`} onPress={aoTocar} style={estilos.alvoDoTrocar}>
      {(estado) => (
        <View style={[estilos.desenhoDoTrocar, { backgroundColor: cores.superficie, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
          <ArrowLeftRight size={14} color={cores.texto} strokeWidth={2} />
          <Texto style={[estilos.textoDoTrocar, { color: cores.texto }]}>Trocar alimento</Texto>
        </View>
      )}
    </Pressable>
  );
}

/**
 * O nome do alimento na linha: uma linha com reticências (duas, empilhado); o leitor ouve o nome no rótulo da linha e, na
 * web, o nome completo fica na dica do mouse (o react-native-web não repassa `title`; vai direto no elemento).
 */
function NomeNaTabela({ nome, linhas }: { nome: string; linhas: number }) {
  const comDica = (el: View | null) => {
    if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', nome);
  };
  return <View ref={comDica}><Texto numberOfLines={linhas} style={estilos.nomeDoItem}>{nome}</Texto></View>;
}

/** Célula mínima de um valor do item manual: cabe o rótulo mais largo, "Fibras (g)" com a marca (69 px, medido em 25/11). */
const VALOR_MINIMO = 72;
/** Célula máxima: em 1920 cinco campos de 250 px ficavam desproporcionais para números de até 5 dígitos. */
const VALOR_MAXIMO = 120;
const VAO_DOS_VALORES = espaco(1);

/** Colunas da grade dos valores do item manual (kcal, P, C, G e fibra): 5 numa linha; sem espaço, 3 + 2; no limite, 2. */
export function colunasDosValores(largura: number): 5 | 3 | 2 {
  const cabem = (n: number) => largura >= n * VALOR_MINIMO + (n - 1) * VAO_DOS_VALORES;
  return cabem(5) ? 5 : cabem(3) ? 3 : 2;
}

/** Largura de cada célula (todas iguais, também as da linha de baixo), arredondada para baixo e no máximo `VALOR_MAXIMO`. */
export function larguraDoValor(largura: number, colunas: number): number {
  return Math.max(0, Math.min(VALOR_MAXIMO, Math.floor((largura - (colunas - 1) * VAO_DOS_VALORES) / colunas)));
}

/** Grade medida (`onLayout`): o RN não tem grade de colunas iguais, e com `flexGrow` a última célula da linha esticava. */
function GradeDosValores({ children }: { children: { chave: string; campo: ReactNode }[] }) {
  const [largura, setLargura] = useState(0);
  const celula = larguraDoValor(largura, colunasDosValores(largura));
  return (
    <View testID="valores-do-item-manual" style={estilos.valores} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {children.map((c) => <View key={c.chave} style={largura ? { width: celula } : estilos.valorAntesDaMedida}>{c.campo}</View>)}
    </View>
  );
}

/** Prévia ao lado: base de 340 px, até 420, como a da série. */
const LARGURA_DA_PREVIA = 340;
/** O desenho do botão (32) encosta na borda direita da prévia: o alvo de 44 passa 6 px dela. */
const SOBRA_DO_ALVO = (ALVO_TOQUE - 32) / 2;

const estilos = StyleSheet.create({
  faixa: { borderRadius: 12, borderWidth: CONTORNO_DA_FAIXA, paddingHorizontal: RECUO_DA_FAIXA, paddingVertical: espaco(0.5) },
  // Alça, botão da linha e ⋯ lado a lado, com o vão das colunas (o cabeçalho e o total repetem a conta).
  linha: { flexDirection: 'row', alignItems: 'center', gap: VAO_DA_TABELA },
  alca: { width: LARGURA_DA_ALCA, alignSelf: 'stretch', justifyContent: 'center' },
  botao: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE, justifyContent: 'center', paddingVertical: espaco(0.5), borderRadius: RAIO_CONTROLE },
  linhaDaTabela: { flexDirection: 'row', alignItems: 'center', gap: VAO_DA_TABELA },
  colunaDoNome: { flex: 1, minWidth: 0 },
  celulaDoNome: { gap: espaco(0.5), justifyContent: 'center' },
  aDireita: { alignItems: 'flex-end', justifyContent: 'center' },
  textoADireita: { textAlign: 'right' },
  chevron: { width: CHEVRON, flexShrink: 0, alignItems: 'center', alignSelf: 'center' },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  nomeDoItem: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 20 },
  linhaEmpilhada: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  numeroEmpilhado: { paddingTop: 2 },
  textosEmpilhados: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  // O corpo começa embaixo do nome (depois da alça e do número); empilhado, na largura toda da faixa.
  corpo: { gap: espaco(2), paddingTop: espaco(1), paddingBottom: espaco(1) },
  corpoNaTabela: { paddingLeft: LARGURA_DA_ALCA + VAO_DA_TABELA },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  empilhado: { gap: espaco(2) },
  formulario: { flex: 1, minWidth: 0 },
  previaAoLado: { flexBasis: LARGURA_DA_PREVIA, flexShrink: 0, minWidth: 340, maxWidth: 420 },
  previaEmbaixo: { width: '100%', maxWidth: 420, alignSelf: 'flex-end' },
  oculta: { display: 'none' },
  minimizar: { marginRight: -SOBRA_DO_ALVO },
  linhaDoMostrar: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: -espaco(2) },
  rodape: { gap: espaco(1.5) },
  linhaDoEditor: { paddingVertical: espaco(1.5) },
  linhaAoLado: { flexDirection: 'row', gap: espaco(2) },
  linhaEmpilhadaDoEditor: { gap: espaco(1) },
  rotulo: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  coluna: { gap: espaco(0.75) },
  colunaAoLado: { flex: 1, minWidth: 0 },
  controles: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(1) },
  // Na largura do formulário (01/12): com a tabela na coluna central inteira, o teto de 480 abria um vão de ~500 px até a
  // prévia ao lado (a prévia fica perto do campo, regra de 30/11).
  observacao: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0, gap: espaco(0.5) },
  campoDoNome: { flexGrow: 1, flexShrink: 1, flexBasis: 240, maxWidth: 480, minWidth: 0 },
  // Cabe "1.000" e a sigla com ▾ (44) dentro do campo.
  campoDaQuantidade: { width: 120 },
  quantidadeEUnidade: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1.5) },
  numeroDaQuantidade: { width: 104 },
  // Mesma altura do campo da quantidade ao lado (a lista suspensa tem 52 de mínimo), como o RIR na série.
  unidade: { width: 104, minHeight: 44 },
  alcaDesativada: { width: LARGURA_DA_ALCA, minHeight: ALVO_TOQUE, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  alvoDoTrocar: { minHeight: ALVO_TOQUE, justifyContent: 'center', alignSelf: 'flex-start', borderRadius: RAIO_CONTROLE },
  desenhoDoTrocar: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: espaco(1.25), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textoDoTrocar: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
  valores: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO_DOS_VALORES, flexGrow: 1, flexShrink: 1, flexBasis: 320, minWidth: 0 },
  valorAntesDaMedida: { width: VALOR_MINIMO },
});
