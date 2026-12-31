import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { obterTemporadas } from '../../api/gamificacao';
import type { EstiloDoElo, Temporada, TemporadaDoHistorico } from '../../api/gamificacaoTipos';
import { HORAS_ATE_O_RESULTADO } from '../../dominio/explicacaoDaGamificacao';
import { nomeDaPatente, periodoDaTemporada } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { PatenteComEnfeites } from '../../ui/EnfeitesDaPatente';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { Patente } from '../../ui/Patente';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { NumerosDaTemporada } from './NumerosDaTemporada';

const colunas = (largura: number) => (largura >= 1040 ? 4 : largura >= 760 ? 3 : largura >= 480 ? 2 : 1);

/** "Suas temporadas": o melhor elo e o de cada temporada que passou, da mais nova para a mais antiga; tocar abre o resumo dela. */
export function SuasTemporadas({ atual, estilo }: { atual: Temporada; estilo?: EstiloDoElo }) {
  const { cores } = useTema();
  const historico = useCarregar(`temporadas:${atual.codigo}`, () => obterTemporadas());
  const [aberta, setAberta] = useState<TemporadaDoHistorico | null>(null);
  const corpo = () => {
    if (!historico.dados) {
      return historico.erro
        ? <MensagemErro texto={textoDoErro(historico.erro)} erro={historico.erro} tentarDeNovo={historico.recarregar} />
        : <Esqueleto texto="Carregando suas temporadas" cartoes={1} />;
    }
    const { melhor, itens } = historico.dados;
    if (!itens.length) return <Texto variante="suave">Quando esta temporada terminar, o seu elo final fica guardado aqui.</Texto>;
    return (
      <>
        {melhor ? (
          <View accessible testID="melhor-rank" style={estilos.linha}>
            <Patente patente={melhor.rank} estilo={estilo} tamanho={56} />
            <View style={estilos.textos}>
              <Texto variante="pequeno">Melhor elo</Texto>
              <Texto variante="subtitulo">{nomeDaPatente(melhor.rank)}</Texto>
              <Texto variante="pequeno">{melhor.codigo === atual.codigo ? `${melhor.nome}, em andamento` : melhor.nome}</Texto>
            </View>
          </View>
        ) : null}
        <Grade colunas={colunas} ultimaLinha="esticar">
          {itens.map((t) => (
            <Pressable key={t.codigo} accessibilityRole="button" onPress={() => setAberta(t)}
              accessibilityLabel={`${t.nome}, ${nomeDaPatente(t.rank)}${t.encerrada ? '' : ', fechando'}. Ver o resumo`}
              style={(estado) => [estilos.linha, estilos.temporada, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2 }]}>
              <Patente patente={t.rank} estilo={estilo} tamanho={44} />
              <View style={estilos.textos}>
                <Texto style={estilos.forte}>{nomeDaPatente(t.rank)}</Texto>
                <Texto variante="pequeno">{t.nome}</Texto>
              </View>
              {t.encerrada ? null : <Selo texto="Fechando" />}
              <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
            </Pressable>
          ))}
        </Grade>
      </>
    );
  };
  return (
    <Cartao titulo="Suas temporadas">
      {corpo()}
      {aberta ? (
        <Folha visivel titulo={aberta.nome} subtitulo={periodoDaTemporada(aberta)} aoFechar={() => setAberta(null)}>
          <ResumoDaTemporada temporada={aberta} estilo={estilo} />
        </Folha>
      ) : null}
    </Cartao>
  );
}

function ResumoDaTemporada({ temporada: t, estilo }: { temporada: TemporadaDoHistorico; estilo?: EstiloDoElo }) {
  return (
    <View testID="resumo-da-temporada" style={estilos.resumo}>
      <View style={estilos.rank}>
        <PatenteComEnfeites patente={t.rank} estilo={estilo} tamanho={144} />
        <Texto variante="pequeno">{t.encerrada ? 'Elo final' : 'Elo até agora'}</Texto>
        <Texto variante="titulo" nivel={3}>{nomeDaPatente(t.rank)}</Texto>
      </View>
      <NumerosDaTemporada temporada={t} />
      {t.encerrada ? null : (
        <Texto variante="suave">{`O resultado sai ${HORAS_ATE_O_RESULTADO} horas depois do fim: treino feito sem internet ainda pode entrar.`}</Texto>
      )}
      {t.inicio ? null : <Texto variante="suave">Junta tudo o que você fez antes das temporadas, pela regra daquela época. O XP dela não se compara com o das outras.</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  temporada: { flexGrow: 1, minHeight: ALVO_TOQUE, padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
  textos: { flex: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
  resumo: { gap: espaco(3) },
  rank: { alignItems: 'center' },
});
