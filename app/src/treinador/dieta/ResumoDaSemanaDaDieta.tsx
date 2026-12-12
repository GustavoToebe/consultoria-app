import { Flame } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { algumValorParcial } from '../../dominio/dieta';
import { numeroParaTela } from '../../dominio/formatos';
import { secoesDaDieta, totalDaSemana } from '../../dominio/variacoesDaDieta';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { Texto } from '../../ui/Texto';
import { AJUDA_DO_TOTAL_PARCIAL, fibraParcial, gramasNaTela, kcalNaTela, MACROS } from '../../ui/ValoresDaDieta';
import { usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { LinhaDeContagens } from '../plano/SeloContagem';
import { contagensDasRefeicoes } from './CartaoRefeicao';
import { Ladrilho } from './TotalDoDia';

/** Chave do corpo do cartão na preferência `paineisRecolhidos` (por aparelho; padrão expandido), como a do treino. */
export const PAINEL_DA_SEMANA_DA_DIETA = 'editor:resumo-da-semana-dieta';

const COMO_CONTA = 'Soma o Total do dia de cada dia da semana (a opção A de cada refeição). Sem variações, a mesma dieta nos 7 dias; '
  + 'com dieta por dia, a variação de cada dia. Dia sem dieta marcada não entra. A média divide pelos dias com dieta.';

/**
 * "Resumo da semana" da dieta (12/12, Gustavo: "Precisa do total da semana tbm"), entre a Configuração do plano e as
 * Refeições, no desenho do do treino: recolhe pela barra inteira (lembrado no aparelho), os selos à vista também recolhido
 * (refeições e itens do plano e a média de kcal por dia) e, no corpo, os cinco cartões do Total do dia com o total da
 * semana e a média por dia embaixo; a água da semana quando há meta. A conta é a do Total do dia (`totalDaSemana`).
 */
export function ResumoDaSemanaDaDieta({ conteudo: c }: { conteudo: ConteudoDieta }) {
  const painel = usePainelRecolhivel(PAINEL_DA_SEMANA_DA_DIETA, true);
  const { total: t, dias } = totalDaSemana(c);
  const media = (v: number | null) => (v === null || dias === 0 ? null : v / dias);
  const mediaKcal = media(t.kcal);
  const porDia = (v: number | null, kcal: boolean, parcial?: boolean) => {
    const m = media(v);
    if (m === null) return parcial ? 'parcial' : undefined;
    return `${kcal ? `${kcalNaTela(m)} kcal` : gramasNaTela(m)}/dia${parcial ? ' · parcial' : ''}`;
  };
  const refeicoes = secoesDaDieta(c).flatMap((s) => s.refeicoes);
  const contagens = [
    ...contagensDasRefeicoes(refeicoes),
    ...(mediaKcal === null ? [] : [{ texto: `${kcalNaTela(mediaKcal)} kcal/dia`, Icone: Flame, cor: 'MAGENTA' as const, dica: 'Média de calorias por dia' }]),
  ];
  const fibraIncompleta = fibraParcial(t);
  return (
    <Cartao faixa titulo="Resumo da semana" recolhivel recolhido={painel.recolhido} aoAlternar={painel.alternar}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Como a semana é contada" texto={COMO_CONTA} />}
      resumo={<LinhaDeContagens rotulo="Totais da semana da dieta" contagens={contagens} />}>
      <View style={estilos.corpo}>
        <View role="list" testID="cartoes-da-semana">
          <GradeDeIndicadores minimo={150}>
            <Ladrilho rotulo="Calorias" valor={t.kcal} unidade="kcal" nota={porDia(t.kcal, true, t.parcial.kcal)} grande={false}
              acessivel={`Calorias na semana: ${t.kcal === null ? kcalNaTela(t.kcal) : `${kcalNaTela(t.kcal)} kcal`}${porDia(t.kcal, true, t.parcial.kcal) ? `, ${porDia(t.kcal, true, t.parcial.kcal)}` : ''}`} />
            {MACROS.map((m) => (
              <Ladrilho key={m.chave} rotulo={m.nome} valor={t[m.chave]} unidade="g" cor={m.cor} nota={porDia(t[m.chave], false, t.parcial[m.chave])} grande={false}
                acessivel={`${m.nome} na semana: ${gramasNaTela(t[m.chave])}${porDia(t[m.chave], false, t.parcial[m.chave]) ? `, ${porDia(t[m.chave], false, t.parcial[m.chave])}` : ''}`} />
            ))}
            <Ladrilho rotulo="Fibra" valor={t.fibra} unidade="g" cor="FIBRA" nota={porDia(t.fibra, false, fibraIncompleta)} grande={false}
              acessivel={`Fibra na semana: ${gramasNaTela(t.fibra)}${porDia(t.fibra, false, fibraIncompleta) ? `, ${porDia(t.fibra, false, fibraIncompleta)}` : ''}`} />
          </GradeDeIndicadores>
        </View>
        {algumValorParcial(t) ? <Texto variante="pequeno" cor="suave">{`Semana parcial: ${AJUDA_DO_TOTAL_PARCIAL.toLowerCase()}`}</Texto> : null}
        {c.aguaLitros != null && dias > 0 ? (
          <Texto variante="pequeno" numerico>{`Água: ${numeroParaTela(c.aguaLitros * dias, 1)} L na semana (${numeroParaTela(c.aguaLitros, 1)} L por dia)`}</Texto>
        ) : null}
        {dias < 7 ? <Texto variante="pequeno" cor="suave">{`${dias} ${dias === 1 ? 'dia' : 'dias'} com dieta marcada na semana.`}</Texto> : null}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
});
