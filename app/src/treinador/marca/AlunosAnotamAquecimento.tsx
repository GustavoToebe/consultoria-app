import { useState } from 'react';

import { alterarAlunosAnotamAquecimento, consultoria } from '../../api/rotas';
import { Switch } from '../../components/ui/switch';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeConfiguracao } from '../../ui/LinhaDeConfiguracao';
import { useCarregar } from '../../ui/useCarregar';

const NOME = 'Alunos anotam aquecimento e feeder';
const DESCRICAO = 'É o padrão. Cada aluno pode mudar no próprio app.';
const SEM_PERMISSAO = 'Só quem edita metodologias muda esta opção.';

/**
 * Opção da consultoria no topo de Metodologias (23/12), desligada por padrão: vale na hora para todos os treinos, sem publicar
 * de novo. Grava só ela, com a permissão de editar metodologias (`MODELO_ALTERAR`).
 */
export function AlunosAnotamAquecimento() {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const lida = useCarregar('consultoria:aquecimento', () => consultoria());
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const dados = lida.dados;
  const podeMudar = pode('MODELO_ALTERAR');

  const mudar = async (ligar: boolean) => {
    if (!dados || salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      await alterarAlunosAnotamAquecimento(ligar);
      lida.definir({ ...dados, alunosAnotamAquecimento: ligar });
      avisar(ligar ? 'Agora os alunos anotam aquecimento e feeder.' : 'Agora aquecimento e feeder são só guia para os alunos.', 'sucesso');
    } catch (e) {
      setErro(e);
    } finally {
      setSalvando(false);
    }
  };

  if (lida.erro && !dados) return <MensagemErro texto={textoDoErro(lida.erro)} erro={lida.erro} tentarDeNovo={lida.recarregar} />;
  return (
    <Cartao>
      <LinhaDeConfiguracao nome={NOME} descricao={podeMudar ? DESCRICAO : `${DESCRICAO} ${SEM_PERMISSAO}`} forma="interruptor">
        {/* Carregando, a linha já tem o tamanho dela: só o interruptor aparece depois, no valor certo. */}
        {dados ? <Switch checked={dados.alunosAnotamAquecimento === true} disabled={!podeMudar || salvando} accessibilityLabel={NOME}
          accessibilityHint={podeMudar ? undefined : SEM_PERMISSAO} onCheckedChange={(ligar) => void mudar(ligar)} /> : null}
      </LinhaDeConfiguracao>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
    </Cartao>
  );
}
