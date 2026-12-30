import { router, useLocalSearchParams } from 'expo-router';
import { Play, Plus } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import type { TipoDeRegistroDeCardio } from '../../api/tipos';
import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { METAS_EM_MINUTOS, metaDigitada, tiposPorUso } from '../../dominio/cardioDoAluno';
import { useAluno } from '../../offline/AlunoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { visualDoChip } from '../../ui/ChipsDeFiltro';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TelaDoAluno } from '../TelaDoAluno';
import { useHojeEmBrasilia } from '../useDiaDeHoje';
import { alvoNovo, CAMINHO_DO_CARDIO, rotuloDoTipo } from './alvoDoCardio';
import { ALTURA_DO_BOTAO } from './EtapaDaJanela';
import { IconeDoCardio } from './IconeDoCardio';
import { useAcoesDoCardio } from './useAcoesDoCardio';

/** Com "Ver todos", a grade de três colunas fica cheia. */
const PRIMEIROS = 5;
type Meta = 'LIVRE' | 'OUTRO' | number;

/**
 * "Outro cardio": o tipo e, se quiser, a meta de tempo, em botões. "Começar" abre o cronômetro por cima; ao fechá-lo, volta à
 * casa do cardio. O endereço é o de antes: `?modo=agora` é esta tela e `?modo=feito` já abre o "Já fiz"; com um cardio em
 * andamento, abre direto nele.
 */
export function TelaEscolherCardio() {
  return <TelaDoAluno bordas={['top']}><Conteudo /></TelaDoAluno>;
}

function Conteudo() {
  const hoje = useHojeEmBrasilia();
  const { modo } = useLocalSearchParams<{ modo?: string }>();
  const { cardios } = useAluno();
  const acoes = useAcoesDoCardio({
    aoFechar: () => depoisDeFecharAsFolhas(() => router.dismissTo(CAMINHO_DO_CARDIO)),
    inicial: modo === 'feito' ? alvoNovo(hoje) : undefined,
  });
  // O cronômetro guardado chega do aparelho depois do primeiro desenho; abre uma vez só.
  const [conferido, setConferido] = useState(modo === 'feito');
  if (!conferido && acoes.andamento) {
    setConferido(true);
    acoes.abrir();
  }

  const { ordem, ultimo } = tiposPorUso(cardios);
  const [escolhido, setEscolhido] = useState<TipoDeRegistroDeCardio | null>(null);
  const [todos, setTodos] = useState(false);
  const [meta, setMeta] = useState<Meta>('LIVRE');
  const [outra, setOutra] = useState('');
  const [tentou, setTentou] = useState(false);
  const campoDaMeta = useRef<TextInput>(null);
  const tipo = escolhido ?? ultimo;
  const minutos = meta === 'LIVRE' ? null : meta === 'OUTRO' ? metaDigitada(outra) : meta;
  const erroDaMeta = tentou && meta === 'OUTRO' && !minutos ? 'Digite de 1 a 600 minutos.' : null;
  const erroDoTipo = tentou && !tipo ? 'Escolha o que você vai fazer.' : null;
  const comecar = () => {
    setTentou(true);
    if (!tipo) return;
    if (meta === 'OUTRO' && !minutos) return campoDaMeta.current?.focus();
    setConferido(true);
    // A data é a do começo: passar da meia-noite não muda o dia do cardio (D8).
    acoes.comecar({ data: hojeEmBrasilia(), tipo, metaSeg: minutos ? minutos * 60 : null });
  };

  return (
    <>
      <Cabecalho titulo="Outro cardio" voltar={CAMINHO_DO_CARDIO} />
      <View style={estilos.conteudo}>
        <Grupo titulo="O que você vai fazer?" erro={erroDoTipo}>
          {(todos ? ordem : ordem.slice(0, PRIMEIROS)).map((t) => (
            <Opcao key={t} rotulo={rotuloDoTipo(t)} marcada={t === tipo} alta aoTocar={() => setEscolhido(t)} icone={(cor) => <IconeDoCardio tipo={t} tamanho={26} cor={cor} />} />
          ))}
          {todos ? null : <Opcao rotulo="Ver todos" acao alta aoTocar={() => setTodos(true)} icone={(cor) => <Plus size={26} color={cor} aria-hidden />} />}
        </Grupo>
        <View style={estilos.meta}>
          <Grupo titulo="Meta de tempo">
            <Opcao rotulo="Livre" marcada={meta === 'LIVRE'} aoTocar={() => setMeta('LIVRE')} />
            {METAS_EM_MINUTOS.map((m) => <Opcao key={m} rotulo={`${m} min`} marcada={meta === m} aoTocar={() => setMeta(m)} />)}
            <Opcao rotulo="Outro" marcada={meta === 'OUTRO'} aoTocar={() => setMeta('OUTRO')} />
          </Grupo>
          {meta === 'OUTRO' ? (
            <View style={estilos.outra}><Campo ref={campoDaMeta} rotulo="Minutos" valor={outra} aoMudar={setOutra} erro={erroDaMeta} keyboardType="number-pad" sufixo="min" numerico autoFocus /></View>
          ) : null}
          <Texto variante="suave">A meta só avisa quando chegar. O tempo continua contando.</Texto>
        </View>
        <Botao rotulo={tipo ? `Começar ${rotuloDoTipo(tipo).toLowerCase()}` : 'Começar'} tipo="acaoCheia" cheio Icone={Play} style={estilos.comecar} aoTocar={comecar} />
      </View>
      {acoes.pecas}
    </>
  );
}

function Grupo({ titulo, erro, children }: { titulo: string; erro?: string | null; children: ReactNode }) {
  return (
    <View role="radiogroup" aria-label={titulo} style={estilos.grupo}>
      <Texto variante="bloco" nivel={2}>{titulo}</Texto>
      <View style={estilos.grade}>{children}</View>
      {erro ? <MensagemDeErro erro={erro} /> : null}
    </View>
  );
}

/** Uma opção da grade de três colunas; `acao` é o "Ver todos", que não se marca. */
function Opcao({ rotulo, marcada = false, acao = false, alta = false, aoTocar, icone }: {
  rotulo: string; marcada?: boolean; acao?: boolean; alta?: boolean; aoTocar: () => void; icone?: (cor: string) => ReactNode;
}) {
  const { cores } = useTema();
  const cor = marcada ? cores.acao : cores.texto;
  return (
    <Pressable accessibilityRole={acao ? 'button' : 'radio'} accessibilityLabel={rotulo} {...(acao ? null : { accessibilityState: { checked: marcada }, 'aria-checked': marcada })} onPress={aoTocar}
      style={(estado) => {
        const v = visualDoChip(cores, marcada, sobre(estado));
        return [estilos.opcao, alta && estilos.alta, { backgroundColor: v.fundo, borderColor: marcada ? cores.acao : v.borda }];
      }}>
      {icone?.(cor)}
      <Texto numberOfLines={2} cor={cor} style={estilos.rotulo}>{rotulo}</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  conteudo: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: espaco(3) },
  grupo: { gap: espaco(1.5) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  // Três por linha: a base passa de um quarto da largura, então a quarta não cabe.
  opcao: { flexBasis: '30%', flexGrow: 1, minWidth: 0, minHeight: espaco(6), alignItems: 'center', justifyContent: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1) },
  alta: { minHeight: espaco(11), borderRadius: RAIO },
  rotulo: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 18, textAlign: 'center' },
  meta: { gap: espaco(1.5) },
  outra: { maxWidth: 200, minHeight: ALVO_TOQUE },
  comecar: { minHeight: ALTURA_DO_BOTAO },
});
