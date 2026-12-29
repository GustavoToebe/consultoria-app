import { Check, Clock } from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { type NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, type TextInputKeyPressEventData, useWindowDimensions, View } from 'react-native';

import type { RetanguloNaJanela } from '../../dominio/agendaCalendario';
import { mascaraDaHora } from '../../dominio/agendaHorario';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { CamadaDoBalao } from '../../ui/camadaDoBalao';
import { Campo } from '../../ui/Campo';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TABULAR } from './NumeroDoDia';

export interface OpcaoDeHora {
  /** O que vai para o formulário ao escolher (a hora do início ou a duração do fim). */
  valor: string;
  /** HH:MM. */
  hora: string;
  /** "1 h", "30 min, dia seguinte". */
  detalhe?: string;
}

interface Props {
  rotulo: string;
  /** O que a lista diz no título ("Início (Brasília)"). */
  titulo: string;
  /** O texto do campo (HH:MM, ou o que está sendo digitado). */
  texto: string;
  aoDigitar: (texto: string) => void;
  /** Saiu do campo (o fim confere aqui o que ficou digitado). */
  aoSair?: () => void;
  /** A lista de apoio (de 15 em 15 min). */
  opcoes: readonly OpcaoDeHora[];
  /** O `valor` da opção que é a atual (destacada e rolada para a vista). */
  atual?: string;
  aoEscolher: (valor: string) => void;
  erro?: string | null;
  /** Enter no campo (o editor salva). */
  aoEnviar?: () => void;
  /** Dentro de uma pílula que já tem a moldura (Reserva online): só o texto, com a linha embaixo no foco e no erro. */
  naPilula?: boolean;
}

/**
 * Hora digitável (editor da Agenda): campo com máscara HH:MM de 24 h ("0930" vira "09:30") e a lista de 15 em 15 min como
 * apoio, nunca o único caminho; no fim, cada opção diz a duração ("10:00 · 1 h", 29/12, no lugar dos botões). No PC a lista abre
 * embaixo do campo ao focar (combobox); no celular, numa folha, pelo relógio. A regra do que vale é de `dominio/agendaHorario`.
 */
export function CampoDeHora(p: Props) {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= LARGURA_MENU_LATERAL ? <HoraComLista {...p} /> : <HoraComFolha {...p} />;
}

const doCampo = ({ rotulo, texto, erro, aoEnviar, naPilula }: Props) => ({
  ...(naPilula ? { sublinhado: true, centralizado: true, corDaBorda: 'transparent' } : null), rotulo, rotuloOculto: true, valor: texto, erro, erroSemTexto: true, placeholder: 'HH:MM', keyboardType: 'number-pad', inputMode: 'numeric',
  maxLength: 5, numerico: true, autoCorrect: false, onSubmitEditing: aoEnviar, returnKeyType: 'done',
} as const);

const nomeDaOpcao = (o: OpcaoDeHora) => (o.detalhe ? `${o.hora}, ${o.detalhe}` : o.hora);

function HoraComFolha(p: Props) {
  const { rotulo, titulo, aoDigitar, aoSair, opcoes, atual, aoEscolher } = p;
  const { cores, fatorTexto } = useTema();
  const [lista, setLista] = useState(false);
  return (
    <View style={{ width: escalar(118, fatorTexto), maxWidth: '100%' }}>
      <Campo {...doCampo(p)} aoMudar={(t) => aoDigitar(mascaraDaHora(t))} onBlur={aoSair}
        acao={<IconeBotao Icone={Clock} rotulo={`Escolher ${rotulo.toLowerCase()} na lista`} aoTocar={() => setLista(true)} />} />
      {lista ? (
        <Folha visivel titulo={titulo} aoFechar={() => setLista(false)}>
          <View accessibilityRole="radiogroup" accessibilityLabel={rotulo} style={estilos.lista}>
            {opcoes.length ? opcoes.map((o) => {
              const ativa = o.valor === atual;
              return (
                <Pressable key={o.valor} accessibilityRole="radio" accessibilityState={{ checked: ativa }} aria-checked={ativa} accessibilityLabel={nomeDaOpcao(o)}
                  onPress={() => { aoEscolher(o.valor); setLista(false); }}
                  ref={ativa ? (no) => (no as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'center' }) : undefined}
                  style={(e) => [estilos.opcao, { backgroundColor: ativa ? cores.sobre : sobre(e) ? cores.superficie2 : 'transparent', borderColor: ativa ? cores.bordaCampo : 'transparent' }]}>
                  <LinhaDaOpcao opcao={o} ativa={ativa} />
                </Pressable>
              );
            }) : <Texto variante="suave">Informe o início primeiro.</Texto>}
          </View>
        </Folha>
      ) : null}
    </View>
  );
}

function LinhaDaOpcao({ opcao: o, ativa }: { opcao: OpcaoDeHora; ativa: boolean }) {
  const { cores } = useTema();
  return <>
    <Texto style={[estilos.hora, TABULAR]}>{o.hora}</Texto>
    <Texto variante="suave" style={estilos.detalhe}>{o.detalhe ?? ''}</Texto>
    {ativa ? <Check size={18} color={cores.texto} strokeWidth={2.5} aria-hidden /> : null}
  </>;
}

