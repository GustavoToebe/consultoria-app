import { CalendarDays } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta, VariacaoDaDieta } from '../../api/tipos';
import { DIAS_CURTOS } from '../../dominio/editorTreino';
import {
  diasSemVariacao, dividirPorDia, duplicarVariacao, excluirVariacao, herdeiraDosDias, LIMITE_DE_VARIACOES, moverVariacao, nomeDaVariacao, novaVariacao, passarDia,
  renomearVariacao, textoDosDiasCurtos, usarEmTodosOsDias,
} from '../../dominio/variacoesDaDieta';
import { espaco } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { MarcadorDeOpcao } from '../../ui/MarcadorDeOpcao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Texto } from '../../ui/Texto';
import { mostrarAbaixoDaBarra } from '../plano/TelaDoEditor';
import { AbasDeVariacao, type AcoesDaVariacao } from './AbasDeVariacao';
import { useCorDaVariacao } from './corDaVariacao';
import { FaixaDaSemana } from './FaixaDaSemana';

type Mudanca = (a: ConteudoDieta) => ConteudoDieta;
/** Muda as variações com o nome no histórico e o aviso rápido "Desfazer"; `volta` = como desfazer (padrão: o conteúdo de antes). */
export type AplicarNasVariacoes = (rotulo: string, mudanca: Mudanca, volta?: Mudanca) => void;

/** Id (web) e chave (celular) das abas: o "Editar variações" da configuração leva até elas. */
export const ID_DAS_VARIACOES = 'variacoes-da-dieta';
const limiteDe = (c: ConteudoDieta) => (c.variacoes.length >= LIMITE_DE_VARIACOES ? `No máximo ${LIMITE_DE_VARIACOES} variações, uma por dia.` : null);

/**
 * O bloco "Dias da semana" da "Configuração do plano" (22/12), só leitura: sem variação, a frase e o "Criar variação por dia"
 * logo embaixo; com variações, os dias de cada uma e o "Editar variações", que leva às abas, o único lugar em que elas mudam.
 * `aoCriar` nulo = o editor em leitura (sem botões).
 */
export function DiasDaSemanaDaDieta({ conteudo: c, aoCriar }: { conteudo: ConteudoDieta; aoCriar?: () => void }) {
  const corDa = useCorDaVariacao();
  const { rolarAte } = useRolagem();
  // Depois de a tela redesenhar (criar faz as abas aparecerem).
  const irAsVariacoes = () => { setTimeout(() => mostrarAbaixoDaBarra(ID_DAS_VARIACOES, true), 0); rolarAte([ID_DAS_VARIACOES]); };
  const n = c.variacoes.length;
  if (n === 0) {
    return (
      <View style={estilos.bloco}>
        <Texto>Mesma dieta todos os dias</Texto>
        {aoCriar ? <Botao rotulo="Criar variação por dia" tipo="acao" Icone={CalendarDays} style={estilos.botao} aoTocar={() => { aoCriar(); irAsVariacoes(); }} /> : null}
      </View>
    );
  }
  const semDia = diasSemVariacao(c);
  return (
    <View style={estilos.bloco}>
      <Texto>{n === 1 ? '1 variação' : `${n} variações`}</Texto>
      <View role="list" style={estilos.lista}>
        {c.variacoes.map((v, i) => (
          <View key={v.uid} role="listitem" style={estilos.linha}>
            <MarcadorDeOpcao letra={String(i + 1)} selecionado={false} cor={corDa(i)} />
            <Texto style={estilos.texto}>{`${v.dias.length ? textoDosDiasCurtos(v.dias) : 'Sem dias'}: ${nomeDaVariacao(v)}`}</Texto>
          </View>
        ))}
      </View>
      {semDia.length ? <Texto variante="suave">{`Sem dieta: ${textoDosDiasCurtos(semDia)}`}</Texto> : null}
      {aoCriar ? <Botao rotulo="Editar variações" tipo="secundario" style={estilos.botao} aoTocar={irAsVariacoes} /> : null}
    </View>
  );
}

