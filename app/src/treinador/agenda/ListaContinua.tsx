import { type ComponentProps, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { type PeriodoDoCalendario, proximaPaginaDaLista } from '../../dominio/agendaCalendario';
import { dataSemAnoCorrente } from '../../dominio/datasRelativas';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { ListaDoCalendario } from './ListaDoCalendario';
import { type ConsultaDeItens, useItensDaConsulta } from './useCalendario';

type DaLista = Omit<ComponentProps<typeof ListaDoCalendario>, 'itens' | 'de' | 'ate' | 'semData' | 'soComItens'>;
type Consultar = (periodo: PeriodoDoCalendario) => ConsultaDeItens | null;

/**
 * A visão Lista (22/12): os próximos itens por dia, sem fim. A primeira página é a que a tela já carregou; as outras, um mês
 * por vez, chegam ao rolar até o fim (web) ou pelo botão, e saem das janelas que a Agenda já guarda. Uma página sem nada para a
 * rolagem automática: quem quer olhar mais adiante toca.
 */
// shortcut: as páginas abertas ficam todas montadas, virtualizar se alguém rolar mais de um ano de agenda cheia.
export function ListaContinua({ consultar, itens, de, ate, semData, ...daLista }: DaLista & Pick<ComponentProps<typeof ListaDoCalendario>, 'itens' | 'de' | 'ate' | 'semData'> & { consultar: Consultar }) {
  return (
    <View testID="lista-continua">
      <ListaDoCalendario {...daLista} itens={itens} de={de} ate={ate} semData={semData} soComItens />
      <Continuacao key={ate} ate={ate} automatica consultar={consultar} daLista={daLista} />
    </View>
  );
}

function Continuacao({ ate, automatica, consultar, daLista }: { ate: string; automatica: boolean; consultar: Consultar; daLista: DaLista }) {
  const [aberta, setAberta] = useState(false);
  const pe = useRef<View>(null);
  const proxima = proximaPaginaDaLista(ate);
  const observar = automatica && !aberta && proxima !== null;
  useEffect(() => {
    if (!observar || Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined') return undefined;
    const observador = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setAberta(true); });
    observador.observe(pe.current as unknown as HTMLElement);
    return () => observador.disconnect();
  }, [observar]);
  if (!proxima) return <Texto variante="suave" style={estilos.pe}>O calendário acaba aqui.</Texto>;
  if (aberta) return <Pagina periodo={proxima} consultar={consultar} daLista={daLista} />;
  return (
    <View ref={pe} collapsable={false} style={estilos.pe}>
      {automatica ? null : <Texto variante="suave">{`Nada marcado até ${dataSemAnoCorrente(ate, daLista.hoje)}.`}</Texto>}
      <Botao rotulo={automatica ? 'Carregar mais' : 'Ver mais adiante'} tipo="secundario" aoTocar={() => setAberta(true)} style={estilos.centro} />
    </View>
  );
}

function Pagina({ periodo, consultar, daLista }: { periodo: PeriodoDoCalendario; consultar: Consultar; daLista: DaLista }) {
  const { itens, erro, recarregar } = useItensDaConsulta(consultar(periodo));
  return <>
    {erro ? <MensagemErro texto={`Não deu para carregar os próximos dias. ${textoDoErro(erro)}`} erro={erro} tentarDeNovo={recarregar} /> : null}
    {itens ? <>
      <ListaDoCalendario {...daLista} itens={itens} de={periodo.de} ate={periodo.ate} soComItens />
      <Continuacao ate={periodo.ate} automatica={itens.length > 0} consultar={consultar} daLista={daLista} />
    </> : erro ? null : <Esqueleto texto="Carregando os próximos dias" cartoes={1} />}
  </>;
}

const estilos = StyleSheet.create({
  pe: { alignItems: 'center', gap: espaco(1), paddingVertical: espaco(2), textAlign: 'center' },
  centro: { alignSelf: 'center' },
});
