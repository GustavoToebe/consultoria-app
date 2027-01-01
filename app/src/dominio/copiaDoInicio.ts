import { horaEmBrasilia, hojeEmBrasilia } from './agendaPresencial';

/** "Atualizado às 14h05" do Início guardado no computador; de outro dia, com a data, para a hora sozinha não enganar. */
export function textoDaAtualizacao(em: number, agora: Date): string {
  const quando = new Date(em);
  const hora = horaEmBrasilia(quando).replace(':', 'h');
  const dia = hojeEmBrasilia(quando);
  return dia === hojeEmBrasilia(agora) ? `Atualizado às ${hora}` : `Atualizado em ${dia.slice(8, 10)}/${dia.slice(5, 7)} às ${hora}`;
}
