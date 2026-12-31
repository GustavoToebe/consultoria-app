import { useState } from 'react';

import { copiarPlanoParaAluno } from '../api/rotas';
import type { PlanoResumo, TipoPlano } from '../api/tipos';
import { dataDaTelaNaFaixa } from '../dominio/datasValidas';
import { resumoDoDestino } from '../dominio/modelos';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { CampoData } from '../ui/Campos';
import { ParDeDatas } from '../ui/CamposEmLinha';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { useAvisoDoPlano } from '../ui/useAvisoDoPlano';
import { Texto } from '../ui/Texto';
import { EscolhaDeAlunoEPasta, useEscolhaDeAlunoEPasta } from './EscolhaDeAlunoEPasta';

const DO_TIPO: Record<TipoPlano, string> = { treino: 'do treino', dieta: 'da dieta', mobilidade: 'da mobilidade' };

/**
 * Copia um plano para outro aluno: rascunho novo, com o conteúdo da última versão publicada (o rascunho, se nunca foi
 * publicado), numa pasta existente do destino ou numa pasta nova. O plano de origem não muda. Na dieta, medicação e
 * ergogênicos nunca vão. Quem renderiza já checou a permissão de alterar o tipo e `ALUNO_LER`.
 */
export function CopiarParaAluno({ tipo, plano, aoFechar, aoCopiar, aoNavegar }: {
  tipo: TipoPlano; plano: PlanoResumo; aoFechar: () => void; aoNavegar?: () => void; aoCopiar: (alunoId: string, nomeDoAluno: string | null) => void;
}) {
  const escolha = useEscolhaDeAlunoEPasta({ excluirAlunoId: plano.alunoId, tipos: [tipo] });
  const { alunoId, destino } = escolha;
  const [titulo, setTitulo] = useState(plano.titulo);
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const avisarDoPlano = useAvisoDoPlano(aoNavegar);
  const ini = dataDaTelaNaFaixa(inicio, 'PLANEJAMENTO');
  const fi = dataDaTelaNaFaixa(fim, 'PLANEJAMENTO');
  const copiar = async () => {
    setErro(null);
    setSalvando(true);
    try {
      await copiarPlanoParaAluno(tipo, plano.id, { alunoId, pastaId: destino || null, titulo: titulo.trim(), inicio: ini ?? null, fim: fi ?? null });
      aoCopiar(alunoId, escolha.nomeDoAluno);
    } catch (e) {
      setSalvando(false);
      // Erro do plano: o aviso fica fora da Folha (que é um Modal), então a Folha fecha antes.
      if (avisarDoPlano(e)) aoFechar();
      else setErro(e);
    }
  };
  const motivo =
    escolha.motivo ??
    (!titulo.trim() ? 'Informe o título.' : !destino && (ini === undefined || fi === undefined) ? 'Confira as datas.' : !destino && !!ini && !!fi && ini > fi ? 'O fim precisa ser depois do início.' : undefined);
  return (
    <Folha visivel titulo="Copiar para outro aluno" aoFechar={aoFechar} rodape={<Botao rotulo="Copiar para o aluno" aoTocar={() => void copiar()} carregando={salvando} desabilitado={!!motivo} motivo={motivo} />}>
      <Texto variante="suave">
        Cria um rascunho novo para o aluno escolhido, com o conteúdo {plano.versaoPublicada > 0 ? `publicado (v${plano.versaoPublicada})` : 'atual'} {DO_TIPO[tipo]} “{plano.titulo}”. O plano de origem continua igual.
        {tipo === 'dieta' ? ' Medicação e ergogênicos não são copiados.' : ''}
      </Texto>
      <EscolhaDeAlunoEPasta escolha={escolha} />
      {escolha.destinoEscolhido ? (
        <>
          <Campo rotulo={destino ? 'Título do plano' : 'Título da nova pasta / plano'} valor={titulo} aoMudar={setTitulo} maxLength={120} />
          {!destino ? (
            <ParDeDatas>
              <CampoData rotulo="Início (opcional)" nome="Início do período" regra="PLANEJAMENTO" valor={inicio} aoMudar={setInicio} />
              <CampoData rotulo="Fim (opcional)" nome="Fim do período" regra="PLANEJAMENTO" valor={fim} aoMudar={setFim} />
            </ParDeDatas>
          ) : (
            <Texto variante="pequeno">O período será o da pasta selecionada.</Texto>
          )}
          <Texto>{resumoDoDestino(true, destino, escolha.destinos.opcoes, titulo)}</Texto>
        </>
      ) : null}
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}
