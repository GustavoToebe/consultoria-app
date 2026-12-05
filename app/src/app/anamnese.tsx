import { TelaAnamnesePublica } from '../publico/anamnese/TelaAnamnesePublica';

/** Pública, sem login (como o convite e o contrato): `/anamnese#codigo=...`, o link de uso único que a equipe envia ao aluno. */
export default function Anamnese() {
  return <TelaAnamnesePublica />;
}
