import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';

import { useAluno } from '../offline/AlunoProvider';
import { Botao } from '../ui/Botao';
import { useAviso } from '../ui/Aviso';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { AVISO_DO_DESCARTE, PERGUNTA_DO_DESCARTE } from './barra/BarraDoTreinoEmAndamento';

/**
 * "Descartar treino em andamento" no Início (cartão Hoje e faixa, 15/12): pede confirmação e tira só o andamento
 * (`descartarAndamento`); as séries marcadas continuam registradas. Funciona sem internet. Painel na tela, nada de `confirm()`.
 */
export function DescartarTreinoEmAndamento({ versaoId, sessaoUid, nome, data }: { versaoId: string; sessaoUid: string; nome: string; data: string }) {
  const { descartarAndamento } = useAluno();
  const { avisar } = useAviso();
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const descartar = async () => {
    setOcupado(true);
    const r = await descartarAndamento({ planoVersaoId: versaoId, sessaoUid, data })
      .catch(() => ({ ok: false as const, motivo: 'Não foi possível descartar o treino. Tente de novo.' }));
    setOcupado(false);
    setConfirmando(false);
    if (r.ok) avisar('Treino descartado. As séries marcadas continuam registradas.');
    else avisar(r.motivo, 'perigo');
  };
  return (
    <>
      <Botao rotulo="Descartar treino em andamento" rotuloAcessivel={`Descartar treino em andamento: ${nome}`} tipo="perigo" Icone={Trash2} aoTocar={() => setConfirmando(true)} />
      <PainelConfirmacao visivel={confirmando} titulo={PERGUNTA_DO_DESCARTE} mensagem={AVISO_DO_DESCARTE}
        rotuloConfirmar="Descartar treino" rotuloCancelar="Continuar treinando" perigo carregando={ocupado}
        aoCancelar={() => setConfirmando(false)} aoConfirmar={() => void descartar()} />
    </>
  );
}
