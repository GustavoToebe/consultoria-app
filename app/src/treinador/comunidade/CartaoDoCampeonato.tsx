import type { ReactNode } from 'react';

import type { Desafio } from '../../api/comunidadeTipos';
import { periodoDoDesafio, resultadoNoPlacar, resumoDoTipo, seloDoDesafio } from '../../dominio/desafios';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

/** Quem está em primeiro, com o empate dito ("Ana e Bia"); nulo sem placar. */
function lideres(d: Desafio): string | null {
  const nomes = d.placar.filter((l) => l.posicao === 1).map((l) => l.nome);
  if (!nomes.length) return null;
  if (nomes.length > 3) return `${nomes.length} pessoas empatadas`;
  return nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/** Um campeonato na lista da equipe: o que é, quando, quem lidera e o próximo passo (`proximo`); o resto fica no "Ver campeonato". */
export function CartaoDoCampeonato({ desafio: d, proximo, aoVer }: { desafio: Desafio; proximo?: ReactNode; aoVer: () => void }) {
  const unidade = useUnidadeDeCarga();
  const selo = seloDoDesafio(d.situacao, true);
  const na = lideres(d);
  return (
    <Cartao titulo={d.titulo} descricao={resumoDoTipo(d, unidade)} acoes={<Selo texto={selo.texto} tipo={selo.tipo} />}
      rodape={(
        <LinhaDeAcoes>
          <Botao rotulo="Ver campeonato" rotuloAcessivel={`Ver campeonato ${d.titulo}`} tipo="secundario" aoTocar={aoVer} />
          {proximo}
        </LinhaDeAcoes>
      )}>
      <ListaDeDados>
        <LinhaDeDado rotulo="Período" valor={periodoDoDesafio(d)} numerico />
        <LinhaDeDado rotulo="Prêmio" valor={d.premio} />
        <LinhaDeDado rotulo="Participantes" valor={d.podNome ? `${d.participantes} · só o grupo ${d.podNome}` : String(d.participantes)} numerico />
        {na ? <LinhaDeDado rotulo={d.situacao === 'ENCERRADO' ? '1º lugar' : 'Na frente'} valor={`${na} · ${resultadoNoPlacar(d.placar[0], d.marca, unidade)}`} numerico /> : null}
      </ListaDeDados>
    </Cartao>
  );
}
