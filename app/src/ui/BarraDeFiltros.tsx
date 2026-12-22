import { SlidersHorizontal, X } from 'lucide-react-native';
import { type ComponentProps, createContext, type ReactNode, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type TextInputProps } from 'react-native';

import { rotuloDeMostrar } from '../dominio/atalhosDePeriodo';
import { resultadoDoAplicar } from '../dominio/painelDeFiltros';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from './Botao';
import { Campo } from './Campo';
import { MensagemErro } from './Estados';
import { Folha } from './Folha';
import { depoisDeFecharAsFolhas } from './historicoDasFolhas';
import { useAlvoDoPasseio } from './Passeio';
import { sobre } from './sobre';
import { Texto } from './Texto';

export interface ChipDaBarra {
  chave: string;
  /** "Acesso: Sem acesso". */
  texto: string;
}

interface Props<T> {
  /**
   * Campo de busca (sempre à vista). Sem ele, a barra é só o botão "Filtros" (lista sem busca útil na API). `inputMode`
   * "search" faz dele um `searchbox` para o leitor de tela (o mural, que já era assim).
   */
  busca?: {
    valor: string; aoMudar: (texto: string) => void; rotulo?: string; placeholder?: string; inputMode?: TextInputProps['inputMode'];
    /** Mais propriedades do campo (a folha "Escolher exercício": teclas ↑↓ e Enter, `aria-activedescendant`, foco ao abrir). */
    campo?: Omit<ComponentProps<typeof Campo>, 'rotulo' | 'valor' | 'aoMudar' | 'placeholder' | 'inputMode'>;
  };
  /** Os filtros em vigor. */
  valor: T;
  /** Grava os filtros aplicados (ex.: no endereço), depois que o painel fecha e o histórico assenta. */
  aoAplicar: (filtros: T) => void;
  /** Os filtros de "nada filtrado": o "Limpar filtros". */
  limpo: T;
  /** Um chip por filtro ligado (fora a busca); o número do botão "Filtros" é quantos são. */
  chips: readonly ChipDaBarra[];
  /** ✕ do chip: tira só aquele filtro. */
  aoTirar: (chave: string) => void;
  /** Os seletores do painel, numa coluna agrupada por `GrupoDoPainel` (`SelecaoMultiplaSuspensa` para várias, `Escolha` para uma). */
  seletores: (filtros: T, aoMudar: (filtros: T) => void) => ReactNode;
  /**
   * O painel lateral: título "Filtros de <assunto>" (nome do diálogo). Com `largura`, abre no centro com essa largura em vez
   * da lateral de 460 (os filtros de exercícios em duas colunas, na folha média de 800); no celular é a mesma folha de baixo.
   */
  painelLateral: {
    titulo: string; largura?: number;
    /**
     * Rodape `limparEMostrar` (painel de alunos, `docs/planos/filtros-de-alunos-painel.md`): uma linha, "Limpar" em texto à
     * esquerda e o "Mostrar N" largo à direita, sem "Cancelar" (o X, o Esc, o fundo e o voltar já descartam). Sem ele, o de sempre.
     */
    rodape?: 'limparEMostrar';
    /** O que o "Limpar" do painel deixa no rascunho; sem ele, `limpo` (o de alunos mantém a ordem, que não está no painel). */
    limpar?: (rascunho: T) => T;
  };
  /**
   * A barra mora dentro de uma folha (escolher exercícios): os filtros são uma etapa dessa folha (`ui/EtapaDeFiltros`), sem
   * painel empilhado por cima. O botão só chama `abrir`; o rascunho e o rodapé são da etapa. Com `aberto` (o painel da
   * folha "Escolher exercício", que fica à vista junto da lista), o botão fica pressionado (`aria-expanded`) e aponta o
   * painel por `controla` (o `nativeID` dele, em `aria-controls`); tocar de novo fecha, se `abrir` alternar. Com `fixo`, o
   * painel está sempre à vista (o da folha com espaço ao lado) e o botão "Filtros" não aparece.
   */
  naFolha?: { abrir: () => void; aberto?: boolean; controla?: string; fixo?: boolean };
  /**
   * Na mesma linha do botão "Filtros": `antes` à esquerda, ocupando o que sobra (a barra do calendário da Agenda), e `depois`
   * logo depois dele (o segmento da visão). As etiquetas "Filtrando" continuam embaixo da linha inteira.
   */
  antes?: ReactNode;
  depois?: ReactNode;
  /**
   * Entre a busca e o botão "Filtros": o topo das Cobranças (mês e situação, 21/12). A linha passa a centrar os itens na
   * vertical e a busca cede largura; a busca de quem usa fica sem o rótulo em cima (`campo.rotuloOculto`), senão descentra.
   */
  entre?: ReactNode;
  /**
   * `linhaUnica` (Auditoria, 28/11): tudo numa linha à esquerda, que só quebra quando não cabe: o `antes` no tamanho dele
   * (sem crescer), o botão "Filtros · N" (o número no texto, sem a bolinha), o `depois`, as etiquetas "Filtrando" com o
   * "Limpar filtros" e o `fim` por último. Sem ele, a barra de sempre (etiquetas embaixo da linha).
   */
  arranjo?: 'linhaUnica';
  /** Só na `linhaUnica`: o último item da linha, depois do "Limpar filtros" (a contagem da lista). */
  fim?: ReactNode;
  /** Texto do botão principal do painel a partir do rascunho ("Mostrar 18 exercícios"); vale mais que `resultado`. */
  rotuloDoAplicar?: (rascunho: T) => string;
  /**
   * O botão principal do painel diz quantos itens o rascunho mostra ("Mostrar 12 importações"; regra única dos filtros,
   * 28/11): `contar` na hora (lista filtrada no aparelho) ou `buscar` (lista do servidor: o mesmo pedido da lista, página 0,
   * lendo o `total`; `useContagemDoRascunho`). Enquanto a busca não chega, ou se falha, o botão diz "Mostrar importações". O Aplicar nunca
   * espera a contagem. Sem `resultado` nem `rotuloDoAplicar`, "Aplicar filtros".
   */
  resultado?: ResultadoDoRascunho<T>;
  /** O painel lateral abriu (a Biblioteca só busca a lista inteira, para as contagens, quando alguém abre os filtros). */
  aoAbrirPainel?: () => void;
  /** Registra o botão Filtros para o destaque do Tutorial passo a passo (`ALVOS_DO_TUTORIAL`, `ui/Passeio`). */
  alvo?: string;
}

