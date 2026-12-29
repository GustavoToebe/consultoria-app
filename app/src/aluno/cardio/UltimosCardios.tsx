import { router } from 'expo-router';
import { ChevronRight, HeartPulse, Pencil, Share2, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { rotuloDoRitmo } from '../../dominio/evolucaoDoCardio';
import { camposDoTipo, distanciaDoRegistro, ritmoDoRegistro, tempoDoCardio, textosDoRegistro } from '../../dominio/registroDeCardio';
import { useAluno } from '../../offline/AlunoProvider';
import type { RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { alvoDoRegistro, caminhoDaImagem, diaDoCardio, origemEData, rotuloDoTipo, type AlvoDoCardio } from './alvoDoCardio';
import { QuadroDoCardio } from './IconeDoCardio';
import { useExcluirCardio } from './useExcluirCardio';

/** Quantos aparecem antes do "Ver todos". */
const PRIMEIROS = 5;

const ritmoDe = (c: RegistroCardioLocal) => (c.distanciaM ? ritmoDoRegistro(c.tipo, c.duracaoSeg, c.distanciaM) : null);

/** "4,2 km · 28:00 · 6:40 min/km": a linha quebra entre as partes, nunca antes da unidade. */
const resumo = (c: RegistroCardioLocal) =>
  [c.distanciaM ? distanciaDoRegistro(c.tipo, c.distanciaM) : null, tempoDoCardio(c.duracaoSeg), ritmoDe(c)].filter((p) => p !== null).map((p) => p.replaceAll(' ', '\u00a0')).join(' · ');

/** "Últimos" da casa do cardio: os dos últimos 60 dias (o Histórico tem os cartões dele). Tocar abre o detalhe com as ações. */
export function UltimosCardios({ registrar, aoVerEvolucao }: { registrar: (alvo: AlvoDoCardio) => void; aoVerEvolucao: () => void }) {
  const { cardios, falhasDeCardio, tentarDeNovo, carregando } = useAluno();
  const [todos, setTodos] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const { pedirExclusao, painel } = useExcluirCardio();
  const hoje = hojeEmBrasilia();
  const lista = [...cardios].sort((a, b) => b.data.localeCompare(a.data) || b.alteradoEm.localeCompare(a.alteradoEm));
  const visiveis = todos ? lista : lista.slice(0, PRIMEIROS);
  return (
    <Cartao titulo="Últimos" acoes={lista.length ? <Botao rotulo="Ver evolução" rotuloAcessivel="Ver evolução do cardio" tipo="acao" tamanho="pequeno" aoTocar={aoVerEvolucao} /> : undefined}>
      {lista.length ? null : carregando ? <Esqueleto cartoes={1} /> : <Vazio Icone={HeartPulse} titulo="Nenhum cardio registrado" texto="O que você fizer no treino ou por conta própria aparece aqui." />}
      {lista.length ? (
        <View role="list">
          {visiveis.map((c, i) => <Linha key={c.id} cardio={c} dia={diaDoCardio(c.data, hoje)} comFilete={i > 0} aoTocar={() => setAberto(c.id)} />)}
        </View>
      ) : null}
      {lista.length > PRIMEIROS || falhasDeCardio.length ? (
        <LinhaDeAcoes>
          {lista.length > PRIMEIROS ? <Botao rotulo={todos ? 'Ver menos' : `Ver todos (${lista.length})`} rotuloAcessivel={todos ? 'Ver menos cardios' : `Ver todos (${lista.length}) os cardios`} tipo="fantasma" aoTocar={() => setTodos(!todos)} /> : null}
          {falhasDeCardio.length ? <Botao rotulo="Tentar enviar de novo" rotuloAcessivel="Tentar enviar de novo os cardios" tipo="secundario" aoTocar={() => void tentarDeNovo()} /> : null}
        </LinhaDeAcoes>
      ) : null}
      <DetalheDoCardio cardio={lista.find((c) => c.id === aberto) ?? null} aoFechar={() => setAberto(null)}
        aoEditar={(c) => { setAberto(null); registrar(alvoDoRegistro(c)); }} aoExcluir={pedirExclusao} />
      {painel}
    </Cartao>
  );
}

function Situacao({ cardio }: { cardio: RegistroCardioLocal }) {
  if (cardio.situacao === 'LOCAL') return <Selo texto="Aguardando envio" />;
  return cardio.situacao === 'FALHOU' ? <Selo texto="Não enviado" tipo="perigo" /> : null;
}

function Linha({ cardio, dia, comFilete, aoTocar }: { cardio: RegistroCardioLocal; dia: string; comFilete: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  const situacao = cardio.situacao === 'LOCAL' ? ', aguardando envio' : cardio.situacao === 'FALHOU' ? ', não enviado' : '';
  return (
    <View role="listitem" style={comFilete ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${rotuloDoTipo(cardio.tipo)}, ${resumo(cardio)}, ${dia}${situacao}`} onPress={aoTocar}
        style={(estado) => [estilos.linha, sobre(estado) && { backgroundColor: cores.sobre }]}>
        <QuadroDoCardio tipo={cardio.tipo} />
        <View style={estilos.textos}>
          <Texto style={estilos.nome}>{rotuloDoTipo(cardio.tipo)}</Texto>
          <Texto variante="suave" numerico>{resumo(cardio)}</Texto>
          <Situacao cardio={cardio} />
        </View>
        <Texto variante="suave" numerico>{dia}</Texto>
        <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
      </Pressable>
    </View>
  );
}

const ROTULOS = { inclinacao: 'Inclinação', nivel: 'Nível ou carga', andares: 'Andares', esforco: 'Esforço' } as const;
type Extra = keyof typeof ROTULOS;

function DetalheDoCardio({ cardio, aoFechar, aoEditar, aoExcluir }: {
  cardio: RegistroCardioLocal | null; aoFechar: () => void; aoEditar: (c: RegistroCardioLocal) => void; aoExcluir: (c: RegistroCardioLocal) => void;
}) {
  // Com o cardio excluído a folha fecha sozinha; até ela sair, continua mostrando o último.
  const [ultimo, setUltimo] = useState(cardio);
  if (cardio && cardio !== ultimo) setUltimo(cardio);
  const c = cardio ?? ultimo;
  if (!c) return null;
  const textos = textosDoRegistro(c.tipo, c);
  const campos = camposDoTipo(c.tipo);
  const extras = campos.filter((campo): campo is Extra => campo in ROTULOS);
  return (
    <Folha visivel={!!cardio} titulo={rotuloDoTipo(c.tipo)} subtitulo={origemEData(c)} aoFechar={aoFechar}
      rodape={<>
        <Botao rotulo="Excluir" rotuloAcessivel="Excluir cardio" Icone={Trash2} tipo="perigo" aoTocar={() => aoExcluir(c)} />
        <Botao rotulo="Editar" rotuloAcessivel="Editar cardio" Icone={Pencil} tipo="secundario" aoTocar={() => aoEditar(c)} />
        <Botao rotulo="Criar imagem" rotuloAcessivel="Criar imagem do cardio" Icone={Share2} tipo="acao" aoTocar={() => { aoFechar(); depoisDeFecharAsFolhas(() => router.push(caminhoDaImagem(c))); }} />
      </>}>
      <View style={estilos.campos}>
        <Campo rotulo="Tempo" valor={tempoDoCardio(c.duracaoSeg)} />
        {campos.includes('distancia') ? <Campo rotulo="Distância" valor={c.distanciaM ? distanciaDoRegistro(c.tipo, c.distanciaM) : null} /> : null}
        {ritmoDe(c) ? <Campo rotulo={rotuloDoRitmo(c.tipo) ?? 'Ritmo'} valor={ritmoDe(c)} /> : null}
        {extras.map((e) => <Campo key={e} rotulo={ROTULOS[e]} valor={textos[e] ? (e === 'inclinacao' ? `${textos[e]}%` : textos[e]) : null} />)}
      </View>
      {c.situacao === 'FALHOU' || c.situacao === 'LOCAL' ? (
        <View style={estilos.situacao}>
          <Situacao cardio={c} />
          {c.situacao === 'FALHOU' && c.motivo ? <Texto variante="pequeno">{c.motivo}</Texto> : null}
        </View>
      ) : null}
    </Folha>
  );
}

const Campo = ({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) => (
  <View style={estilos.campo}><CampoLeitura rotulo={rotulo} valor={valor} numerico /></View>
);

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1.5), paddingVertical: espaco(1.25) },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25), alignItems: 'flex-start' },
  nome: { fontFamily: fontes.semi },
  campos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  campo: { flexBasis: 120, flexGrow: 1 },
  situacao: { gap: espaco(0.5), alignItems: 'flex-start' },
});
