import { ArrowLeftRight, ChevronDown, ChevronUp, Ellipsis, GripVertical, PencilLine, Plus, RotateCcw, Ruler, Trash2, TriangleAlert, X } from 'lucide-react-native';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta, UnidadeAlimento } from '../../api/tipos';
import { comKcalDosMacros, comQuantidadeDigitada, erroDaFibra, erroDaObservacaoDoItem, itemSemValor, normalizarObservacaoDoItem, OBSERVACAO_DO_ITEM_MAXIMO, semConversao, somar, trocarAlimento } from '../../dominio/dieta';
import { temMedida, textoDaQuantidade } from '../../dominio/medidaCaseira';
import { algumForaDoPadrao, comQuantidadeDoSubstituto, type EscalaEmCurso, escalarNaEdicao, novoSubstituto, podeSubstituir, recalcularPelasCalorias, SUBSTITUTOS_MAXIMO, textoDaDiferencaDoSubstituto } from '../../dominio/substitutos';
import { inteiroComMilhar, numeroParaTela } from '../../dominio/formatos';
import { comNomeDeExibicao, nomeDaBiblioteca, nomeFoiAlterado } from '../../dominio/nomeDoAlimento';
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
import { CampoDaQuantidade } from './CampoDaQuantidade';
import { ContadorDeCaracteres } from './ContadorDeCaracteres';
import { FolhaCriarAlimento } from './FolhaCriarAlimento';
import { FolhaAlimentos } from './FolhaAlimentos';
import { FolhaMedidaCaseira } from './FolhaMedidaCaseira';
import { FolhaNomeDoAlimento } from './FolhaNomeDoAlimento';
import { CHEVRON, COLUNAS, COLUNAS_DE_VALOR, type ColunaDoItem, CONTORNO_DA_FAIXA, type LargurasDasColunas, macroDa, type ModoDoItem, RECUO_DA_FAIXA, VAO_DA_TABELA, valorNaTela } from './colunasDoAlimento';

interface Props {
  podeSalvarNaBiblioteca?: boolean;
  focarQuantidade?: boolean;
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
  /** Só o nome de exibição mudou: grava sem recalcular kcal, macros e fibra (D2). Sem ela, vale `aoMudar`. */
  aoRenomear?: (i: ItemDieta) => void;
  aoRemover: () => void;
  aoMover: (d: -1 | 1) => void;
  /** Só item da biblioteca: o manual troca pelo campo de nome. */
  aoTrocar?: () => void;
  /** Alimentos da biblioteca para escolher substitutos (D3); sem ela, a linha dos substitutos não oferece "Adicionar". */
  biblioteca?: Alimento[];
  /** A alça de arrastar (ou a desativada, com um item só), fora do botão da linha. */
  alca: ReactNode;
  arraste: ArrasteDoItem<number>;
  /** O nó do botão da linha, para as setas, o Home e o End moverem o foco entre os alimentos e o "Fechar edição" devolvê-lo. */
  registrar: (no: View | null) => void;
  /** `onKeyDown` da linha na web (setas, Home e End). */
  teclado: object;
  /** Muda a cada pedido de levar o foco às saídas do item sem valor ("Trocar alimento" / "Informar valores"). */
  focarSaida?: number;
}

/** A dica do ⚠ do item sem kcal e macros (14/12): na linha (título do mouse) e no bloco do item aberto. */
export const DICA_SEM_VALOR = 'Sem kcal e macros: não entra no total. Troque por um alimento da biblioteca ou informe os valores.';
/** A dica da célula "—" da fibra: só a fibra faltando não marca a linha (quase todo alimento vem sem ela). */
export const DICA_SEM_FIBRA = 'Fibra não informada para este alimento';
/** Faixa âmbar à esquerda da linha do item sem valor; o recuo diminui o mesmo tanto, para as colunas baterem com o cabeçalho. */
const FAIXA_SEM_VALOR = 3;

