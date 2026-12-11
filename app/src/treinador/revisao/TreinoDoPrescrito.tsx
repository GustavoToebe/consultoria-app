import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import type { DiaDoPrescrito, SeloDaSerie } from '../../dominio/prescritoDaAtualizacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useCorDaSerie } from '../../ui/CamadaDaSerie';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';

/**
 * O treino do "Prescrição no envio" (`docs/planos/prescricao-no-envio-10-12.md`): os atalhos dos dias, cada dia um bloco
 * que abre e fecha (nasce aberto, pedido do Gustavo, exceção à 4.8 do documento de design), o dia de folga numa linha e
 * as séries de cada exercício em selos na cor do tipo, os mesmos do editor (`Selo categoria` pela preferência "Cor das
 * séries"). O estado dos dias fechados mora em `useDiasDoTreino`, de quem desenha o painel: os atalhos ficam no topo
 * grudado e a lista embaixo.
 */

export interface DiasDoTreino {
  fechados: ReadonlySet<string>;
  alternar: (chave: string) => void;
  abrir: (chave: string) => void;
  todosAbertos: boolean;
  alternarTodos: () => void;
  /** O nó de cada dia, para o atalho rolar até ele. */
  registrar: (chave: string, no: View | null) => void;
  no: (chave: string) => View | null;
}

/** Dias fechados por versão: trocar de versão (ou de atualização, pelo "Próxima") volta a abrir todos. */
export function useDiasDoTreino(dias: DiaDoPrescrito[], chaveDaVersao: string): DiasDoTreino {
  const [estado, setEstado] = useState<{ versao: string; fechados: ReadonlySet<string> }>({ versao: chaveDaVersao, fechados: new Set() });
  const fechados = estado.versao === chaveDaVersao ? estado.fechados : new Set<string>();
  const nos = useRef(new Map<string, View>());
  const blocos = dias.filter((d) => !d.folga).map((d) => d.chave);
  const definir = (novo: Set<string>) => setEstado({ versao: chaveDaVersao, fechados: novo });
  const todosAbertos = blocos.every((c) => !fechados.has(c));
  return {
    fechados,
    todosAbertos,
    alternar: (chave) => {
      const novo = new Set(fechados);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      definir(novo);
    },
    abrir: (chave) => {
      if (!fechados.has(chave)) return;
      const novo = new Set(fechados);
      novo.delete(chave);
      definir(novo);
    },
    alternarTodos: () => definir(todosAbertos ? new Set(blocos) : new Set()),
    registrar: (chave, no) => {
      if (no) nos.current.set(chave, no);
      else nos.current.delete(chave);
    },
    no: (chave) => nos.current.get(chave) ?? null,
  };
}

function elementoDaWeb(no: unknown): HTMLElement | null {
  return typeof HTMLElement !== 'undefined' && no instanceof HTMLElement ? no : null;
}

/**
 * Rola a primeira caixa com rolagem acima do dia (o painel, quando rola por dentro; senão a página) até o dia ficar
 * logo abaixo de `margem` (o topo grudado do painel ou a barra do app), e leva o foco ao título do dia sem rolar de novo.
 * Na mão, e não com `scrollIntoView`: este rolaria também o apoio e a página inteira para alinhar o dia ao topo deles.
 * shortcut: só na web (a revisão do treinador é web); no celular o atalho não rola — usar o ScrollView da `Tela` se a revisão for para o app.
 */
function rolarAteODia(no: unknown, margem: number, suave: boolean) {
  const el = elementoDaWeb(no);
  if (!el) return;
  let caixa = el.parentElement;
  // A primeira que rola de fato (caixa com `overflow: auto` que cresce com o conteúdo não rola e fica de fora).
  while (caixa && !(/(auto|scroll)/.test(getComputedStyle(caixa).overflowY) && caixa.scrollHeight > caixa.clientHeight)) caixa = caixa.parentElement;
  const alvo = caixa ?? document.scrollingElement;
  if (!alvo) return;
  const topo = caixa ? caixa.getBoundingClientRect().top : 0;
  // O do DOM: o `ScrollView` do react-native-web troca o `scrollTo` do nó pelo dele ({ x, y }), que leria `top` como 0.
  const rolarNoDom: (opcoes: ScrollToOptions) => void = Element.prototype.scrollTo;
  rolarNoDom.call(alvo, { top: Math.max(0, alvo.scrollTop + el.getBoundingClientRect().top - topo - margem), behavior: suave ? 'smooth' : 'auto' });
  el.querySelector<HTMLElement>('[role="button"], button')?.focus({ preventScroll: true });
}