/** Campos com problema dentro do painel lateral: quem tem erro se registra, o "Aplicar filtros" soma. */
interface Problemas { registrar: (id: string, quantos: number) => void; mostrar: boolean }
const ProblemasDoPainel = createContext<Problemas | null>(null);

/**
 * Para um seletor do painel lateral dizer quantos campos dele estão errados agora (data pela metade, Até antes de De).
 * `mostrar` diz se é hora de marcar o erro no campo (depois do primeiro "Aplicar filtros"). Fora do painel lateral não
 * faz nada (`noPainel` falso).
 */
export function useProblemaNoPainel(quantos: number): { noPainel: boolean; mostrar: boolean } {
  const ctx = useContext(ProblemasDoPainel);
  const id = useId();
  useEffect(() => { ctx?.registrar(id, quantos); }, [ctx, id, quantos]);
  useEffect(() => () => ctx?.registrar(id, 0), [ctx, id]);
  return { noPainel: !!ctx, mostrar: !!ctx?.mostrar };
}

/**
 * Grupo do painel lateral (Identificação, Situação, Datas…): um divisor de 1 px entre grupos, sem cartão. Regra única dos
 * filtros (28/11): cada filtro tem um rótulo só, então o grupo não mostra título (o "IDENTIFICAÇÃO" em caixa alta
 * repetia o rótulo do filtro) nem vira grupo para o leitor de tela (seria "grupo Situação, grupo Situação"); o `titulo`
 * só diz no código que grupo é (a ordem Identificação, Situação, Datas, Outros continua).
 */