function lugarDe(no: View | null): RetanguloNaJanela | null {
  const r = (no as unknown as HTMLElement | null)?.getBoundingClientRect?.();
  return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

const LARGURA_DA_LISTA = 216;
/** Cinco opções à vista. */
const ALTURA_DA_LISTA = 5 * ALVO_TOQUE + espaco(1);

/**
 * PC: combobox (WAI-ARIA APG). O foco fica no campo; as setas andam na lista, Enter escolhe só depois delas (senão salva, como nos
 * outros campos) e Esc fecha só a lista. Hora completa digitada, sair do campo ou girar a roda também a fecham.
 */
function HoraComLista(p: Props) {
  const { titulo, aoDigitar, aoSair, opcoes, atual, aoEscolher, naPilula } = p;
  const { cores, bordas, fatorTexto } = useTema();
  const { height } = useWindowDimensions();
  const caixa = useRef<View>(null);
  const id = useId();
  const [lugar, setLugar] = useState<RetanguloNaJanela | null>(null);
  // A opção em que as setas pararam; `null` = ninguém andou na lista.
  const [andou, setAndou] = useState<number | null>(null);
  const daAtual = opcoes.findIndex((o) => o.valor === atual);
  const fechar = () => { setLugar(null); setAndou(null); };
  const abrir = () => { if (opcoes.length) setLugar(lugarDe(caixa.current)); };
  const escolher = (o: OpcaoDeHora) => { aoEscolher(o.valor); fechar(); };
  const aberta = lugar !== null && opcoes.length > 0;

  useEffect(() => {
    if (!aberta) return undefined;
    // Girar a roda fora da lista a fecha. A rolagem que o próprio foco causa (campo na beirada) só leva a lista junto.
    const sair = (e: Event) => { if (!(e.target instanceof Element && e.target.closest('[role="listbox"]'))) { setLugar(null); setAndou(null); } };
    const seguir = (e: Event) => { if (!(e.target instanceof Element && e.target.closest('[role="listbox"]'))) setLugar(lugarDe(caixa.current)); };
    window.addEventListener('wheel', sair, { capture: true, passive: true });
    window.addEventListener('scroll', seguir, true);
    window.addEventListener('resize', sair);
    return () => { window.removeEventListener('wheel', sair, true); window.removeEventListener('scroll', seguir, true); window.removeEventListener('resize', sair); };
  }, [aberta]);
  // A opção atual (ou a das setas) fica à vista na lista.
  const aVista = andou ?? Math.max(0, daAtual);
  useEffect(() => {
    if (aberta) document.getElementById(`${id}-${aVista}`)?.scrollIntoView({ block: 'nearest' });
  }, [aberta, aVista, id]);

  const aoTeclar = (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const { key } = e.nativeEvent;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault();
      if (!aberta) { abrir(); return; }
      const de = andou ?? daAtual;
      setAndou(key === 'ArrowDown' ? Math.min(opcoes.length - 1, de + 1) : Math.max(0, de - 1));
    } else if (key === 'Enter' && aberta && andou !== null) {
      e.preventDefault();
      escolher(opcoes[andou]);
    } else if (key === 'Escape' && aberta) {
      e.preventDefault();
      fechar();
    }
  };
  const abaixo = lugar ? lugar.y + lugar.h + 4 : 0;
  const topo = lugar && abaixo + ALTURA_DA_LISTA > height - espaco(1) && lugar.y > ALTURA_DA_LISTA ? { bottom: height - lugar.y + 4 } : { top: abaixo };
  return (
    <View ref={caixa} collapsable={false} style={{ width: escalar(naPilula ? 48 : 80, fatorTexto), maxWidth: '100%' }}>
      <Campo {...doCampo(p)} aoMudar={(t) => {
        const hora = mascaraDaHora(t);
        aoDigitar(hora);
        if (hora.length === 5) fechar(); else abrir();
      }} onFocus={abrir} onBlur={() => { fechar(); aoSair?.(); }} onKeyPress={aoTeclar} role="combobox" aria-expanded={aberta}
      {...({ onClick: abrir, 'aria-autocomplete': 'none', 'aria-controls': aberta ? id : undefined, 'aria-activedescendant': aberta && andou !== null ? `${id}-${andou}` : undefined } as object)} />
      {aberta && lugar ? (
        <CamadaDoBalao>
          {/* O toque não tira o foco do campo: sem isso o `blur` fecharia a lista antes do clique. */}
          <View aria-label={titulo} nativeID={id} {...({ role: 'listbox', onMouseDown: (e: Event) => e.preventDefault() } as object)}
            style={[estilos.suspensa, topo, { left: lugar.x, backgroundColor: cores.superficie, borderColor: cores.borda, borderWidth: Math.max(1, bordas.bloco) }]}>
            <ScrollView contentContainerStyle={estilos.dentroDaSuspensa} tabIndex={-1}>
              {opcoes.map((o, i) => (
                <Pressable key={o.valor} role="option" nativeID={`${id}-${i}`} aria-selected={i === daAtual} accessibilityLabel={nomeDaOpcao(o)} focusable={false} tabIndex={-1}
                  onPress={() => escolher(o)}
                  style={(e) => [estilos.opcao, estilos.opcaoSuspensa, { backgroundColor: i === andou || sobre(e) ? cores.sobre : i === daAtual ? cores.superficie2 : 'transparent', borderColor: i === andou ? cores.bordaCampo : 'transparent' }]}>
                  <LinhaDaOpcao opcao={o} ativa={i === daAtual} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </CamadaDoBalao>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: 2 },
  opcao: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
  },
  hora: { fontFamily: fontes.semi, minWidth: 52 },
  detalhe: { flex: 1 },
  suspensa: { position: 'absolute', width: LARGURA_DA_LISTA, maxHeight: ALTURA_DA_LISTA, borderRadius: RAIO_CONTROLE, overflow: 'hidden', pointerEvents: 'auto' },
  dentroDaSuspensa: { padding: espaco(0.5) },
  opcaoSuspensa: { gap: espaco(1), paddingHorizontal: espaco(1) },
});