/**
 * Um alimento da opção como linha expansível (30/11, no padrão das séries do treino, `TabelaDeBlocos` e `EditorGrupo`):
 * recolhida, uma faixa (`superficie2`, cantos de 12) com a alça, o botão da linha (o número, o nome com os selos, a
 * quantidade, os números nas colunas do cabeçalho e o chevron) e o ⋯ (no item da biblioteca "Alterar nome de exibição" e, com
 * o nome alterado, "Restaurar nome da biblioteca"; mover e "Excluir alimento"); estreita, o mesmo
 * botão com o texto corrido. Aberta (uma por opção), embaixo da linha: o cabeçalho com o nome e o "Trocar" (no manual, o
 * campo do nome) e duas colunas, "Quanto" (quantidade e medida caseira na mesma linha, no manual os valores, a Observação)
 * e "Substitutos" (`EditorDoAlimento`); no rodapé, "Excluir alimento" e "Fechar edição" (a prévia do aluno é a da dieta inteira, "Ver como o aluno", D7). O botão da
 * linha é um disclosure (APG): `aria-expanded` e, na web, `aria-controls` para o editor. Sinais que não se confundem: a
 * aberta tem a borda de ação e o chevron ⌃; a pendência tem o contorno na cor dela (âmbar falta, vermelho erro) e o selo.
 */
