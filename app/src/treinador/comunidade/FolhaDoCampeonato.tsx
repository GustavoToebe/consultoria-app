import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Desafio } from '../../api/comunidadeTipos';
import { oQueVale } from '../../dominio/campeonatoDeMarca';
import { avisoDoPrazo, CRITERIO_DO_DESAFIO, periodoDoDesafio, seloDoDesafio } from '../../dominio/desafios';
import { dataHoraParaTela, dataParaTela } from '../../dominio/formatos';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { Alerta } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { LinhaDeDado, ListaDeDados, SubtituloDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { PlacarDoCampeonato } from './PlacarDoCampeonato';

/** O campeonato inteiro para a equipe: placar primeiro (é o que se vem ver), regras e dados depois, ações no rodapé. */
export function FolhaDoCampeonato({ desafio: d, acoes, aoFechar }: { desafio: Desafio; acoes?: ReactNode; aoFechar: () => void }) {
  const unidade = useUnidadeDeCarga();
  const selo = seloDoDesafio(d.situacao, true);
  const aviso = avisoDoPrazo(d);
  const m = d.marca;
  const comecou = d.situacao !== 'RASCUNHO' && d.situacao !== 'AGENDADO' && d.situacao !== 'CANCELADO';
  return (
    <Folha visivel titulo={d.titulo} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular acaoNoTopo={<View style={estilos.selo}><Selo texto={selo.texto} tipo={selo.tipo} /></View>}
      rodape={acoes} aoFechar={aoFechar}>
      <View style={estilos.secoes}>
        {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
        {comecou || d.placar.length ? <PlacarDoCampeonato desafio={d} /> : null}
        {d.paraConferir?.length ? (
          <View>
            <SubtituloDeDados>Para conferir</SubtituloDeDados>
            <Texto variante="suave">Sem o horário da conclusão, estes treinos ficaram fora do placar.</Texto>
            <ListaDeDados>
              {d.paraConferir.map((t, i) => <LinhaDeDado key={i} rotulo={t.nome} valor={dataParaTela(t.data)} numerico />)}
            </ListaDeDados>
          </View>
        ) : null}
        {d.descricao ? (
          <View>
            <SubtituloDeDados>{m ? 'Regras' : 'Descrição'}</SubtituloDeDados>
            <Texto>{d.descricao}</Texto>
          </View>
        ) : null}
        <ListaDeDados>
          <LinhaDeDado rotulo="Período" valor={periodoDoDesafio(d)} numerico />
          {m ? (
            <>
              <LinhaDeDado rotulo="Exercício" valor={m.exercicioNome} />
              <LinhaDeDado rotulo="O que vale" valor={oQueVale(m, unidade)} numerico />
              <LinhaDeDado rotulo="Tentativas por aluno" valor={`${m.tentativasMaximas} (vale a melhor validada)`} numerico />
              <LinhaDeDado rotulo="Placar para os alunos" valor={m.placarEscondido ? 'Escondido até o resultado' : 'Aberto'} />
            </>
          ) : <LinhaDeDado rotulo="Como conta" valor={CRITERIO_DO_DESAFIO} />}
          <LinhaDeDado rotulo="Quem participa" valor={d.podNome ? `Só o grupo ${d.podNome}` : 'Todos os alunos'} />
          <LinhaDeDado rotulo="Participantes" valor={String(d.participantes)} numerico />
          <LinhaDeDado rotulo="Prêmio" valor={d.premio} />
          {d.empate ? <LinhaDeDado rotulo="No empate" valor={d.empate} /> : null}
          {d.premioEntregueEm ? <LinhaDeDado rotulo="Prêmio entregue" valor={dataHoraParaTela(d.premioEntregueEm)} numerico /> : null}
          {d.revisao ? <LinhaDeDado rotulo="Revisão do treinador" valor={d.revisao} /> : null}
        </ListaDeDados>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  secoes: { gap: espaco(3) },
  selo: { alignSelf: 'center' },
});
