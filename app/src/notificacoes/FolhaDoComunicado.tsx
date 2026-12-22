import { StyleSheet, View } from 'react-native';

import type { ItemDoSino } from '../api/tipos';
import { corpoSemImagens, destinoValido, haQuantoTempo } from '../dominio/notificacoes';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { CorpoDaNovidade, LEITURA_DA_NOVIDADE } from '../novidades/CorpoDaNovidade';

/**
 * O comunicado da Central ou a novidade aberta pelo sino: o tipo e "há N dias", o título (nome da folha), o resumo e o corpo
 * em Markdown limitado (o leitor seguro das novidades: nunca HTML; link https abre fora do app, sem token). Rodapé: Fechar,
 * "Abrir no app" (só com destino interno válido) e Marcar como lido (só enquanto não lido; a ação principal, por último).
 */
export function FolhaDoComunicado({ item, aoFechar, aoMarcar, aoAbrir, podeMarcar }: {
  item: ItemDoSino;
  aoFechar: () => void;
  aoMarcar: () => void;
  aoAbrir: (destino: string) => void;
  /** Falso sem internet: o botão fica desabilitado com o motivo. */
  podeMarcar: boolean;
}) {
  const destino = destinoValido(item.destino);
  const corpo = item.corpo ? corpoSemImagens(item.corpo) : '';
  return (
    <Folha visivel lateral detalhe titulo={item.titulo} aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Fechar" tipo="secundario" aoTocar={aoFechar} />
          {destino ? <Botao rotulo="Abrir no app" tipo="secundario" aoTocar={() => aoAbrir(destino)} /> : null}
          {item.lida ? null : (
            <Botao rotulo="Marcar como lido" desabilitado={!podeMarcar} motivo="Sem internet: marque quando a conexão voltar." aoTocar={aoMarcar} />
          )}
        </>
      }>
      <View style={estilos.corpo} testID="folha-do-comunicado">
        <View style={estilos.metadados}>
          <Selo texto={item.origem === 'NOVIDADE' ? 'Novidade do app' : 'Comunicado'} pilula />
          <Texto variante="suave" numerico>{haQuantoTempo(item.criadaEm)}</Texto>
          {item.lida ? <Texto variante="suave">· Lido</Texto> : null}
        </View>
        {item.texto ? <Texto style={LEITURA_DA_NOVIDADE}>{item.texto}</Texto> : null}
        {corpo ? <CorpoDaNovidade corpo={corpo} /> : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  metadados: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
});