export function GrupoDoPainel({ children, primeiro }: { titulo: string; children: ReactNode; primeiro?: boolean }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.grupo, !primeiro && [estilos.grupoSeguinte, { borderTopColor: cores.divisor }]]}>
      {children}
    </View>
  );
}

/** Como o painel conta o rascunho: `contar` na hora (lista no aparelho) ou `buscar` no servidor (o `total` da página 0). */
export interface ResultadoDoRascunho<T> {
  itens: { um: string; varios: string };
  contar?: (rascunho: T) => number | null;
  buscar?: (rascunho: T) => Promise<number>;
  /** O total da lista em vigor: com o rascunho igual ao aplicado (o painel acabou de abrir), vale ele, sem pedido. */
  total?: number | null;
}

/**
 * Quantos itens o rascunho mostra, para o "Mostrar N" (`resultado` da `BarraDeFiltros` e da `ui/EtapaDeFiltros`). `contar`
 * vale na hora; `buscar` só sai depois de 300 ms sem mudança no rascunho e a resposta só vale se o rascunho ainda é o
 * mesmo quando chega (a de um rascunho velho é descartada). Enquanto não chega, ou se falha, `null`.
 */
export function useContagemDoRascunho<T>(rascunho: T | null, resultado: ResultadoDoRascunho<T> | undefined, aplicado: T): number | null {
  const [contado, setContado] = useState<{ de: T; quantos: number } | null>(null);
  // A função de quem usa muda a cada render; o pedido usa a mais nova sem refazer a espera.
  const buscar = useRef(resultado?.buscar);
  useEffect(() => { buscar.current = resultado?.buscar; });
  const temBusca = !!resultado?.buscar;
  const total = resultado?.total;
  // Rascunho igual ao aplicado com o total da tela à mão: não há o que pedir.
  const doAplicado = rascunho !== null && typeof total === 'number' && JSON.stringify(rascunho) === JSON.stringify(aplicado);
  useEffect(() => {
    if (!temBusca || rascunho === null || doAplicado) return;
    let valendo = true;
    const espera = setTimeout(() => {
      buscar.current?.(rascunho).then((quantos) => { if (valendo) setContado({ de: rascunho, quantos }); }, () => undefined);
    }, 300);
    return () => { valendo = false; clearTimeout(espera); };
  }, [temBusca, rascunho, doAplicado]);
  if (rascunho === null || !resultado) return null;
  if (resultado.contar) return resultado.contar(rascunho);
  if (doAplicado) return total;
  return contado && contado.de === rascunho ? contado.quantos : null;
}

/** Texto do botão de filtros para o leitor de tela: o rótulo visível e quantos estão ligados. */
export function rotuloDoBotaoDeFiltros(quantos: number, rotulo = 'Filtros'): string {
  if (quantos === 0) return `${rotulo}, nenhum ligado`;
  return `${rotulo}, ${quantos} ${quantos === 1 ? 'ligado' : 'ligados'}`;
}

/**
 * Barra de filtros das listas (`docs/planos/filtros-laterais.md`): o campo de busca e o botão "Filtros" com o número de
 * filtros ligados, que abre o painel lateral (rascunho; Aplicar valida e aplica de uma vez). Embaixo, numa linha só:
 * "Filtrando:", um chip por filtro (o ✕ tira aquele, na hora) e o link "Limpar filtros" (tira todos, a busca fica). Quem usa
 * decide os seletores e o que cada chip significa.
 *
 * O Aplicar grava depois de o histórico assentar (`depoisDeFecharAsFolhas`): gravar no endereço com a Folha aberta cairia
 * na entrada de histórico dela e o fechar desfaria a escolha. Enquanto essa gravação não sai, o botão não reabre o painel
 * (B3): o rascunho copiaria o valor antigo e a gravação atrasada cairia na entrada da folha nova. Se a tela sai antes de a
 * gravação correr (saída confirmada de um editor com a guarda ativa), ela é descartada: o `setParams` cairia na rota nova.
 */
