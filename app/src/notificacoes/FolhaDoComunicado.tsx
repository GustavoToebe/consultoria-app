import { ArrowLeft } from 'lucide-react-native';
import { type ReactNode, useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ItemDoSino } from '../api/tipos';
import { corpoSemImagens, destinoValido } from '../dominio/notificacoes';
import { dataEmBrasilia } from '../dominio/agendaPresencial';
import { dataParaTela } from '../dominio/formatos';
import { CorpoDaNovidade, LEITURA_DA_NOVIDADE } from '../novidades/CorpoDaNovidade';
import { useNovidades } from '../novidades/estadoDasNovidades';
import { semSeta } from '../novidades/leitura';
import { AbrirNoApp, ChipDaArea, SeloDoTipo } from '../novidades/PartesDaNovidade';
import { fraseDoDetalhe } from '../novidades/regras';
import { espaco, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { useRolagem } from '../ui/RolagemComTopo';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';

/**
 * O texto aberto pelo sino, por cima da lista (que continua montada: voltar cai no mesmo ponto da rolagem). O ← volta à lista,
 * como o Esc e o voltar do aparelho; o ✕ fecha tudo. No celular ocupa a tela, para não ficar uma folha dentro da outra.
 */
function FolhaDoTexto({ titulo, aoVoltar, aoFecharTudo, rodape, metadados, children }: {
  titulo: string; aoVoltar: () => void; aoFecharTudo?: () => void; rodape?: ReactNode; metadados: ReactNode; children: ReactNode;
}) {
  return (
    <Folha visivel lateral detalhe telaCheiaNoCelular titulo={titulo} aoFechar={aoVoltar} aoFecharNoX={aoFecharTudo}
      iconeDoTitulo={<IconeBotao Icone={ArrowLeft} rotulo="Voltar à lista" moldura aoTocar={aoVoltar} />} rodape={rodape}>
      <View style={estilos.corpo} testID="folha-do-comunicado">
        <View style={estilos.metadados}>{metadados}</View>
        {children}
      </View>
    </Folha>
  );
}

/** O comunicado da Central: o resumo e o corpo em Markdown limitado (nunca HTML; link https abre fora do app, sem token). */
export function FolhaDoComunicado({ item, aoVoltar, aoFecharTudo, aoAbrir }: {
  item: ItemDoSino; aoVoltar: () => void; aoFecharTudo?: () => void; aoAbrir: (destino: string) => void;
}) {
  const destino = destinoValido(item.destino);
  const corpo = item.corpo ? semSeta(corpoSemImagens(item.corpo)) : '';
  return (
    <FolhaDoTexto titulo={item.titulo} aoVoltar={aoVoltar} aoFecharTudo={aoFecharTudo}
      metadados={<><Selo texto="Comunicado" pilula /><Texto variante="suave" numerico>{dataParaTela(dataEmBrasilia(item.criadaEm))}</Texto></>}
      rodape={destino ? <Botao rotulo="Ver no app" tipo="secundario" aoTocar={() => aoAbrir(destino)} /> : undefined}>
      {item.texto ? <Texto style={LEITURA_DA_NOVIDADE}>{semSeta(item.texto)}</Texto> : null}
      {corpo ? <CorpoDaNovidade corpo={corpo} semIcones /> : null}
    </FolhaDoTexto>
  );
}

/**
 * A novidade em destaque: uma frase e a lista do que muda. "Anterior" e "Próxima" percorrem todas as novidades, da mais nova à mais
 * antiga (também as que na lista ficam dentro da semana), e a que aparece conta como vista.
 */
export function FolhaDaNovidade({ id, aoTrocar, aoVoltar, aoFecharTudo }: {
  id: string; aoTrocar: (id: string) => void; aoVoltar: () => void; aoFecharTudo?: () => void;
}) {
  const { lista, marcarVistas } = useNovidades();
  const noCelular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const indice = lista.findIndex((n) => n.id === id);
  const novidade = lista[indice];
  if (!novidade) return null;
  const frase = fraseDoDetalhe(novidade);
  const ir = (passo: number) => {
    const outra = lista[indice + passo];
    marcarVistas([outra.id]);
    aoTrocar(outra.id);
  };
  return (
    <FolhaDoTexto titulo={novidade.titulo} aoVoltar={aoVoltar} aoFecharTudo={aoFecharTudo}
      metadados={<><SeloDoTipo tipo={novidade.tipo} /><ChipDaArea area={novidade.area} /><Texto variante="suave" numerico>{dataParaTela(novidade.data)}</Texto></>}
      rodape={
        <>
          <View style={estilos.navegacao}>
            <View style={noCelular && estilos.metade}><Botao rotulo="Anterior" tipo="secundario" desabilitado={indice === 0} motivo="É a mais nova." aoTocar={() => ir(-1)} /></View>
            <View style={noCelular && estilos.metade}><Botao rotulo="Próxima" tipo="secundario" desabilitado={indice === lista.length - 1} motivo="É a mais antiga." aoTocar={() => ir(1)} /></View>
          </View>
          <AbrirNoApp novidade={novidade} antes={aoFecharTudo ?? aoVoltar} />
        </>
      }>
      <NoInicioAoTrocar id={id} />
      {frase ? <Texto style={LEITURA_DA_NOVIDADE}>{frase}</Texto> : null}
      {novidade.corpo ? <CorpoDaNovidade corpo={novidade.corpo} /> : null}
    </FolhaDoTexto>
  );
}

/** A folha não desmonta entre uma novidade e outra: a seguinte começa do alto, e não de onde a anterior parou. */
function NoInicioAoTrocar({ id }: { id: string }) {
  const { rolarAoInicio } = useRolagem();
  useEffect(() => { rolarAoInicio(); }, [id, rolarAoInicio]);
  return null;
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  metadados: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  navegacao: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  metade: { flex: 1 },
});
