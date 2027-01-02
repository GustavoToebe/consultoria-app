import { Redirect } from 'expo-router';

import { CAMINHO_DAS_LOJAS } from '../../dominio/paginaDaConsultoria';

/** Link antigo da lista de lojas: hoje ela é a aba Loja da entrada pública (`/profissionais`). */
export default function Consultorias() {
  return <Redirect href={CAMINHO_DAS_LOJAS} />;
}
