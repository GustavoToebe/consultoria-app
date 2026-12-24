import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ColocadoNoDesafio, Desafio } from '../api/comunidadeTipos';
import { avisoDoPrazo, CRITERIO_DO_DESAFIO, periodoDoDesafio, seloDoDesafio } from '../dominio/desafios';
import { dataHoraParaTela, dataParaTela, plural } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { Alerta } from '../ui/Estados';
import { LinhaDeDado, ListaDeDados, SubtituloDeDados } from '../ui/ListaDeDados';
import { MostrarMais, useMostrarMais } from '../ui/MostrarMais';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';

/** Colocação, nome e treinos; a linha de quem está olhando é dita em texto, não só em destaque. */
function Placar({ linhas }: { linhas: ColocadoNoDesafio[] }) {
  const { cores } = useTema();
  const { limite, mostrarMais } = useMostrarMais('placar');
  return (
    <View>
      <SubtituloDeDados>Placar</SubtituloDeDados>
      {linhas.slice(0, limite).map((l, i) => {
        const treinos = plural(l.treinos, 'treino', 'treinos');
        const nome = l.voce ? `${l.nome} (você)` : l.nome;
        return (
          <View key={i} accessible accessibilityLabel={`${l.posicao}º lugar, ${nome}, ${treinos}`}
            style={[estilos.linha, { borderBottomColor: cores.divisor }, l.voce ? { backgroundColor: cores.superficie2 } : null]}>
            <Texto numerico style={estilos.posicao}>{`${l.posicao}º`}</Texto>
            <Texto style={estilos.nome}>{nome}</Texto>
            <Texto variante="suave" numerico>{treinos}</Texto>
          </View>
        );
      })}
      <MostrarMais limite={limite} total={linhas.length} aoMostrarMais={mostrarMais} />
    </View>
  );
}

/** Um desafio como a equipe e o aluno o veem: regras antes de entrar, prazo e placar; `acoes` é de quem usa. */
export function CartaoDoDesafio({ desafio, acoes }: { desafio: Desafio; acoes?: ReactNode }) {
  const selo = seloDoDesafio(desafio.situacao);
  const aviso = avisoDoPrazo(desafio);
  return (
    <Cartao titulo={desafio.titulo} acoes={<Selo texto={selo.texto} tipo={selo.tipo} />} rodape={acoes}>
      {desafio.descricao ? <Texto>{desafio.descricao}</Texto> : null}
      <ListaDeDados>
        <LinhaDeDado rotulo="Período" valor={periodoDoDesafio(desafio)} numerico />
        <LinhaDeDado rotulo="Como conta" valor={CRITERIO_DO_DESAFIO} />
        <LinhaDeDado rotulo="Prêmio" valor={desafio.premio} />
        <LinhaDeDado rotulo="No empate" valor={desafio.empate} />
        {desafio.podNome ? <LinhaDeDado rotulo="Só o grupo" valor={desafio.podNome} /> : null}
        <LinhaDeDado rotulo="Participantes" valor={String(desafio.participantes)} numerico />
        {desafio.premioEntregueEm ? <LinhaDeDado rotulo="Prêmio entregue" valor={dataHoraParaTela(desafio.premioEntregueEm)} numerico /> : null}
        {desafio.revisao ? <LinhaDeDado rotulo="Revisão do treinador" valor={desafio.revisao} /> : null}
      </ListaDeDados>
      {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
      {desafio.placar.length ? <Placar linhas={desafio.placar} /> : null}
      {desafio.paraConferir.length ? (
        <View>
          <SubtituloDeDados>Para conferir</SubtituloDeDados>
          <Texto variante="suave">Sem o horário da conclusão, estes treinos ficaram fora do placar.</Texto>
          <ListaDeDados>
            {desafio.paraConferir.map((t, i) => <LinhaDeDado key={i} rotulo={t.nome} valor={dataParaTela(t.data)} numerico />)}
          </ListaDeDados>
        </View>
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingVertical: espaco(1), borderBottomWidth: StyleSheet.hairlineWidth },
  posicao: { minWidth: espaco(5) },
  nome: { flex: 1, minWidth: 0 },
});
