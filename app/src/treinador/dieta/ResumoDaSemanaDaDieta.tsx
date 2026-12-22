import { Flame, Layers } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { algumValorParcial, somar, totalDoDia } from '../../dominio/dieta';
import { inteiroComMilhar, numeroParaTela } from '../../dominio/formatos';
import { nomeDaVariacao, secoesDaDieta, totalDaSemana } from '../../dominio/variacoesDaDieta';
import { espaco, fontes } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { MarcadorDeOpcao } from '../../ui/MarcadorDeOpcao';
import { Texto } from '../../ui/Texto';
import { ajudaDaFibraParcial, AJUDA_DO_TOTAL_PARCIAL, type CorDoMacro, fibraParcial, MACROS } from '../../ui/ValoresDaDieta';
import { usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { type Contagem, LinhaDeContagens } from '../plano/SeloContagem';
import { contagensDasRefeicoes } from './CartaoRefeicao';
import { useCorDaVariacao } from './corDaVariacao';
import { Ladrilho } from './TotalDoDia';

/** Chave do corpo do cartão na preferência `paineisRecolhidos` (por aparelho; padrão expandido), como a do treino. */
export const PAINEL_DA_SEMANA_DA_DIETA = 'editor:resumo-da-semana-dieta';

const COMO_CONTA = 'Soma o Total do dia de cada dia da semana (a opção A de cada refeição). Sem variações, a mesma dieta nos 7 dias; '
  + 'com dieta por dia, a variação de cada dia. Dia sem dieta marcada não entra. A média divide pelos dias com dieta.';

/** Inteiro com milhar ("14.856"); "—" sem valor. */
const inteiro = (v: number | null) => (v === null ? '—' : inteiroComMilhar(Math.round(v)));

/**
 * "Resumo da semana" da dieta (12/12, Gustavo: "Precisa do total da semana tbm"), entre a Configuração do plano e as
 * Refeições, no desenho do do treino: recolhe pela barra inteira (lembrado no aparelho), com os selos à vista também recolhido.
 * No corpo, os cinco cartões do Total do dia: sem variações, o total da semana com a média por dia embaixo; com variações
 * (22/12), a média por dia em destaque e o total embaixo, e uma linha por variação (refeições e itens de cada uma, nunca
 * somados). Kcal e gramas inteiras. A conta é a do Total do dia (`totalDaSemana`).
 */
export function ResumoDaSemanaDaDieta({ conteudo: c }: { conteudo: ConteudoDieta }) {
  const painel = usePainelRecolhivel(PAINEL_DA_SEMANA_DA_DIETA, true);
  const corDa = useCorDaVariacao();
  const { total: t, dias } = totalDaSemana(c);
  const porVariacao = c.variacoes.length > 0;
  const media = (v: number | null) => (v === null || dias === 0 ? null : v / dias);
  const mediaKcal = media(t.kcal);
  const contagens: Contagem[] = [
    ...(porVariacao ? [{ texto: c.variacoes.length === 1 ? '1 variação' : `${c.variacoes.length} variações`, Icone: Layers, cor: 'AZUL' as const }] : contagensDasRefeicoes(c.refeicoes)),
    ...(mediaKcal === null ? [] : [{ texto: `${inteiro(mediaKcal)} kcal/dia`, Icone: Flame, cor: 'MAGENTA' as const, dica: 'Média de calorias por dia' }]),
  ];
  const fibraIncompleta = fibraParcial(t);
  // Os itens sem fibra contados uma vez cada, não uma por dia da semana.
  const semFibra = somar(secoesDaDieta(c).filter((s) => s.dias.length).flatMap((s) => s.refeicoes.flatMap((r) => r.opcoes[0]?.itens ?? [])));
  const cartao = (nome: string, v: number | null, unidade: 'g' | 'kcal', parcial: boolean, cor?: CorDoMacro) => {
    const u = unidade === 'g' ? ' g' : ' kcal';
    const m = media(v);
    const [grande, pequeno] = porVariacao ? [m, v === null ? null : `${inteiro(v)}${u} na semana`] : [v, m === null ? null : `${inteiro(m)}${u}/dia`];
    const nota = [pequeno, parcial ? 'parcial' : null].filter(Boolean).join(' · ') || undefined;
    return (
      <Ladrilho key={nome} inteiro rotulo={porVariacao ? `${nome}/dia` : nome} valor={grande} unidade={unidade} cor={cor} nota={nota} grande={false}
        acessivel={`${nome} ${porVariacao ? 'por dia, em média' : 'na semana'}: ${inteiro(grande)}${grande === null ? '' : u}${nota ? `, ${nota}` : ''}`} />
    );
  };
  return (
    <Cartao faixa titulo="Resumo da semana" recolhivel recolhido={painel.recolhido} aoAlternar={painel.alternar}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Como a semana é contada" texto={COMO_CONTA} />}
      resumo={<LinhaDeContagens rotulo="Totais da semana da dieta" contagens={contagens} />}>
      <View style={estilos.corpo}>
        <View role="list" testID="cartoes-da-semana">
          <GradeDeIndicadores minimo={150}>
            {cartao('Calorias', t.kcal, 'kcal', t.parcial.kcal)}
            {MACROS.map((m) => cartao(m.nome, t[m.chave], 'g', t.parcial[m.chave], m.cor))}
            {cartao('Fibra', t.fibra, 'g', fibraIncompleta, 'FIBRA')}
          </GradeDeIndicadores>
        </View>
        {porVariacao ? (
          <View role="list" aria-label="Por variação" testID="semana-por-variacao" style={estilos.variacoes}>
            {c.variacoes.map((v, i) => {
              const dia = totalDoDia(v.refeicoes);
              return (
                <View key={v.uid} role="listitem" style={estilos.variacao}>
                  <MarcadorDeOpcao letra={String(i + 1)} selecionado={false} cor={corDa(i)} />
                  <View style={estilos.textos}>
                    <Texto numerico>
                      <Texto style={estilos.forte}>{nomeDaVariacao(v)}</Texto>
                      {` · ${v.dias.length === 0 ? 'sem dias' : v.dias.length === 1 ? '1 dia' : `${v.dias.length} dias`} · ${inteiro(dia.kcal)} kcal · ${MACROS.map((m) => `${m.curto}\u00a0${inteiro(dia[m.chave])}`).join(' · ')}`}
                    </Texto>
                    <Texto variante="pequeno" numerico>{contagensDasRefeicoes(v.refeicoes).map((x) => x.texto).join(' · ')}</Texto>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
        {algumValorParcial(t) ? <Texto variante="pequeno" cor="suave">{`Semana parcial: ${AJUDA_DO_TOTAL_PARCIAL.toLowerCase()}`}</Texto> : null}
        {fibraIncompleta ? <Texto variante="pequeno" cor="suave">{`Fibra parcial. ${ajudaDaFibraParcial(semFibra)}`}</Texto> : null}
        {c.aguaLitros != null && dias > 0 ? (
          <Texto variante="pequeno" numerico>{`Água: ${numeroParaTela(c.aguaLitros * dias)} L na semana (${numeroParaTela(c.aguaLitros)} L por dia)`}</Texto>
        ) : null}
        {dias < 7 ? <Texto variante="pequeno" cor="suave">{`${dias} ${dias === 1 ? 'dia' : 'dias'} com dieta marcada na semana.`}</Texto> : null}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
  variacoes: { gap: espaco(1), marginTop: espaco(1) },
  variacao: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  textos: { flexShrink: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
});
