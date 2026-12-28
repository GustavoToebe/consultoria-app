import { TelaColetaPublica } from '../publico/coleta/TelaColetaPublica';

/** Pública, sem login: `/coleta-de-avaliacao#codigo=...`, o convite de uso único que a equipe envia ao aluno. */
export default function ColetaDeAvaliacao() {
  return <TelaColetaPublica />;
}
