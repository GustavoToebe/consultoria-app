import { Navigator, router, usePathname, type Href } from 'expo-router';
import { createContext, useContext, useEffect, useLayoutEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { PlanoResumo, TipoPlano } from '../../api/tipos';
import { rotuloDaPasta, subtituloVisivel } from '../../dominio/cabecalhoDoEditor';
import { ROTULO_DO_TIPO } from '../../dominio/editorDaPasta';
import { avisoDoPlanoDoAluno, tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { useRolagem } from '../../ui/RolagemComTopo';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { AtualizacaoDoPlano } from './AtualizacaoDoPlano';
import { useResumoNaSessao } from './cacheDosPlanos';
import { useDuasColunas } from './ColunasDoEditor';
import { SeletorDePlanosDaPasta } from './SeletorDePlanosDaPasta';
import { chaveDoItem, lerItem, limparSessaoDaPasta, planoDoCaminho, rolagemDe, useItensDaSessao } from './sessaoDaPasta';
import { TelaDoEditor, useCabecalhoUnico } from './TelaDoEditor';
import { trilhaDoPlano } from './trilha';
import { descartarItemDaPasta, falhaDoItemDaPasta, salvarItemDaPasta } from './usePlanoEditor';

/**
 * Moldura dos editores do plano do aluno (pedido de 11/12, "troca sem piscar"): o layout do treinador a põe em volta da rota
 * quando ela é um `…/[id]/editar` de treino, dieta ou mobilidade (`MolduraDosEditores`), e ela NÃO desmonta na troca entre
 * os três. (Um grupo de rotas `(editor-do-aluno)` com layout próprio quebrava o endereço no Expo Router 57: o treino aberto
 * virava `/treinador/dietas/<id>/editar?id=…` no primeiro ajuste de estado, e o recarregar abria a dieta.)
 * Ela desenha a `TelaDoEditor` (rolagem, colunas), o `Cabecalho` (trilha, título, ações) e o `SeletorDePlanosDaPasta`,
 * sempre do mesmo tipo e no mesmo lugar: só a área de conteúdo (a rota) troca, e trilha, título e ações mudam no lugar.
 * O editor aberto publica aqui o que é dele (título, trilha, o plano, as ações) pelo `usePublicarNoTopo`; enquanto o
 * destino carrega, o topo mostra o provisório (o resumo do plano já conhecido das listas da pasta) e as ações de antes
 * invisíveis e inertes (guardam o lugar sem mostrar o rótulo do outro plano, como "Publicar treino" na dieta). O cartão da atualização da pasta também mora aqui (mesmo aluno e pasta: não busca de novo).
 */

type PropsDoCabecalho = ComponentProps<typeof Cabecalho>;

/** O que o editor aberto publica no topo da moldura. */
export interface QuadroDoTopo {
  tipo: TipoPlano | null;
  cabecalho: PropsDoCabecalho;
  /** O plano aberto (ou o resumo provisório do destino); o seletor só aparece com pasta. */
  plano: PlanoResumo | null;
  /** Nulo enquanto o editor do destino carrega: as ações ficam apagadas e o seletor não pergunta nada ao trocar. */
  editor: ComponentProps<typeof SeletorDePlanosDaPasta>['editor'];
  /** A barra de ações (conferir, estado, salvar), na faixa do título (web larga) ou na barra (celular). */
  acoes: ReactNode;
  colunas: boolean;
  tresDesde: 'larga' | 'ultralarga';
  /** Largura medida da faixa do título (web larga): o editor decide o arranjo da barra (`arranjoDaBarra`). */
  largura: number | null;
}

const VAZIO: QuadroDoTopo = {
  tipo: null, cabecalho: {}, plano: null, editor: null, acoes: null, colunas: true, tresDesde: 'ultralarga', largura: null,
};

/** Guarda fora do React, lido só pelo topo (`useSyncExternalStore`): publicar não redesenha a área de conteúdo. */
function criarQuadro() {
  let atual = VAZIO;
  const ouvintes = new Set<() => void>();
  return {
    ler: () => atual,
    publicar: (parcial: Partial<QuadroDoTopo>) => {
      atual = { ...atual, ...parcial };
      for (const ouvir of ouvintes) ouvir();
    },
    inscrever: (ouvir: () => void) => {
      ouvintes.add(ouvir);
      return () => { ouvintes.delete(ouvir); };
    },
  };
}
type Quadro = ReturnType<typeof criarQuadro>;

const ROTA_DE_EDITOR = /^(treinos|dietas|mobilidades)\/\[id\]\/editar$/;

const ContextoDaMoldura = createContext<Quadro | null>(null);

export { planoDoCaminho, useEstadoDaAba } from './sessaoDaPasta';

/** Web: tira as ações velhas do Tab e do leitor de tela enquanto o destino carrega (`inert`). */
function inerteNaWeb(no: unknown) {
  if (Platform.OS === 'web' && no && typeof (no as HTMLElement).setAttribute === 'function') (no as HTMLElement).setAttribute('inert', '');
}

/**
 * No layout do treinador, em volta do `<Slot />`: a moldura só nas rotas `editar` dos planos do aluno; entre elas, fica. Decide pela
 * rota do navegador, não pelo endereço: ele muda um quadro depois, e a tela seguinte montava dentro da moldura e de novo fora dela
 * (Configurações, que tem navegador próprio, perdia o item aberto).
 */
export function MolduraDosEditores({ children }: { children: ReactNode }) {
  const { state } = Navigator.useContext();
  return ROTA_DE_EDITOR.test(state.routes[state.index]?.name ?? '') ? <MolduraDoEditor>{children}</MolduraDoEditor> : <>{children}</>;
}

/** A moldura: monta uma vez e recebe a rota (`<Slot />`) como conteúdo. */
export function MolduraDoEditor({ children }: { children: ReactNode }) {
  const [quadro] = useState(criarQuadro);
  const q = useSyncExternalStore(quadro.inscrever, quadro.ler, quadro.ler);
  usePendentesDaPastaNaGuarda();
  const unico = useCabecalhoUnico();
  const rota = planoDoCaminho(usePathname());
  const tipoDaRota = rota?.tipo ?? q.tipo;
  // No quadro da troca, o publicado ainda é o do editor que saiu: vale o resumo do destino (as listas da pasta, que o seletor
  // já leu) e, sem ele, o de antes (mesmo aluno e pasta). Nunca nulo no meio da troca: o seletor e o cartão da atualização
  // não desmontam (o indicador desliza e nada é buscado de novo).
  const resumoDaRota = useResumoNaSessao(rota?.tipo ?? 'treino', rota?.id);
  const plano = q.plano && q.tipo === tipoDaRota ? q.plano : resumoDaRota ?? q.plano;
  const carregando = q.editor === null;
  const seletor = plano?.pastaId && tipoDaRota ? <SeletorDePlanosDaPasta tipo={tipoDaRota} plano={plano} editor={q.editor} compacto={!unico} /> : null;
  const acoes = q.acoes && carregando
    ? <View ref={inerteNaWeb} pointerEvents="none" aria-hidden style={estilos.acoesVelhas}>{q.acoes}</View>
    : q.acoes;
  const cabecalho = unico ? (
    // Sobe de camada (o ⓘ abre o balão por cima da configuração, que vem depois na página).
    <View style={estilos.topo} onLayout={(ev) => {
      const largura = Math.round(ev.nativeEvent.layout.width);
      if (largura !== quadro.ler().largura) quadro.publicar({ largura });
    }}>
      <Cabecalho {...q.cabecalho} setaNaTrilha acoesNaLinha acoes={acoes} meio={seletor} />
    </View>
  ) : <Cabecalho {...q.cabecalho} />;
  const barra = unico ? null : (
    <View style={estilos.barra}>
      {seletor ? <View style={estilos.linhaDoSeletor}>{seletor}</View> : null}
      {acoes}
    </View>
  );
  // Plano de uma pasta: lê a atualização sem perder o rascunho (reunião de 30/10). Mesmo aluno e pasta na troca: fica montado.
  const atualizacao = plano?.pastaId ? <AtualizacaoDoPlano cartao alunoId={plano.alunoId} pastaId={plano.pastaId} /> : null;
  return (
    <ContextoDaMoldura.Provider value={quadro}>
      <TelaDoEditor colunas={q.colunas} tresDesde={q.tresDesde} cabecalhoRola cabecalho={cabecalho} barra={barra}>
        {atualizacao}
        {children}
      </TelaDoEditor>
    </ContextoDaMoldura.Provider>
  );
}

/**
 * Sessão da pasta (18/12): cada plano com alteração não salva, montado ou não, é uma entrada na guarda de saída, com o
 * rótulo do tipo para a pergunta mostrar uma linha por item ("Salvar rascunho" rejeita com o motivo). Sair dos editores
 * (a moldura desmonta) apaga a sessão.
 */
function usePendentesDaPastaNaGuarda() {
  const { registrar } = useSaidaGuardada();
  const pendentes = useItensDaSessao().filter((i) => i.pendente).map((i) => chaveDoItem(i.tipo, i.id)).join(',');
  useEffect(() => {
    if (!pendentes) return;
    const soltar = pendentes.split(',').map((chave) => {
      const item = lerItem(chave);
      const rotulo = item ? ROTULO_DO_TIPO[item.tipo] : 'Plano';
      const salvar = () => salvarItemDaPasta(chave).then((ok) => {
        if (!ok) throw new Error(falhaDoItemDaPasta(chave) ?? 'Não deu para salvar. Confira o título e as datas.');
        return true;
      });
      return registrar(`pasta:${chave}`, salvar, () => ({ nome: lerItem(chave)?.plano.titulo ?? null, item: rotulo, alteracoes: lerItem(chave)?.alteracoes }), () => descartarItemDaPasta(chave));
    });
    return () => { for (const f of soltar) f(); };
  }, [pendentes, registrar]);
  useEffect(() => () => limparSessaoDaPasta(), []);
}

/**
 * Publica no topo da moldura a cada desenho (antes da pintura: o topo nunca aparece com o editor anterior). Ao sair, o
 * editor deixa de existir para o topo (`editor: null`), e o próximo publica no mesmo quadro.
 */
export function usePublicarNoTopo(parcial: Partial<QuadroDoTopo>) {
  const quadro = useContext(ContextoDaMoldura);
  useLayoutEffect(() => {
    quadro?.publicar(parcial);
  });
  useLayoutEffect(() => () => quadro?.publicar({ editor: null }), [quadro]);
}

/** A largura da faixa do título, medida pela moldura (nula até medir ou fora dela). Só redesenha quando ela muda. */
export function useLarguraDoTopo(): number | null {
  const quadro = useContext(ContextoDaMoldura);
  const ler = () => quadro?.ler().largura ?? null;
  return useSyncExternalStore(quadro?.inscrever ?? semInscricao, ler, ler);
}
const semInscricao = () => () => undefined;

interface PropsDoConteudo {
  colunas?: boolean;
  tresDesde?: 'larga' | 'ultralarga';
  children: ReactNode;
}

/**
 * A área de conteúdo de um editor do aluno dentro da moldura (o layout das rotas `editar` sempre a monta). A rolagem é da
 * moldura e não desmonta: ao sair, guarda onde o plano estava (sessão da pasta, 18/12); ao montar, volta lá, ou ao início
 * num plano ainda não aberto nesta pasta.
 */
export function ConteudoDaMoldura({ colunas = true, tresDesde = 'ultralarga', children }: PropsDoConteudo) {
  const quadro = useContext(ContextoDaMoldura);
  const { rolarAoInicio, rolarPara, posicao } = useRolagem();
  // O plano desta área, lido ao montar: ao desmontar, o endereço já é o do destino.
  const rota = planoDoCaminho(usePathname());
  const [chave] = useState(() => (rota ? chaveDoItem(rota.tipo, rota.id) : null));
  useLayoutEffect(() => {
    quadro?.publicar({ colunas, tresDesde });
  }, [quadro, colunas, tresDesde]);
  useEffect(() => {
    const y = chave ? rolagemDe(chave) : undefined;
    if (!y) {
      rolarAoInicio();
      return;
    }
    // O conteúdo de baixo (colunas medidas, editor que termina de montar) chega aos poucos: tenta a cada quadro até
    // chegar ao ponto ou passar 3 s (por tempo, não por quadros: com a máquina ocupada os quadros passam antes do conteúdo chegar); antes disso a página ainda é curta e a rolagem para no fim dela.
    const inicio = Date.now();
    let seguinte = 0;
    const tentar = () => {
      rolarPara(y);
      if (Math.abs(posicao() - y) > 2 && Date.now() - inicio < 3000) seguinte = requestAnimationFrame(tentar);
    };
    tentar();
    return () => cancelAnimationFrame(seguinte);
  }, [chave, rolarAoInicio, rolarPara, posicao]);
  return <View style={estilos.conteudo}>{children}</View>;
}

const DESCRICAO: Record<TipoPlano, string> = {
  treino: 'Monte as sessões, os exercícios e as séries em rascunho. O aluno só vê o que você publica, e cada publicação vira uma versão.',
  dieta: 'Monte as refeições, os alimentos e a suplementação em rascunho. O aluno só vê o que você publica, e cada publicação vira uma versão.',
  mobilidade: 'Monte os itens de alongamento e mobilidade, com prescrição e vídeo, em rascunho. O aluno só vê o que você publica e marca o que fez.',
};
const GENERICO: Record<TipoPlano, string> = { treino: 'Plano de treino', dieta: 'Plano de dieta', mobilidade: 'Plano de mobilidade' };

/**
 * Trilha, título, subtítulo e volta do editor do plano do aluno (10/12, o arranjo do treino do aluno): a frase "Este … é só
 * deste aluno" mora no ⓘ do título, a pasta é um passo da trilha pelo período e o nome do plano só aparece quando diz algo
 * além do título. Sem o plano (aberto direto pelo endereço, ainda carregando), o título genérico e a volta à lista.
 */
export function cabecalhoDoPlanoDoAluno(
  tipo: TipoPlano,
  plano: PlanoResumo | null,
  nomeDoAluno: string | null,
  pasta: { href: Href; voltar: () => void } | null,
): PropsDoCabecalho {
  if (!plano) return { titulo: GENERICO[tipo], voltar: '/treinador/alunos' };
  const titulo = tituloDoPlanoDoAluno(tipo, nomeDoAluno);
  return {
    titulo,
    descricao: `${DESCRICAO[tipo]} ${avisoDoPlanoDoAluno(tipo)}`,
    trilha: trilhaDoPlano(false, plano.alunoId, titulo, pasta ? { rotulo: rotuloDaPasta({ inicio: plano.inicio, fim: plano.fim }), href: pasta.href, aoTocar: pasta.voltar } : undefined),
    subtitulo: subtituloVisivel(titulo, plano.titulo),
    voltar: pasta?.href ?? `/treinador/alunos/${plano.alunoId}`,
    aoVoltar: pasta?.voltar,
  };
}

/** Espera antes do esqueleto: carga curta não pisca um esqueleto que some logo. */
const ESPERA_DO_ESQUELETO = 200;

/**
 * O editor do aluno enquanto o plano não chegou (sem nada no cache): o topo com o provisório e, só depois de ~200 ms, o
 * esqueleto no formato do editor de destino; se a leitura falhar, o erro com "Tentar de novo".
 */
export function EditorCarregando({ tipo, plano, cabecalho, erro, tentarDeNovo, colunas = true, tresDesde = 'ultralarga' }: {
  tipo: TipoPlano;
  plano: PlanoResumo | null;
  cabecalho: PropsDoCabecalho;
  erro: unknown;
  tentarDeNovo: () => void;
  colunas?: boolean;
  tresDesde?: 'larga' | 'ultralarga';
}) {
  usePublicarNoTopo({ tipo, cabecalho, plano, editor: null });
  return (
    <ConteudoDaMoldura colunas={colunas} tresDesde={tresDesde}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={tentarDeNovo}
        acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <EsqueletoDoEditor tipo={tipo} />}
    </ConteudoDaMoldura>
  );
}

const NOME_DO_ESQUELETO: Record<TipoPlano, string> = { treino: 'Carregando o treino…', dieta: 'Carregando a dieta…', mobilidade: 'Carregando a mobilidade…' };

/**
 * Esqueleto no formato do editor de destino (nunca o genérico): a faixa da Configuração do plano e, em duas colunas, a
 * lista à esquerda e o item aberto à direita (na dieta, a faixa do total do dia acima; no treino, as abas das sessões).
 * Formas sólidas na `superficie2`, sem mudar de tamanho; pulsa devagar, parado com "Reduzir animações".
 */
export function EsqueletoDoEditor({ tipo, espera = ESPERA_DO_ESQUELETO }: { tipo: TipoPlano; espera?: number }) {
  const { cores } = useTema();
  const duas = useDuasColunas();
  const reduzido = useMovimentoReduzido();
  const [visivel, setVisivel] = useState(espera <= 0);
  useEffect(() => {
    if (espera <= 0) return;
    const relogio = setTimeout(() => setVisivel(true), espera);
    return () => clearTimeout(relogio);
  }, [espera]);
  if (!visivel) return null;
  const bloco = { backgroundColor: cores.superficie2, borderRadius: 8 };
  const cartao = [estilos.cartao, { borderColor: cores.divisor, backgroundColor: cores.superficie }];
  const linhas = (n: number) => Array.from({ length: n }, (_, i) => <View key={i} style={[bloco, estilos.linha, { width: `${90 - i * 12}%` }]} />);
  const lista = (
    <View style={[cartao, duas ? estilos.lista : null]}>
      {Array.from({ length: duas ? 5 : 3 }, (_, i) => <View key={i} style={[bloco, estilos.item]} />)}
    </View>
  );
  const aberto = <View style={[cartao, estilos.aberto]}><View style={[bloco, estilos.tituloDoItem]} />{linhas(4)}</View>;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={NOME_DO_ESQUELETO[tipo]} style={[estilos.esqueleto, reduzido ? null : estilos.pulsando]}>
      {/* A faixa recolhida da Configuração do plano. */}
      <View style={[cartao, estilos.faixa]}><View style={[bloco, estilos.tituloDaFaixa]} /><View style={[bloco, estilos.resumoDaFaixa]} /></View>
      {tipo === 'treino' ? <View style={estilos.abas}>{[0, 1, 2].map((i) => <View key={i} style={[bloco, estilos.aba]} />)}</View> : null}
      {tipo === 'dieta' ? <View style={[cartao, estilos.total]}>{[0, 1, 2, 3].map((i) => <View key={i} style={[bloco, estilos.numero]} />)}</View> : null}
      {duas ? <View style={estilos.colunas}>{lista}{aberto}</View> : <>{lista}{aberto}</>}
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { zIndex: 2 },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  linhaDoSeletor: { flexBasis: '100%' },
  acoesVelhas: { opacity: 0, maxWidth: '100%', flexGrow: 1 },
  // `flexGrow` (editor vazio até a base, 11/12): repassa a sobra da `TelaDoEditor` ao editor, que a dá ao bloco que cresce.
  conteudo: { gap: espaco(3), flexGrow: 1 },
  esqueleto: { gap: espaco(3) },
  // Pulso de opacidade pelo CSS (web): sem Reanimated aqui, e nada se move.
  pulsando: Platform.OS === 'web' ? ({ animationKeyframes: [{ '0%': { opacity: 1 }, '50%': { opacity: 0.55 }, '100%': { opacity: 1 } }], animationDuration: '1.8s', animationIterationCount: 'infinite' } as object) : {},
  cartao: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  faixa: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64 },
  tituloDaFaixa: { height: 18, width: '45%', maxWidth: 200 },
  resumoDaFaixa: { height: 14, width: '35%', maxWidth: 240 },
  abas: { flexDirection: 'row', gap: espaco(1) },
  aba: { height: 44, flex: 1, maxWidth: 140 },
  total: { flexDirection: 'row', gap: espaco(2) },
  numero: { height: 36, flex: 1 },
  colunas: { flexDirection: 'row', gap: espaco(3), alignItems: 'flex-start' },
  lista: { flexBasis: 320, flexGrow: 0, flexShrink: 0 },
  item: { height: 44 },
  aberto: { flex: 1, minHeight: 360 },
  tituloDoItem: { height: 24, width: '50%' },
  linha: { height: 16 },
});