export function LinhaDoAlimento(p: Props) {
  const { cores } = useTema();
  const { item, modo, aberta, registrar } = p;
  const [salvarNaBiblioteca, setSalvarNaBiblioteca] = useState(false);
  const emTabela = modo === 'tabela';
  const nome = item.nome || 'item';
  // No item manual, kcal vazia (ou ainda a calculada) acompanha a conta de P, C e G; a digitada fica.
  // Quantidade mudada (digitada ou pela medida caseira) leva os substitutos na proporção, da base de quando a edição
  // começou (`escalarNaEdicao`: tecla a tecla, o arredondamento não acumula); digitar tira a medida (`comQuantidadeDigitada`).
  const escala = useRef<EscalaEmCurso | null>(null);
  const comEscala = (novo: ItemDieta): ItemDieta => {
    const [escalado, emCurso] = escalarNaEdicao(escala.current, item, novo);
    escala.current = emCurso;
    return escalado;
  };
  const mudar = (parcial: Partial<ItemDieta>) => {
    const base = 'quantidade' in parcial || 'unidade' in parcial ? comEscala(comQuantidadeDigitada(item, parcial)) : { ...item, ...parcial };
    p.aoMudar(comKcalDosMacros(item, base));
  };
  // Quantidade vazia ou zero, a condição que a publicação recusa (`ValidadorDieta`). Vazia é pendência: "Falta a
  // quantidade" em âmbar com o ícone; zero ou negativa é valor errado: a mensagem no campo, em vermelho (D12).
  const semQuantidade = !(item.quantidade && item.quantidade > 0);
  const faltaQuantidade = item.quantidade == null;
  const tom = faltaQuantidade ? 'atencao' : 'perigo';
  const erroDaQuantidade = semQuantidade && !faltaQuantidade ? 'Quantidade precisa ser maior que zero.' : null;
  const totais = somar([item]);
  // Fora de alguma soma do total (14/12): ⚠ antes do nome, faixa e fundo âmbar, "sem valor" nas células.
  const semValor = itemSemValor(item);
  const semGramas = semConversao(item, p.alimento);
  const quantidadeNaTela = temMedida(item) ? textoDaQuantidade(item) : item.quantidade === null ? '—' : `${numeroParaTela(item.quantidade, 3)} ${item.unidade}`;
  const substitutos = item.substitutos ?? [];
  const [menu, setMenu] = useState(false);
  const [folhaDoNome, setFolhaDoNome] = useState(false);
  const [folhaDaMedida, setFolhaDaMedida] = useState(false);
  const [folhaDoSubstituto, setFolhaDoSubstituto] = useState(false);
  const idDoEditor = `editor-do-alimento-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  // Nome de exibição (D2): só o item da biblioteca; o manual já digita o nome no editor. Mudar o nome não solta o vínculo.
  const original = nomeDaBiblioteca(item, p.alimento);
  const alterado = nomeFoiAlterado(item, p.alimento);
  const renomear: AcaoDoMenu | null = !item.manual && item.alimentoId
    ? { rotulo: 'Alterar nome de exibição', detalhe: 'O nome que o aluno vê; o alimento e os valores continuam.', Icone: PencilLine, aoTocar: () => setFolhaDoNome(true) }
    : null;
  const restaurar: AcaoDoMenu | null = alterado && original !== null
    ? { rotulo: 'Restaurar nome da biblioteca', detalhe: `Volta para "${original}".`, Icone: RotateCcw, aoTocar: () => (p.aoRenomear ?? p.aoMudar)(comNomeDeExibicao(item, original)) }
    : null;
  const excluir: AcaoDoMenu = { rotulo: 'Excluir alimento', detalhe: 'Dá para desfazer logo depois.', Icone: Trash2, perigo: true, aoTocar: p.aoRemover };
  const acoesDoMenu = [renomear, restaurar, ...acoesDeMover({ nome, posicao: p.posicao, total: p.total, aoMover: p.aoMover }), excluir]
    .filter((a): a is AcaoDoMenu => a !== null);
  // O leitor ouve a linha numa frase só (o que se vê dentro do botão não é lido de novo).
  const rotuloDaLinha = [
    item.nome || 'Item sem nome',
    semValor ? 'sem kcal e macros, não entra no total' : null,
    alterado ? `na biblioteca: ${original}` : null,
    faltaQuantidade ? 'falta a quantidade' : `quantidade ${quantidadeNaTela}`,
    valoresPorExtenso(totais),
    semGramas ? 'informe gramas por unidade no alimento' : null,
    erroDaQuantidade ? 'quantidade precisa ser maior que zero' : null,
    normalizarObservacaoDoItem(item.observacao) ? 'com observação' : null,
    substitutos.length ? `${substitutos.length} ${substitutos.length === 1 ? 'substituto' : 'substitutos'}` : null,
  ].filter(Boolean).join(', ');

  const selos = faltaQuantidade || semGramas || item.manual || substitutos.length ? (
    <View style={estilos.selos}>
      {faltaQuantidade ? <Selo texto="Falta a quantidade" tipo="atencao" Icone={TriangleAlert} /> : null}
      {/* A unidade escolhida não converte para a base do alimento: o valor fica "—" e não se inventa gramatura. */}
      {semGramas ? <Selo texto="Informe gramas por unidade no alimento" tipo="atencao" Icone={TriangleAlert} /> : null}
      {item.manual ? <Selo texto="Item manual" tipo="neutro" /> : null}
      {substitutos.length ? <Selo texto={`${substitutos.length} ${substitutos.length === 1 ? 'substituto' : 'substitutos'}`} tipo="neutro" Icone={ArrowLeftRight} /> : null}
    </View>
  ) : null;
  const corDaQuantidade = erroDaQuantidade ? cores.perigo : faltaQuantidade ? cores.textoSuave : cores.texto;
  const Seta = aberta ? ChevronUp : ChevronDown;
  const chevron = <View style={estilos.chevron} aria-hidden><Seta size={18} color={aberta ? cores.acao : cores.textoSuave} strokeWidth={2} /></View>;
  const numero = <NumeroInvertido numero={p.posicao + 1} invertido={false} emEdicao={aberta} />;
  const nomeSemIcone = item.nome ? <NomeNaTabela nome={item.nome} linhas={emTabela ? 1 : 2} /> : <Texto cor="suave" style={estilos.nomeDoItem}>Item sem nome</Texto>;
  // O ⚠ é decorativo dentro do botão da linha (um botão dentro de outro quebra o leitor): tocar em qualquer lugar abre o item.
  const nomeVisivel = semValor ? <View style={estilos.nomeComAviso}><ComDica dica={DICA_SEM_VALOR}><TriangleAlert size={14} color={cores.atencao} strokeWidth={2.25} /></ComDica><View style={estilos.flexivel}>{nomeSemIcone}</View></View> : nomeSemIcone;
  // Com o nome de exibição, o original fica logo abaixo, discreto (o leitor já ouve no rótulo da linha).
  const nomeOriginal = alterado ? <Texto variante="pequeno" cor="suave" numberOfLines={1} aria-hidden>{`Na biblioteca: ${original}`}</Texto> : null;

  const celula = (c: ColunaDoItem): ReactNode => {
    if (c.chave === 'numero') return numero;
    if (c.chave === 'nome') return <>{nomeVisivel}{nomeOriginal}{selos}</>;
    if (c.chave === 'quantidade') return <Texto numerico cor={corDaQuantidade} numberOfLines={1}>{quantidadeNaTela}</Texto>;
    if (!c.valor) return null;
    const vazio = totais[c.valor] === null;
    if (vazio && c.valor === 'fibra') return <ComDica dica={DICA_SEM_FIBRA}><Texto numerico cor={cores.texto} style={estilos.textoADireita}>{valorNaTela(c.valor, null)}</Texto></ComDica>;
    if (vazio) return <Texto variante="pequeno" cor={cores.atencao} style={estilos.textoADireita}>sem valor</Texto>;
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
        {nomeOriginal}
        {selos}
        {/* Sem quantidade, o selo "Falta a quantidade" já diz; não se repete em texto. */}
        {faltaQuantidade ? null : <Texto variante="pequeno" numerico cor={corDaQuantidade}>{quantidadeNaTela}</Texto>}
        <ValoresDaDieta totais={totais} inicio />
        {semValor ? <Texto variante="pequeno" cor={cores.atencao}>Sem kcal e macros: não entra no total</Texto> : null}
      </View>
      {chevron}
    </View>
  );
  const web = Platform.OS === 'web';
  // A observação acima do limite (texto que veio de fora) é erro local, como o da quantidade zero.
  const erroDaObservacao = erroDaObservacaoDoItem(item.observacao);
  const borda = p.comProblema ? cores[tom] : erroDaObservacao ? cores.perigo : aberta ? cores.acao : 'transparent';

  return (
    <View testID={aberta ? 'alimento-aberto' : semValor ? 'alimento-sem-valor' : undefined}
      style={[estilos.faixa, { backgroundColor: semValor ? cores.atencaoSuave : cores.superficie2, borderColor: borda },
        semValor ? { borderLeftWidth: FAIXA_SEM_VALOR, borderLeftColor: cores.atencao, paddingLeft: RECUO_DA_FAIXA + CONTORNO_DA_FAIXA - FAIXA_SEM_VALOR } : null]}>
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
          <EditorDoAlimento item={item} nome={nome} emTabela={emTabela} erroDaQuantidade={erroDaQuantidade} semValor={semValor} focarSaida={p.focarSaida} focarQuantidade={p.focarQuantidade}
            aoMudar={mudar} aoTrocar={p.aoTrocar} aoRemover={p.aoRemover} aoFechar={p.aoFechar}
            salvarNaBiblioteca={item.manual && p.podeSalvarNaBiblioteca ? (
              <Botao tipo="secundario" rotulo="Salvar na biblioteca" desabilitado={semQuantidade || !item.nome.trim()}
                aoTocar={() => setSalvarNaBiblioteca(true)} />
            ) : null}
            aoAbrirMedida={() => setFolhaDaMedida(true)} aoAdicionarSubstituto={p.biblioteca ? () => setFolhaDoSubstituto(true) : undefined} biblioteca={p.biblioteca} />
        </View>
      ) : null}
      {menu ? <FolhaDeAcoes titulo={item.nome || 'Item sem nome'} aoFechar={() => setMenu(false)} acoes={acoesDoMenu} /> : null}
      {folhaDaMedida ? (
        <FolhaMedidaCaseira item={item} alimento={p.alimento} biblioteca={p.biblioteca} aoSalvar={(i) => p.aoMudar(comEscala(i))} aoFechar={() => setFolhaDaMedida(false)} />
      ) : null}
      {folhaDoSubstituto && p.biblioteca ? (
        <FolhaAlimentos criarNaMontagem titulo="Adicionar substituto" alimentos={p.biblioteca.filter((a) => podeSubstituir(item, a))}
          substitutoDe={item}
          aoEscolher={(a, manter) => { p.aoMudar({ ...item, substitutos: [...substitutos, novoSubstituto(item, a, manter)] }); setFolhaDoSubstituto(false); }}
          aoFechar={() => setFolhaDoSubstituto(false)} />
      ) : null}
      {salvarNaBiblioteca && item.manual && p.podeSalvarNaBiblioteca ? (
        <FolhaCriarAlimento inicial={item.nome} itemManual={item} gruposDaConsultoria={p.biblioteca?.map((a) => a.grupo)} aoFechar={() => setSalvarNaBiblioteca(false)}
          aoUsar={(alimento) => { p.aoMudar(trocarAlimento(item, alimento)); setSalvarNaBiblioteca(false); }} />
      ) : null}
      {folhaDoNome ? (
        <FolhaNomeDoAlimento nomeAtual={item.nome} nomeDaBiblioteca={original}
          aoSalvar={(n) => (p.aoRenomear ?? p.aoMudar)(comNomeDeExibicao(item, n))} aoFechar={() => setFolhaDoNome(false)} />
      ) : null}
    </View>
  );
}

/**
 * O corpo do alimento aberto (hotfix de 14/12): no topo, o nome com o "Trocar" ao lado (no manual, o campo do nome); embaixo,
 * duas colunas alinhadas pelo topo, "Quanto" (quantidade com a medida caseira na mesma linha, os valores do manual e a
 * observação) e "Substitutos" (uma linha compacta por substituto: nome, quantidade logo depois e ✕); estreito, uma embaixo
 * da outra. Só arrumação: as contas e o que se grava são os de antes.
 */
function EditorDoAlimento({ item, nome, emTabela, erroDaQuantidade, semValor, focarSaida, aoMudar, aoTrocar, aoRemover, aoFechar, aoAbrirMedida, aoAdicionarSubstituto, biblioteca, salvarNaBiblioteca, focarQuantidade }: {
  item: ItemDieta; nome: string; emTabela: boolean; erroDaQuantidade: string | null; semValor: boolean; focarSaida?: number;
  aoMudar: (parcial: Partial<ItemDieta>) => void; aoTrocar?: () => void; aoRemover: () => void; aoFechar: () => void;
  salvarNaBiblioteca?: ReactNode;
  focarQuantidade?: boolean;
  aoAbrirMedida: () => void; aoAdicionarSubstituto?: () => void;
  /** Para o "Recalcular pelas calorias" achar o alimento de cada substituto. */
  biblioteca?: Alimento[];
}) {
  const { cores } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const lado = largura >= LARGURA_DAS_DUAS_COLUNAS;
  // As duas saídas do item sem valor (14/12): "Trocar alimento" (a folha de troca da biblioteca) e, só no manual (o único
  // com campos), "Informar valores", que leva ao campo Kcal. Aberto pelo toque na linha ou por um link, o foco vai à primeira.
  const valores = useRef<View>(null);
  const primeiraSaida = useRef<View>(null);
  const trocar = aoTrocar && semValor;
  const informar = item.manual && semValor;
  useEffect(() => {
    if (!focarSaida || Platform.OS !== 'web') return;
    const no = primeiraSaida.current as unknown as HTMLElement | null;
    no?.focus({ preventScroll: true });
    no?.scrollIntoView?.({ block: 'center' });
  }, [focarSaida]);
  const informarValores = () => {
    const no = valores.current as unknown as HTMLElement | null;
    const campo = Platform.OS === 'web' ? no?.querySelector?.<HTMLElement>('input') : null;
    campo?.focus({ preventScroll: true });
    campo?.scrollIntoView?.({ block: 'center' });
  };
  const saidas = trocar || informar ? (
    <View testID="saidas-sem-valor" style={[estilos.saidas, { backgroundColor: cores.superficie, borderColor: cores.atencao }]}>
      <View style={estilos.nomeComAviso}>
        <TriangleAlert size={16} color={cores.atencao} strokeWidth={2.25} aria-hidden />
        <Texto variante="pequeno" style={estilos.flexivel}>{DICA_SEM_VALOR}</Texto>
      </View>
      <LinhaDeAcoes>
        {trocar ? <Botao ref={primeiraSaida} tipo="secundario" rotulo="Trocar alimento" rotuloAcessivel={`Trocar alimento: ${nome}`} Icone={ArrowLeftRight} aoTocar={aoTrocar} /> : null}
        {informar ? (
          <Botao ref={trocar ? undefined : primeiraSaida} tipo="secundario" rotulo="Informar valores" rotuloAcessivel={`Informar valores de ${nome}`} Icone={PencilLine} aoTocar={informarValores} />
        ) : null}
      </LinhaDeAcoes>
    </View>
  ) : null;
  const substitutos = item.substitutos ?? [];
  const mudarSubstituto = (i: number, quantidade: number | null) =>
    aoMudar({ substitutos: substitutos.map((s, j) => (j === i ? comQuantidadeDoSubstituto(s, quantidade) : s)) });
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
  // Na tabela, quantidade e unidade num campo só ("50 g ▾"); empilhado, o número e a lista suspensa lado a lado.
  const quantidade = emTabela ? (
    <View style={estilos.campoDaQuantidade}>
      <CampoDaQuantidade autoFocus={focarQuantidade} quantidade={item.quantidade} unidade={item.unidade} erro={erroDaQuantidade}
        aoMudarQuantidade={(q) => aoMudar({ quantidade: q })} aoMudarUnidade={(u) => aoMudar({ unidade: u })} />
    </View>
  ) : (
    <View style={estilos.quantidadeEUnidade}>
      <View style={estilos.numeroDaQuantidade}>
        <CampoNumerico autoFocus={focarQuantidade} rotulo="Quantidade" rotuloOculto valor={item.quantidade} aoMudar={(q) => aoMudar({ quantidade: q })} erro={erroDaQuantidade} erroSemTexto />
      </View>
      <EscolhaSuspensa<UnidadeAlimento> rotulo="Unidade" titulo={`Unidade de ${nome}`} opcoes={UNIDADES} valor={item.unidade}
        aoMudar={(u) => aoMudar({ unidade: u })} style={estilos.unidade} />
    </View>
  );
  const quanto = (
    <View testID="quanto-do-alimento" style={[estilos.coluna, lado ? estilos.colunaQuanto : null]}>
      <Texto variante="secao" nivel={3}>Quanto</Texto>
      <Grupo nome="Quantidade">
        {/* Medida caseira (D4) na mesma linha: "1 concha (100 g)"; a quantidade continua o peso real, que é o que conta. */}
        <View testID="quantidade-e-medida" style={estilos.quantidadeEMedida}>
          {quantidade}
          {temMedida(item) ? (
            <>
              <View testID="medida-do-alimento" style={[estilos.medida, { backgroundColor: cores.superficie, borderColor: cores.borda }]}>
                <Ruler size={14} color={cores.textoSuave} strokeWidth={2} aria-hidden />
                <Texto variante="pequeno" numerico>{textoDaQuantidade(item)}</Texto>
              </View>
              <Botao tipo="secundario" rotulo="Alterar medida" rotuloAcessivel={`Alterar a medida caseira de ${nome}`} aoTocar={aoAbrirMedida} />
            </>
          ) : (
            <Botao tipo="secundario" rotulo="Medida caseira" rotuloAcessivel={`Usar medida caseira em ${nome}`} Icone={Plus} aoTocar={aoAbrirMedida} />
          )}
        </View>
        {erroDaQuantidade ? <MensagemDeErro erro={erroDaQuantidade} /> : null}
      </Grupo>
      {/* Os valores do item manual são campos (o da biblioteca vem calculado, nas colunas da linha). */}
      {item.manual ? (
        <Grupo nome="Valores">
          <View ref={valores} collapsable={false}>
          <GradeDosValores>{COLUNAS_DE_VALOR.map((c) => ({ chave: c.chave, campo: campoDoValor(c) }))}</GradeDosValores>
          </View>
        </Grupo>
      ) : null}
      <Grupo nome="Observação">
        <ObservacaoDoAlimento uid={item.uid} nome={nome} valor={item.observacao ?? ''}
          aoMudar={(t) => aoMudar({ observacao: t || null })} aoSair={() => {
            const aparada = normalizarObservacaoDoItem(item.observacao);
            // Só grava quando aparar muda algo: sair do campo sem mexer não marca o rascunho como alterado.
            if (aparada !== (item.observacao ?? null)) aoMudar({ observacao: aparada });
          }} />
      </Grupo>
    </View>
  );
  // Substitutos (D3): até 6, com a quantidade equivalente editável; nunca somam no total. Guardam a kcal da quantidade (o
  // aluno vê); aqui ela vem com o que sobra contra o item. Os antigos não mudam sozinhos: fora do padrão de calorias, o
  // "Recalcular pelas calorias" deixa o treinador decidir.
  const recalcular = biblioteca && algumForaDoPadrao(item, biblioteca);
  const lista = (
    <View testID="substitutos-do-editor" style={[estilos.coluna, lado ? [estilos.colunaSubstitutos, { borderLeftColor: cores.divisor }] : null]}>
      <Texto variante="secao" nivel={3}>{substitutos.length ? `Substitutos · ${substitutos.length}` : 'Substitutos'}</Texto>
      {substitutos.length === 0 ? <Texto cor="suave">Nenhum</Texto> : null}
      {substitutos.map((s, i) => {
        // O texto do erro fica embaixo da linha inteira (no campo estreito quebraria em várias linhas), não só a cor.
        const erro = s.quantidade !== null && s.quantidade <= 0 ? 'Use um número maior que zero.' : null;
        return (
          <View key={`${s.alimentoId ?? s.nome}-${i}`}>
            <View style={estilos.substituto}>
              <Texto style={estilos.nomeDoSubstituto}>{s.nome}</Texto>
              <View style={estilos.quantidadeDoSubstituto}>
                <CampoNumerico rotulo={`Quantidade de ${s.nome} (${s.unidade})`} rotuloOculto valor={s.quantidade} aoMudar={(q) => mudarSubstituto(i, q)}
                  erro={erro} erroSemTexto />
              </View>
              <Texto cor="suave">{s.unidade}</Texto>
              <IconeBotao Icone={X} rotulo={`Tirar o substituto ${s.nome}`} aoTocar={() => aoMudar({ substitutos: substitutos.filter((_, j) => j !== i) })} />
            </View>
            {erro ? <MensagemDeErro erro={`${s.nome}: ${erro}`} /> : null}
            {s.kcal != null ? (
              <Texto variante="pequeno" numerico cor="suave">{[`${numeroParaTela(s.kcal, 0)} kcal`, textoDaDiferencaDoSubstituto(item, s)].filter(Boolean).join(' · ')}</Texto>
            ) : null}
          </View>
        );
      })}
      {recalcular ? (
        <View style={estilos.adicionar}>
          <Botao tipo="secundario" rotulo="Recalcular pelas calorias" rotuloAcessivel={`Recalcular os substitutos de ${nome} pelas calorias`}
            aoTocar={() => aoMudar({ substitutos: recalcularPelasCalorias(item, biblioteca!) })} />
        </View>
      ) : null}
      {aoAdicionarSubstituto && substitutos.length < SUBSTITUTOS_MAXIMO ? (
        <View style={estilos.adicionar}>
          <Botao tipo="secundario" rotulo="Adicionar substituto" rotuloAcessivel={`Adicionar substituto de ${nome}`} Icone={Plus} aoTocar={aoAdicionarSubstituto} />
        </View>
      ) : null}
    </View>
  );
  return (
    <View style={[estilos.corpo, emTabela ? estilos.corpoNaTabela : null]}>
      {/* O cabeçalho: o nome e o "Trocar" logo ao lado; o manual digita o nome aqui. */}
      <View testID="cabecalho-do-alimento" style={estilos.cabecalho}>
        {item.manual ? (
          <View style={estilos.campoDoNome}>
            <Campo rotulo="Item" rotuloOculto valor={item.nome} aoMudar={(n) => aoMudar({ nome: n })} maxLength={160} />
          </View>
        ) : (
          <>
            <Texto style={[estilos.nomeDoItem, estilos.nomeNoCabecalho]} aria-hidden>{item.nome || 'Item sem nome'}</Texto>
            {/* Sem valor, o "Trocar alimento" fica no bloco âmbar logo abaixo (um botão só com esse nome). */}
            {aoTrocar ? (trocar ? null : <BotaoTrocar nome={nome} aoTocar={aoTrocar} />) : <Texto cor="suave">Da biblioteca</Texto>}
          </>
        )}
      </View>
      {saidas}
      {salvarNaBiblioteca}
      <View testID="colunas-do-alimento" onLayout={aoMedir} style={[estilos.colunas, lado ? estilos.colunasAoLado : null]}>
        {quanto}
        {lista}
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
 * o texto, na largura da coluna, com o contador embaixo à direita da caixa, que o campo aponta como descrição. Não é a
 * observação da refeição. Ao sair do campo, apara (vazio vira nulo), como a API grava; enquanto digita, nada é aparado. O
 * aluno a lê abaixo do alimento.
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

/** A partir desta largura do corpo, "Quanto" e "Substitutos" ficam lado a lado; abaixo, uma embaixo da outra. */
const LARGURA_DAS_DUAS_COLUNAS = 640;

/**
 * Um campo de uma coluna: o rótulo (texto suave) em cima e o controle embaixo. O rótulo fica fora do leitor de tela: cada
 * controle já tem o nome inteiro ("Quantidade", "Observação de X"…), e um grupo com o mesmo nome o faria ser lido duas vezes.
 */
function Grupo({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <View style={estilos.grupo}>
      <Texto variante="rotulo" cor="suave" aria-hidden>{nome}</Texto>
      {children}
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
 * "Trocar" do item da biblioteca, no cabeçalho do alimento aberto ao lado do nome (o nome acessível é "Trocar alimento: X"): compacto e secundário neutro (`superficie2`, contorno `borda` / `bordaCampo`
 * ao passar o mouse, rótulo e ícone `texto`), para não multiplicar a cor de ação. O desenho tem 32 px e o alvo, 44.
 */
function BotaoTrocar({ nome, aoTocar }: { nome: string; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Trocar alimento: ${nome}`} onPress={aoTocar} style={estilos.alvoDoTrocar}>
      {(estado) => (
        <View style={[estilos.desenhoDoTrocar, { backgroundColor: cores.superficie, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
          <ArrowLeftRight size={14} color={cores.texto} strokeWidth={2} />
          <Texto style={[estilos.textoDoTrocar, { color: cores.texto }]}>Trocar</Texto>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Dica do mouse (web, `title`) num pedaço da linha que fica dentro do botão dela: o leitor ouve o mesmo texto no rótulo da
 * linha, então aqui é só o balão nativo do navegador (o react-native-web não repassa `title`; vai direto no elemento).
 */
function ComDica({ dica, children }: { dica: string; children: ReactNode }) {
  const comTitulo = (el: View | null) => {
    if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', dica);
  };
  return <View ref={comTitulo} aria-hidden>{children}</View>;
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
  nomeComAviso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), minWidth: 0 },
  flexivel: { flex: 1, minWidth: 0 },
  saidas: { gap: espaco(1), borderWidth: 1, borderRadius: 12, padding: espaco(1.5) },
  linhaEmpilhada: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  numeroEmpilhado: { paddingTop: 2 },
  textosEmpilhados: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  // O corpo começa embaixo do nome (depois da alça e do número); empilhado, na largura toda da faixa.
  corpo: { gap: espaco(2), paddingTop: espaco(1), paddingBottom: espaco(1) },
  corpoNaTabela: { paddingLeft: LARGURA_DA_ALCA + VAO_DA_TABELA },
  rodape: { gap: espaco(1.5) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  nomeNoCabecalho: { flexShrink: 1, minWidth: 0 },
  // As duas colunas alinhadas pelo topo; lado a lado, a dos substitutos com o fio à esquerda (3/5 + 2/5 da largura).
  colunas: { gap: espaco(3) },
  colunasAoLado: { flexDirection: 'row', alignItems: 'stretch' },
  coluna: { gap: espaco(1.5), minWidth: 0 },
  colunaQuanto: { flex: 3 },
  colunaSubstitutos: { flex: 2, borderLeftWidth: 1, paddingLeft: espaco(3) },
  grupo: { gap: espaco(0.75) },
  quantidadeEMedida: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(1) },
  medida: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: espaco(1.25), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  observacao: { gap: espaco(0.5) },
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
  valores: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO_DOS_VALORES },
  valorAntesDaMedida: { width: VALOR_MINIMO },
  // Linha compacta: o nome do tamanho do texto (quebra se longo, sem empurrar o campo), o campo de largura fixa logo depois.
  substituto: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  nomeDoSubstituto: { flexShrink: 1, minWidth: 0, maxWidth: 280 },
  quantidadeDoSubstituto: { width: 88, flexShrink: 0 },
  adicionar: { alignItems: 'flex-start' },
});
