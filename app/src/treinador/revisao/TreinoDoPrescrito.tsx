import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, Sessao } from '../../api/tipos';
import { gruposDaSessao, type GrupoDeExercicios } from '../../dominio/combinacoes';
import { normalizarTreino } from '../../dominio/editorTreino';
import { ehFolga } from '../../dominio/prescritoDaAtualizacao';
import { daSemana, quantasSemanas, semanaDoUid, todasAsSessoes } from '../../dominio/semanasDoTreino';
import { descansoSoDoGrupo } from '../../dominio/textoDoGrupo';
import { resumoDoTreino } from '../../dominio/volumeDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { mostrarAbaixoDaBarra } from '../plano/TelaDoEditor';
import { AbasDeSemanaDoTreino } from '../treino/AbasDeSemanaDoTreino';
import { CartaoExercicio } from '../treino/CartaoExercicio';
import { GrupoNaLista } from '../treino/CartaoGrupo';
import { CartaoSessao } from '../treino/CartaoSessao';
import { ID_DO_INSPETOR, InspetorDoExercicio, type PropsDoInspetor } from '../treino/InspetorDoExercicio';
import { ItemDaListaDeExercicios, ListaDeExercicios } from '../treino/ListaDeExercicios';
import { SeletorDeSessoes } from '../treino/SeletorDeSessoes';
import { useAbertos } from './useAbertos';

const nada = () => undefined;
const SEM_PROBLEMA: ReadonlySet<string> = new Set();
/** As peças do editor pedem as ações de escrita; em `leitura` nenhuma tem botão, então nenhuma é chamada. */
const SEM_ACOES_DA_SESSAO = { aoMudar: nada, aoMover: nada, aoMoverPara: nada, aoRemover: nada, aoNovoExercicio: nada, aoNovoCardio: nada, comProblema: false, nomes: [] };
const SEM_ACOES_DO_EXERCICIO = { aoMudar: nada, aoMover: nada, aoRemover: nada, aoEscolherDaBiblioteca: nada, aoUsarReceita: nada, aoSalvarReceita: nada, comProblema: false };

/** A sessão que abre primeiro: a primeira de treino; um plano só de folgas abre a primeira delas. */
const primeiraSessao = (sessoes: readonly Sessao[]) => sessoes.find((s) => !ehFolga(s)) ?? sessoes[0];

/**
 * O treino do "Prescrição no envio" (29/12, `docs/planos/prescricao-no-envio-22-12.md`): as peças da tela do treino em
 * leitura. Os chips das sessões (com 2 semanas ou mais, as abas delas em cima), a faixa da sessão e os exercícios: com
 * `duas`, a lista e o exercício aberto ao lado; senão, um cartão por exercício que abre e fecha, o primeiro aberto. A
 * semana sai da sessão escolhida (`sessaoUid`), que mora no painel para sobreviver à troca de aba. Uma versão por
 * instância (`key`): os uids que faltarem são gerados uma vez só.
 */
export function TreinoDoPrescrito({ conteudo, duas, sessaoUid, aoMudarSessao }: {
  conteudo: unknown; duas: boolean; sessaoUid: string | undefined; aoMudarSessao: (uid: string) => void;
}) {
  const { cores } = useTema();
  const [treino] = useState(() => normalizarTreino(conteudo));
  const config = treino.metodologia?.configuracao ?? null;
  const todas = todasAsSessoes(treino);
  const sessao = todas.find((s) => s.uid === sessaoUid) ?? primeiraSessao(todas);
  if (!sessao) return null;
  const semana = semanaDoUid(treino, [sessao.uid]) ?? 0;
  const semanas = Array.from({ length: quantasSemanas(treino) }, (_, i) => daSemana(treino, i).sessoes);
  const sessoes = semanas[semana];
  return (
    <View style={estilos.pilha}>
      <AbasDeSemanaDoTreino leitura fundo={cores.superficie} quantas={semanas.length} aberta={semana}
        series={semanas.map((s) => resumoDoTreino(s, config, () => null).series)}
        aoAbrir={(i) => { const s = primeiraSessao(semanas[i]); if (s) aoMudarSessao(s.uid); }} />
      <SeletorDeSessoes sessoes={sessoes} selecionada={sessao.uid} comProblema={SEM_PROBLEMA} aoSelecionar={aoMudarSessao} />
      <SessaoDoPrescrito key={sessao.uid} sessao={sessao} posicao={sessoes.indexOf(sessao)} total={sessoes.length} config={config} duas={duas} />
    </View>
  );
}

function SessaoDoPrescrito({ sessao, posicao, total, config, duas }: {
  sessao: Sessao; posicao: number; total: number; config: Configuracao | null; duas: boolean;
}) {
  const primeiro = sessao.exercicios[0]?.uid;
  const [escolhido, setEscolhido] = useState(primeiro);
  const { abertos, alternar } = useAbertos(primeiro);
  const quantos = sessao.exercicios.length;
  const grupos = gruposDaSessao(sessao, config);
  const propsDe = (g: GrupoDeExercicios, i: number): PropsDoInspetor => ({
    ...SEM_ACOES_DO_EXERCICIO, exercicio: g.exercicios[i], posicao: g.inicio + i, total: quantos, config, noGrupo: !!g.grupo,
    descansoPorSerie: !(g.grupo && descansoSoDoGrupo(g.grupo)), leitura: true, direta: true,
  });
  const doEscolhido = grupos.find((g) => g.exercicios.some((e) => e.uid === escolhido));
  const itens = grupos.map((g) => {
    const cartoes = g.exercicios.map((e, i) => {
      const props = propsDe(g, i);
      if (!duas) return <CartaoExercicio key={e.uid} {...props} aberto={abertos.has(e.uid)} aoAbrir={() => alternar(e.uid)} />;
      return <ItemDaListaDeExercicios key={e.uid} exercicio={e} posicao={props.posicao} total={quantos} config={config} descansoPorSerie={props.descansoPorSerie}
        escolhido={e.uid === escolhido} comProblema={false} semPendencias aoEscolher={() => { setEscolhido(e.uid); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }} />;
    });
    return g.grupo
      ? <GrupoNaLista key={`grupo-${g.inicio}`} grupo={g.grupo} config={config} tamanho={g.exercicios.length} comErro={false} escolhido={false} duas={duas}>{cartoes}</GrupoNaLista>
      : <Fragment key={g.exercicios[0].uid}>{cartoes}</Fragment>;
  });
  return (
    <CartaoSessao {...SEM_ACOES_DA_SESSAO} leitura sessao={sessao} posicao={posicao} total={total} config={config}
      totais={quantos ? resumoDoTreino([sessao], config, () => null) : undefined}>
      {!quantos ? <Texto variante="suave">{ehFolga(sessao) ? 'Dia de descanso, sem exercícios.' : 'Nenhum exercício nesta sessão.'}</Texto>
        : duas ? (
          <View style={estilos.colunas} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
            <ListaDeExercicios leitura noFluxo total={quantos}>{itens}</ListaDeExercicios>
            <InspetorDoExercicio props={doEscolhido ? propsDe(doEscolhido, doEscolhido.exercicios.findIndex((e) => e.uid === escolhido)) : null} />
          </View>
        ) : itens}
    </CartaoSessao>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
});
