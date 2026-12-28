import { Info } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Receita, Refeicao } from '../../api/tipos';
import { descricaoDoTotalDoDia, itensSemValorNoTotal, MACROS, normalizarDieta, somar, textoItensSemValor, totalDoDia } from '../../dominio/dieta';
import { numeroParaTela, plural } from '../../dominio/formatos';
import { objetivoDoModelo, rotuloDaOrigem, rotuloDoObjetivo } from '../../dominio/listaDeModelosDeDieta';
import { diasSemVariacao, secoesDaDieta, textoDosDiasCurtos } from '../../dominio/variacoesDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Escolha } from '../../ui/Escolha';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { kcalNaTela, TotalParaLeitor, ValoresDaDieta } from '../../ui/ValoresDaDieta';

/**
 * A prévia do modelo escolhido na folha "Modelo de dieta" (01/12, no lugar da `PreviaDaSemana`): nome, descrição, origem e
 * objetivo; com variações por dia, chips para ver uma variação de cada vez (cada uma é um dia, nunca somadas); o total do
 * dia (opção A de cada refeição, como o editor) com kcal e macros, e o aviso dos itens sem valor (o total soma só os que
 * têm e diz "(parcial)"; nenhum com valor fica "—", nunca 0); e as refeições com os itens da opção A (nome e quantidade). Só leitura: nada vai ao plano.
 */
export function PreviaDoModeloDeDieta({ modelo: r }: { modelo: Receita }) {
  const conteudo = useMemo(() => normalizarDieta(r.conteudo), [r.conteudo]);
  const secoes = useMemo(() => secoesDaDieta(conteudo), [conteudo]);
  // Quem chama remonta a prévia por modelo (`key`): a variação aberta volta à primeira.
  const [uid, setUid] = useState(secoes[0].uid);
  const secao = secoes.find((s) => s.uid === uid) ?? secoes[0];
  const descobertos = diasSemVariacao(conteudo);
  const objetivo = rotuloDoObjetivo(objetivoDoModelo(r));
  const tituloDoTotal = secao.rotulo ? `Total do dia · ${secao.rotulo}` : 'Total do dia';

  return (
    <View style={estilos.previa}>
      <View style={estilos.cabeca}>
        <Texto variante="bloco" nivel={3}>{r.nome}</Texto>
        {r.descricao ? <Texto variante="suave">{r.descricao}</Texto> : null}
        <Texto variante="pequeno">{[rotuloDaOrigem(r), objetivo].filter(Boolean).join(' · ')}</Texto>
      </View>

      {conteudo.variacoes.length ? (
        <View style={estilos.bloco}>
          <Texto variante="secao">Variações por dia</Texto>
          <Escolha compacta chips descricao="Variação do modelo" valor={secao.uid} aoMudar={setUid}
            opcoes={secoes.map((s) => ({ valor: s.uid, rotulo: `${s.rotulo?.trim() || 'Sem nome'} · ${textoDosDiasCurtos(s.dias)}` }))} />
          {descobertos.length ? <Texto variante="pequeno">{`Sem dieta marcada: ${textoDosDiasCurtos(descobertos)}.`}</Texto> : null}
        </View>
      ) : null}

      {secao.refeicoes.length ? (
        <>
          <TotalDaPrevia titulo={tituloDoTotal} refeicoes={secao.refeicoes} />
          <View role="list" aria-label="Refeições do modelo" style={estilos.refeicoes}>
            {secao.refeicoes.map((x, i) => <RefeicaoDaPrevia key={x.uid} refeicao={x} posicao={i + 1} />)}
          </View>
        </>
      ) : (
        <Texto variante="suave">{secao.rotulo ? 'Esta variação não tem refeições.' : 'Este modelo não tem refeições.'}</Texto>
      )}
    </View>
  );
}