export function BarraDeFiltros<T>({ busca, valor, aoAplicar, limpo, chips, aoTirar, seletores, painelLateral, naFolha, antes, depois, entre, arranjo, fim, rotuloDoAplicar, resultado, aoAbrirPainel, alvo }: Props<T>) {
  const { cores } = useTema();
  const refDoAlvo = useAlvoDoPasseio(alvo ?? '');
  // O que foi escolhido e ainda não foi aplicado; `null` = painel fechado.
  const [rascunho, setRascunho] = useState<{ filtros: T } | null>(null);
  const aplicando = useRef(false);
  // A gravação atrasada do Aplicar só vale com a barra ainda na tela.
  const montada = useRef(true);
  useEffect(() => {
    montada.current = true;
    return () => { montada.current = false; aplicando.current = false; };
  }, []);
  const aberto = naFolha?.aberto ?? rascunho !== null;
  const quantos = chips.length;
  const unica = arranjo === 'linhaUnica';
  const abrir = () => {
    // Aplicação ainda a caminho (dura o voltar do histórico, uns milissegundos): o toque não abre com o valor velho.
    if (aplicando.current) return;
    if (naFolha) { naFolha.abrir(); return; }
    setRascunho({ filtros: valor });
    aoAbrirPainel?.();
  };
  const aplicar = (filtros: T) => {
    setRascunho(null);
    aplicando.current = true;
    depoisDeFecharAsFolhas(() => {
      try { if (montada.current) aoAplicar(filtros); } finally { aplicando.current = false; }
    });
  };

  const etiquetas = quantos > 0 ? (
    <View style={estilos.filtrado}>
      <Texto variante="suave">Filtrando:</Texto>
      <View style={[estilos.filtrado, estilos.chipsAtivos]} role="group" aria-label="Filtros aplicados">
        {chips.map((c) => (
          <Pressable
            key={c.chave}
            accessibilityRole="button"
            accessibilityLabel={`Tirar filtro: ${c.texto}`}
            onPress={() => aoTirar(c.chave)}
            style={(e) => [estilos.chip, { borderColor: cores.bordaCampo, backgroundColor: sobre(e) ? cores.superficie3 : cores.superficie2 }]}>
            <Texto variante="pequeno" cor={cores.texto} style={estilos.textoDoChip}>{c.texto}</Texto>
            <X size={14} color={cores.texto} strokeWidth={2.5} />
          </Pressable>
        ))}
      </View>
      {/* Nome próprio (com o texto visível no começo): a lista vazia também oferece um "Limpar filtros". */}
      <Botao rotulo="Limpar filtros" rotuloAcessivel="Limpar filtros aplicados" tipo="fantasma" aoTocar={() => aoAplicar(limpo)} />
    </View>
  ) : null;

  return (
    <View style={estilos.raiz}>
      <View style={[estilos.linha, antes || unica || entre ? estilos.linhaComAntes : null]}>
        {antes ? <View style={unica ? estilos.antesNoTamanho : estilos.antes}>{antes}</View> : null}
        {busca ? (
          <View style={[estilos.busca, entre ? estilos.buscaComEntre : null]}>
            <Campo rotulo={busca.rotulo ?? 'Buscar'} valor={busca.valor} aoMudar={busca.aoMudar} placeholder={busca.placeholder} inputMode={busca.inputMode}
              autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off" enterKeyHint="search" {...busca.campo} />
          </View>
        ) : null}
        {entre}
        {naFolha?.fixo ? null : <Pressable
          ref={alvo ? refDoAlvo : undefined}
          accessibilityRole="button"
          accessibilityLabel={rotuloDoBotaoDeFiltros(quantos)}
          accessibilityState={{ expanded: aberto }}
          aria-expanded={aberto}
          aria-haspopup={naFolha ? undefined : 'dialog'}
          {...(aberto && naFolha?.controla ? { 'aria-controls': naFolha.controla } : null)}
          onPress={abrir}
          style={(e) => [estilos.filtros, { borderColor: cores.bordaCampo, backgroundColor: aberto ? cores.superficie3 : sobre(e) ? cores.superficie2 : 'transparent' }]}>
          <SlidersHorizontal size={18} color={cores.texto} strokeWidth={2} />
          <Texto style={estilos.rotuloFiltros} cor={cores.texto}>{unica && quantos > 0 ? `Filtros · ${quantos}` : 'Filtros'}</Texto>
          {/* Contagem neutra: `superficie3` com o botão fechado; aberto (o botão já é `superficie3`), o cartão. */}
          {quantos > 0 && !unica ? (
            <View style={[estilos.contagem, { backgroundColor: aberto ? cores.superficie : cores.superficie3 }]}>
              <Texto variante="pequeno" numerico cor={cores.texto} style={estilos.numero}>{String(quantos)}</Texto>
            </View>
          ) : null}
        </Pressable>}
        {depois}
        {unica ? etiquetas : null}
        {unica ? fim : null}
      </View>
      {/* Montado só aberto: cada abertura começa sem erro à vista. */}
      {rascunho ? (
        <PainelLateral titulo={painelLateral.titulo} largura={painelLateral.largura} rascunho={rascunho.filtros} limpo={painelLateral.limpar?.(rascunho.filtros) ?? limpo}
          rodapeEmLinha={painelLateral.rodape === 'limparEMostrar'}
          aoMudar={(filtros) => setRascunho({ filtros })} seletores={seletores} rotuloDoAplicar={rotuloDoAplicar} contagem={resultado} aplicado={valor}
          aoDescartar={() => setRascunho(null)} aoAplicar={aplicar} />
      ) : null}
      {unica ? null : etiquetas}
    </View>
  );
}

