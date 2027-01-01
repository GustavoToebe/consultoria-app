import { requisicao } from './cliente';

/**
 * `GET /painel/sem-registro` (`SemRegistroService.Tela`, 14/12): a lista inteira dos alunos sem registro pela regra do cartão do
 * Início (ativo, com acesso ao app, com treino publicado e sem registro há mais de `dias` dias; quem nunca registrou conta do
 * primeiro treino publicado, `planoDesde`), mais dias primeiro. `telefone` é o da ficha (pede `ALUNO_LER`, que a rota já pede);
 * `mensagem` é o texto do "Aviso para quem sumiu" com a consultoria trocada (o app troca o `{primeiro_nome}`).
 */
/** Por que está sem registro (`SemRegistroService.Motivo`): cada um tem o próprio texto de WhatsApp. */
export type MotivoSemRegistro = 'NUNCA_ENTROU' | 'NAO_REGISTROU' | 'PAROU';

export interface AlunoSemRegistroCompleto {
  id: string;
  nome: string;
  ultimoRegistro: string | null;
  ultimaSessao: string | null;
  planoDesde: string | null;
  dias: number;
  motivo: MotivoSemRegistro;
  avisoEnviadoEm: string | null;
  telefone: string | null;
  pasta: { id: string; titulo: string } | null;
  responsavel: { id: string; nome: string } | null;
  tags: { id: string; nome: string; cor: string }[];
}

export interface VoltouARegistrar {
  id: string;
  nome: string;
  voltouEm: string;
  diasParado: number;
}

export interface TelaSemRegistro {
  dias: number;
  total: number;
  itens: AlunoSemRegistroCompleto[];
  voltaram: VoltouARegistrar[];
  avisosEnviados7Dias: number;
  mensagem: string;
}

export const telaSemRegistro = (meus: boolean, dias: number) => requisicao<TelaSemRegistro>(`/painel/sem-registro?meus=${meus}&dias=${dias}`);
