import { useState } from 'react';

import { criarExercicioNaMontagem, similaresDeExercicio } from '../../api/rotas';
import type { Exercicio, ExercicioRequest } from '../../api/tipos';
import { AVISO_DO_LINK_INVALIDO, estadoDoVideo } from '../../dominio/mobilidade';
import { aoConfirmarNaSessao, gravarNaSessao, lerDaSessao } from '../../ui/cacheDaSessao';
import { CHAVE_DOS_EXERCICIOS } from '../plano/cacheDosPlanos';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { FolhaCriarNaMontagem } from '../FolhaCriarNaMontagem';

export type ExercicioManualDaMontagem = Pick<ExercicioRequest, 'nome'> & Partial<Pick<ExercicioRequest, 'videoUrl' | 'observacoes' | 'modalidade'>>;

const MUSCULACAO = { valor: 'MUSCULACAO', rotulo: 'Musculação' } as const;
const MOBILIDADE = { valor: 'MOBILIDADE', rotulo: 'Mobilidade' } as const;
const CARDIO = { valor: 'CARDIO', rotulo: 'Cardio' } as const;

export function FolhaCriarExercicio({ inicial, cardio, permitirLocal, aceita, aoUsar, aoFechar }: {
  inicial: string; cardio: boolean; permitirLocal: boolean; aceita: (e: Exercicio) => boolean;
  aoUsar: (exercicio: Exercicio | ExercicioManualDaMontagem) => void; aoFechar: () => void;
}) {
  const [tipo, setTipo] = useState<NonNullable<Exercicio['finalidade']>>(cardio ? 'CARDIO' : 'MUSCULACAO');
  const [grupo, setGrupo] = useState('');
  const [equipamento, setEquipamento] = useState('');
  const [video, setVideo] = useState('');
  const [instrucoes, setInstrucoes] = useState('');
  const opcoes = cardio ? [CARDIO] : [MUSCULACAO, MOBILIDADE];
  return (
    <FolhaCriarNaMontagem inicial={inicial} tipo="exercício" contexto="treino" permitirLocal={permitirLocal}
      grupo={grupo} similares={async (nome, grupoDaBusca) => (await similaresDeExercicio(nome, cardio, grupoDaBusca)).filter(aceita)}
      aoUsar={aoUsar} valido={estadoDoVideo(video) !== 'invalido'} aoFechar={aoFechar}
      salvar={async (nome, biblioteca) => {
        const modalidade = tipo === 'CARDIO' ? 'CARDIO' : tipo === 'MOBILIDADE' ? 'OUTRO' : 'LIVRE';
        const observacoes = instrucoes.trim() || null;
        const videoUrl = video.trim() || null;
        const dados: ExercicioRequest = { nome, modalidade, grupoMuscular: grupo.trim() || null,
          equipamento: equipamento.trim() || null, videoUrl, observacoes };
        if (!biblioteca) { aoUsar({ nome, modalidade, videoUrl, observacoes }); return; }
        const concluir = aoConfirmarNaSessao((novo: Exercicio) => {
          const lista = lerDaSessao<Exercicio[]>(CHAVE_DOS_EXERCICIOS);
          if (lista) gravarNaSessao(CHAVE_DOS_EXERCICIOS, [...lista, novo]);
          aoUsar(novo);
        });
        concluir(await criarExercicioNaMontagem(dados, tipo));
      }}
      campos={<>
        <Escolha rotulo="Tipo de exercício" valor={tipo} opcoes={opcoes} aoMudar={setTipo} />
        {!cardio ? <>
          <Campo rotulo="Grupo muscular" valor={grupo} aoMudar={setGrupo} maxLength={120} />
          <Campo rotulo="Equipamento" valor={equipamento} aoMudar={setEquipamento} maxLength={120} />
        </> : null}
        <Campo rotulo="Link do vídeo" valor={video} aoMudar={setVideo} keyboardType="url" maxLength={500}
          erro={estadoDoVideo(video) === 'invalido' ? AVISO_DO_LINK_INVALIDO : null} />
        <Campo rotulo="Instruções" valor={instrucoes} aoMudar={setInstrucoes} multiline maxLength={2000} />
      </>} />
  );
}
