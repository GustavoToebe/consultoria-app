import { X } from 'lucide-react-native';
import { type ComponentProps, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { agruparPeloComeco, type ItemDoCalendario, LETRAS_DA_BUSCA, periodoDaPesquisa, resultadoDaBusca } from '../../dominio/agendaCalendario';
import { dataSemAnoCorrente } from '../../dominio/datasRelativas';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { CartaoDoDia } from './ListaDoCalendario';
import { type ConsultaDeItens, useItensDaConsulta } from './useCalendario';

/** Quantos itens cada parte do resultado mostra por vez (um evento diário acha centenas). */
const POR_VEZ = 20;

/** O campo de busca da Agenda (aluno, título ou local). O texto não vai para o endereço: pode ser o nome de um aluno. */
export function CampoDaBusca({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  return (
    <Campo rotulo="Buscar na agenda" rotuloOculto valor={valor} aoMudar={aoMudar} placeholder="Buscar aluno, título ou local" autoCorrect={false} autoComplete="off" returnKeyType="search" maxLength={100}
      acao={valor ? <IconeBotao Icone={X} rotulo="Limpar a busca" aoTocar={() => aoMudar('')} /> : undefined} />
  );
}

type DoCartao = Omit<ComponentProps<typeof CartaoDoDia>, 'dia'>;

/** No lugar do calendário enquanto se busca: o que vem antes, o que passou depois, com os filtros e as agendas da tela. */
export function ResultadoDaBusca({ texto, consulta, ...doCartao }: DoCartao & { texto: string; consulta: ConsultaDeItens | null }) {
  const { itens, erro, recarregar } = useItensDaConsulta(texto.length >= LETRAS_DA_BUSCA ? consulta : null);
  const { hoje } = doCartao;
  const { de, ate } = periodoDaPesquisa(hoje);
  if (texto.length < LETRAS_DA_BUSCA) return <Texto variante="suave">{`Digite pelo menos ${LETRAS_DA_BUSCA} letras.`}</Texto>;
  if (erro && !itens) return <MensagemErro texto={`Não deu para buscar. ${textoDoErro(erro)}`} erro={erro} tentarDeNovo={recarregar} />;
  if (!itens) return <Esqueleto texto="Buscando na agenda" cartoes={1} />;
  const { proximos, anteriores } = resultadoDaBusca(itens, hoje);
  const quantos = itens.length === 1 ? '1 item' : `${itens.length} itens`;
  const periodo = `de ${dataSemAnoCorrente(de, hoje)} a ${dataSemAnoCorrente(ate, hoje)}`;
  return (
    <View testID="resultado-da-busca" style={estilos.resultado}>
      <Texto variante="suave" accessibilityLiveRegion="polite" aria-live="polite">
        {itens.length ? `${quantos} com “${texto}”, ${periodo}.` : `Nada com “${texto}”, ${periodo}. Confira os filtros e as agendas ocultas.`}
      </Texto>
      <Parte key={`p:${texto}`} titulo="Próximos" itens={proximos} {...doCartao} />
      <Parte key={`a:${texto}`} titulo="Anteriores" itens={anteriores} {...doCartao} />
    </View>
  );
}

function Parte({ titulo, itens, ...doCartao }: DoCartao & { titulo: string; itens: readonly ItemDoCalendario[] }) {
  const [limite, setLimite] = useState(POR_VEZ);
  if (!itens.length) return null;
  const faltam = itens.length - limite;
  return (
    <View>
      <Texto variante="secao" nivel={2}>{titulo}</Texto>
      {agruparPeloComeco(itens.slice(0, limite)).map((dia) => <CartaoDoDia key={dia.data} dia={dia} {...doCartao} />)}
      {faltam > 0 ? <Botao rotulo={`Mostrar mais ${Math.min(faltam, POR_VEZ)}`} tipo="secundario" aoTocar={() => setLimite(limite + POR_VEZ)} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({ resultado: { gap: espaco(2) } });