/** "Criar variação por dia": a dieta de antes vira a "Variação 1" e a cópia dela, a "Variação 2", abre para receber os dias. */
export function criarPrimeiraVariacao(c: ConteudoDieta, aplicar: AplicarNasVariacoes, aoAbrir: (uid: string) => void) {
  const dividida = dividirPorDia(c);
  aplicar('Variação criada. A dieta de antes virou a Variação 1.', () => dividida);
  aoAbrir(dividida.variacoes[1].uid);
}

/**
 * As variações da dieta (22/12: tudo o que muda nelas está aqui): as abas, com o ⋯ de cada uma; a faixa dos sete dias; e os
 * avisos (variação sem dia trava a publicação; dia descoberto, só em dieta antiga, avisa). As mudanças desfazíveis saem no
 * aviso rápido. Sem variação, nada.
 */
export function VariacoesNoTopo({ conteudo: c, aberta, comProblema, aoAbrir, aplicar, alterar, leitura = false }: {
  conteudo: ConteudoDieta;
  aberta: VariacaoDaDieta | null;
  /** Uids com problema na validação: ícone de erro na aba da variação. */
  comProblema: ReadonlySet<string>;
  aoAbrir: (uid: string) => void;
  aplicar: AplicarNasVariacoes;
  /** Mudança que só entra no histórico do editor, sem aviso (nome, ordem). */
  alterar: (rotulo: string, mudanca: Mudanca) => void;
  /** O editor em leitura (15/12): as abas só trocam a variação e os dias só mostram de quem são. */
  leitura?: boolean;
}) {
  const { avisar } = useAviso();
  const primeiroDia = useRef<View>(null);
  const [confirmar, setConfirmar] = useState<{ acao: 'excluir' | 'todos'; uid: string } | null>(null);
  if (!aberta) return null;
  const semDia = diasSemVariacao(c);
  const topo = (conteudo: ReactNode) => <AlvoDeRolagem chave={ID_DAS_VARIACOES}><View nativeID={ID_DAS_VARIACOES} style={estilos.topo}>{conteudo}</View></AlvoDeRolagem>;
  if (leitura) {
    return topo(<>
      <AbasDeVariacao variacoes={c.variacoes} aberta={aberta.uid} comProblema={comProblema} aoAbrir={aoAbrir} />
      <FaixaDaSemana conteudo={c} aberta={aberta} />
      {semDia.length ? <Texto variante="pequeno">{`Sem dieta marcada: ${textoDosDiasCurtos(semDia)}.`}</Texto> : null}
    </>);
  }

  const vazias = c.variacoes.filter((v) => v.dias.length === 0);
  const da = (uid: string) => c.variacoes.find((v) => v.uid === uid) ?? aberta;
  const acoes: AcoesDaVariacao = {
    renomear: (uid, nome) => alterar('Nome da variação', (a) => renomearVariacao(a, uid, nome)),
    escolherDias: (uid) => { aoAbrir(uid); primeiroDia.current?.focus(); },
    duplicar: (uid) => {
      const depois = duplicarVariacao(c, uid);
      const copia = depois.variacoes[c.variacoes.findIndex((v) => v.uid === uid) + 1];
      if (depois === c) return;
      aplicar(`“${nomeDaVariacao(da(uid))}” duplicada. Escolha os dias da cópia.`, () => depois);
      aoAbrir(copia.uid);
    },
    usarEmTodosOsDias: (uid) => setConfirmar({ acao: 'todos', uid }),
    excluir: (uid) => setConfirmar({ acao: 'excluir', uid }),
    // A aberta continua aberta (sem escolha guardada, a aberta é a primeira).
    mover: (de, para) => { aoAbrir(aberta.uid); alterar('Ordem das variações', (a) => moverVariacao(a, de, para)); },
  };
  const criar = () => {
    const depois = novaVariacao(c);
    const nova = depois.variacoes.at(-1);
    if (depois === c || !nova) return;
    aplicar(`${nova.rotulo} criada, sem refeições. Escolha os dias dela.`, () => depois);
    aoAbrir(nova.uid);
  };
  const passar = (dia: number) => {
    const curto = DIAS_CURTOS[dia - 1];
    const dona = c.variacoes.find((v) => v.dias.includes(dia));
    if (dona?.uid === aberta.uid) return avisar(`${curto} já é da ${nomeDaVariacao(aberta)}. Para mudar, abra outra variação e toque no dia.`);
    aplicar(dona ? `${curto} saiu da ${nomeDaVariacao(dona)}.` : `${curto} entrou na ${nomeDaVariacao(aberta)}.`, (a) => passarDia(a, aberta.uid, dia),
      dona ? (a) => passarDia(a, dona.uid, dia) : undefined);
  };
  const alvo = confirmar ? da(confirmar.uid) : aberta;
  return topo(<>
    <AbasDeVariacao variacoes={c.variacoes} aberta={aberta.uid} comProblema={comProblema} aoAbrir={aoAbrir} acoes={acoes} aoCriar={criar} limite={limiteDe(c)} />
    <FaixaDaSemana conteudo={c} aberta={aberta} aoPassar={passar} refDoPrimeiro={primeiroDia} />
    {vazias.length ? (
      <Alerta tom="atencao" titulo="Sem dias: o aluno não vê"
        texto={`${vazias.map(nomeDaVariacao).join(', ')} ainda ${vazias.length === 1 ? 'não tem dia' : 'não têm dia'}. Para publicar, cada variação precisa de ao menos um.`} />
    ) : null}
    {semDia.length ? (
      <Alerta tom="atencao" titulo="Dias sem dieta marcada"
        texto={`${textoDosDiasCurtos(semDia)}: o aluno vê "Sem dieta marcada para hoje". Pode publicar assim.`} />
    ) : null}
    <PainelConfirmacao visivel={confirmar?.acao === 'excluir'} titulo={`Excluir “${nomeDaVariacao(alvo)}”?`}
      mensagem={`As refeições dela saem. ${alvo.dias.length ? `Os dias dela (${textoDosDiasCurtos(alvo.dias)}) passam para “${nomeDaVariacao(herdeiraDosDias(c, alvo.uid) ?? alvo)}”.` : 'Ela não tem dias, então a semana não muda.'} Dá para desfazer logo depois.`}
      rotuloConfirmar="Excluir variação" perigo aoCancelar={() => setConfirmar(null)}
      aoConfirmar={() => { setConfirmar(null); aplicar(`${nomeDaVariacao(alvo)} excluída.`, (a) => excluirVariacao(a, alvo.uid)); }} />
    <PainelConfirmacao visivel={confirmar?.acao === 'todos'} titulo={`Usar “${nomeDaVariacao(alvo)}” em todos os dias?`}
      mensagem={`A dieta volta a ser uma só: as refeições de “${nomeDaVariacao(alvo)}” valem nos 7 dias.${textoDasQueSaem(c, alvo)} Dá para desfazer logo depois.`}
      rotuloConfirmar="Usar em todos os dias" perigo={c.variacoes.length > 1} aoCancelar={() => setConfirmar(null)}
      aoConfirmar={() => { setConfirmar(null); aplicar(`A dieta voltou a ser uma só, com ${nomeDaVariacao(alvo)}.`, (a) => usarEmTodosOsDias(a, alvo.uid)); }} />
  </>);
}

function textoDasQueSaem(c: ConteudoDieta, fica: VariacaoDaDieta): string {
  const saem = c.variacoes.filter((v) => v.uid !== fica.uid).map((v) => `“${nomeDaVariacao(v)}”`);
  if (saem.length === 0) return '';
  return saem.length === 1 ? ` ${saem[0]} é apagada, com as refeições dela.` : ` ${saem.slice(0, -1).join(', ')} e ${saem.at(-1)} são apagadas, com as refeições delas.`;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1), alignItems: 'flex-start' },
  botao: { alignSelf: 'flex-start' },
  lista: { gap: espaco(0.75), alignSelf: 'stretch' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  texto: { flexShrink: 1 },
  topo: { gap: espaco(1.5) },
});
