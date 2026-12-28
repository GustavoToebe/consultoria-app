import { StyleSheet, View } from 'react-native';

import { proximosDaRegra, type EventoDaAutomacao } from '../../api/automacoes';
import { quandoDoProximo, textoDeQuemFica } from '../../dominio/automacoes';
import { espaco } from '../../tema/tokens';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Quem recebe a seguir e quando, e quem fica de fora e por quê. Só leitura: nada é enviado. */
export function ProximosDestinatarios({ regraId, versao, evento, maximo }: {
  regraId: string; versao: number; evento: EventoDaAutomacao; maximo: number;
}) {
  const previa = useCarregar(`automacoes-proximos:${regraId}:${versao}`, () => proximosDaRegra(regraId));
  if (previa.erro) return <MensagemErro texto={`Não foi possível ver quem recebe. ${textoDoErro(previa.erro)}`} erro={previa.erro} tentarDeNovo={previa.recarregar} />;
  if (!previa.dados || previa.dadosDeOutraChave) return <Esqueleto texto="Vendo quem recebe" cartoes={1} />;
  const { itens, total, fora } = previa.dados;
  const mostrados = itens.slice(0, maximo);
  return (
    <View style={estilos.bloco}>
      <Texto variante="rotulo">Próximos destinatários</Texto>
      {total === 0 ? <Texto variante="suave">Ninguém por enquanto.</Texto> : mostrados.map((p) => (
        <Texto key={p.alunoId}>{`${p.aluno} · ${quandoDoProximo(p.quando, evento)}`}</Texto>
      ))}
      {total > mostrados.length ? <Texto variante="suave">{`e mais ${total - mostrados.length}`}</Texto> : null}
      {fora.length ? <Texto variante="suave">{`Não recebem: ${fora.map((f) => textoDeQuemFica(f.motivo, f.total)).join('; ')}.`}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.5) },
});
