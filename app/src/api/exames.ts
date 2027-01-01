import { Platform } from 'react-native';

import { anexarArquivoDoAparelho } from './anexarArquivoDoAparelho';
import { requisicao } from './cliente';
import { doMesmoDono } from './dono';
import { rotasDaLeitura, type LeituraDto, type RotasDaLeitura } from './leituras';

/**
 * Exames de sangue (V169; `docs/planos/exames-de-sangue-21-12.md`): espelho à mão de `ExameDtos.java` e uma função por rota de
 * `ExameTreinadorController` (`/alunos/{id}/exames`, `EXAME_LER`/`EXAME_ALTERAR` + `ALUNO_SENSIVEL_LER`) e `AlunoExamesController`
 * (`/aluno/exames`). Tudo aqui é dado de saúde: nunca em log, nome de arquivo ou mensagem. O app só organiza e mostra o que o
 * laudo traz. Erros: 409 `EXAME_CONFERIDO` e `LEITURAS_EM_ANDAMENTO`, 422 `EXAME_INVALIDO` (com `fieldErrors`), `EXAME_ARQUIVO_INVALIDO`, `EXAME_ARQUIVOS_LIMITE`, `EXAME_SEM_ARQUIVO`, `EXAME_LEITURA_GRANDE`,
 * `EXAME_LIMITE`, 503 `EXAME_ARQUIVO_INDISPONIVEL` (sem o bucket das fotos) e `EXAME_LEITURA_INDISPONIVEL`/`EXAME_LEITURA_FALHOU` (IA).
 */

export type OrigemDoExame = 'ALUNO' | 'TREINADOR';
export type SituacaoDoExame = 'ENVIADO_PELO_ALUNO' | 'CONFERIDO';
export type TipoDoArquivoDoExame = 'PDF' | 'JPEG';

export interface MarcadorDoExame {
  id: string;
  nome: string;
  /** O texto como o laudo traz (pode ter vírgula, "<", "Ausente"). */
  valor: string;
  /** O número lido do texto pela API (o gráfico só usa este); nulo quando o valor não é um número puro. */
  valorNumerico: number | null;
  unidade: string | null;
  faixaDoLaudo: string | null;
  /** `true` só quando o próprio laudo marca o valor: o app nunca calcula alto, baixo ou normal. */
  foraDaFaixaNoLaudo: boolean;
}

/** Um arquivo do laudo já guardado. O nome original não vai à API: pode trazer o nome da pessoa. */
export interface ArquivoGravado {
  id: string;
  tipo: TipoDoArquivoDoExame;
  /** Em bytes. */
  tamanho: number;
}

export interface Exame {
  id: string;
  dataColeta: string;
  laboratorio: string | null;
  origem: OrigemDoExame;
  situacao: SituacaoDoExame;
  conferidoEm: string | null;
  /** Na ordem em que foram anexados. */
  arquivos: ArquivoGravado[];
  criadoEm: string;
  marcadores: MarcadorDoExame[];
}

export interface ExamesDoAluno {
  /** O bucket das fotos está ligado: sem ele só cabe o cadastro manual. */
  arquivoHabilitado: boolean;
  /** As chaves de envio ao provedor de IA estão ligadas: sem elas só o PDF com texto é lido, pelo código do servidor. */
  leituraPorIa: boolean;
  exames: Exame[];
}

export interface MarcadorEntrada {
  nome: string;
  valor: string;
  unidade: string | null;
  faixaDoLaudo: string | null;
  foraDaFaixaNoLaudo: boolean;
}

export interface ExameEntrada {
  dataColeta: string;
  laboratorio: string | null;
  marcadores: MarcadorEntrada[];
}

export interface PontoDoMarcador {
  exameId: string;
  dataColeta: string;
  valor: string;
  valorNumerico: number | null;
  unidade: string | null;
  faixaDoLaudo: string | null;
  foraDaFaixaNoLaudo: boolean;
}

export interface SerieDoMarcador {
  chave: string;
  nome: string;
  pontos: PontoDoMarcador[];
}

/** O que a consultoria já usou em exame conferido (de quem tem a trava, só dos próprios alunos), do mais usado ao menos usado; sem valores nem aluno. */
export interface SugestoesDoExame {
  laboratorios: string[];
  marcadores: { nome: string; unidade: string | null }[];
}

/** Uma linha lida do laudo. `conferirNoLaudo`: a IA trouxe um valor que o texto do laudo não mostra. */
export interface MarcadorProposto extends MarcadorEntrada {
  conferirNoLaudo: boolean;
}

export interface ColetaLida {
  dataColeta: string | null;
  laboratorio: string | null;
  marcadores: MarcadorProposto[];
}

/** A proposta da leitura, uma entrada por data de coleta: nada foi gravado; a pessoa confere e salva. */
export interface PropostaDoExame {
  coletas: ColetaLida[];
  lidoComIa: boolean;
  aviso: 'IA_DESLIGADA' | 'IA_SEM_ACEITE' | 'IA_DESLIGADA_NA_FICHA' | 'IA_FALHOU' | 'CREDITOS_IA_ESGOTADOS' | null;
}

/** O arquivo escolhido: `parte` é o `File` da web ou a `uri` do celular (JPEG já reduzido, sem EXIF, ou PDF). */
export interface ArquivoDoExame {
  nome: string;
  tipo: string;
  parte: Blob | { uri: string; conteudo?: Pick<Blob, 'arrayBuffer'> | null };
}

