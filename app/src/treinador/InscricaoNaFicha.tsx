import { useState } from 'react';

import { ErroApi } from '../api/cliente';
import { inscricaoDoAluno } from '../api/rotas';
import { dataEmBrasilia } from '../dominio/agendaPresencial';
import { dataParaTela } from '../dominio/formatos';
import { useSessao } from '../sessao/SessaoProvider';
import { Botao } from '../ui/Botao';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { LinhaDeDado } from '../ui/ListaDeDados';
import { useCarregarDaFicha } from './cacheDaFicha';
import { RespostasDaInscricao, temRespostas } from './interessados/RespostasDaInscricao';

const ROTULO = 'Respostas da inscrição';

/**
 * A inscrição do aluno, buscada por quem monta a aba: o cartão "Objetivo e observações" remonta ao trocar de coluna
 * (`useColunasEquilibradas`) e, buscando dentro dele, um erro ia de novo à rede sozinho. `alunoId` nulo: não busca.
 */
export function useInscricaoDaFicha(alunoId: string | null) {
  const { pode } = useSessao();
  return useCarregarDaFicha(alunoId && pode('INSCRICAO_LER') && pode('ALUNO_LER') ? `inscricao-do-aluno:${alunoId}` : null, () =>
    inscricaoDoAluno(alunoId ?? '').then((r) => r ?? null, (e: unknown) => {
      if (e instanceof ErroApi && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }));
}

/**
 * Última linha de "Objetivo e observações": o que o aluno respondeu ao se inscrever, só leitura. Some para quem não veio
 * de uma inscrição (204) ou não respondeu nada. Quem a põe já exige `ALUNO_SENSIVEL_LER`: sem ela a API manda as respostas
 * nulas, e a folha diria um "Não respondeu" falso.
 */
export function LinhaDaInscricaoNaFicha({ inscricao }: { inscricao: ReturnType<typeof useInscricaoDaFicha> }) {
  const [aberta, setAberta] = useState(false);
  const { dados, erro } = inscricao;
  if (!dados) {
    return erro ? (
      <LinhaDeDado rotulo={ROTULO} valor={textoDoErro(erro)}
        acoes={<Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" aoTocar={inscricao.recarregar} />} />
    ) : null;
  }
  if (!temRespostas(dados)) return null;
  const dia = dataParaTela(dataEmBrasilia(dados.criadaEm));
  return (
    <LinhaDeDado rotulo={ROTULO} valor={dados.origemCadastro === 'MANUAL' ? `Cadastro manual em ${dia}` : `Enviadas em ${dia}`}
      acoes={(
        <>
          <Botao rotulo="Ver respostas" tipo="secundario" tamanho="pequeno" aoTocar={() => setAberta(true)} />
          <Folha visivel={aberta} titulo={ROTULO} aoFechar={() => setAberta(false)}>
            <RespostasDaInscricao dados={dados} />
          </Folha>
        </>
      )} />
  );
}