/** Atalhos dos dias ("Seg Ter … Dom"; os de folga apagados) e "Expandir todos / Recolher todos". */
export function AtalhosDosDias({ dias, estado, margem }: { dias: DiaDoPrescrito[]; estado: DiasDoTreino; margem: number }) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const temBlocos = dias.some((d) => !d.folga);
  if (dias.length < 2 && !temBlocos) return null;
  const irPara = (dia: DiaDoPrescrito) => {
    estado.abrir(dia.chave);
    // O dia fechado abre antes de rolar: espera o desenho do conteúdo para a conta da posição valer.
    requestAnimationFrame(() => rolarAteODia(estado.no(dia.chave), margem, !reduzido));
  };
  return (
    <View style={estilos.atalhos}>
      {dias.length > 1 && Platform.OS === 'web' ? (
        <View role="group" aria-label="Ir para o dia" style={estilos.dias}>
          {dias.map((d) => (
            <Pressable key={d.chave} accessibilityRole="button" accessibilityLabel={d.atalho === d.titulo ? `Ir para ${d.titulo}` : `${d.atalho}, ir para ${d.titulo}`} onPress={() => irPara(d)}
              style={(e) => [estilos.atalho, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
              <Texto numberOfLines={1} style={[estilos.textoDoAtalho, { color: d.folga ? cores.textoSuave : cores.texto }]}>{d.atalho}</Texto>
            </Pressable>
          ))}
        </View>
      ) : null}
      {temBlocos ? (
        <Botao rotulo={estado.todosAbertos ? 'Recolher todos' : 'Expandir todos'} rotuloAcessivel={estado.todosAbertos ? 'Recolher todos os dias' : 'Expandir todos os dias'}
          tipo="fantasma" tamanho="pequeno" aoTocar={estado.alternarTodos} />
      ) : null}
    </View>
  );
}

/** Os dias, na ordem do plano. */
export function DiasDoPrescrito({ dias, estado, margem }: { dias: DiaDoPrescrito[]; estado: DiasDoTreino; margem: number }) {
  // Tab até um dia escondido sob o topo grudado: o navegador o traz para logo abaixo dele (WCAG 2.4.11).
  const abaixoDoTopo = { scrollMarginTop: margem } as unknown as ViewStyle;
  const { cores } = useTema();
  if (dias.length === 0) return <Texto variante="suave">O treino publicado não tem divisões.</Texto>;
  return (
    <View style={estilos.lista}>
      {dias.map((d, i) => (
        <View key={d.chave} ref={(no) => estado.registrar(d.chave, no)} collapsable={false}
          style={[estilos.dia, i > 0 ? [estilos.depoisDoPrimeiro, { borderTopColor: cores.divisor }] : null]}>
          {d.folga
            ? <Texto variante="suave" testID="dia-de-folga" style={estilos.folga}>{d.linhaDaFolga}</Texto>
            : <BlocoDoDia dia={d} aberto={!estado.fechados.has(d.chave)} aoAlternar={() => estado.alternar(d.chave)} estiloDoTitulo={abaixoDoTopo} />}
        </View>
      ))}
    </View>
  );
}

function BlocoDoDia({ dia, aberto, aoAlternar, estiloDoTitulo }: { dia: DiaDoPrescrito; aberto: boolean; aoAlternar: () => void; estiloDoTitulo: ViewStyle }) {
  const { cores } = useTema();
  const id = `dia-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const Seta = aberto ? ChevronUp : ChevronDown;
  return (
    <>
      <View role="heading" aria-level={3}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${dia.titulo}, ${dia.totais}`} accessibilityState={{ expanded: aberto }} aria-expanded={aberto}
          {...(Platform.OS === 'web' && aberto ? ({ 'aria-controls': id } as object) : null)}
          onPress={aoAlternar} style={(e) => [estilos.cabecalho, estiloDoTitulo, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
          <Texto style={[estilos.titulo, { color: cores.texto }]}>{dia.titulo}</Texto>
          <Texto variante="pequeno" style={estilos.totais}>{dia.totais}</Texto>
          <Seta size={18} color={cores.textoSuave} strokeWidth={2} />
        </Pressable>
      </View>
      {aberto ? (
        dia.exercicios.length === 0 ? <Texto variante="suave">Sem exercícios.</Texto> : (
          <View role="list" nativeID={id} style={estilos.exercicios}>
            {dia.exercicios.map((e) => (
              <View key={e.chave} role="listitem" style={estilos.exercicio}>
                <Texto style={[estilos.nome, { color: cores.texto }]}>{e.nome}</Texto>
                {e.selos.length === 0 ? <Texto variante="pequeno">Sem séries.</Texto> : (
                  <View style={estilos.selos}>{e.selos.map((s) => <SeloDaSerieNaTela key={s.chave} selo={s} />)}</View>
                )}
              </View>
            ))}
          </View>
        )
      ) : null}
    </>
  );
}

/**
 * Um grupo de séries: o selo curto na cor do tipo ("2× 6–8 · Working set · 1 RIR" no PC, "2× 6–8 · WS · 1 RIR" no celular)
 * e o texto inteiro ("2x6 a 8 - Working set · 1 RIR") para o leitor de tela e, na web, na dica do mouse; o selo sai da
 * leitura para não ler "Aquec." e "WS".
 */
function SeloDaSerieNaTela({ selo }: { selo: SeloDaSerie }) {
  const { categoria } = useCorDaSerie(selo.cor);
  const comDica = (no: View | null) => elementoDaWeb(no)?.setAttribute('title', selo.dica);
  return (
    <View testID="selo-da-serie">
      <View ref={comDica} aria-hidden>
        <Selo texto={selo.texto} categoria={categoria ?? undefined} pilula />
      </View>
      <Texto style={estilos.soParaLeitor}>{selo.dica}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  atalhos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(1) },
  dias: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -espaco(1) },
  // Alvo de 44 × 44 (sete cabem em 308 px, a área do painel no apoio mais estreito); hover no `sobre`, foco no anel do app.
  atalho: { minWidth: ALVO_TOQUE, minHeight: ALVO_TOQUE, paddingHorizontal: espaco(0.75), alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  textoDoAtalho: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
  lista: { gap: espaco(1) },
  dia: { gap: espaco(1) },
  depoisDoPrimeiro: { borderTopWidth: 1, paddingTop: espaco(1) },
  // O primeiro dia encosta nos atalhos sem a linha; o recuo negativo alinha o título com o texto e deixa o hover com folga.
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), marginHorizontal: -espaco(1), borderRadius: RAIO_CONTROLE },
  titulo: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21, flexShrink: 1, flexGrow: 1 },
  totais: { flexShrink: 0, fontVariant: ['tabular-nums'] },
  folga: { paddingVertical: espaco(1), fontVariant: ['tabular-nums'] },
  exercicios: { gap: espaco(2), paddingBottom: espaco(1) },
  exercicio: { gap: espaco(0.75) },
  nome: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
