import type { Ref } from 'react';
import type { TextInput } from 'react-native';

import { mascaraDeNumero } from '../../dominio/formatos';
import { CASAS_EM_LIBRA, kgParaTela, nomeDaUnidade, telaParaKg } from '../../dominio/unidadeDeCarga';
import { CampoNumerico } from '../../ui/Campos';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

/** Carga do campeonato na unidade de quem vê (kg ou lb); `valor` e `aoMudar` falam sempre kg. */
export function CampoDaCarga({ rotulo, valor, aoMudar, erro, ajuda, autoFocus, ref }: {
  rotulo: string; valor: number | null; aoMudar: (kg: number | null) => void; erro?: string; ajuda?: string; autoFocus?: boolean; ref?: Ref<TextInput>;
}) {
  const unidade = useUnidadeDeCarga();
  return (
    <CampoNumerico ref={ref} rotulo={rotulo} rotuloAcessivel={`${rotulo}, em ${nomeDaUnidade(unidade)}`} sufixo={unidade} valor={kgParaTela(valor, unidade)}
      mascara={(t) => mascaraDeNumero(t, unidade === 'lb' ? CASAS_EM_LIBRA : 2)} aoMudar={(v) => aoMudar(telaParaKg(v, unidade))}
      erro={erro} ajuda={ajuda} autoFocus={autoFocus} />
  );
}
