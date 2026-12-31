import { StyleSheet, View } from 'react-native';

import { obterGamificacaoDoAluno } from '../../api/gamificacao';
import { maisProximos, ultimosGanhos } from '../../dominio/gamificacao';
import { ListaDeEmblemas } from '../../gamificacao/LinhaDoEmblema';
import { PainelDaPatente } from '../../gamificacao/PainelDaPatente';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useCarregarDaFicha } from '../cacheDaFicha';
import { TemporadasDoAluno } from './TemporadasDoAluno';

/**
 * Resumo da ficha: elo, sequência, histórico de temporadas (só com elas valendo), últimos emblemas e "falta pouco" do aluno. Gamificação desligada (ou leitura ainda
 * não respondida) não ocupa lugar; os emblemas do Diário só chegam com `ALUNO_SENSIVEL_LER` (a API filtra).
 */
export function CartaoGamificacaoDoAluno({ alunoId }: { alunoId: string }) {
  const leitura = useCarregarDaFicha(`gamificacao:${alunoId}`, () => obterGamificacaoDoAluno(alunoId));
  const dados = leitura.dados;
  if (!dados) {
    if (!leitura.erro) return null;
    return (
      <Cartao titulo="Conquistas">
        <MensagemErro texto={textoDoErro(leitura.erro)} erro={leitura.erro} tentarDeNovo={leitura.recarregar} />
      </Cartao>
    );
  }
  if (!dados.resumo.ativa) return null;
  const ultimos = ultimosGanhos(dados.emblemas);
  const perto = maisProximos(dados.emblemas);
  return (
    <Cartao titulo="Conquistas">
      <PainelDaPatente resumo={dados.resumo} />
      {dados.resumo.temporada ? <TemporadasDoAluno historico={dados.temporadas} atual={dados.resumo.temporada.codigo} estilo={dados.resumo.estiloDoElo} /> : null}
      <View style={estilos.bloco}>
        <Texto variante="rotulo">Últimos emblemas</Texto>
        {ultimos.length ? <ListaDeEmblemas itens={ultimos} /> : <Texto variante="suave">Nenhum emblema ainda.</Texto>}
      </View>
      {perto.length ? (
        <View style={estilos.bloco}>
          <Texto variante="rotulo">Falta pouco</Texto>
          <ListaDeEmblemas itens={perto} />
        </View>
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(1) } });
