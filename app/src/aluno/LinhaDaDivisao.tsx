import type { Href } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Sessao } from '../api/tipos';
import { contagem } from '../dominio/contagens';
import { textoDoFeito, type FeitoNaSemana } from '../dominio/feitoNaSemana';
import { detalheDaDivisao } from '../dominio/inicioDoAluno';
import { nomeComDia, rotuloDoTipo } from '../dominio/semana';
import { contaEmBlocos, quantasSeries } from '../dominio/telaDoExercicio';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { propsDeLink } from '../ui/propsDeLink';
import { Selo } from '../ui/Selo';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { coresDoFeito } from './coresDoFeito';

/**
 * Uma divisão da semana no início: a letra num quadrado neutro, o nome, "Segunda · 5 exercícios" (ou "Sem dia fixo") e a
 * seta. O cartão inteiro abre o dia; a divisão de hoje ganha o selo neutro "Hoje" (a cor da marca fica só no cartão Hoje).
 * Feita na semana (`feito`, 01/12): com "Fiz tudo", o cartão verde e o selo "✓ Concluído · ter. 20/10"; com "Fiz em parte",
 * a borda âmbar e o selo "Feito em parte · seg. 19/10" (`coresDoFeito`, `textoDoFeito`).
 */
export function LinhaDaDivisao({ sessao, letra, hoje, feito = null, href, aoAbrir }: { sessao: Sessao; letra: string; hoje: boolean; /** Concluída nesta semana (`feitoNaSemana`). */ feito?: FeitoNaSemana | null; /** Destino do dia; na web vira `<a href>`. */ href?: Href; /** Sem ele (descanso, sem exercício) a linha só informa. */ aoAbrir?: () => void }) {
  const { cores } = useTema();
  const detalhe = detalheDaDivisao(sessao);
  const pintura = feito ? coresDoFeito(cores, feito.tipo) : null;
  const fundo = pintura?.fundo ?? cores.superficie;
  const borda = pintura?.borda ?? cores.divisor;
  const conteudo = (
    <>
      <View style={[estilos.letra, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <Texto style={estilos.letraTexto}>{letra}</Texto>
      </View>
      <View style={estilos.textos}>
        <Texto numberOfLines={2} style={estilos.nome}>{sessao.nome}</Texto>
        <Texto variante="suave" numerico>{detalhe}</Texto>
        {feito ? <Selo texto={textoDoFeito(feito)} tipo={feito.tipo === 'tudo' ? 'sucesso' : 'atencao'} Icone={feito.tipo === 'tudo' ? Check : undefined} /> : null}
      </View>
      {hoje ? <Selo texto="Hoje" tipo="neutro" /> : null}
      {aoAbrir ? <ChevronRight size={20} color={cores.textoSuave} /> : null}
    </>
  );
  const rotulo = `Divisão ${letra}, ${sessao.nome}, ${detalhe}${hoje ? ', hoje' : ''}${feito ? `, ${textoDoFeito(feito)}` : ''}`;
  if (!aoAbrir) {
    return <View accessible accessibilityLabel={rotulo} style={[estilos.linha, { backgroundColor: fundo, borderColor: borda }]}>{conteudo}</View>;
  }
  return (
    <Pressable
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={rotulo}
      {...(href ? propsDeLink(href, aoAbrir) : { onPress: aoAbrir })}
      style={(estado) => [estilos.linha, { backgroundColor: sobre(estado) ? cores.sobre : fundo, borderColor: borda }]}>
      {conteudo}
    </Pressable>
  );
}

/** Divisão de um plano que não é o vigente: só os exercícios, sem datas nem registro. */
export function CartaoDivisaoLeitura({ sessao }: { sessao: Sessao }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.leitura, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <View style={estilos.textos}>
        <Texto numerico style={estilos.nome}>{nomeComDia(sessao)}</Texto>
        <Texto numerico variante="suave">
          {[sessao.exercicios.length ? contagem(sessao.exercicios.length, 'exercício', 'exercícios') : rotuloDoTipo(sessao), sessao.cardio].filter(Boolean).join(' · ')}
        </Texto>
      </View>
      {sessao.exercicios.map((e) => (
        <Texto key={e.uid} numerico variante="suave">
          {e.nome} · {quantasSeries(e.series.length, contaEmBlocos(e))}
        </Texto>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1.5),
    minHeight: ALVO_TOQUE + espaco(1.5),
    borderWidth: 1,
    borderRadius: RAIO,
    paddingVertical: espaco(1),
    paddingHorizontal: espaco(1.5),
  },
  letra: { width: 40, height: 40, borderRadius: RAIO, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  letraTexto: { fontFamily: fontes.negrito, fontSize: 16, lineHeight: 22 },
  textos: { flex: 1, gap: 2 },
  nome: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22 },
  leitura: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
});
