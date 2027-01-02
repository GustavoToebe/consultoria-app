import type { ReactNode } from 'react';

import type { ColocadoNoDesafio, Desafio, MarcaDoDesafio } from '../api/comunidadeTipos';
import { PlacarDoAluno } from '../aluno/campeonatos/PlacarDoAluno';
import { oQueVale, prazoDoEnvio } from '../dominio/campeonatoDeMarca';
import { avisoDoPrazo, CRITERIO_DO_DESAFIO, periodoDoDesafio, seloDoDesafio } from '../dominio/desafios';
import { dataHoraParaTela, plural } from '../dominio/formatos';
import { Cartao } from '../ui/Cartao';
import { Alerta } from '../ui/Estados';
import { LinhaDeDado, ListaDeDados } from '../ui/ListaDeDados';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

const classificacao = (m: MarcaDoDesafio) => `${m.separaPorSexo ? 'Geral, feminino e masculino' : 'Geral'}. Empate divide a colocação.`
  + (m.placarEscondido ? ' O placar só aparece junto com o resultado.' : '');

/**
 * Um campeonato como o aluno o vê (a equipe tem o `CartaoDoCampeonato`): o que é dele primeiro (`children`), as regras, o prazo e o
 * placar; `acoes` é de quem usa.
 */
export function CartaoDoDesafio({ desafio, acoes, children, aoVerVideo, semPlacar = false }: {
  desafio: Desafio; acoes?: ReactNode; children?: ReactNode; aoVerVideo: (l: ColocadoNoDesafio) => void; semPlacar?: boolean;
}) {
  const unidade = useUnidadeDeCarga();
  const selo = seloDoDesafio(desafio.situacao);
  const aviso = avisoDoPrazo(desafio);
  const { marca } = desafio;
  return (
    <Cartao titulo={desafio.titulo} acoes={<Selo texto={selo.texto} tipo={selo.tipo} />} rodape={acoes}>
      {children}
      {!marca && desafio.descricao ? <Texto>{desafio.descricao}</Texto> : null}
      {marca && desafio.situacao === 'EM_VALIDACAO' ? (
        <Texto variante="suave">Os envios fecharam. A equipe está validando os vídeos, e o resultado sai quando ela encerrar o campeonato.</Texto>
      ) : null}
      <ListaDeDados>
        {marca ? <LinhaDeDado rotulo="Exercício" valor={marca.exercicioNome} /> : null}
        {marca ? <LinhaDeDado rotulo="O que vale" valor={oQueVale(marca, unidade)} numerico /> : null}
        <LinhaDeDado rotulo="Período" valor={periodoDoDesafio(desafio)} numerico />
        {marca && (desafio.situacao === 'AGENDADO' || desafio.situacao === 'EM_ANDAMENTO') ? <LinhaDeDado rotulo="Envio do vídeo" valor={prazoDoEnvio(desafio)} numerico /> : null}
        {marca ? <LinhaDeDado rotulo="Regras" valor={desafio.descricao} /> : <LinhaDeDado rotulo="Como conta" valor={CRITERIO_DO_DESAFIO} />}
        {marca ? <LinhaDeDado rotulo="Tentativas" valor={`${plural(marca.tentativasMaximas, 'tentativa', 'tentativas')} por pessoa; vale a melhor validada`} numerico /> : null}
        {marca ? <LinhaDeDado rotulo="Classificação" valor={classificacao(marca)} /> : null}
        <LinhaDeDado rotulo="Prêmio" valor={desafio.premio} />
        {!marca || desafio.empate ? <LinhaDeDado rotulo="No empate" valor={desafio.empate} /> : null}
        {desafio.podNome ? <LinhaDeDado rotulo="Só o grupo" valor={desafio.podNome} /> : null}
        <LinhaDeDado rotulo="Participantes" valor={String(desafio.participantes)} numerico />
        {desafio.premioEntregueEm ? <LinhaDeDado rotulo="Prêmio entregue" valor={dataHoraParaTela(desafio.premioEntregueEm)} numerico /> : null}
        {desafio.revisao ? <LinhaDeDado rotulo="Revisão do treinador" valor={desafio.revisao} /> : null}
      </ListaDeDados>
      {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
      {/* A API só manda o placar a quem participa. */}
      {!semPlacar && (desafio.placar.length || (marca && desafio.participando)) ? <PlacarDoAluno desafio={desafio} aoVerVideo={aoVerVideo} /> : null}
    </Cartao>
  );
}