/**
 * O painel lateral: `Folha lateral` (direita no PC, folha de baixo no celular) com o rascunho. X, Esc, fundo, arrastar e o
 * voltar do navegador descartam (`aoFechar` da Folha); "Limpar filtros" só volta o rascunho ao limpo; "Aplicar filtros"
 * confere os campos e, sem problema, aplica tudo de uma vez.
 */
function PainelLateral<T>({ titulo, largura, rascunho, limpo, aoMudar, seletores, aoDescartar, aoAplicar, rotuloDoAplicar, contagem, aplicado, rodapeEmLinha }: {
  titulo: string; largura?: number; rascunho: T; limpo: T; aoMudar: (filtros: T) => void; rotuloDoAplicar?: (rascunho: T) => string; rodapeEmLinha?: boolean;
  contagem?: ResultadoDoRascunho<T>; aplicado: T;
  seletores: (filtros: T, aoMudar: (filtros: T) => void) => ReactNode; aoDescartar: () => void; aoAplicar: (filtros: T) => void;
}) {
  // Trocar a chave remonta os seletores: o "Limpar filtros" também apaga a data digitada pela metade e o modo escolhido.
  const [versao, setVersao] = useState(0);
  const [tentativa, setTentativa] = useState(0);
  const [problemas, setProblemas] = useState<Readonly<Record<string, number>>>({});
  const registrar = useCallback((id: string, quantos: number) => setProblemas((p) => {
    if ((p[id] ?? 0) === quantos) return p;
    const novo = { ...p };
    if (quantos > 0) novo[id] = quantos; else delete novo[id];
    return novo;
  }), []);
  const mostrar = tentativa > 0;
  const contexto = useMemo(() => ({ registrar, mostrar }), [registrar, mostrar]);
  const total = Object.values(problemas).reduce((a, b) => a + b, 0);
  // Depois do primeiro "Aplicar filtros", a frase do rodapé acompanha os campos e some quando ficam certos.
  const resultado = resultadoDoAplicar(total);
  const mensagem = mostrar && !resultado.ok ? resultado.mensagem : null;
  // O foco vai ao primeiro campo marcado (web), para a pessoa corrigir sem procurar.
  useEffect(() => {
    if (tentativa === 0 || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const dialogo = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find((d) => d.getAttribute('aria-label') === titulo);
    const campo = dialogo?.querySelector<HTMLElement>('[aria-invalid="true"]');
    campo?.focus();
    // Centralizado, a mensagem embaixo do campo não fica sob o rodapé fixo.
    campo?.scrollIntoView?.({ block: 'center' });
  }, [tentativa, titulo]);
  const aplicar = () => {
    if (resultado.ok) aoAplicar(rascunho);
    else setTentativa((n) => n + 1);
  };
  const limpar = () => { aoMudar(limpo); setVersao((v) => v + 1); setTentativa(0); };
  const quantos = useContagemDoRascunho(rascunho, contagem, aplicado);
  const rotulo = rotuloDoAplicar?.(rascunho) ?? (contagem ? rotuloDeMostrar(quantos, contagem.itens) : 'Aplicar filtros');
  return (
    <Folha visivel lateral={largura === undefined} largura={largura} titulo={titulo} aoFechar={aoDescartar}
      statusDoRodape={mensagem ? <MensagemErro texto={mensagem} /> : undefined}
      rodape={rodapeEmLinha ? (
        // Uma linha também no celular: o `cheio={false}` explícito vence o empilhar do `RodapeDeAcoes` e o principal ocupa o resto.
        <View style={estilos.rodapeEmLinha}>
          <Botao rotulo="Limpar" rotuloAcessivel="Limpar filtros" tipo="fantasma" cheio={false} aoTocar={limpar} />
          <Botao rotulo={rotulo} cheio={false} style={estilos.principal} aoTocar={aplicar} />
        </View>
      ) : <>
        {/* Regra única do rodapé: "Limpar filtros" em texto, Cancelar e "Mostrar N <itens>" (o único primário). */}
        <Botao rotulo="Limpar filtros" tipo="fantasma" aoTocar={limpar} />
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoDescartar} />
        <Botao rotulo={rotulo} aoTocar={aplicar} />
      </>}>
      <ProblemasDoPainel.Provider value={contexto}>
        <View key={versao} style={estilos.coluna}>{seletores(rascunho, aoMudar)}</View>
      </ProblemasDoPainel.Provider>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: espaco(1.5), rowGap: espaco(1) },
  busca: { flexGrow: 1, flexShrink: 1, flexBasis: 240, maxWidth: 480 },
  buscaComEntre: { flexBasis: 180, maxWidth: 360 },
  linhaComAntes: { alignItems: 'center' },
  antes: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0 },
  antesNoTamanho: { flexShrink: 1, minWidth: 0, maxWidth: '100%' },
  filtros: {
    minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5),
    borderWidth: 1, borderRadius: RAIO_CONTROLE,
  },
  rotuloFiltros: { fontFamily: fontes.semi },
  contagem: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  numero: { fontFamily: fontes.semi },
  filtrado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  // Os chips seguem a frase na mesma linha e só quebram quando não cabem.
  chipsAtivos: { flexShrink: 1, maxWidth: '100%' },
  chip: {
    minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), paddingHorizontal: espaco(1.25),
    borderWidth: 1, borderRadius: RAIO_CONTROLE, maxWidth: '100%',
  },
  textoDoChip: { flexShrink: 1 },
  // Painel lateral: uma coluna, grupos separados por um divisor (sem cartão dentro do painel).
  coluna: { gap: espaco(3) },
  grupo: { gap: espaco(2) },
  grupoSeguinte: { borderTopWidth: 1, paddingTop: espaco(3) },
  rodapeEmLinha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexGrow: 1, alignSelf: 'stretch' },
  principal: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
});
