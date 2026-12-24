import { Ellipsis, Pencil, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import type { AvaliacaoFisica } from '../../api/avaliacaoFisicaTipos';
import type { MetaDoPeso } from '../../api/tipos';
import { origemDa, rotuloDaUnidade, unidadeDa, type VariacaoCurta } from '../../dominio/avaliacaoFisica';
import { gruposDoHistorico, linhaDoHistorico, maisRecentesPrimeiro, type CelulaDoHistorico } from '../../dominio/comparacaoDeAvaliacoes';
import { dataParaTela, SEM_DADO } from '../../dominio/formatos';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, BORDA_BLOCO, espaco, fontes, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { IconeBotao } from '../../ui/IconeBotao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { corDaVariacao } from './apresentacao';

const LINHAS_INICIAIS = 6;
/** Larguras mínimas (× tamanho do texto): a coluna da data (data, selo "Mais recente" e ⓘ numa linha só) e a de cada valor. */
const MINIMO_DA_DATA = 248;
/** Rolando na horizontal (tela estreita), a coluna Data fixa é mais estreita: o "Mais recente" desce para baixo da data. */
const DATA_FIXA_ESTREITA = 168;
const MINIMO_DO_VALOR = 52;
const VAO = espaco(0.75);
const RECUO = espaco(1.5);
const LARGURA_DAS_ACOES = ALVO_TOQUE * 2;
type Grupos = ReturnType<typeof gruposDoHistorico>;

/** Abaixo disso as colunas cortariam os números: a tabela rola na horizontal com a coluna Data fixa (14/12). */
function larguraDaTabela(grupos: Grupos, fatorTexto: number, comAcoes: boolean, estreita = false): number {
  const n = grupos.reduce((soma, g) => soma + g.colunas.length, 0);
  return escalar((estreita ? DATA_FIXA_ESTREITA : MINIMO_DA_DATA) + n * MINIMO_DO_VALOR, fatorTexto) + VAO * (n + 1) + 2 * RECUO + (comAcoes ? LARGURA_DAS_ACOES + VAO : 0);
}

/** Na web, a coluna Data fica parada enquanto o resto da tabela rola na horizontal; no nativo ela rola junto. */
// shortcut: `sticky` só existe na web; no aparelho a data rola com a tabela, trocar por duas colunas alinhadas se fizer falta.
const DATA_FIXA = (Platform.OS === 'web' ? { position: 'sticky', left: 0, zIndex: 1 } : {}) as unknown as ViewStyle;

const falado = (nome: string, c: CelulaDoHistorico) => {
  const v = c.variacao;
  const depois = v.tipo === 'primeira' ? `; ${v.falado}` : v.falado ? `; desde a anterior, ${v.falado}` : '';
  return `${nome}: ${c.texto === SEM_DADO ? 'não medido' : c.texto}${depois}`;
};

interface Props {
  avaliacoes: AvaliacaoFisica[];
  /** Todas as do aluno quando `avaliacoes` são só as de um período: a variação da primeira linha é contra a anterior de verdade. */
  todasAsDatas?: AvaliacaoFisica[];
  /** Meta efetiva do peso do aluno (do registro de peso); sem ela, tudo neutro. */
  meta: MetaDoPeso | null | undefined;
  podeGravar: boolean;
  aoEditar: (a: AvaliacaoFisica) => void;
  aoExcluir: (a: AvaliacaoFisica) => void;
}

/**
 * Histórico em tabela (27/11, pedido do Gustavo): a mais recente em cima, uma coluna por medida em dois níveis (Peso · Braço
 * · Tronco · Coxa · Panturrilha, com a unidade no grupo), valor em mono e, embaixo, a variação desde a anterior ("▲ 0,5",
 * neutra; peso, cintura, abdômen e quadril na cor da meta do peso; zero "0,0" sem seta, sem anterior "Primeira"). "Mais recente" é selo ao lado da data e a observação, o
 * ⓘ no fim da coluna Data, todos na mesma linha (14/12). Algarismos tabulares na fonte do app, não a mono; medida sem valor é
 * um "—" só. Sem largura para as colunas, a tabela rola na horizontal com a coluna Data fixa (14/12; antes, um cartão por
 * avaliação). O "Comparar" fica no cabeçalho da tabela das datas da Evolução. Lápis e ⋯ (Excluir) só com
 * `ALUNO_SENSIVEL_ALTERAR`.
 */
export function HistoricoDeAvaliacoes({ avaliacoes, todasAsDatas = avaliacoes, meta, podeGravar, aoEditar, aoExcluir }: Props) {
  const { fatorTexto, modo, preferencias } = useTema();
  const barraFina = { dataSet: { rolagemFina: modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema' } } as object;
  const [todas, setTodas] = useState(false);
  const [menu, setMenu] = useState<AvaliacaoFisica | null>(null);
  const [largura, setLargura] = useState<number | null>(null);
  // Linha com o balão da observação aberto: sobe de camada (cada View da web empilha; as linhas de baixo pintariam por cima).
  const [comDica, setComDica] = useState<string | null>(null);
  const ordenadas = maisRecentesPrimeiro(avaliacoes);
  const maisRecente = ordenadas[0]?.id ?? null;
  const visiveis = todas ? ordenadas : ordenadas.slice(0, LINHAS_INICIAIS);
  // As colunas e a unidade dos títulos saem da lista inteira (não mudam ao abrir "Mostrar todas").
  const grupos = gruposDoHistorico(avaliacoes);
  const unidadesMistas = new Set(avaliacoes.map(unidadeDa)).size > 1;
  const linhas = visiveis.map((a) => ({ a, celulas: linhaDoHistorico(todasAsDatas, a, meta) }));
  const larguraMinima = larguraDaTabela(grupos, fatorTexto, podeGravar);
  const emTabela = largura !== null && largura >= larguraMinima;

  const data = (a: AvaliacaoFisica, estreita = false) => (
    <DataDaAvaliacao a={a} maisRecente={a.id === maisRecente} estreita={estreita} comUnidade={unidadesMistas} aoMudarDica={(aberta) => setComDica((atual) => (aberta ? a.id : atual === a.id ? null : atual))} />
  );
  const acoes = (a: AvaliacaoFisica) => {
    if (!podeGravar) return null;
    const d = dataParaTela(a.data);
    return (
      <View style={estilos.acoes}>
        <IconeBotao compacto Icone={Pencil} rotulo={`Editar avaliação de ${d}`} aoTocar={() => aoEditar(a)} />
        <IconeBotao compacto Icone={Ellipsis} rotulo={`Mais ações da avaliação de ${d}`} aoTocar={() => setMenu(a)} />
      </View>
    );
  };

  return (
    <View style={estilos.bloco}>
      <Texto variante="bloco" nivel={3}>Histórico</Texto>
      <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={comDica ? estilos.porCima : null}>
        {largura === null ? null : emTabela ? (
          <TabelaDoHistorico grupos={grupos} linhas={linhas} data={data} acoes={podeGravar ? acoes : null} comDica={comDica} />
        ) : (
          <ScrollView horizontal testID="historico-rolagem" {...barraFina}>
            <View style={{ width: larguraDaTabela(grupos, fatorTexto, podeGravar, true) }}>
              <TabelaDoHistorico grupos={grupos} linhas={linhas} data={data} acoes={podeGravar ? acoes : null} comDica={comDica} dataFixa />
            </View>
          </ScrollView>
        )}
      </View>
      {avaliacoes.length > LINHAS_INICIAIS ? (
        <Botao rotulo={todas ? 'Mostrar só as últimas' : `Mostrar todas (${avaliacoes.length})`} tipo="fantasma" aoTocar={() => setTodas((v) => !v)} />
      ) : null}
      {menu ? (
        <FolhaDeAcoes
          titulo={`Avaliação de ${dataParaTela(menu.data)}`}
          aoFechar={() => setMenu(null)}
          acoes={[{ rotulo: 'Excluir avaliação', detalhe: 'As medidas saem; o registro de peso continua.', Icone: Trash2, perigo: true, aoTocar: () => aoExcluir(menu) }]}
        />
      ) : null}
    </View>
  );
}

/**
 * Data, o selo "Mais recente" e o ⓘ da observação numa linha só (14/12): o ⓘ fica no fim da coluna, na mesma posição em
 * todas as linhas. O ⓘ só existe com observação (é o único conteúdo dele).
 */
function DataDaAvaliacao({ a, maisRecente, estreita, comUnidade, aoMudarDica }: {
  a: AvaliacaoFisica; maisRecente: boolean; estreita: boolean; comUnidade: boolean; aoMudarDica: (aberta: boolean) => void;
}) {
  const d = dataParaTela(a.data);
  const selo = maisRecente ? <View style={estreita ? null : estilos.noMeio}><Selo texto="Mais recente" pilula /></View> : null;
  const linha = (
    <View style={estilos.data}>
      <Texto style={[estilos.forte, estilos.tabular]} numberOfLines={1}>{d}</Texto>
      {estreita ? null : selo}
      {a.observacao ? <View style={estilos.dicaNoFim}><DicaDeTexto rotulo={`Observação de ${d}`} texto={a.observacao} aoMudar={aoMudarDica} /></View> : null}
    </View>
  );
  // Quem informou (quando não foi o profissional) e a unidade (quando a lista mistura) vão escritos embaixo da data.
  const origem = [origemDa(a) === 'ALUNO' ? 'Informado pelo aluno' : null, comUnidade ? `em ${rotuloDaUnidade(a)}` : null].filter(Boolean).join(' · ');
  // Estreita: a coluna Data fixa não comporta o selo ao lado (ela ocuparia metade da tela parada); ele desce para baixo da data.
  return (estreita && selo) || origem ? (
    <View style={estilos.dataEstreita}>
      {linha}
      {origem ? <Texto variante="pequeno">{origem}</Texto> : null}
      {estreita ? selo : null}
    </View>
  ) : linha;
}

function Variacao({ v }: { v: VariacaoCurta }) {
  const { cores } = useTema();
  return <Texto variante="pequeno" style={estilos.tabular} cor={corDaVariacao(v.tom, cores)}>{v.texto}</Texto>;
}

/**
 * Valor e, embaixo, a variação desde a anterior. Sem valor, um "—" só (a variação dele seria outro traço); a segunda linha
 * fica em branco, para o traço ficar na altura dos números das outras colunas.
 */
function Valor({ c }: { c: CelulaDoHistorico }) {
  const { cores } = useTema();
  const vazio = c.texto === SEM_DADO;
  return (
    <View style={estilos.aDireita} aria-hidden>
      <Texto style={estilos.tabular} cor={vazio ? cores.textoSuave : cores.texto}>{c.texto}</Texto>
      {vazio ? <Texto variante="pequeno"> </Texto> : <Variacao v={c.variacao} />}
    </View>
  );
}

type Linha = { a: AvaliacaoFisica; celulas: Record<string, CelulaDoHistorico> };

/**
 * A tabela larga. O react-native-web não tem `colspan`: cada grupo é uma caixa com o título por cima e as colunas dele
 * embaixo, e o corpo repete a mesma caixa (as bordas batem sem medir). O título do grupo sai da leitura; cada cabeçalho
 * de coluna tem o nome inteiro com a unidade ("Cintura (cm)").
 */
function TabelaDoHistorico({ grupos, linhas, data, acoes, comDica, dataFixa }: {
  grupos: Grupos; linhas: Linha[]; data: (a: AvaliacaoFisica, estreita?: boolean) => ReactNode; acoes: ((a: AvaliacaoFisica) => ReactNode) | null; comDica: string | null;
  /** Rolando na horizontal: a coluna Data fica parada, com o fundo da linha por baixo. */
  dataFixa?: boolean;
}) {
  const { cores, bordas, fatorTexto } = useTema();
  const minimoDaData = dataFixa ? { width: escalar(DATA_FIXA_ESTREITA, fatorTexto) } : { flex: 2, minWidth: escalar(MINIMO_DA_DATA, fatorTexto) };
  const fixa = (fundo: string) => (dataFixa ? [DATA_FIXA, { backgroundColor: fundo }] : null);
  return (
    <View role="table" accessibilityLabel="Histórico de avaliações" style={[estilos.tabela, { borderWidth: bordas.bloco, borderColor: cores.divisor }]}>
      <View role="row" style={[estilos.linha, estilos.cabecalho, { backgroundColor: cores.superficie3, borderColor: cores.bordaCampo, borderTopLeftRadius: RAIO - bordas.bloco, borderTopRightRadius: RAIO - bordas.bloco }]}>
        <View role="columnheader" style={[minimoDaData, fixa(cores.superficie3), estilos.celulaDaData, estilos.fundoDoCabecalho]}><Texto variante="secao">Data</Texto></View>
        {grupos.map((g) => (
          <View key={g.titulo} style={[estilos.grupo, { flex: g.colunas.length }]}>
            <View aria-hidden style={[estilos.tituloDoGrupo, { borderColor: cores.divisor }]}>
              <Texto variante="pequeno" numberOfLines={1} style={estilos.forte}>{g.titulo}</Texto>
            </View>
            <View style={estilos.colunasDoGrupo}>
              {g.colunas.map((c) => (
                <View key={c.chave} role="columnheader" aria-label={c.chave === 'peso' ? `${c.nome} (kg)` : g.titulo.endsWith(')') ? `${c.nome} ${g.titulo.slice(g.titulo.lastIndexOf('('))}` : c.nome} style={estilos.celula}>
                  <Texto variante="secao" numberOfLines={1} style={estilos.textoADireita}>{c.curto}</Texto>
                </View>
              ))}
            </View>
          </View>
        ))}
        {acoes ? <View role="columnheader" aria-label="Ações" style={estilos.colunaDasAcoes} /> : null}
      </View>
      {linhas.map(({ a, celulas }, i) => (
        <View key={a.id} role="row" style={[estilos.linha, i < linhas.length - 1 ? { borderBottomWidth: 1, borderColor: cores.divisor } : null, comDica === a.id ? estilos.porCima : null]}>
          <View role="cell" style={[minimoDaData, fixa(cores.superficie), estilos.celulaDaData]}>{data(a, dataFixa)}</View>
          {grupos.map((g) => (
            <View key={g.titulo} style={[estilos.colunasDoGrupo, { flex: g.colunas.length }]}>
              {g.colunas.map((c) => (
                <View key={c.chave} role="cell" aria-label={falado(c.nome, celulas[c.chave])} style={estilos.celula}>
                  <Valor c={celulas[c.chave]} />
                </View>
              ))}
            </View>
          ))}
          {acoes ? <View role="cell" style={estilos.colunaDasAcoes}>{acoes(a)}</View> : null}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  acoes: { flexDirection: 'row', flexShrink: 0, alignItems: 'center' },
  forte: { fontFamily: fontes.semi },
  // Algarismos tabulares na fonte do app (14/12; não a mono do `numerico`): os números alinham pela direita, coluna a coluna.
  tabular: { fontVariant: ['tabular-nums'] },
  data: { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', columnGap: espaco(1) },
  dicaNoFim: { marginLeft: 'auto' },
  noMeio: { alignSelf: 'center' },
  dataEstreita: { alignItems: 'flex-start', gap: 2 },
  // A célula da data vai até a borda esquerda da linha (o recuo da linha vira o dela): o fundo cobre o que rola por baixo.
  celulaDaData: { alignSelf: 'stretch', justifyContent: 'center', marginLeft: -RECUO, paddingLeft: RECUO },
  aDireita: { alignItems: 'flex-end' },
  textoADireita: { textAlign: 'right' },
  // Sem `overflow: hidden` (cortaria o balão da observação): o cabeçalho arredonda sozinho os cantos de cima.
  tabela: { borderWidth: BORDA_BLOCO, borderRadius: RAIO },
  porCima: { zIndex: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: VAO, paddingHorizontal: RECUO, paddingVertical: espaco(1), minHeight: 56 },
  cabecalho: { alignItems: 'flex-end', borderBottomWidth: 1, paddingTop: espaco(1), paddingBottom: espaco(0.75) },
  fundoDoCabecalho: { justifyContent: 'flex-end' },
  grupo: { gap: espaco(0.5), minWidth: 0 },
  // O fio embaixo do título mostra até onde vai o grupo (sem borda vertical entre as colunas).
  tituloDoGrupo: { borderBottomWidth: 1, paddingBottom: espaco(0.25), alignItems: 'center' },
  colunasDoGrupo: { flexDirection: 'row', alignItems: 'center', gap: VAO, minWidth: 0 },
  celula: { flex: 1, minWidth: MINIMO_DO_VALOR, alignItems: 'flex-end' },
  colunaDasAcoes: { width: LARGURA_DAS_ACOES, alignSelf: 'stretch', alignItems: 'flex-end', justifyContent: 'center' },
});
