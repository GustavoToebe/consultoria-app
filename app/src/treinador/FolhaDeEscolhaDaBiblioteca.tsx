import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, useWindowDimensions, View, type NativeSyntheticEvent, type TextInputKeyPressEventData } from 'react-native';

import { linhaVizinha } from '../dominio/escolhaDoExercicio';
import {
  ESPERA_DA_APLICACAO_AO_VIVO, larguraDaFolhaComPainel, modoDoPainelDaEscolha,
} from '../dominio/painelDeFiltrosDaEscolha';
import { LARGURA_FOLHA_LARGA } from '../tema/tokens';
import { BarraDeFiltros, type ChipDaBarra } from '../ui/BarraDeFiltros';
import { Esqueleto } from '../ui/Esqueleto';
import { useEtapaDeFiltros } from '../ui/EtapaDeFiltros';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { ListaDeLinhas } from '../ui/LinhaDaLista';
import { MostrarMais, useMostrarMais } from '../ui/MostrarMais';
import { Texto } from '../ui/Texto';
import { CabecalhoPorCima, CorpoPorCima, PainelAoLado } from './treino/PainelDeFiltrosDaEscolha';

/**
 * O mouse só aponta uma linha quando anda de verdade: a folha que abre embaixo do ponteiro parado recebe um "move" sem
 * deslocamento do navegador, e aí a linha embaixo dele roubaria o destaque do "Atual" (e o Enter da busca a escolheria).
 */
// O tipo do RN não traz o `movementX` do `PointerEvent` da web (no aparelho ele não vem: o toque não aponta).
const ponteiroAndou = (e: object) => ('movementX' in e && !!e.movementX) || ('movementY' in e && !!e.movementY);

/** Uma linha a mais no fim da lista (o "Usar “texto” como exercício manual"). */
export interface LinhaExtraDaEscolha { chave: string; rotulo: string; desenho: (ativa: boolean) => ReactNode; acionar: () => void }

