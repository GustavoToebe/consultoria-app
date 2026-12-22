import { criarTagDeAluno, definirTagsDoAluno, listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import type { TagDeAluno } from '../../api/tipos';
import { ehTagNova, idsDasTags, tagPeloNome } from '../../dominio/tagsDeAluno';
import { codigoApi } from '../../ui/erros';

/**
 * Grava as tags do aluno no Salvar da ficha: cria na consultoria as que nasceram no campo (`tagNova`) e troca as do aluno. Nome
 * que já existe (outra pessoa criou, ou a tentativa anterior parou depois de criar): usa a tag que está lá.
 */
export async function gravarTags(alunoId: string, tags: readonly TagDeAluno[]): Promise<TagDeAluno[]> {
  const prontas: TagDeAluno[] = [];
  for (const tag of tags) prontas.push(ehTagNova(tag) ? await criarOuAchar(tag) : tag);
  return definirTagsDoAluno(alunoId, [...new Set(idsDasTags(prontas))]);
}

async function criarOuAchar({ nome, cor }: TagDeAluno): Promise<TagDeAluno> {
  try {
    return await criarTagDeAluno({ nome, cor });
  } catch (e) {
    const existente = codigoApi(e) === 'TAG_NOME_EM_USO' ? tagPeloNome(await listarTagsDeAlunos(), nome) : undefined;
    if (!existente) throw e;
    return existente;
  }
}
