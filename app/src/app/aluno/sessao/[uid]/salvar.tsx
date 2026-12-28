import { router, useLocalSearchParams } from 'expo-router';

import { SalvarTreino } from '../../../../aluno/salvar/SalvarTreino';
import { caminhoDaSessao, useSessaoDoDia } from '../../../../aluno/useSessaoDoDia';
import { podeConcluirEm } from '../../../../dominio/conclusaoDoTreino';
import { useSessao } from '../../../../sessao/SessaoProvider';
import { Cabecalho } from '../../../../ui/Cabecalho';
import { Esqueleto } from '../../../../ui/Esqueleto';
import { Vazio } from '../../../../ui/Estados';
import { Tela } from '../../../../ui/Tela';
import { LARGURA_LEITURA_DO_ALUNO } from '../../../../tema/tokens';

/** "Salvar treino" do treino daquele dia (aberto pelo "Concluir treino"). A rota só monta a tela. */
export default function SalvarTreinoDoDia() {
  const { uid, data: dataDaRota } = useLocalSearchParams<{ uid: string; data?: string }>();
  const dia = useSessaoDoDia(uid, dataDaRota);
  const { retornoHabilitado } = useSessao();
  const voltar = caminhoDaSessao(uid ?? '', dia.data);

  if (!dia.carregado) {
    return (
      <Tela bordas={['top', 'bottom']} largura={LARGURA_LEITURA_DO_ALUNO}>
        <Cabecalho titulo="Salvar treino" voltar={voltar} />
        <Esqueleto />
      </Tela>
    );
  }
  // Sem a sessão, com a chave desligada ou numa data que o servidor não aceita, não há o que salvar.
  if (!dia.treino || !dia.sessao || !retornoHabilitado || !podeConcluirEm(dia.data, dia.hoje)) {
    return (
      <Tela bordas={['top', 'bottom']} largura={LARGURA_LEITURA_DO_ALUNO}>
        <Cabecalho titulo="Salvar treino" voltar={voltar} />
        <Vazio texto="Este treino não pode ser salvo agora. Volte ao treino para conferir."
          acao={{ rotulo: 'Voltar ao treino', aoTocar: () => router.replace(dia.sessao ? voltar : '/aluno/treino') }} />
      </Tela>
    );
  }
  return (
    <SalvarTreino
      versaoId={dia.treino.versaoId}
      sessao={dia.sessao}
      data={dia.data}
      metodologia={dia.config.metodologia ?? null}
      registroDe={dia.registroDe}
      diaDe={(e) => dia.diaDe(e)}
      rascunhoDe={dia.rascunhoDe}
    />
  );
}
