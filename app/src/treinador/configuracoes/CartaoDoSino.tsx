import { useState } from 'react';

import { obterPreferenciasDoSino, salvarPreferenciasDoSino } from '../../api/rotas';
import type { PreferenciasDoSino } from '../../api/tipos';
import { interruptoresDoSino } from '../../dominio/notificacoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Interruptor } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { erroDeConexao, textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { useCarregar } from '../../ui/useCarregar';

/** Os avisos que esta pessoa pode ligar ou desligar no próprio sino; sem nenhum, o cartão não entra nos Ajustes. */
export function useAvisosDoSino() {
  const { pode, contratosHabilitados, recebimentoOnlineHabilitado, overtrainingPayHabilitado, kiwifyHabilitada } = useSessao();
  return interruptoresDoSino(pode, {
    contratosHabilitados,
    cobrancaOnline: recebimentoOnlineHabilitado || overtrainingPayHabilitado || kiwifyHabilitada,
  });
}

/** "Avisos no sino" em Aparência e preferências: a preferência é da conta. Grava ao mudar; se a API recusar, volta e avisa. */
export function CartaoDoSino() {
  const { avisar } = useAviso();
  const interruptores = useAvisosDoSino();
  const carga = useCarregar('preferencias-do-sino', () => obterPreferenciasDoSino());
  const [salvando, setSalvando] = useState(false);

  if (carga.erro && !carga.dados) {
    return (
      <Cartao titulo="Avisos no sino">
        <MensagemErro texto={erroDeConexao(carga.erro) ? 'Não foi possível carregar os avisos. Confira a internet e tente de novo.' : textoDoErro(carga.erro)}
          erro={carga.erro} tentarDeNovo={carga.recarregar} />
      </Cartao>
    );
  }
  if (!carga.dados) return null;
  const atual = carga.dados;

  const mudar = (mudanca: Partial<PreferenciasDoSino>) => {
    if (salvando) return;
    setSalvando(true);
    carga.definir({ ...atual, ...mudanca });
    salvarPreferenciasDoSino(mudanca).then(
      (novo) => { setSalvando(false); carga.definir(novo); },
      () => { setSalvando(false); carga.definir(atual); avisar('Não foi possível mudar o aviso. Tente de novo.', 'perigo'); },
    );
  };

  return (
    <Cartao titulo="Avisos no sino" descricao="O que aparece no seu sino, em todos os aparelhos.">
      {interruptores.map((i) => (
        <Interruptor key={i.campo} rotulo={i.rotulo} valor={atual[i.campo]} aoMudar={(valor) => mudar({ [i.campo]: valor })} />
      ))}
    </Cartao>
  );
}
