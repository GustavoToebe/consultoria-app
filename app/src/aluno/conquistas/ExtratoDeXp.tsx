import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { obterExtratoDeXp } from '../../api/gamificacao';
import type { ModoDaGamificacao, PaginaDoExtrato } from '../../api/gamificacaoTipos';
import { dataParaTela } from '../../dominio/formatos';
import { textoDoLancamento, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** De onde veio cada XP, do mais novo para o mais antigo, em páginas; na temporada, só o dela (a API filtra). */
export function ExtratoDeXp({ modo }: { modo: ModoDaGamificacao }) {
  const { cores } = useTema();
  const primeira = useCarregar('extrato-de-xp', () => obterExtratoDeXp(0));
  const [mais, setMais] = useState<PaginaDoExtrato[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);

  if (!primeira.dados) {
    return primeira.erro
      ? <MensagemErro texto={textoDoErro(primeira.erro)} erro={primeira.erro} tentarDeNovo={primeira.recarregar} />
      : <Esqueleto texto="Carregando o extrato" cartoes={1} />;
  }
  const paginas = [primeira.dados, ...mais];
  const itens = paginas.flatMap((p) => p.itens);
  if (!itens.length) return <Vazio texto={`Seu primeiro XP${modo === 'TEMPORADA' ? ' da temporada' : ''} vem no próximo treino concluído.`} />;
  const verMais = async () => {
    setBuscando(true);
    setFalha(null);
    try {
      const pagina = await obterExtratoDeXp(paginas.length);
      setMais((antes) => [...antes, pagina]);
    } catch (erro) {
      setFalha(erro);
    } finally {
      setBuscando(false);
    }
  };

  return (
    <Cartao titulo="Extrato de XP">
      <View>
        {itens.map((l, i) => (
          <View key={i} accessible style={[estilos.linha, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
            <View style={estilos.textos}>
              <Texto>{textoDoLancamento(l)}</Texto>
              <Texto variante="pequeno" numerico>{dataParaTela(l.data)}</Texto>
            </View>
            <Texto numerico>{`+${textoDoXp(l.pontos)}`}</Texto>
          </View>
        ))}
      </View>
      {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
      {paginas[paginas.length - 1].temMais ? <Botao tipo="secundario" rotulo="Ver mais" carregando={buscando} aoTocar={() => void verMais()} /> : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), paddingVertical: espaco(1) },
  textos: { flex: 1, minWidth: 0 },
});