export interface PropsDaEscolhaDaBiblioteca<T, F> {
  visivel: boolean;
  /** Título da folha ("Escolher exercício"); na etapa dos filtros vira "Filtros de <assunto>". */
  titulo: string;
  /** "exercícios", "alimentos": o painel é "Filtros de <assunto>". */
  assunto: string;
  /** O que a folha oferece (já sem o que não pode ser escolhido); nulo enquanto carrega. */
  itens: readonly T[] | null;
  erro?: unknown;
  carregando?: boolean;
  recarregar?: () => void;
  idDe: (item: T) => string;
  /** Os filtros de quando a folha abre (na troca, o pré-filtro do atual) e os de "nada filtrado". */
  filtrosAoAbrir: F;
  limpo: F;
  /** Chave estável dos filtros: o "Mostrar mais" e a linha ativa recomeçam quando ela muda. */
  chaveDosFiltros: (f: F) => string;
  chips: (f: F) => ChipDaBarra[];
  semOFiltro: (f: F, chave: string) => F;
  passa: (item: T, f: F, busca: string) => boolean;
  /** Os seletores do painel (os mesmos ao lado, por cima e na etapa). */
  seletores: (f: F, mudar: (f: F) => void) => ReactNode;
  /** "Mostrar 18 exercícios" no rodapé da etapa e do painel por cima. */
  rotuloDoMostrar: (quantos: number) => string;
  /** Depois de aplicar outros filtros (a escolha de vários tira da seleção o que não passa mais). */
  aoAplicarFiltros?: (f: F) => void;
  busca: { rotulo: string; placeholder: string; inicial?: string; enterKeyHint?: 'done' | 'go' };
  /** A ordem da lista (sem ela, a de `itens`). */
  ordenar?: (lista: T[]) => T[];
  /** O item que está sendo trocado: marcado "Atual" pela linha e ativo ao abrir; escolhê-lo só fecha. */
  idAtual?: string | null;
  /** Nome acessível da lista ("Exercícios da biblioteca"). */
  rotuloDaLista: string;
  multiplo?: boolean;
  marcado?: (item: T) => boolean;
  /** Item à vista que não pode ser escolhido nem marcado (o "Alimento atual" e o "Já adicionado" do substituto). */
  desabilitado?: (item: T) => boolean;
  rotuloDaOpcao: (item: T, atual: boolean) => string;
  linha: (item: T, estado: { ativa: boolean; atual: boolean; marcado: boolean }) => ReactNode;
  sobreposta?: ReactNode;
  linhaExtra?: (filtrados: number, busca: string) => LinhaExtraDaEscolha | null;
  /** Escolher (ou, com `multiplo`, marcar) um item. */
  aoAcionar: (item: T) => void;
  /** O texto da lista vazia (só depois de carregar). */
  vazio: (c: { filtrados: number; comFiltros: boolean; busca: string }) => string | null;
  /** Entre a barra e a lista (a nota da alternativa, a explicação da troca). */
  aviso?: ReactNode;
  /** Logo antes da lista (o "Marcar todos", a legenda, o ⓘ e o "Ordenar"), com o que está à vista. */
  antesDaLista?: (c: { visiveis: T[]; cortada: boolean; total: number }) => ReactNode;
  /** Resultados complementares depois da biblioteca, com a busca e os filtros aplicados. */
  depoisDaLista?: (c: { busca: string; filtros: F }) => ReactNode;
  /** Fixo no topo da folha, fora da rolagem (o cartão e o "Manter" do "Trocar alimento"); some com o painel por cima ou na etapa. */
  faixaFixa?: ReactNode;
  /** Busca, botão e chips numa linha só, com `fimDaBarra` (a contagem) encostado à direita; sem isso, a barra de sempre. */
  barraEmUmaLinha?: boolean;
  fimDaBarra?: (c: { total: number }) => ReactNode;
  /** Falso: o "Limpar filtros" fica só na barra de chips (o painel ao lado não o repete no cabeçalho). */
  limparNoPainel?: boolean;
  /** Abaixo dos seletores, por cima e na etapa ("2 exercícios marcados…"). */
  extraNaEtapa?: ReactNode;
  statusDoRodape?: ReactNode;
  rodape?: ReactNode;
  aoFechar: () => void;
}

/**
 * A folha de escolher da biblioteca (14/12, `docs/planos/escolher-alimento-modal-14-12.md`): a casca do "Escolher exercício"
 * que o alimento também usa. Busca, "Filtrando: … · Limpar filtros", painel de filtros (com a janela de 1440 ou mais sempre
 * aberto ao lado da lista, a folha alarga e cada mudança vale na hora; de 1024 a 1439 por cima da lista, com o rascunho e o
 * rodapé; abaixo, a etapa da folha, `ui/EtapaDeFiltros`, com o botão "Filtros (N)"), a lista em `listbox` controlada pela
 * busca (combobox da WAI-ARIA: ↑↓ andam pelas linhas à vista, Enter escolhe ou marca e o foco fica na busca), "Mostrar mais"
 * e a marca "Atual". Por cima e na etapa, com o painel aberto, X, Esc, fundo e voltar fecham só ele; ao lado, fecham a folha.
 * Quem usa diz os itens, os filtros e o desenho da linha; a folha não carrega nada.
 */
