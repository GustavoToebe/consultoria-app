import { router, useLocalSearchParams } from 'expo-router';
import { FileDown } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import { assistenteVisivel } from '../dominio/agente';
import { comColunaDasPerguntas, larguraDasPerguntas } from '../dominio/colunasDaAjuda';
import { respiroLateralDaTela } from '../dominio/larguraDoConteudo';
import { temPrimeirosPassos } from '../dominio/primeirosPassos';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco, LARGURA_LISTA, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { useContextoDosPassos } from '../treinador/painel/usePrimeirosPassos';
import { Botao } from '../ui/Botao';
import { Cabecalho } from '../ui/Cabecalho';
import { Campo } from '../ui/Campo';
import { EscolhaSuspensa } from '../ui/EscolhaSuspensa';
import { Vazio } from '../ui/Estados';
import { depoisDeFecharAsFolhas } from '../ui/historicoDasFolhas';
import { usePasseio } from '../ui/Passeio';
import { useRolagem } from '../ui/RolagemComTopo';
import { Tela } from '../ui/Tela';
import { Texto } from '../ui/Texto';
import { useAreaDaTela } from '../ui/useAreaDaTela';
import { useFaixaDeLargura } from '../ui/useFaixaDeLargura';
import { ALVO_DO_ARTIGO, alvoDoTopico, ArtigoDaAjuda, ResultadosDaBusca } from './ArtigoDaAjuda';
import { artigosDaAjuda, buscarNaAjuda, palavrasDaBusca, PERGUNTAS, textoDoResultado, type ResultadoDaBusca } from './busca';
import { ColunaDasPerguntas } from './ColunaDasPerguntas';
import { GUIAS, secoesDoGuia, textoDoItem, type Publico, type SecaoGuia } from './conteudo';
import { IndiceDaAjuda, NestaPagina, type EntradaDoIndice } from './NavegacaoDaAjuda';
import { PaginaInicialDaAjuda } from './PaginaInicialDaAjuda';
import { useTutorial } from './ProvedorDoTutorial';
import { useTopicoVisivel } from './useTopicoVisivel';
import { VIDEOS_DA_AJUDA, type VideosDaAjuda } from './videos';

/**
 * Colunas da Ajuda no PC, medidas na área ao lado do menu: índice (só com um assunto aberto, 11/12) | coluna principal |
 * (área a partir de 1760 px, `comColunaDasPerguntas`) Perguntas frequentes. O conjunto ocupa a área toda (cabeçalho e corpo
 * na mesma largura, 28/11): na página inicial, sem o índice, a grade dos assuntos preenche a coluna principal; no artigo, o grupo artigo (largura de leitura) + "Nesta página" fica centrado
 * nela, com a sobra em margens iguais dos dois lados (texto corrido para em ~72 caracteres de propósito).
 */
const LARGURA_DO_INDICE = 260;
const LARGURA_DA_NESTA_PAGINA = 240;
/** Coluna do artigo: o texto corrido para em ~72 caracteres (`LARGURA_TEXTO_CORRIDO`) e a coluna, em 760. */
const LARGURA_DE_LEITURA = 760;
const MINIMO_DA_LEITURA = 520;
const VAO = espaco(3);
/** Abaixo disto o índice vira o seletor "Assunto" no topo (celular, tablet em pé). */
const LIMITE_DO_INDICE = LARGURA_DO_INDICE + VAO + MINIMO_DA_LEITURA;
/** A partir disto cabe o "Nesta página" à direita do artigo (1280 de janela com o menu aberto fica abaixo). */
const LIMITE_DA_NESTA_PAGINA = LARGURA_DO_INDICE + VAO + 640 + VAO + LARGURA_DA_NESTA_PAGINA;
/** Grupo centrado do artigo: a busca, o artigo e, quando cabe, "Nesta página" ao lado. */
const LARGURA_DO_ARTIGO_COM_NESTA = LARGURA_DE_LEITURA + VAO + LARGURA_DA_NESTA_PAGINA;
/** Quanto tempo o tópico pedido fica destacado. */
const DURACAO_DO_DESTAQUE = 2000;

/** Página inicial ("Começar a usar"): sem `?secao=` no endereço. */
const INICIO = 'comecar';

