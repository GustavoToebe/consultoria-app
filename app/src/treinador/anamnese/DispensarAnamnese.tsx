import { useState } from 'react';

import { ErroApi } from '../../api/cliente';
import { dispensarAnamnese } from '../../api/rotas';
import type { AnamneseDetalhe } from '../../api/tipos';
import { useAviso } from '../../ui/Aviso';
import { Campo } from '../../ui/Campo';
import { textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';

/**
 * Confirmação de "Dispensar" com o motivo obrigatório: a mesma no cartão da ficha ("Dispensar a atual") e no modal da
 * anamnese. Dispensar não tem volta; o aluno deixa de ver o pedido e o link deixa de valer. 409 (outra pessoa mexeu) avisa
 * e pede para recarregar.
 */
export function PainelDispensarAnamnese({ anamnese, aoCancelar, aoDispensar, aoConflito }: {
  /** A aguardando (id e versão para o lock otimista); nulo = painel fechado. */
  anamnese: { id: string; versao: number } | null;
  aoCancelar: () => void;
  aoDispensar: (novo: AnamneseDetalhe) => void;
  aoConflito?: () => void;
}) {
  const { avisar } = useAviso();
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const confirmar = () => {
    if (!anamnese || ocupado) return;
    setOcupado(true);
    dispensarAnamnese(anamnese.id, motivo.trim(), anamnese.versao).then((novo) => {
      setMotivo('');
      avisar('Anamnese dispensada.', 'sucesso');
      aoDispensar(novo);
    }, (e: unknown) => {
      avisar(textoDoErro(e), 'perigo');
      if (e instanceof ErroApi && e.status === 409) aoConflito?.();
    }).finally(() => setOcupado(false));
  };
  return <PainelConfirmacao visivel={!!anamnese} titulo="Dispensar esta anamnese?" mensagem="O aluno deixa de ver o pedido. Fica registrado quem dispensou e o motivo."
    rotuloConfirmar="Dispensar" perigo carregando={ocupado} desabilitado={!motivo.trim()} motivo="Escreva o motivo."
    aoCancelar={aoCancelar} aoConfirmar={confirmar}>
    <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} maxLength={300} linhas={2} />
  </PainelConfirmacao>;
}