const seg = encodeURIComponent;
const LIMITE_DO_ARQUIVO_MS = 180_000;

/** As rotas de quem vê os exames (a equipe, de um aluno; ou o próprio aluno): a mesma forma para a tela dividir o código. */
export interface FonteDeExames {
  chave: string;
  daEquipe: boolean;
  listar: () => Promise<ExamesDoAluno>;
  marcadores: () => Promise<SerieDoMarcador[]>;
  criar: (corpo: ExameEntrada) => Promise<Exame>;
  alterar: (id: string, corpo: ExameEntrada) => Promise<Exame>;
  remover: (id: string) => Promise<void>;
  /** Soma um arquivo ao laudo (nunca troca o que já está lá). */
  anexar: (id: string, arquivo: ArquivoDoExame) => Promise<Exame>;
  baixar: (id: string, arquivoId: string) => Promise<Blob>;
  removerArquivo: (id: string, arquivoId: string) => Promise<Exame>;
  /** Lê os arquivos antes de o exame existir: nada é guardado. */
  lerArquivos: (arquivos: readonly ArquivoDoExame[]) => Promise<LeituraDto<PropostaDoExame>>;
  /** Lê os arquivos de um exame salvo. */
  lerExame: (id: string) => Promise<LeituraDto<PropostaDoExame>>;
  leituras: RotasDaLeitura<PropostaDoExame>;
  /** Só a equipe: a leitura confere e o valor passa a valer como "conferido" (o aluno não altera mais). */
  conferir?: (id: string) => Promise<Exame>;
  /** Só a equipe: laboratórios e marcadores já usados na consultoria. */
  sugestoes?: () => Promise<SugestoesDoExame>;
}

/** O multipart com o campo `arquivo` (o comprovante do Financeiro usa o mesmo). */
export async function corpoDosArquivos(arquivos: readonly ArquivoDoExame[]): Promise<FormData> {
  const dados = new FormData();
  for (const arquivo of arquivos) {
    if (Platform.OS === 'web') {
      dados.append('arquivo', arquivo.parte as Blob, arquivo.nome);
    } else {
      const parte = arquivo.parte as { uri: string; conteudo?: Pick<Blob, 'arrayBuffer'> | null };
      await anexarArquivoDoAparelho(dados, 'arquivo', { nome: arquivo.nome, tipo: arquivo.tipo, uri: parte.uri, conteudo: parte.conteudo });
    }
  }
  return dados;
}

const doAluno = (base: string): Omit<FonteDeExames, 'chave' | 'daEquipe' | 'conferir' | 'sugestoes'> => ({
  listar: () => requisicao<ExamesDoAluno>(base),
  marcadores: () => requisicao<SerieDoMarcador[]>(`${base}/marcadores`),
  criar: (corpo) => requisicao<Exame>(base, { metodo: 'POST', corpo }),
  alterar: (id, corpo) => requisicao<Exame>(`${base}/${seg(id)}`, { metodo: 'PUT', corpo }),
  remover: (id) => requisicao<void>(`${base}/${seg(id)}`, { metodo: 'DELETE' }),
  anexar: async (id, arquivo) => {
    const meu = doMesmoDono();
    const corpoBruto = await corpoDosArquivos([arquivo]);
    return meu(() => requisicao<Exame>(`${base}/${seg(id)}/arquivos`, { metodo: 'POST', corpoBruto, limiteMs: LIMITE_DO_ARQUIVO_MS }));
  },
  baixar: (id, arquivoId) => requisicao<Blob>(`${base}/${seg(id)}/arquivos/${seg(arquivoId)}`, { binario: true, aceita: 'application/pdf,image/jpeg', limiteMs: LIMITE_DO_ARQUIVO_MS }),
  removerArquivo: (id, arquivoId) => requisicao<Exame>(`${base}/${seg(id)}/arquivos/${seg(arquivoId)}`, { metodo: 'DELETE' }),
  lerArquivos: async (arquivos) => {
    const meu = doMesmoDono();
    const corpoBruto = await corpoDosArquivos(arquivos);
    return meu(() => requisicao<LeituraDto<PropostaDoExame>>(`${base}/leituras`, { metodo: 'POST', corpoBruto, limiteMs: LIMITE_DO_ARQUIVO_MS, semRepetir: true }));
  },
  lerExame: (id) => requisicao<LeituraDto<PropostaDoExame>>(`${base}/${seg(id)}/ler`, { metodo: 'POST', semRepetir: true }),
  leituras: rotasDaLeitura<PropostaDoExame>(`${base}/leituras`),
});

/** Equipe: `GET/POST/PUT/DELETE /alunos/{alunoId}/exames` (e `/marcadores`, `/conferir`, `/arquivos`, `/ler`, `/leituras`, `/sugestoes`). */
export const examesDaEquipe = (alunoId: string): FonteDeExames => {
  const base = `/alunos/${seg(alunoId)}/exames`;
  return {
    chave: `exames:${alunoId}`,
    daEquipe: true,
    ...doAluno(base),
    conferir: (id) => requisicao<Exame>(`${base}/${seg(id)}/conferir`, { metodo: 'POST' }),
    sugestoes: () => requisicao<SugestoesDoExame>(`${base}/sugestoes`),
  };
};

/** O próprio aluno: `/aluno/exames` (sempre o aluno da sessão; não confere). */
export const examesDoProprioAluno: FonteDeExames = { chave: 'meus-exames', daEquipe: false, ...doAluno('/aluno/exames') };