/**
 * Ajuda de cada área (o mesmo componente para treinador e aluno, cada um com o seu guia), em formato de documentação:
 * índice dos assuntos à esquerda (com um assunto aberto; na página inicial, a grade dos assuntos), o artigo do assunto no meio e "Nesta página" (os tópicos, com o que está à vista
 * destacado) à direita. O assunto e o tópico moram no endereço (`?secao=<id>&topico=<id>`, o "Saiba mais" do ⓘ do
 * cabeçalho, `dominio/ajudaDaTela`); sem `secao`, a página inicial "Começar a usar". A busca, no topo, lista os tópicos
 * que casam, com o trecho, e Enter abre o primeiro. Com área a partir de 1760 px as perguntas frequentes saem do índice e da
 * grade e ficam numa coluna à direita, em sanfona, que a busca filtra junto com os assuntos. `videos` só muda no teste.
 */
export function TelaAjuda({ publico, videos = VIDEOS_DA_AJUDA }: { publico: Publico; videos?: VideosDaAjuda }) {
  const { width } = useWindowDimensions();
  const folga = width >= LARGURA_MENU_LATERAL ? espaco(3.5) : undefined;
  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA} folga={folga}>
      <CorpoDaAjuda publico={publico} videos={videos} folga={folga} />
    </Tela>
  );
}