export function FolhaDeEscolhaDaBiblioteca<T, F>(p: PropsDaEscolhaDaBiblioteca<T, F>) {
  const { visivel } = p;
  const prefixo = useId();
  const [busca, setBusca] = useState(() => (visivel && p.busca.inicial) || '');
  // Nulo = os filtros de quando a folha abriu (na troca, o pré-filtro do atual, que só se sabe com os itens carregados).
  const [escolhidos, setEscolhidos] = useState<F | null>(null);
  const [destaque, setDestaque] = useState<{ chave: string; indice: number } | null>(null);
  const itens = p.itens ?? [];
  const filtros = escolhidos ?? p.filtrosAoAbrir;
  const passam = (f: F) => itens.filter((t) => p.passa(t, f, busca));
  const aplicarFiltros = (f: F) => {
    if (p.chaveDosFiltros(f) === p.chaveDosFiltros(filtros)) return;
    setEscolhidos(f);
    p.aoAplicarFiltros?.(f);
  };
  // Onde o painel "Filtros" abre, pela janela (a folha é um modal sobre ela): ao lado da lista, por cima dela ou na etapa.
  const { width: janela } = useWindowDimensions();
  const modo = modoDoPainelDaEscolha(janela);
  // Ao lado, cada mudança do painel fica em `pendente` (o que ele mostra) e vale na lista depois da pausa.
  const [pendente, setPendente] = useState<F | null>(null);
  const [versaoDoPainel, setVersaoDoPainel] = useState(0);
  const aplicarJa = (f: F) => { setPendente(null); aplicarFiltros(f); };
  const aplicarAgora = useRef(aplicarFiltros);
  useEffect(() => { aplicarAgora.current = aplicarFiltros; });
  useEffect(() => {
    if (!pendente) return;
    const espera = setTimeout(() => { aplicarAgora.current(pendente); setPendente(null); }, ESPERA_DA_APLICACAO_AO_VIVO);
    return () => clearTimeout(espera);
  }, [pendente]);
  // Ao lado, o painel está sempre aberto (já nasce aberto, sem tirar o foco da busca da lista).
  const [abertaNoInicio] = useState(() => visivel && modo === 'aoLado');
  const etapa = useEtapaDeFiltros({
    valor: filtros, limpo: p.limpo, aoAplicar: aplicarFiltros, rotuloDoAplicar: (f) => p.rotuloDoMostrar(passam(f).length), abertaNoInicio,
  });
  // Cada abertura começa na lista, sem busca e com os filtros de abrir (estado derivado da prop, o padrão do React).
  const [estavaVisivel, setEstavaVisivel] = useState(visivel);
  if (visivel !== estavaVisivel) {
    setEstavaVisivel(visivel);
    if (!visivel) { setBusca(''); setEscolhidos(null); setDestaque(null); setPendente(null); etapa.reiniciar(); }
    else {
      if (p.busca.inicial) setBusca(p.busca.inicial);
      if (modo === 'aoLado') etapa.abrirSemFoco();
    }
  }
  // Ao cruzar 1440 ou 1024: o que estava pendente ao lado vale na lista e o painel por cima ou da etapa começa fechado (a
  // lista volta à vista); indo para o lado, o painel abre com o que estava no rascunho (ou com o aplicado, se estava fechado).
  const [modoAnterior, setModoAnterior] = useState(modo);
  if (modo !== modoAnterior) {
    setModoAnterior(modo);
    if (modoAnterior === 'aoLado') { aplicarJa(pendente ?? filtros); etapa.fechar(); }
    else if (modo === 'aoLado') { if (etapa.aberta) setPendente(etapa.rascunho); else etapa.abrirSemFoco(); }
  }
  const filtrosDoPainel = pendente ?? filtros;
  const chips = p.chips(filtros);
  const passaram = passam(filtros);
  const filtrados = p.ordenar ? p.ordenar(passaram) : passaram;

  const chaveDaLista = `${busca.trim()}\u0000${p.chaveDosFiltros(filtros)}`;
  const { limite, mostrarMais } = useMostrarMais(chaveDaLista);
  const visiveis = filtrados.slice(0, limite);
  const cortada = filtrados.length > visiveis.length;

  const extra = p.linhaExtra?.(filtrados.length, busca) ?? null;
  const total = visiveis.length + (extra ? 1 : 0);
  // A linha ativa: a que o teclado (ou o mouse) apontou; senão, com busca a primeira (Enter escolhe o primeiro resultado) e,
  // sem busca, a do atual da troca.
  const chaveDoDestaque = `${chaveDaLista}\u0000${limite}`;
  const padrao = busca.trim() ? (total ? 0 : -1) : visiveis.findIndex((t) => !!p.idAtual && p.idDe(t) === p.idAtual);
  const ativa = destaque?.chave === chaveDoDestaque && destaque.indice < total ? destaque.indice : padrao;
  const idDaOpcao = (i: number) => `${prefixo}-opcao-${i}`;
  const apontar = (i: number) => setDestaque({ chave: chaveDoDestaque, indice: i });

  const acionar = (i: number) => {
    if (i < 0 || i >= total) return;
    if (i === visiveis.length) { extra?.acionar(); return; }
    const t = visiveis[i];
    if (p.desabilitado?.(t)) return;
    if (p.multiplo) { apontar(i); p.aoAcionar(t); return; }
    // Escolher o próprio item da troca não muda nada: só fecha.
    if (p.idAtual && p.idDe(t) === p.idAtual) { p.aoFechar(); return; }
    p.aoAcionar(t);
  };
  const tecla = (ev: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const k = ev.nativeEvent.key;
    if (k !== 'ArrowDown' && k !== 'ArrowUp') return;
    ev.preventDefault();
    const i = linhaVizinha(ativa, k === 'ArrowDown' ? 1 : -1, total);
    if (i >= 0) apontar(i);
  };
  // A linha ativa fica à vista quando o teclado anda (a lista rola dentro da folha).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || ativa < 0 || !visivel) return;
    document.getElementById(`${prefixo}-opcao-${ativa}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [ativa, prefixo, visivel]);

  const vazio = p.itens && filtrados.length === 0 ? p.vazio({ filtrados: filtrados.length, comFiltros: chips.length > 0, busca: busca.trim() }) : null;

  const idDoPainel = `${prefixo}-filtros`;
  const rotuloDoPainel = `Filtros de ${p.assunto}`;
  const aoLado = modo === 'aoLado';
  const porCima = modo === 'porCima' && etapa.aberta;
  const naEtapa = modo === 'etapa' && etapa.aberta;
  // Por cima e na etapa a lista sai de vista (o rascunho e o rodapé "Mostrar N" mandam); ao lado ela fica e filtra na hora.
  const semLista = porCima || naEtapa;
  const corpoDaEtapa = semLista ? <>{etapa.corpo(p.seletores(etapa.rascunho, etapa.mudar))}{p.extraNaEtapa}</> : null;
  const limparDoLado = p.limparNoPainel !== false && p.chips(filtrosDoPainel).length > 0
    ? () => { aplicarJa(p.limpo); setVersaoDoPainel((v) => v + 1); }
    : undefined;

  return (
    <Folha
      visivel={visivel}
      // Na etapa (janela < 1024) a folha vira "Filtros de <assunto>"; por cima e ao lado, continua a de escolher.
      titulo={naEtapa ? rotuloDoPainel : p.titulo}
      // Com o painel aberto, o X, o Esc, o fundo e o voltar fecham só o painel (o segundo Esc fecha a folha).
      aoFechar={etapa.aberta && !aoLado ? etapa.fechar : p.aoFechar}
      largura={aoLado ? larguraDaFolhaComPainel(janela) : LARGURA_FOLHA_LARGA}
      faixa={porCima ? <CabecalhoPorCima aoFechar={etapa.fechar} /> : semLista ? undefined : p.faixaFixa}
      aoLado={aoLado ? (
        <PainelAoLado id={idDoPainel} rotulo={rotuloDoPainel} aoLimpar={limparDoLado}>
          {etapa.corpo(<View key={versaoDoPainel}>{p.seletores(filtrosDoPainel, setPendente)}</View>)}
        </PainelAoLado>
      ) : undefined}
      statusDoRodape={semLista ? undefined : p.statusDoRodape}
      rodape={semLista ? etapa.rodape : p.rodape}>
      {porCima ? <CorpoPorCima id={idDoPainel} rotulo={rotuloDoPainel}>{corpoDaEtapa}</CorpoPorCima> : corpoDaEtapa}
      {semLista ? null : (<>
      {etapa.barra(
        <BarraDeFiltros valor={filtros} limpo={p.limpo} aoAplicar={aplicarJa} chips={chips}
          aoTirar={(chave) => aplicarJa(p.semOFiltro(filtrosDoPainel, chave))} seletores={() => null}
          painelLateral={{ titulo: rotuloDoPainel }}
          arranjo={p.barraEmUmaLinha ? 'linhaUnica' : undefined}
          fim={p.fimDaBarra ? <View style={{ marginLeft: 'auto' }}>{p.fimDaBarra({ total: filtrados.length })}</View> : undefined}
          naFolha={{ abrir: etapa.aberta ? etapa.fechar : etapa.abrir, aberto: etapa.aberta, controla: idDoPainel, fixo: aoLado }}
          busca={{
            rotulo: p.busca.rotulo, valor: busca, aoMudar: setBusca, placeholder: p.busca.placeholder,
            campo: {
              autoFocus: !etapa.jaAbriu, onKeyPress: tecla, submitBehavior: 'submit', onSubmitEditing: () => acionar(ativa), enterKeyHint: p.busca.enterKeyHint ?? 'go',
              // Combobox da WAI-ARIA sem trocar o papel do campo (continua `textbox`): os `aria-*` que o RN não tipa, o react-native-web repassa.
              ...({ 'aria-controls': `${prefixo}-lista`, 'aria-activedescendant': ativa >= 0 ? idDaOpcao(ativa) : undefined } as object),
            },
          }} />,
      )}
      {p.aviso}
      {p.erro ? <MensagemErro texto={textoDoErro(p.erro)} erro={p.erro} tentarDeNovo={p.recarregar} /> : null}
      {!p.itens && p.carregando ? <Esqueleto /> : null}
      {vazio ? <Texto variante="suave" accessibilityLiveRegion="polite">{vazio}</Texto> : null}
      {p.antesDaLista?.({ visiveis, cortada, total: filtrados.length })}
      {total ? (
        <View nativeID={`${prefixo}-lista`} {...({ role: 'listbox', 'aria-multiselectable': p.multiplo || undefined } as object)} aria-label={p.rotuloDaLista}>
          <ListaDeLinhas divisorias>
            {visiveis.map((t, i) => {
              const ehAtiva = i === ativa;
              const atual = !!p.idAtual && p.idDe(t) === p.idAtual;
              const marcado = !!p.marcado?.(t);
              const desabilitado = !!p.desabilitado?.(t);
              return (
                <Pressable key={p.idDe(t)} nativeID={idDaOpcao(i)} role="option" focusable={false} disabled={desabilitado} aria-disabled={desabilitado || undefined}
                  aria-selected={p.multiplo ? marcado : ehAtiva} accessibilityLabel={p.rotuloDaOpcao(t, atual)}
                  onPointerMove={(ev) => { if (i !== ativa && ponteiroAndou(ev.nativeEvent)) apontar(i); }} onPress={() => acionar(i)}>
                  {p.linha(t, { ativa: ehAtiva, atual, marcado })}
                </Pressable>
              );
            })}
            {extra ? (
              <Pressable key={extra.chave} nativeID={idDaOpcao(visiveis.length)} role="option" focusable={false}
                aria-selected={p.multiplo ? false : ativa === visiveis.length} accessibilityLabel={extra.rotulo}
                onPointerMove={(ev) => { if (visiveis.length !== ativa && ponteiroAndou(ev.nativeEvent)) apontar(visiveis.length); }}
                onPress={() => acionar(visiveis.length)}>
                {extra.desenho(ativa === visiveis.length)}
              </Pressable>
            ) : null}
          </ListaDeLinhas>
        </View>
      ) : null}
      <MostrarMais limite={limite} total={filtrados.length} aoMostrarMais={mostrarMais} />
      {p.depoisDaLista?.({ busca, filtros })}
      </>)}
      {p.sobreposta}
    </Folha>
  );
}
