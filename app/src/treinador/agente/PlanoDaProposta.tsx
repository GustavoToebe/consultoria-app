import type { Href } from 'expo-router';
import { BookOpen } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta, ConteudoTreino, PlanoNovo } from '../../api/tipos';
import { podeVerPreferencias } from '../../dominio/agente';
import { agrupar } from '../../dominio/agrupamento';
import { contarSessao } from '../../dominio/contagemDoTreino';
import { normalizarDieta } from '../../dominio/dieta';
import { normalizarTreino } from '../../dominio/editorTreino';
import { plural } from '../../dominio/formatos';
import { linhaDoBloco } from '../../dominio/planoNovo';
import { caminhoDoItem } from '../../dominio/rotasDasConfiguracoes';
import { nomeComDia } from '../../dominio/semana';
import { todasAsSessoes } from '../../dominio/semanasDoTreino';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { RefeicaoDaPrevia, TotalDaPrevia } from '../dieta/PreviaDoModeloDeDieta';
import { cargaDoBloco } from '../treino/cargaDaSerie';
import { useIrPara } from './useIrPara';

/** O plano novo inteiro, como vai para o rascunho, e o porquê dele. Nasce aberto enquanto há o que decidir. */
export function PlanoDaProposta({ novo, aberto }: { novo: PlanoNovo; aberto: boolean }) {
  const { pode } = useSessao();
  const irPara = useIrPara();
  const naoEncontrados = new Set(novo.naoEncontrados.map((n) => n.uid));
  return (
    <>
      <SecaoRecolhivel titulo="Plano inteiro" nivel={4} abertaInicial={aberto}>
        <View testID="plano-inteiro" style={estilos.blocos}>
          {novo.treino ? <TreinoInteiro conteudo={novo.treino} naoEncontrados={naoEncontrados} /> : null}
          {novo.dieta ? <DietaInteira conteudo={novo.dieta} naoEncontrados={naoEncontrados} /> : null}
        </View>
      </SecaoRecolhivel>
      {novo.porQue.length ? (
        <View testID="por-que-assim" style={estilos.lista}>
          <Texto style={estilos.forte} nivel={4}>Por que assim</Texto>
          <View role="list" aria-label="Por que assim" style={estilos.lista}>
            {novo.porQue.map((motivo, i) => <View key={i} role="listitem"><Texto>{motivo}</Texto></View>)}
          </View>
        </View>
      ) : null}
      {novo.fontes.length ? (
        <View testID="fontes-da-proposta">
          <Texto style={estilos.forte} nivel={4}>Fontes usadas</Texto>
          <View role="list" aria-label="Fontes usadas">
            {novo.fontes.map((f) => (
              <View key={f.id} role="listitem" style={estilos.fonte}>
                {podeVerPreferencias(pode) ? (
                  <Botao rotulo={f.nome} rotuloAcessivel={`${f.nome}, abrir a fonte`} tipo="fantasma" tamanho="pequeno" cheio={false} Icone={BookOpen} style={estilos.naBorda}
                    aoTocar={() => irPara(`${caminhoDoItem('assistente-de-ia')}?fonte=${f.id}` as Href)} />
                ) : <Texto>{f.nome}</Texto>}
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </>
  );
}

function TreinoInteiro({ conteudo, naoEncontrados }: { conteudo: ConteudoTreino; naoEncontrados: ReadonlySet<string> }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const treino = normalizarTreino(conteudo);
  const config = treino.metodologia?.configuracao ?? null;
  return (
    <>
      {treino.objetivo ? <Texto>Objetivo: {treino.objetivo}</Texto> : null}
      {todasAsSessoes(treino).map((s) => {
        const c = contarSessao(s);
        return (
          <View key={s.uid} role="group" aria-label={nomeComDia(s)} style={[estilos.sessao, { borderTopColor: cores.divisor }]}>
            <View>
              <Texto style={estilos.forte} nivel={5}>{nomeComDia(s)}</Texto>
              <Texto variante="pequeno">{plural(c.exercicios, 'exercício', 'exercícios')} · {plural(c.series, 'série', 'séries')}</Texto>
            </View>
            <View role="list" aria-label={`Exercícios de ${s.nome}`} style={estilos.lista}>
              {s.exercicios.map((e) => (
                <View key={e.uid} role="listitem" style={estilos.item}>
                  <Texto>{e.nome}</Texto>
                  {naoEncontrados.has(e.uid) ? <Selo texto="Não encontrado" tipo="atencao" /> : null}
                  {agrupar(e.series).map((g) => <Texto key={g.inicio} variante="pequeno" numerico>{linhaDoBloco(g, config, cargaDoBloco(g, config, unidade))}</Texto>)}
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </>
  );
}

function DietaInteira({ conteudo, naoEncontrados }: { conteudo: ConteudoDieta; naoEncontrados: ReadonlySet<string> }) {
  const { objetivo, refeicoes } = normalizarDieta(conteudo);
  return (
    <>
      {objetivo ? <Texto>Objetivo: {objetivo}</Texto> : null}
      <TotalDaPrevia titulo="Total do dia" refeicoes={refeicoes} />
      <View role="list" aria-label="Refeições do plano" style={estilos.blocos}>
        {refeicoes.map((r, i) => <RefeicaoDaPrevia key={r.uid} refeicao={r} posicao={i + 1} naoEncontrados={naoEncontrados} />)}
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  forte: { fontFamily: fontes.semi },
  blocos: { gap: espaco(2) },
  sessao: { gap: espaco(1), borderTopWidth: 1, paddingTop: espaco(1.5) },
  lista: { gap: espaco(1) },
  item: { gap: 2, alignItems: 'flex-start' },
  fonte: { alignItems: 'flex-start' },
  // O botão só texto tem recuo próprio: o ícone fica na borda dos textos.
  naBorda: { marginLeft: -espaco(1.5) },
});