/** Dentro da `Tela`: só aqui o `useRolagem` enxerga a rolagem da tela. */
function CorpoDaAjuda({ publico, videos, folga }: { publico: Publico; videos: VideosDaAjuda; folga: number | undefined }) {
  const guia = GUIAS[publico];
  const { cicloHabilitado, cicloPeloSexo, retornoHabilitado, vitrineHabilitada, lojaHabilitada, marketplaceHabilitado, contratosHabilitados, agenteHabilitado, googleAgendaHabilitado, emailDominioProprioHabilitado, whatsappHabilitado, pode } = useSessao();
  const contextoDosPassos = useContextoDosPassos();
  const { rever } = usePasseio();
  const { width: larguraDaJanela } = useWindowDimensions();
  // No celular o passo da Conta aponta o avatar do Início (a Conta saiu da barra): o Início precisa estar montado para o passeio achar o alvo.
  const conhecerOMenu = () => {
    if (publico === 'aluno' && larguraDaJanela < LARGURA_MENU_LATERAL) router.navigate('/aluno');
    rever();
  };
  const { rolarAte } = useRolagem();
  // O tutorial abre no painel do layout (`ProvedorDoTutorial`), que continua aberto enquanto os passos trocam de tela.
  const tutorial = useTutorial();
  const [busca, setBusca] = useState('');
  const { largura, aoMedir } = useFaixaDeLargura();
  const { faixa } = useAreaDaTela();
  const campo = useRef<TextInput>(null);
  // As colunas laterais (índice e perguntas) grudam e rolam por dentro sem passar da altura da principal (`useColunaLateral`).
  const [alturaDaPrincipal, setAlturaDaPrincipal] = useState<number | undefined>(undefined);
  const [alturaDoArtigo, setAlturaDoArtigo] = useState<number>();

  // Textos como a tela mostra (sem a frase do ciclo, sem as seções das chaves desligadas): a busca procura no que se vê.
  const secoes: SecaoGuia[] = secoesDoGuia(guia, retornoHabilitado, vitrineHabilitada, lojaHabilitada, contratosHabilitados, assistenteVisivel(agenteHabilitado, pode), marketplaceHabilitado,
    { googleAgenda: googleAgendaHabilitado, dominioDeEmail: emailDominioProprioHabilitado, whatsapp: whatsappHabilitado, ciclo: cicloHabilitado && (publico !== 'aluno' || cicloPeloSexo), whatsappConversas: pode('WHATSAPP_CONVERSAS_VER') })
    .map((s) => ({ ...s, itens: s.itens.map((i) => ({ ...i, texto: textoDoItem(i.texto, cicloHabilitado && (publico !== 'aluno' || cicloPeloSexo)) })) }));
  const todos = artigosDaAjuda(secoes, guia.perguntas);
  // Com área a partir de 1760 px as perguntas vão para a coluna à direita (nem no índice, nem na grade, nem na lista da
  // busca). A área é a largura útil medida mais o recuo da `Tela` (o mesmo que ela aplica, `respiroLateralDaTela`).
  const recuo = respiroLateralDaTela(faixa, folga) ?? espaco(2);
  const perguntas = comColunaDasPerguntas(largura, recuo) ? todos.find((a) => a.id === PERGUNTAS) ?? null : null;
  const artigos = perguntas ? todos.filter((a) => a !== perguntas) : todos;
  const comPrimeirosPassos = publico === 'aluno' || temPrimeirosPassos(contextoDosPassos);

  // O endereço é o dono do assunto aberto: seção que não existe nesta área (ou desligada) abre a página inicial.
  const { secao, topico } = useLocalSearchParams<{ secao?: string; topico?: string }>();
  const artigo = typeof secao === 'string' ? artigos.find((a) => a.id === secao) ?? null : null;
  const topicoPedido = artigo && typeof topico === 'string' && artigo.topicos.some((t) => t.id === topico) ? topico : null;
  const atual = artigo?.id ?? INICIO;
  const perguntaPedida = perguntas && secao === PERGUNTAS && typeof topico === 'string' && perguntas.topicos.some((t) => t.id === topico) ? topico : null;

  // O tópico pedido fica destacado por um instante; cada pedido novo no endereço destaca de novo.
  const pedido = `${atual}#${topicoPedido ?? ''}`;
  const [pedidoVisto, setPedidoVisto] = useState(pedido);
  const [destaque, setDestaque] = useState<string | null>(topicoPedido);
  if (pedidoVisto !== pedido) {
    setPedidoVisto(pedido);
    setDestaque(topicoPedido);
  }
  useEffect(() => {
    if (!destaque) return undefined;
    const t = setTimeout(() => setDestaque(null), DURACAO_DO_DESTAQUE);
    return () => clearTimeout(t);
  }, [destaque]);
  const buscando = palavrasDaBusca(busca).length > 0;
  // O conteúdo só existe depois da primeira medida: o deep-link rola quando ele aparece.
  const medido = largura > 0;
  // Trocar de assunto leva ao topo do artigo; com tópico, ao tópico. Só a rolagem é efeito. Ao abrir a tela, só o tópico
  // pedido rola: rolar até o topo do artigo escondia o título e a busca e animava a página logo depois de carregar.
  const jaAbriu = useRef(false);
  useEffect(() => {
    if (!medido) return;
    if (jaAbriu.current || topicoPedido) rolarAte([topicoPedido ? alvoDoTopico(topicoPedido) : ALVO_DO_ARTIGO]);
    jaAbriu.current = true;
  }, [atual, topicoPedido, medido, rolarAte]);

  const resultados = buscarNaAjuda(artigos, busca);
  const achadas = perguntas && buscando ? new Set(buscarNaAjuda([perguntas], busca).map((r) => r.topicoId)) : null;
  const totalAchado = resultados.length + (achadas?.size ?? 0);
  const lateral = largura >= LIMITE_DO_INDICE;
  // Na página inicial a grade dos assuntos já é o índice (11/12): a lista da esquerda só existe com um assunto aberto.
  const comIndice = lateral && !!artigo;
  const comNestaPagina = !!artigo && !buscando && largura >= LIMITE_DA_NESTA_PAGINA;
  const visivel = useTopicoVisivel(artigo?.topicos.map((t) => t.id) ?? [], comNestaPagina);

  const abrir = (id: string, topicoId?: string) => {
    setBusca('');
    if (id === atual && topicoId && topicoId === topicoPedido) {
      // O mesmo tópico de novo (o endereço não muda): rola e destaca sem passar pelo endereço.
      setDestaque(topicoId);
      rolarAte([alvoDoTopico(topicoId)]);
      return;
    }
    router.setParams({ secao: id === INICIO ? undefined : id, topico: topicoId });
  };
  const abrirResultado = (r: ResultadoDaBusca) => abrir(r.artigoId, r.topicoId);
  const limpar = () => {
    setBusca('');
    campo.current?.focus();
  };

  const entradas: EntradaDoIndice[] = [{ id: INICIO, rotulo: 'Começar a usar' }, ...artigos.map((a) => ({ id: a.id, rotulo: a.titulo, quantos: a.topicos.length }))];

  const conteudo = buscando ? (
    <View style={estilos.resultados}>
      {resultados.length ? <ResultadosDaBusca resultados={resultados} aoAbrir={abrirResultado} /> : achadas?.size ? (
        <Texto variante="suave">Nenhum assunto com essa palavra; veja as perguntas frequentes ao lado.</Texto>
      ) : (
        <Vazio titulo="Nenhum resultado" texto="Tente outra palavra, um sinônimo ou o nome da tela." acao={{ rotulo: 'Limpar busca', aoTocar: limpar }} />
      )}
    </View>
  ) : artigo ? (
    <View style={estilos.artigoENestaPagina}>
      <View style={estilos.leitura} onLayout={(e) => setAlturaDoArtigo(e.nativeEvent.layout.height)}>
        <ArtigoDaAjuda artigo={artigo} videos={videos[publico][artigo.id]} destaque={destaque} />
      </View>
      {comNestaPagina ? (
        <NestaPagina largura={LARGURA_DA_NESTA_PAGINA} teto={alturaDoArtigo} topicos={artigo.topicos} atual={Math.min(visivel.atual, artigo.topicos.length - 1)}
          aoEscolher={(i) => {
            visivel.marcar(i);
            rolarAte([alvoDoTopico(artigo.topicos[i].id)]);
          }} />
      ) : null}
    </View>
  ) : (
    <PaginaInicialDaAjuda publico={publico} guia={guia} artigos={artigos} comPrimeirosPassos={comPrimeirosPassos}
      aoTutorial={tutorial.abrir} aoConhecerOMenu={conhecerOMenu} aoAbrir={(id) => abrir(id)} />
  );

  // No artigo, a busca e o conteúdo formam um grupo centrado na coluna principal (a largura não muda ao buscar: a busca
  // não pula de lugar enquanto se digita). Na página inicial, a coluna toda.
  const grupo = artigo ? [estilos.grupo, { maxWidth: largura >= LIMITE_DA_NESTA_PAGINA ? LARGURA_DO_ARTIGO_COM_NESTA : LARGURA_DE_LEITURA }] : null;

  return (
    <View onLayout={aoMedir}>
      <View testID="bloco-da-ajuda" style={estilos.conjunto}>
        <Cabecalho titulo="Ajuda" descricao={guia.introducao} />
        {largura === 0 ? null : (
          <View style={lateral ? estilos.colunas : estilos.pilha}>
            {comIndice ? <IndiceDaAjuda largura={LARGURA_DO_INDICE} entradas={entradas} atual={atual} aoEscolher={(id) => abrir(id)} teto={alturaDaPrincipal} /> : null}
            {/* A busca fica sempre no mesmo lugar da árvore: trocar de índice para seletor não tira o foco de quem digita. */}
            <View testID="principal-da-ajuda" style={estilos.principal} onLayout={(e) => setAlturaDaPrincipal(e.nativeEvent.layout.height)}>
              <View style={[estilos.empilhado, grupo]}>
                <View style={estilos.topo}>
                  <View style={estilos.busca}>
                    <Campo ref={campo} rotulo="Buscar na ajuda" valor={busca} aoMudar={setBusca} placeholder="Palavra de um assunto, tela ou botão"
                      autoCorrect={false} inputMode="search" enterKeyHint="search" returnKeyType="search"
                      onSubmitEditing={() => { if (resultados[0]) abrirResultado(resultados[0]); }} />
                  </View>
                  {Platform.OS === 'web' ? (
                    <Botao rotulo="Abrir o guia (PDF)" rotuloAcessivel={`Abrir o guia (PDF): ${guia.titulo.toLowerCase()}`} tipo="secundario" Icone={FileDown}
                      aoTocar={() => void Linking.openURL(`/guias/${guia.arquivoPdf}`)} />
                  ) : null}
                </View>
                {/* O número de resultados é anunciado ao leitor de tela enquanto a pessoa digita. */}
                <View accessibilityLiveRegion="polite" aria-live="polite">
                  {buscando ? <Texto variante="suave" numerico>{textoDoResultado(totalAchado)}</Texto> : null}
                </View>
                {/* No celular a lista abre numa Folha: gravar o assunto no endereço com ela aberta seria desfeito pelo fechar. */}
                {!lateral ? (
                  <EscolhaSuspensa rotulo="Assunto" titulo="Assuntos da ajuda" valor={atual} rotuloDaBusca="Buscar assunto" textoVazio="Nenhum assunto encontrado."
                    opcoes={entradas.map((e) => ({ valor: e.id, rotulo: e.rotulo, detalhe: e.quantos === undefined ? undefined : `${e.quantos} ${e.quantos === 1 ? 'tópico' : 'tópicos'}` }))}
                    aoMudar={(id) => depoisDeFecharAsFolhas(() => abrir(id))} />
                ) : null}
                {conteudo}
              </View>
            </View>
            {perguntas ? <ColunaDasPerguntas artigo={perguntas} largura={larguraDasPerguntas(largura)} achadas={achadas} pedida={perguntaPedida} teto={alturaDaPrincipal} /> : null}
          </View>
        )}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  conjunto: { width: '100%', gap: espaco(3) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO },
  pilha: { gap: espaco(3) },
  principal: { flex: 1, minWidth: 0 },
  empilhado: { gap: espaco(2) },
  grupo: { width: '100%', alignSelf: 'center' },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1.5) },
  busca: { flexGrow: 1, flexBasis: 280, maxWidth: LARGURA_DE_LEITURA },
  artigoENestaPagina: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO },
  leitura: { flex: 1, minWidth: 0, maxWidth: LARGURA_DE_LEITURA },
  // A lista da busca acompanha a largura do campo, logo abaixo dele.
  resultados: { maxWidth: LARGURA_DE_LEITURA },
});
