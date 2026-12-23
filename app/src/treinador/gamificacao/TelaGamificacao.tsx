import { useState } from 'react';

import { alterarConfiguracaoDaGamificacao, obterConfiguracaoDaGamificacao } from '../../api/gamificacao';
import type { ConfiguracaoDaGamificacao } from '../../api/gamificacaoTipos';
import { LARGURA_FORMULARIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cabecalho } from '../../ui/Cabecalho';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Configurações › Gamificação: as duas chaves da consultoria, gravadas ao marcar. Exige `COMUNIDADE_MODERAR`. */
export function TelaGamificacao() {
  const carga = useCarregar('gamificacao-da-consultoria', () => obterConfiguracaoDaGamificacao());
  const { avisar } = useAviso();
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);
  const dados = carga.dados;

  const salvar = async (nova: ConfiguracaoDaGamificacao) => {
    setSalvando(true);
    setFalha(null);
    try {
      carga.definir(await alterarConfiguracaoDaGamificacao(nova));
      avisar('Gamificação salva', 'sucesso');
    } catch (erro) {
      setFalha(erro);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Tela largura={LARGURA_FORMULARIO} bordas={['top']}>
      <Cabecalho titulo="Gamificação" descricao="Patentes, emblemas e o ranking do mês que os seus alunos veem no app." />
      {!dados ? (
        carga.erro
          ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} />
          : <Esqueleto texto="Carregando a gamificação" cartoes={1} />
      ) : (
        <Cartao titulo="O que o aluno vê">
          <CaixaSelecao rotulo="Patentes e emblemas" ajuda="Desligado, o app do aluno não mostra patente, emblema nem aviso. O histórico fica guardado."
            marcado={dados.gamificacaoAtiva} desabilitado={salvando} aoMudar={(v) => void salvar({ ...dados, gamificacaoAtiva: v })} />
          <CaixaSelecao rotulo="Ranking do mês" ajuda="Só entre os alunos que escolherem participar. Menor de idade e perfil reservado não entram."
            marcado={dados.gamificacaoAtiva && dados.rankingAtivo} desabilitado={salvando || !dados.gamificacaoAtiva}
            aoMudar={(v) => void salvar({ ...dados, rankingAtivo: v })} />
          <Texto variante="pequeno">Desligado, ninguém é avisado; ao religar, o que os alunos fizeram no período aparece.</Texto>
          {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
        </Cartao>
      )}
    </Tela>
  );
}
