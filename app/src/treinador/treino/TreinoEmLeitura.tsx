import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoTreino, ExercicioPlano } from '../../api/tipos';
import { diaETipoDaSessao } from '../../dominio/abasDasSessoes';
import { gruposDaSessao } from '../../dominio/combinacoes';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { daSemana, quantasSemanas, semanaValida } from '../../dominio/semanasDoTreino';
import { resumoDoTreino } from '../../dominio/volumeDoTreino';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { CabecalhoDeGrupo } from '../../ui/CabecalhoDeGrupo';
import { Cartao } from '../../ui/Cartao';
import { Vazio } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useDuasColunas } from '../plano/ColunasDoEditor';
import { PainelRecolhivel, usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { LinhaDeContagens } from '../plano/SeloContagem';
import { ColunaDoResumo, PAINEL_DO_RESUMO } from './ColunaDoResumo';
import { contagensDaSessao } from './ContadoresDoTreino';
import { ExercicioEmLeitura, GrupoEmLeitura } from './ExercicioEmLeitura';
import { AbasDeSemanaDoTreino } from './AbasDeSemanaDoTreino';
import { ResumoDaSemana } from './ResumoDaSemana';
import { ResumoDaSessao } from './ResumoDaSessao';
import { SeletorDeSessoes } from './SeletorDeSessoes';

const SEM_SESSOES = new Set<string>();

/**
 * O treino só para ler (visualização do treino do aluno, Frente 4; no passo 3, também dos modelos de semana e de dia):
 * o cartão "Plano" (período, metodologia, objetivo e orientações, "—" no que falta), o "Resumo da semana" do editor (12/12), as sessões em abas (a mesma faixa do
 * editor, sem "+ Sessão") e a sessão aberta: o cabeçalho com dia, tipo e totais, a observação e os exercícios em grade
 * (um cartão por exercício; o grupo ocupa a linha inteira com os membros embaixo). Em duas colunas o "Resumo da sessão"
 * fica à direita, recolhível e grudado (`ColunaDoResumo`); numa coluna, compacto acima dos exercícios. Sem os pontos para
 * revisar nem marcas de validação: isso é do editor, onde se corrige. Só mostra o que veio da API.
 */
export function TreinoEmLeitura({ conteudo: completo, periodo, unica = false, grupoMuscular }: {
  conteudo: ConteudoTreino;
  /** "01/12 a 31/12" do plano do aluno; modelo não tem período (a linha some). */
  periodo?: string;
  /** Dia de treino (modelo de uma sessão): sem as abas. */
  unica?: boolean;
  /** Grupo muscular pelo `exercicioId`, da biblioteca; sem a biblioteca, nulo (o grupo some da linha e do resumo). */
  grupoMuscular: (e: ExercicioPlano) => string | null;
}) {
  const duas = useDuasColunas();
  // Treino por semanas (14/12): abas só de leitura; tudo abaixo delas é da semana aberta.
  const quantas = unica ? 1 : quantasSemanas(completo);
  const [semanaAberta, setSemanaAberta] = useState(0);
  const c = daSemana(completo, semanaValida(completo, semanaAberta));
  const config = c.metodologia?.configuracao ?? CONFIGURACAO_PADRAO;
  const [selecionadaUid, setSelecionadaUid] = useState<string | null>(null);
  const sessao = c.sessoes.find((s) => s.uid === selecionadaUid) ?? c.sessoes[0] ?? null;
  const dados: [string, string][] = [
    ...(periodo === undefined ? [] : [['Período', periodo || '—'] as [string, string]]),
    ['Metodologia', c.metodologia?.nome ?? 'Nenhuma vinculada'],
    ['Objetivo', c.objetivo?.trim() || '—'],
  ];
  // A mesma conta do editor (`resumoDoTreino` da sessão): séries por grupo e o cardio no resumo e nos totais do cabeçalho.
  const resumo = sessao ? resumoDoTreino([sessao], config, grupoMuscular) : null;
  const comResumo = duas && !!resumo && resumo.exercicios > 0;
  // Recolhido, o resumo não fica numa coluna (o trilho deixava um vão vazio do lado da grade): o botão de expandir vai para o
  // cabeçalho da sessão e a grade usa a largura toda.
  const painelDoResumo = usePainelRecolhivel(PAINEL_DO_RESUMO, comResumo);
  const blocos = sessao ? gruposDaSessao(sessao, config) : [];

  return (
    <>
      <Cartao titulo="Plano">
        <View style={estilos.dados}>
          {dados.map(([rotulo, valor]) => (
            <View key={rotulo} style={estilos.dado}>
              <Texto variante="rotulo">{rotulo}</Texto>
              <Texto numerico={rotulo === 'Período'}>{valor}</Texto>
            </View>
          ))}
        </View>
        <View style={estilos.dado}>
          <Texto variante="rotulo">Orientações gerais</Texto>
          <Texto style={estilos.leitura}>{c.orientacoes?.trim() || '—'}</Texto>
        </View>
      </Cartao>

      {/* Resumo da semana (12/12): o mesmo cartão e a mesma conta do editor, entre o plano e as sessões. A leitura não tem modo
          Simples, então vai como o Avançado (com "Séries por tipo" e "de trabalho"). Recolher só guarda a preferência do aparelho. */}
      {quantas > 1 ? (
        <AbasDeSemanaDoTreino leitura quantas={quantas} aberta={semanaValida(completo, semanaAberta)}
          aoAbrir={(w) => { setSemanaAberta(w); setSelecionadaUid(null); }}
          series={Array.from({ length: quantas }, (_, w) => resumoDoTreino(daSemana(completo, w).sessoes, config, grupoMuscular, 'volume').series)} />
      ) : null}
      {unica || c.sessoes.length === 0 ? null : <ResumoDaSemana resumo={resumoDoTreino(c.sessoes, config, grupoMuscular, 'volume')} />}

      {c.sessoes.length === 0 ? <Vazio titulo="Sem sessões" texto="Este treino ainda não tem sessões." /> : null}
      {sessao && resumo ? (
        <View style={estilos.sessao}>
          {unica ? null : (
            <SeletorDeSessoes sessoes={c.sessoes} selecionada={sessao.uid} comProblema={SEM_SESSOES} aoSelecionar={setSelecionadaUid} />
          )}
          <View role="region" aria-label={`Sessão ${sessao.nome || diaETipoDaSessao(sessao)}`} style={estilos.sessao}>
            {/* 12/12: os totais em selos depois de "Segunda · Treino", como no cabeçalho da sessão do editor (`CartaoSessao`). */}
            <CabecalhoDeGrupo titulo={sessao.nome || 'Sessão sem nome'} resumo={diaETipoDaSessao(sessao)}
              contagens={resumo.exercicios > 0 ? <LinhaDeContagens rotulo="Totais da sessão" contagens={contagensDaSessao(resumo)} /> : undefined}
              acoes={painelDoResumo.recolhido ? <PainelRecolhivel painel={painelDoResumo} nome="resumo da sessão" lado="direita" trilho={(expandir) => expandir}>{null}</PainelRecolhivel> : undefined} />
            {sessao.observacao?.trim() ? <Texto style={estilos.leitura}>{sessao.observacao.trim()}</Texto> : null}
            {sessao.cardio?.trim() ? <Texto style={estilos.leitura}>{`Cardio: ${sessao.cardio.trim()}`}</Texto> : null}
            {duas ? null : <ResumoDaSessao compacto resumo={resumo} />}
            <View style={estilos.colunas}>
              <View style={estilos.exercicios}>
                {sessao.exercicios.length === 0 ? (
                  <Texto variante="suave">{sessao.tipo === 'DESCANSO' ? 'Dia de descanso, sem exercícios.' : 'Nenhum exercício nesta sessão.'}</Texto>
                ) : blocos.map((b) => {
                  const cartoes = b.exercicios.map((e, i) => (
                    <ExercicioEmLeitura key={e.uid} exercicio={e} numero={b.inicio + i + 1} config={config} grupoMuscular={grupoMuscular(e)} />
                  ));
                  return b.grupo
                    ? <GrupoEmLeitura key={b.grupo.uid} grupo={b.grupo} config={config} tamanho={b.exercicios.length}>{cartoes}</GrupoEmLeitura>
                    : <Fragment key={b.exercicios[0].uid}>{cartoes}</Fragment>;
                })}
              </View>
              {comResumo && !painelDoResumo.recolhido ? (
                <ColunaDoResumo recolhivel><ResumoDaSessao resumo={resumo} /></ColunaDoResumo>
              ) : null}
            </View>
          </View>
        </View>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  dados: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(4), rowGap: espaco(2) },
  dado: { gap: 2, minWidth: 160 },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  sessao: { gap: espaco(2) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  // A grade dos exercícios: cartões de ~480 lado a lado, quantos couberem, com a mesma altura na linha.
  exercicios: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
});