/** O total do dia (opção A de cada refeição), com o aviso dos itens sem valor; também na prévia do plano novo do Over. */
export function TotalDaPrevia({ titulo, refeicoes }: { titulo: string; refeicoes: Refeicao[] }) {
  const { cores } = useTema();
  const total = totalDoDia(refeicoes);
  const semValor = itensSemValorNoTotal(refeicoes).length;
  return (
    <View role="group" aria-label={titulo} style={estilos.bloco}>
      <TotalParaLeitor rotulo={titulo} totais={total} />
      <Texto variante="secao" aria-hidden>{titulo}</Texto>
      <View aria-hidden><ValoresDaDieta totais={total} forte inicio /></View>
      {semValor ? (
        <View style={estilos.aviso}>
          <Info size={16} color={cores.textoSuave} aria-hidden />
          <Texto variante="pequeno" style={estilos.textoDoAviso}>{`${textoItensSemValor(semValor)}: o total soma só os itens com valor.`}</Texto>
        </View>
      ) : null}
      {refeicoes.some((x) => x.opcoes.length > 1) ? <Texto variante="pequeno">{descricaoDoTotalDoDia(refeicoes)}</Texto> : null}
    </View>
  );
}

/**
 * Uma refeição: "07:00 · Café da manhã" com a kcal da opção A à direita e, embaixo, os itens dela (nome e quantidade).
 * `naoEncontrados`: os itens (`uid`) do plano novo do Over que não estão na biblioteca, com o selo no lugar do "Sem valor".
 */
export function RefeicaoDaPrevia({ refeicao: x, posicao, naoEncontrados }: { refeicao: Refeicao; posicao: number; naoEncontrados?: ReadonlySet<string> }) {
  const { cores } = useTema();
  const itens = x.opcoes[0]?.itens ?? [];
  const { kcal, parcial } = somar(itens);
  const kcalTexto = `${kcalNaTela(kcal)} kcal${parcial.kcal ? ' (parcial)' : ''}`;
  const nome = [x.horario, x.nome.trim() || `Refeição ${posicao}`].filter(Boolean).join(' · ');
  const outras = x.opcoes.length - 1;
  return (
    <View role="listitem" aria-label={`${nome}, ${kcal === null ? 'kcal sem dado' : kcalTexto}`} style={[estilos.refeicao, { borderTopColor: cores.divisor }]}>
      <View style={estilos.linha} aria-hidden>
        <Texto style={estilos.nome}>{nome}</Texto>
        <Texto variante="pequeno" numerico>{kcalTexto}</Texto>
      </View>
      {itens.length ? itens.map((i) => {
        const semValor = MACROS.some((m) => i[m] === null || i[m] === undefined);
        const quantidade = i.quantidade === null ? numeroParaTela(null) : `${numeroParaTela(i.quantidade)} ${i.unidade}`.trim();
        return (
          <View key={i.uid} style={estilos.linha}>
            <View style={estilos.item}>
              <Texto>{i.nome || 'Item sem nome'}</Texto>
              {naoEncontrados?.has(i.uid) ? <Selo texto="Não encontrado" tipo="atencao" /> : semValor ? <Texto variante="pequeno">Sem valor nutricional</Texto> : null}
            </View>
            <Texto numerico>{quantidade}</Texto>
          </View>
        );
      }) : <Texto variante="suave">Sem itens na opção A.</Texto>}
      {outras > 0 ? <Texto variante="pequeno">{`Mostrando a opção A; mais ${plural(outras, 'opção', 'opções')} no modelo.`}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  previa: { gap: espaco(3) },
  cabeca: { gap: espaco(0.5) },
  bloco: { gap: espaco(1) },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // `flex`: com `flexShrink`, o texto longo espremia o ícone na web.
  textoDoAviso: { flex: 1 },
  refeicoes: { gap: espaco(2) },
  refeicao: { gap: espaco(0.75), borderTopWidth: 1, paddingTop: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(2) },
  item: { flex: 1, minWidth: 0, gap: 2 },
  nome: { fontFamily: fontes.semi, flexShrink: 1 },
});
