import { Dumbbell, Eye, Info, Library, Link2, ListPlus, Plus, Target, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { CombinacaoDaMetodologia, Configuracao, PapelDaSerie, RegraDeProgressao, TecnicaDaMetodologia } from '../../api/tipos';
import { CATALOGO_DE_COMBINACOES, CATALOGO_DE_TECNICAS, CATALOGO_DE_TIPOS, papelDoTipo, primeiraLinha } from '../../dominio/catalogoMetodologia';
import { novoTipoDeSerie, problemasDaMetodologia, type MetodologiaEmEdicao, type TipoEmEdicao } from '../../dominio/edicaoMetodologia';
import { mover, tecnicaVazia } from '../../dominio/editorTreino';
import { NOME_FIXO_DA_COMBINACAO, NOME_FIXO_DA_TECNICA, PAPEIS, tecnicaDescritiva } from '../../dominio/metodologia';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import { FolhaDoCatalogo, type ItemDoCatalogo } from './FolhaDoCatalogo';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { FaixaDeChips } from '../../ui/FaixaDeChips';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { colunasDe, duasColunasCom } from '../../dominio/grade';
import { TEXTO_SEQUENCIA_CLUSTER } from '../../dominio/exemplosDePrescricao';
import { CamposDaTecnica, ErroDoCampo } from '../treino/CamposDaPrescricao';
import { subProblemas } from '../treino/opcoesDoEditor';
import { type AcaoDoMenu, FolhaDeAcoes } from '../FolhaDeAcoes';
import { useCorDosTipos } from '../../ui/useCorDosTipos';
import { CartaoDoTipo } from './CartaoDoTipo';
import { ItemDaMetodologia } from './ItemDaMetodologia';
import { LINHAS_VISIVEIS, listaDeProblemas, problemasDoItem, type LinhaDeProblema } from './problemasDaTela';
import { TrocaLivreDoAluno } from './TrocaLivreDoAluno';

const REGRAS_DE_PROGRESSAO: { valor: RegraDeProgressao; rotulo: string }[] = [
  { valor: 'ATINGIR_TOPO', rotulo: 'Atingir o topo da faixa' },
  { valor: 'ULTRAPASSAR_FAIXA', rotulo: 'Ultrapassar a faixa' },
  { valor: 'SUPERAR_VOLUME', rotulo: 'Superar o volume anterior' },
];
const EXEMPLO_DA_REGRA: Record<RegraDeProgressao, string> = {
  ATINGIR_TOPO: 'Ex.: numa série de 6 a 8 reps com 40 kg, a carga sobe quando o aluno faz 8 reps.',
  ULTRAPASSAR_FAIXA: 'Ex.: numa série de 6 a 8 reps com 40 kg, a carga sobe quando o aluno faz 9 reps ou mais.',
  SUPERAR_VOLUME: 'Ex.: numa série de 6 a 8 reps com 40 kg, a carga sobe quando carga × repetições passa do último treino (acima de 40 kg × 8).',
};
const ARREDONDAMENTOS = [0.25, 0.5, 1, 2.5].map((valor) => ({ valor, rotulo: `${String(valor).replace('.', ',')} kg` }));
const LIMITE_EXPLICACAO = 500;
const MAXIMO_DE_TIPOS = 20;
const VAO = espaco(2);
/** As três listas lado a lado, cada uma com ao menos 360 px; 2 ou 1 coluna em área mais estreita (a regra é só de tela, 08/12). */
const colunasDasListas = colunasDe(360, VAO, 3);
/** As duas colunas do "Geral" (arredondamento e troca | textos do PDF), cada uma com ao menos 320 px. */
const colunasDoGeral = duasColunasCom(320, espaco(3));
const chaveDoAlvo = (alvo: string) => `metodologia:${alvo}`;
/** Índice que rola até a seção: só com as listas empilhadas (celular e área estreita), na ordem da página. */
const SECOES = [
  { alvo: 'geral', rotulo: 'Geral' },
  { alvo: 'tipos', rotulo: 'Tipos' },
  { alvo: 'tecnicas', rotulo: 'Técnicas' },
  { alvo: 'combinacoes', rotulo: 'Combinações' },
] as const;
const SOBRE_AS_LISTAS = {
  tipos: { titulo: 'Tipos de série', itens: [
    { icone: Target, texto: 'O tipo diz para que a série serve (aquecimento, preparação, trabalho…).' },
    { icone: ListPlus, texto: 'Os padrões preenchem séries novas; mudar aqui não altera séries já gravadas.' },
  ] },
  tecnicas: { titulo: 'Técnicas', itens: [
    { icone: Dumbbell, texto: 'Técnicas que esta consultoria usa.' },
    { icone: Eye, texto: 'O nome exibido e a explicação são o que o aluno lê.' },
  ] },
  combinacoes: { titulo: 'Combinações de exercícios', itens: [
    { icone: Link2, texto: 'Superset, circuito e as outras formas de juntar exercícios na sessão.' },
    { icone: Eye, texto: 'O nome e a explicação aparecem para o aluno.' },
  ] },
} as const;
type Lista = keyof typeof SOBRE_AS_LISTAS;

/**
 * A metodologia da consultoria (08/12): "Geral" na largura toda e, embaixo, as três listas (tipos de série, técnicas e
 * combinações) em cartões iguais, lado a lado e da mesma altura (`ui/Grade`), empilhados na área estreita. Cada cartão tem
 * um "Adicionar" (criar novo, só nos tipos, e da lista do catálogo); cada item, o ⋯ com mover (tipos) e excluir, que tira
 * na hora e a faixa oferece desfazer. O erro aparece no campo e numa lista no topo; "Salvar modelo" (na barra) só trava
 * com essa lista à vista. Tudo é salvo pela barra do modelo, menos a troca de exercício pelo aluno (da consultoria).
 */
/**
 * `codigosSalvos`: os códigos da versão salva do modelo. Um tipo novo nunca reaproveita um deles, nem o de um tipo removido
 * nesta edição: séries e modelos já gravados com aquele código passariam a mostrar o nome e o papel do tipo novo.
 */
export function CartaoMetodologia({ configuracao: c, aoMudar, codigosSalvos = [] }: { configuracao: MetodologiaEmEdicao; aoMudar: (c: MetodologiaEmEdicao) => void; codigosSalvos?: readonly string[] }) {
  const { cores } = useTema();
  const { doTipo: corDoTipo } = useCorDosTipos();
  const { rolarAte } = useRolagem();
  const { largura, aoMedir } = useFaixaDeLargura();
  // Tipos, técnicas e combinações nascem fechados (um só item nasce aberto); o tipo novo e o apontado em "Ir para" abrem.
  const { estaAberta, alternar, abrir } = useSecoesAbertas([
    ...c.tipos.map((t) => `tipo:${t.codigo}`), ...c.tecnicas.map((t) => `tecnica:${t.tipo}`), ...(c.combinacoes ?? []).map((k) => `combinacao:${k.tipo}`),
  ]);
  const [novo, setNovo] = useState<{ nome: string; papel: PapelDaSerie } | null>(null);
  const [folha, setFolha] = useState<Lista | null>(null);
  const [menu, setMenu] = useState<Lista | null>(null);
  const [sobre, setSobre] = useState<Lista | null>(null);
  const [desfazer, setDesfazer] = useState<Desfazer<MetodologiaEmEdicao> | null>(null);
  const problemas = problemasDaMetodologia(c);
  const linhas = listaDeProblemas(c, problemas);
  // Os campos de carga e esforço leem a metodologia só para os nomes; as faixas ainda incompletas em edição não importam.
  const config = c as unknown as Configuracao;
  const ir = (linha: LinhaDeProblema) => { abrir(linha.alvo); rolarAte([chaveDoAlvo(linha.alvo)]); };
  const mudarTipo = (i: number, parte: Partial<TipoEmEdicao>) => aoMudar({ ...c, tipos: c.tipos.map((t, n) => (n === i ? { ...t, ...parte } : t)) });
  const adicionar = () => {
    if (!novo?.nome.trim()) return;
    const tipo = novoTipoDeSerie(novo.nome.trim(), [...c.tipos, ...codigosSalvos.map((codigo) => ({ codigo }))], novo.papel);
    aoMudar({ ...c, tipos: [...c.tipos, tipo] });
    abrir(`tipo:${tipo.codigo}`);
    setNovo(null);
    rolarAte([chaveDoAlvo(`tipo:${tipo.codigo}`)]);
  };
  const cheio = c.tipos.length >= MAXIMO_DE_TIPOS;
  const retirar = (rotulo: string, proxima: MetodologiaEmEdicao) => {
    setDesfazer({ rotulo, conteudo: structuredClone(c) });
    aoMudar(proxima);
  };
  const itensDeTipo: ItemDoCatalogo[] = CATALOGO_DE_TIPOS.map((t) => ({
    id: t.codigo,
    nome: t.nome,
    detalhe: `${papelDoTipo(t)} · ${primeiraLinha(t.explicacao)}`,
    presente: c.tipos.some((x) => x.codigo === t.codigo),
    cor: corDoTipo(t.codigo, t.papel, t.cor)?.cor ?? null,
  }));
  const itensDeTecnica: ItemDoCatalogo[] = CATALOGO_DE_TECNICAS.map((t) => ({
    id: t.tipo,
    nome: t.item.nome,
    detalhe: `${t.grupo} · ${primeiraLinha(t.item.explicacao)}`,
    grupo: t.grupo,
    presente: c.tecnicas.some((x) => x.tipo === t.tipo),
  }));
  const itensDeCombinacao: ItemDoCatalogo[] = CATALOGO_DE_COMBINACOES.map((k) => ({
    id: k.tipo,
    nome: k.nome,
    detalhe: primeiraLinha(k.explicacao),
    presente: (c.combinacoes ?? []).some((x) => x.tipo === k.tipo),
  }));
  const adicionarDoCatalogo = (ids: string[]) => {
    if (folha === 'tipos') {
      const novos = CATALOGO_DE_TIPOS.filter((t) => ids.includes(t.codigo) && !c.tipos.some((x) => x.codigo === t.codigo));
      aoMudar({ ...c, tipos: [...c.tipos, ...novos.map((t) => structuredClone(t))] });
    } else if (folha === 'tecnicas') {
      const novos = CATALOGO_DE_TECNICAS.filter((t) => ids.includes(t.tipo) && !c.tecnicas.some((x) => x.tipo === t.tipo));
      aoMudar({ ...c, tecnicas: [...c.tecnicas, ...novos.map((t) => structuredClone(t.item))] });
    } else if (folha === 'combinacoes') {
      const novos = CATALOGO_DE_COMBINACOES.filter((k) => ids.includes(k.tipo) && !(c.combinacoes ?? []).some((x) => x.tipo === k.tipo));
      aoMudar({ ...c, combinacoes: [...(c.combinacoes ?? []), ...novos.map((k) => structuredClone(k))] });
    }
    setFolha(null);
  };
  const catalogoAberto = folha === 'tipos' ? itensDeTipo : folha === 'tecnicas' ? itensDeTecnica : folha === 'combinacoes' ? itensDeCombinacao : null;
  // "Da lista" desabilitado diz o porquê no próprio item do menu (não mais numa nota solta embaixo da lista).
  const daLista = (lista: Lista, itens: ItemDoCatalogo[], todosPresentes: string): AcaoDoMenu => {
    const motivo = lista === 'tipos' && cheio ? `O máximo é ${MAXIMO_DE_TIPOS} tipos.` : itens.every((i) => i.presente) ? todosPresentes : null;
    return { rotulo: 'Da lista', detalhe: motivo ?? 'Escolher no catálogo pronto.', Icone: Library, desabilitado: motivo !== null, aoTocar: () => setFolha(lista) };
  };
  const acoesDoAdicionar: Record<Lista, AcaoDoMenu[]> = {
    tipos: [
      { rotulo: 'Criar novo', detalhe: cheio ? `O máximo é ${MAXIMO_DE_TIPOS} tipos.` : 'Um tipo seu, com nome e papel.', Icone: Plus, desabilitado: cheio, aoTocar: () => setNovo({ nome: '', papel: 'OUTRO' }) },
      daLista('tipos', itensDeTipo, 'Todos os tipos do catálogo já estão aqui.'),
    ],
    tecnicas: [daLista('tecnicas', itensDeTecnica, 'Todas as técnicas do catálogo já estão aqui.')],
    combinacoes: [daLista('combinacoes', itensDeCombinacao, 'Todas as combinações do catálogo já estão aqui.')],
  };
  /** O cartão de cada lista, no mesmo padrão: título com a contagem, ⓘ com a explicação longa, uma linha de descrição e "Adicionar". */
  const cartaoDaLista = (lista: Lista, quantos: number, descricao: string, conteudo: ReactNode) => (
    <AlvoDeRolagem key={lista} chave={chaveDoAlvo(lista)} style={estilos.encher}>
      <Cartao titulo={`${SOBRE_AS_LISTAS[lista].titulo} · ${quantos}`} descricao={descricao} preencher style={estilos.encher}
        aoLadoDoTitulo={<IconeBotao Icone={Info} compacto rotulo={`Sobre ${SOBRE_AS_LISTAS[lista].titulo.toLowerCase()}`} aoTocar={() => setSobre(lista)} />}
        acoes={<Botao rotulo="Adicionar" rotuloAcessivel={ROTULO_DO_ADICIONAR[lista]} tipo="acao" Icone={Plus} aoTocar={() => setMenu(lista)} />}>
        {conteudo}
      </Cartao>
    </AlvoDeRolagem>
  );
  const cartaoDosTipos = cartaoDaLista('tipos', c.tipos.length, 'Para que cada série serve.', <>
    {novo ? <View style={[estilos.novo, { borderColor: cores.borda, backgroundColor: cores.superficie2 }]}>
      <Texto variante="bloco" nivel={3}>Novo tipo</Texto>
      <Campo rotulo="Nome do tipo" valor={novo.nome} aoMudar={(nome) => setNovo({ ...novo, nome })} maxLength={30} ajuda="O código do tipo é gerado deste nome e não muda depois." />
      <Escolha rotulo="Papel" valor={novo.papel} opcoes={PAPEIS} aoMudar={(papel) => setNovo({ ...novo, papel })} />
      <View style={estilos.acoes}>
        <Botao rotulo="Criar tipo" tipo="acao" Icone={Plus} aoTocar={adicionar} desabilitado={!novo.nome.trim()} motivo={!novo.nome.trim() ? 'Dê um nome ao tipo.' : undefined} />
        <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={() => setNovo(null)} />
      </View>
    </View> : null}
    <View style={estilos.itens}>
      {c.tipos.map((t, i) => <AlvoDeRolagem key={t.codigo} chave={chaveDoAlvo(`tipo:${t.codigo}`)}>
        <CartaoDoTipo tipo={t} config={config} problemas={problemasDoItem(problemas, 'tipos', i)} posicao={i} total={c.tipos.length}
          aberto={estaAberta(`tipo:${t.codigo}`)} aoAlternar={() => alternar(`tipo:${t.codigo}`)}
          aoMover={(d) => aoMudar({ ...c, tipos: mover(c.tipos, i, d) })}
          aoRemover={() => retirar(`Tipo “${t.nome.trim() || t.codigo}” retirado.`, { ...c, tipos: c.tipos.filter((_, n) => n !== i) })}
          aoMudar={(parte) => mudarTipo(i, parte)} />
      </AlvoDeRolagem>)}
    </View>
  </>);
  const cartaoDasTecnicas = cartaoDaLista('tecnicas', c.tecnicas.length, 'O que o aluno lê em cada técnica.', c.tecnicas.length === 0
    ? <Texto variante="suave">{"Nenhuma técnica. As séries ficam só com 'Nenhuma'."}</Texto>
    : <View style={estilos.itens}>
      {c.tecnicas.map((t, i) => <AlvoDeRolagem key={t.tipo} chave={chaveDoAlvo(`tecnica:${t.tipo}`)}>
        <CartaoDaTecnica tecnica={t} problemas={problemasDoItem(problemas, 'tecnicas', i)} aberto={estaAberta(`tecnica:${t.tipo}`)} aoAlternar={() => alternar(`tecnica:${t.tipo}`)}
          aoMudar={(nova) => aoMudar({ ...c, tecnicas: c.tecnicas.map((x, n) => (n === i ? nova : x)) })}
          aoRemover={() => retirar(`Técnica “${t.nome.trim() || t.tipo}” retirada.`, { ...c, tecnicas: c.tecnicas.filter((_, n) => n !== i) })} />
      </AlvoDeRolagem>)}
    </View>);
  const combinacoes = c.combinacoes ?? [];
  const cartaoDasCombinacoes = cartaoDaLista('combinacoes', combinacoes.length, 'Como juntar exercícios na sessão.', combinacoes.length === 0
    ? <Texto variante="suave">{"Nenhuma combinação. O 'Criar grupo' fica indisponível."}</Texto>
    : <View style={estilos.itens}>
      {combinacoes.map((k, i) => <AlvoDeRolagem key={k.tipo} chave={chaveDoAlvo(`combinacao:${k.tipo}`)}>
        <CartaoDaCombinacao combinacao={k} problemas={problemasDoItem(problemas, 'combinacoes', i)} aberto={estaAberta(`combinacao:${k.tipo}`)} aoAlternar={() => alternar(`combinacao:${k.tipo}`)}
          aoMudar={(nova) => aoMudar({ ...c, combinacoes: combinacoes.map((x, n) => (n === i ? nova : x)) })}
          aoRemover={() => retirar(`Combinação “${k.nome.trim() || k.tipo}” retirada.`, { ...c, combinacoes: combinacoes.filter((_, n) => n !== i) })} />
      </AlvoDeRolagem>)}
    </View>);
  const comIndice = largura > 0 && colunasDasListas(largura) === 1;
  return <View onLayout={aoMedir} style={estilos.pagina}>
    {comIndice ? <FaixaDeChips quebrar accessibilityLabel="Seções da metodologia">
      {SECOES.map((s) => <Pressable key={s.alvo} accessibilityRole="button" accessibilityLabel={`Ir para ${s.rotulo}`} onPress={() => rolarAte([chaveDoAlvo(s.alvo)])} style={({ pressed }) => [estilos.atalho, { borderColor: cores.borda, backgroundColor: pressed ? cores.sobre : cores.superficie2 }]}>
        <Texto style={estilos.atalhoTexto}>{s.rotulo}</Texto>
      </Pressable>)}
    </FaixaDeChips> : null}
    <ListaDeProblemas linhas={linhas} aoIr={ir} />
    <AlvoDeRolagem chave={chaveDoAlvo('geral')}>
      <Cartao titulo="Geral">
        <Grade colunas={colunasDoGeral} gap={espaco(3)}>
          <View key="carga" style={estilos.colunaDoGeral}>
            <View>
              <Escolha rotulo="Arredondar a sugestão de carga do aluno para" opcoes={ARREDONDAMENTOS} valor={c.arredondamentoKg} aoMudar={(arredondamentoKg) => aoMudar({ ...c, arredondamentoKg })} />
              <ErroDoCampo mensagem={problemas.arredondamentoKg} />
            </View>
            <View>
              <Escolha rotulo="Progressão automática na série de trabalho" opcoes={REGRAS_DE_PROGRESSAO} valor={c.regraDeProgressao ?? 'ATINGIR_TOPO'} aoMudar={(regraDeProgressao) => aoMudar({ ...c, regraDeProgressao })} />
              <Texto variante="pequeno">{EXEMPLO_DA_REGRA[c.regraDeProgressao ?? 'ATINGIR_TOPO']}</Texto>
            </View>
            <Campo rotulo="Rodapé do PDF (opcional)" valor={c.rodapePdf ?? ''} aoMudar={(rodapePdf) => aoMudar({ ...c, rodapePdf })} maxLength={500} erro={problemas.rodapePdf} />
            {/* Opção da consultoria (D9), não do modelo: grava na hora, fora do "Salvar modelo". Por último na coluna, para o
                "Salva na hora" não parecer valer para os campos do modelo. */}
            <TrocaLivreDoAluno />
          </View>
          {/* As instruções (texto longo) sozinhas na coluna da direita, crescendo até a base da da esquerda (09/12, sem faixa
              vazia: com o rodapé embaixo delas, a coluna da esquerda acabava ~90 px antes). Empilhado, 6 linhas. */}
          <View key="pdf" style={estilos.colunaDoGeral}>
            <Campo rotulo="Instruções do treino (vão no fim do PDF)" valor={c.instrucoesTreino ?? ''} aoMudar={(instrucoesTreino) => aoMudar({ ...c, instrucoesTreino })} linhas={6} maxLength={20000} erro={problemas.instrucoesTreino} preencher />
          </View>
        </Grade>
      </Cartao>
    </AlvoDeRolagem>
    {/* Logo acima das listas, perto do que foi excluído (o "Desfazer" recebe o foco). */}
    {desfazer ? <BarraDesfazer desfazer={desfazer} aoDesfazer={() => { aoMudar(desfazer.conteudo); setDesfazer(null); }} aoFechar={() => setDesfazer(null)} /> : null}
    <Grade colunas={colunasDasListas} gap={VAO} ultimaLinha="esticar">
      {cartaoDosTipos}
      {cartaoDasTecnicas}
      {cartaoDasCombinacoes}
    </Grade>
    {menu ? <FolhaDeAcoes titulo={ROTULO_DO_ADICIONAR[menu]} aoFechar={() => setMenu(null)} acoes={acoesDoAdicionar[menu]} /> : null}
    <Folha visivel={sobre !== null} titulo={sobre ? SOBRE_AS_LISTAS[sobre].titulo : ''} aoFechar={() => setSobre(null)}>
      {sobre ? <ListaComIcones itens={SOBRE_AS_LISTAS[sobre].itens} /> : null}
    </Folha>
    {catalogoAberto ? <FolhaDoCatalogo visivel titulo={folha === 'tipos' ? 'Tipos do catálogo' : folha === 'tecnicas' ? 'Técnicas do catálogo' : 'Combinações do catálogo'}
      itens={catalogoAberto} nota={folha === 'tecnicas' ? 'AMRAP, cadência e isometria já são campos da série e do exercício' : undefined}
      aoFechar={() => setFolha(null)} aoAdicionar={adicionarDoCatalogo} /> : null}
  </View>;
}

const ROTULO_DO_ADICIONAR: Record<Lista, string> = { tipos: 'Adicionar tipo de série', tecnicas: 'Adicionar técnica', combinacoes: 'Adicionar combinação' };

/** A lista visível dos problemas que travam o "Salvar modelo": onde está cada um, e tocar leva ao cartão. */
function ListaDeProblemas({ linhas, aoIr }: { linhas: LinhaDeProblema[]; aoIr: (l: LinhaDeProblema) => void }) {
  const { cores } = useTema();
  const [todas, setTodas] = useState(false);
  if (linhas.length === 0) return null;
  const visiveis = todas ? linhas : linhas.slice(0, LINHAS_VISIVEIS);
  const resto = linhas.length - visiveis.length;
  return <View style={[estilos.problemas, { borderColor: cores.perigo, backgroundColor: cores.superficie2 }]} accessibilityLiveRegion="polite">
    <Texto variante="bloco" nivel={3}>{linhas.length === 1 ? '1 problema para salvar' : `${linhas.length} problemas para salvar`}</Texto>
    <Texto variante="pequeno">O “Salvar modelo” fica travado até isso ser corrigido. Toque num item para ir até ele.</Texto>
    {visiveis.map((l) => <Pressable key={l.chave} accessibilityRole="button" accessibilityLabel={`Ir para ${l.onde}: ${l.mensagem}`} onPress={() => aoIr(l)} style={({ pressed }) => [estilos.linhaDeProblema, { opacity: pressed ? 0.7 : 1 }]}>
      <Texto variante="corpo"><Texto variante="rotulo" cor={cores.perigo}>{l.onde}: </Texto>{l.mensagem}</Texto>
    </Pressable>)}
    {resto > 0 ? <Botao rotulo={`Ver os outros ${resto}`} tipo="fantasma" aoTocar={() => setTodas(true)} /> : null}
  </View>;
}

function CartaoDaTecnica({ tecnica: t, problemas: p, aberto, aoAlternar, aoMudar, aoRemover }: {
  tecnica: TecnicaDaMetodologia; problemas: Record<string, string>; aberto: boolean; aoAlternar: () => void; aoMudar: (t: TecnicaDaMetodologia) => void; aoRemover: () => void;
}) {
  const nome = t.nome.trim() || NOME_FIXO_DA_TECNICA[t.tipo];
  const descritiva = tecnicaDescritiva(t.tipo);
  const cluster = t.tipo === 'CLUSTER';
  return <ItemDaMetodologia titulo={nome} resumo={resumoDaExplicacao(t.explicacao)} problemas={Object.keys(p).length} aberto={aberto} aoAlternar={aoAlternar}
    acoes={[{ rotulo: 'Excluir técnica', detalhe: 'Dá para desfazer logo depois.', Icone: Trash2, perigo: true, aoTocar: aoRemover }]}>
      {cluster ? <Texto variante="pequeno">{TEXTO_SEQUENCIA_CLUSTER}</Texto> : null}
      <Campo rotulo="Nome exibido da técnica" valor={t.nome} aoMudar={(nome) => aoMudar({ ...t, nome })} maxLength={30} erro={p.nome} />
      <Campo rotulo="Explicação para o aluno" valor={t.explicacao ?? ''} aoMudar={(explicacao) => aoMudar({ ...t, explicacao })} linhas={3} maxLength={LIMITE_EXPLICACAO}
        ajuda={`${(t.explicacao ?? '').length}/${LIMITE_EXPLICACAO}.`} erro={p.explicacao} />
      {descritiva ? null : <>
        <Texto variante="secao">Padrão</Texto>
        <Texto variante="pequeno">Campos vazios ficam para o treinador preencher em cada série.</Texto>
        <CamposDaTecnica tecnica={t.padrao ?? tecnicaVazia(t.tipo)} completa={false} erros={subProblemas(p, 'padrao')} aoMudar={(padrao) => aoMudar({ ...t, padrao })} />
        {p.padrao ? <Texto variante="pequeno">{p.padrao}</Texto> : null}
      </>}
  </ItemDaMetodologia>;
}

function CartaoDaCombinacao({ combinacao: k, problemas: p, aberto, aoAlternar, aoMudar, aoRemover }: {
  combinacao: CombinacaoDaMetodologia; problemas: Record<string, string>; aberto: boolean; aoAlternar: () => void; aoMudar: (k: CombinacaoDaMetodologia) => void; aoRemover: () => void;
}) {
  const nome = k.nome.trim() || NOME_FIXO_DA_COMBINACAO[k.tipo];
  return <ItemDaMetodologia titulo={nome} resumo={resumoDaExplicacao(k.explicacao)} problemas={Object.keys(p).length} aberto={aberto} aoAlternar={aoAlternar}
    acoes={[{ rotulo: 'Excluir combinação', detalhe: 'Dá para desfazer logo depois.', Icone: Trash2, perigo: true, aoTocar: aoRemover }]}>
      <Campo rotulo="Nome exibido da combinação" valor={k.nome} aoMudar={(nome) => aoMudar({ ...k, nome })} maxLength={30} erro={p.nome} />
      <Campo rotulo="Explicação para o aluno" valor={k.explicacao ?? ''} aoMudar={(explicacao) => aoMudar({ ...k, explicacao })} linhas={3} maxLength={LIMITE_EXPLICACAO}
        ajuda={`${(k.explicacao ?? '').length}/${LIMITE_EXPLICACAO}.`} erro={p.explicacao} />
  </ItemDaMetodologia>;
}

/** O subtítulo do item: o começo do que o aluno lê (nunca o nome de novo); sem explicação, diz isso. */
function resumoDaExplicacao(explicacao: string | null | undefined): string {
  return primeiraLinha(explicacao) || 'Sem explicação';
}

const estilos = StyleSheet.create({
  pagina: { gap: VAO },
  // Cartão da lista enche a célula da linha (mesma altura que os vizinhos, D2 de 08/12).
  encher: { flexGrow: 1 },
  itens: { gap: espaco(1) },
  novo: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  // Enche a célula da `Grade` (as duas da linha têm a mesma altura): as instruções crescem até a base.
  colunaDoGeral: { flexGrow: 1, gap: espaco(2) },
  atalho: { minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderRadius: RAIO, borderWidth: 1, justifyContent: 'center' },
  atalhoTexto: { fontFamily: fontes.semi, fontSize: 14 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  problemas: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.75) },
  linhaDeProblema: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
});
