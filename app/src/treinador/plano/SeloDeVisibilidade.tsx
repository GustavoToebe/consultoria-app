import { Selo } from '../../ui/Selo';

/**
 * O que o aluno vê do plano, no corpo do texto e na linha do título do editor (10/12): "O aluno ainda não vê" neutro,
 * "Publicado v3 em 19/10 às 18:32" verde, "Alterações não publicadas" neutro. O texto e o tom vêm de
 * `dominio/barraDoEditor.visibilidadeDoPlano`; aqui é só o desenho (pílula com o ponto, 28 px).
 */
export function SeloDeVisibilidade({ visibilidade }: { visibilidade: { texto: string; tipo: 'sucesso' | 'neutro' } }) {
  return <Selo corpo pilula texto={visibilidade.texto} tipo={visibilidade.tipo} />;
}
