import { Platform } from 'react-native';

import type { ModalidadeSugeridaContrato } from '../dominio/modelosDeContratoProntos';
import { anexarArquivoDoAparelho } from './anexarArquivoDoAparelho';
import { requisicao } from './cliente';

/**
 * Contrato digital (`docs/planos/contrato-digital.md`, passos 2 a 4): espelho à mão de `ContratoDtos.java` e uma função por rota
 * dos três controllers (`ContratoModeloController`, `ContratoController` e `ContratoAlunoController`); as rotas públicas do
 * responsável ficam em `contratosPublicos.ts`. A origem PDF (passo 3) tem `texto` nulo e o arquivo à parte. Instantes são ISO (`Instant`). Texto, CPF, IP, aparelho e nome do assinante são
 * dado pessoal: nunca em log nem em nome de arquivo. O app NUNCA calcula o código de verificação (`sha256`): usa o que a API
 * devolve. Erros: 503 `CONTRATOS_INDISPONIVEL` (chave desligada), 422 `CONTRATO_MODELO_INVALIDO`, `CONTRATO_INCOMPLETO`,
 * `CONTRATO_INVALIDO` e `ASSINATURA_INVALIDA` (com `fieldErrors`), 409 `CONTRATO_MODELO_NOME_EM_USO`, `CONTRATO_MODELO_ARQUIVADO`,
 * `CONFLITO_EDICAO`, `PEDIDO_JA_USADO`, `CONTRATO_ASSINADO`, `CONTRATO_SEM_PRAZO`, `CONTRATO_NAO_PENDENTE`, `CONTRATO_ALTERADO` e
 * `CONTRATO_SIGNATARIO`.
 */

export type OrigemDoContrato = 'MODELO' | 'PDF';
/** O do modelo (`FormatoDoContrato.java`), nunca o do texto preenchido: um nome com `<b>` num modelo de texto simples não vira HTML. */
export type FormatoDoContrato = 'HTML' | 'TEXTO';
export type SignatarioDoContrato = 'ALUNO' | 'RESPONSAVEL';
export type SituacaoDoContrato = 'PENDENTE' | 'ASSINADO' | 'CANCELADO';

/** Limites do servidor (`ContratoModeloService`, `ContratoService`, `ContratoDoAlunoService`). */
export const LIMITES_DO_CONTRATO = {
  nomeDoModelo: 80,
  textoDoModelo: 100_000,
  /** Word ou PDF do "Importar": o corpo da API corta em 1 MiB (413 `CORPO_EXCEDIDO`), com uma folga para o resto do multipart. */
  arquivoImportado: 1024 * 1024 - 16 * 1024,
  titulo: 120,
  motivoDoCancelamento: 300,
  nomeDoAssinante: 200,
  prorrogarDias: 60,
  /** PDF próprio: 900 KB (o corpo da API tem 1 MiB). */
  arquivoPdf: 921_600,
} as const;

// ---- modelos ----

export interface ModeloDeContrato {
  id: string;
  nome: string;
  texto: string;
  /** Modalidade sugerida para pré-seleção ao gerar contrato (opcional). */
  modalidadeSugerida?: ModalidadeSugeridaContrato | null;
  /** Nulo = ativo. Não há como desarquivar. */
  arquivadoEm: string | null;
  versao: number;
  atualizadoEm: string;
  /** Tags do texto fora da lista: o modelo salva com elas, mas não gera contrato até corrigir (422 no gerar). Ausente = nenhuma. */
  tagsDesconhecidas?: string[];
  /** Quantos contratos já foram gerados deste modelo. */
  usadoEm?: number | null;
}

/** `versao` ausente = criar; presente = alterar (409 `CONFLITO_EDICAO` se for outra). */
export interface ModeloDeContratoRequest {
  nome: string;
  texto: string;
  modalidadeSugerida?: ModalidadeSugeridaContrato | null;
  versao?: number | null;
}

/** O modelo salvo com dados fictícios, só para o treinador ver como fica (`CONTRATO_ALTERAR`). */
export interface PreviaDoModelo {
  titulo: string;
  texto: string;
}

// ---- gerar ----

/** `signatario` ausente = `ALUNO`. `titulo` ausente = o nome do modelo. */
export interface GerarContratoRequest {
  pedidoId: string;
  modeloId: string;
  contratacaoId?: string | null;
  titulo?: string | null;
  signatario?: SignatarioDoContrato;
}

/** O que falta para gerar: o código do campo do modelo e a frase fixa para a tela. */
export interface FaltaDoContrato {
  campo: string;
  mensagem: string;
}

export interface PreviaDoContrato {
  titulo: string;
  texto: string;
  formato: FormatoDoContrato;
  faltas: FaltaDoContrato[];
  podeGerar: boolean;
}

// ---- equipe ----

export interface ContratoResumo {
  id: string;
  alunoId: string;
  titulo: string;
  origem: OrigemDoContrato;
  signatario: SignatarioDoContrato;
  situacao: SituacaoDoContrato;
  /** Nulo = sem prazo (o prazo só existe a partir do passo 5). */
  prazoAte: string | null;
  vencido: boolean;
  contratacaoId: string | null;
  geradoEm: string;
  assinadoEm: string | null;
  canceladoEm: string | null;
  /** A guarda apagou texto e evidências do contrato assinado. */
  apagadoEm?: string | null;
  versao: number;
  /** O par de 16 a 17 anos (D28/S1): os dois contratos, ALUNO e RESPONSAVEL, têm o mesmo grupo; nulo = contrato sozinho. */
  grupoId: string | null;
  /** Validade do link do responsável (só no RESPONSAVEL); nulo nos outros. */
  linkExpiraEm: string | null;
}

/**
 * As evidências do aceite, para a equipe com `CONTRATO_LER`. `ip` e `agente` podem vir `""` (não registrado); `cpf` só existe
 * no responsável.
 */
export interface AssinaturaDoContrato {
  assinadoEm: string;
  nome: string;
  cpf: string | null;
  ip: string;
  agente: string;
  /** Quem assinou pelo link declarou ser o responsável legal do aluno (D28); nulo/falso no aluno. */
  declarouResponsavel?: boolean | null;
}

export interface ContratoDaConsultoriaResumo {
  id: string;
  alunoId: string;
  alunoNome: string;
  titulo: string;
  origem: OrigemDoContrato;
  signatario: SignatarioDoContrato;
  situacao: SituacaoDoContrato;
  geradoEm: string;
  prazoAte: string | null;
  vencido?: boolean;
  assinadoEm: string | null;
  canceladoEm?: string | null;
  apagadoEm?: string | null;
}

/** Uma página de "Contratos enviados": `total` no filtro pedido; `porSituacao` conta a mesma busca sem a situação. */
export interface PaginaDeContratos {
  itens: ContratoDaConsultoriaResumo[];
  total: number;
  porSituacao: Record<SituacaoDoContrato, number>;
}

export interface ContratoDetalhe {
  id: string;
  alunoId: string;
  titulo: string;
  origem: OrigemDoContrato;
  signatario: SignatarioDoContrato;
  situacao: SituacaoDoContrato;
  prazoAte: string | null;
  vencido: boolean;
  contratacaoId: string | null;
  geradoEm: string;
  canceladoEm: string | null;
  motivoCancelamento: string | null;
  /** Nulo na origem PDF (o documento é o arquivo). */
  texto: string | null;
  /** Nulo na origem PDF. */
  formato: FormatoDoContrato | null;
  /** Total de páginas do PDF próprio (nulo na origem MODELO). */
  paginasPdf?: number | null;
  sha256: string;
  geradoPorNome: string | null;
  assinatura: AssinaturaDoContrato | null;
  apagadoEm?: string | null;
  versao: number;
  grupoId: string | null;
  /**
   * O link do responsável. `codigo` só vem na resposta 201 do gerar e na de `POST /contratos/{id}/link` (nas leituras e no
   * reenvio do mesmo `pedidoId`, nulo). No par, o corpo é o contrato do ALUNO e `contratoId` é o do RESPONSAVEL.
   */
  link: LinkDoResponsavel | null;
}

/** O código (144 bits) vale como posse do link: aparece uma vez, nunca vai a log nem fica guardado no aparelho. */
export interface LinkDoResponsavel {
  contratoId: string;
  codigo: string | null;
  expiraEm: string;
}

export interface CancelarContratoRequest {
  motivo: string;
  versao: number;
}

export interface ProrrogarContratoRequest {
  /** 1 a 60 (a tela oferece 7, 15 e 30). */
  dias: number;
  versao: number;
}

// ---- aluno ----

/** Nome digitado e `sha256` do detalhe que o aluno leu (409 `CONTRATO_ALTERADO` se o texto mudou); `aceite` é sempre `true`. */
export interface AssinarContratoRequest {
  sha256: string;
  nome: string;
  aceite: boolean;
}

export interface ContratoDoAlunoResumo {
  id: string;
  titulo: string;
  origem: OrigemDoContrato;
  signatario: SignatarioDoContrato;
  situacao: SituacaoDoContrato;
  prazoAte: string | null;
  vencido: boolean;
  geradoEm: string;
  assinadoEm: string | null;
}

/** O que o aluno vê da própria assinatura: quando e o nome que digitou. Nunca IP nem aparelho. */
export interface AssinaturaDoAluno {
  assinadoEm: string;
  nome: string;
}

export interface ContratoDoAlunoDetalhe {
  id: string;
  titulo: string;
  origem: OrigemDoContrato;
  signatario: SignatarioDoContrato;
  situacao: SituacaoDoContrato;
  prazoAte: string | null;
  vencido: boolean;
  geradoEm: string;
  /** Nulo na origem PDF (o documento é o arquivo). */
  texto: string | null;
  /** Nulo na origem PDF. */
  formato: FormatoDoContrato | null;
  /** Total de páginas do PDF próprio (nulo na origem MODELO). */
  paginasPdf?: number | null;
  sha256: string;
  assinatura: AssinaturaDoAluno | null;
}

const seg = (valor: string) => encodeURIComponent(valor);

// ---- rotas: modelos (ler `CONTRATO_LER`; o resto `CONTRATO_ALTERAR`) ----

export const listarModelosDeContrato = () => requisicao<ModeloDeContrato[]>('/contratos/modelos');
export const criarModeloDeContrato = (corpo: ModeloDeContratoRequest) =>
  requisicao<ModeloDeContrato>('/contratos/modelos', { metodo: 'POST', corpo });
export const alterarModeloDeContrato = (id: string, corpo: ModeloDeContratoRequest) =>
  requisicao<ModeloDeContrato>(`/contratos/modelos/${seg(id)}`, { metodo: 'PUT', corpo });
export const arquivarModeloDeContrato = (id: string, versao: number) =>
  requisicao<ModeloDeContrato>(`/contratos/modelos/${seg(id)}/arquivar`, { metodo: 'POST', corpo: { versao } });
export const previaDoModeloDeContrato = (id: string) =>
  requisicao<PreviaDoModelo>(`/contratos/modelos/${seg(id)}/previa`, { metodo: 'POST' });

type ArquivoDoModelo = { uri: string; nome: string; mimeType?: string; file?: File };
type TextoImportado = { nomeSugerido: string; html: string };

/** Word e PDF do modelo: mesmo corpo (multipart `arquivo`) e mesma resposta; a API não guarda o arquivo. */
async function importarArquivoDoModelo(caminho: string, arquivo: ArquivoDoModelo, nomePadrao: string, tipoPadrao: string): Promise<TextoImportado> {
  const corpo = new FormData();
  const nome = arquivo.nome || nomePadrao;
  const tipo = arquivo.mimeType || tipoPadrao;
  if (Platform.OS === 'web') {
    if (arquivo.file) {
      corpo.append('arquivo', arquivo.file, nome);
    } else {
      const resp = await fetch(arquivo.uri);
      const blob = await resp.blob();
      corpo.append('arquivo', blob, nome);
    }
  } else {
    await anexarArquivoDoAparelho(corpo, 'arquivo', { nome, tipo, uri: arquivo.uri });
  }
  return requisicao<TextoImportado>(caminho, { metodo: 'POST', corpoBruto: corpo, limiteMs: 60000 });
}

export const importarDocxDeModelo = (arquivo: ArquivoDoModelo) => importarArquivoDoModelo(
  '/contratos/modelos/importar-docx', arquivo, 'modelo.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

/** 422 `PDF_SEM_TEXTO` (escaneado), `PDF_PROTEGIDO`, `PDF_PAGINAS_DEMAIS` (mais de 30) ou `PDF_INVALIDO`, com a mensagem pronta. */
export const importarPdfDeModelo = (arquivo: ArquivoDoModelo) => importarArquivoDoModelo(
  '/contratos/modelos/importar-pdf', arquivo, 'modelo.pdf', 'application/pdf');

// ---- rotas: contratos da consultoria e do aluno, lado da equipe ----

export function listarContratosDaConsultoria(filtros?: { situacao?: SituacaoDoContrato | null; busca?: string; pagina?: number; tamanho?: number }): Promise<PaginaDeContratos> {
  const params = new URLSearchParams();
  if (filtros?.situacao) params.set('situacao', filtros.situacao);
  if (filtros?.busca?.trim()) params.set('busca', filtros.busca.trim());
  if (filtros?.pagina) params.set('pagina', String(filtros.pagina));
  if (filtros?.tamanho) params.set('tamanho', String(filtros.tamanho));
  const qs = params.toString();
  return requisicao<PaginaDeContratos>(qs ? `/contratos?${qs}` : '/contratos');
}

export const listarContratosDoAluno = (alunoId: string) => requisicao<ContratoResumo[]>(`/alunos/${seg(alunoId)}/contratos`);
export const obterContrato = (id: string) => requisicao<ContratoDetalhe>(`/contratos/${seg(id)}`);
export const previaDoContratoDoAluno = (alunoId: string, corpo: GerarContratoRequest) =>
  requisicao<PreviaDoContrato>(`/alunos/${seg(alunoId)}/contratos/previa`, { metodo: 'POST', corpo });
/** 201 na primeira vez; o mesmo `pedidoId` de novo devolve o contrato já gerado, em 200. */
export const gerarContrato = (alunoId: string, corpo: GerarContratoRequest) =>
  requisicao<ContratoDetalhe>(`/alunos/${seg(alunoId)}/contratos`, { metodo: 'POST', corpo });
/** O PDF escolhido na tela: na web o próprio `File`; no celular a `uri` do seletor. O nome real nunca vai à API. */
export interface PdfEscolhido {
  nome: string;
  tamanho?: number | null;
  parte: Blob | { uri: string };
}

export interface GerarContratoPdfDados {
  pedidoId: string;
  contratacaoId?: string | null;
  titulo: string;
  signatario?: SignatarioDoContrato;
}

/**
 * PDF próprio em multipart: `arquivo` (sempre com o nome fixo `contrato.pdf`, o nome do arquivo pode levar o do aluno) e
 * `dados` em JSON (a API lê a parte como texto). 201/200 como o modelo; 422 `CONTRATO_INVALIDO` em `arquivo` ou `titulo`.
 */
export async function gerarContratoPdf(alunoId: string, arquivo: PdfEscolhido, dados: GerarContratoPdfDados): Promise<ContratoDetalhe> {
  const corpo = new FormData();
  const json = JSON.stringify(dados);
  if (Platform.OS === 'web') {
    corpo.append('arquivo', arquivo.parte as Blob, 'contrato.pdf');
    corpo.append('dados', new Blob([json], { type: 'application/json' }));
  } else {
    await anexarArquivoDoAparelho(corpo, 'arquivo', { nome: 'contrato.pdf', tipo: 'application/pdf', uri: (arquivo.parte as { uri: string }).uri });
    corpo.append('dados', json);
  }
  return requisicao<ContratoDetalhe>(`/alunos/${seg(alunoId)}/contratos`, { metodo: 'POST', corpoBruto: corpo, limiteMs: 60000 });
}

/** Os bytes do PDF próprio (404 no MODELO, cancelado ou alheio). */
export const baixarArquivoDoContrato = (id: string) =>
  requisicao<Blob>(`/contratos/${seg(id)}/arquivo`, { binario: true, aceita: 'application/pdf', limiteMs: 60000 });

/** Imagem PNG de uma página do PDF próprio (1..paginasPdf). */
export const baixarPaginaDoContrato = (contratoId: string, pagina: number) =>
  requisicao<Blob>(`/contratos/${seg(contratoId)}/paginas/${pagina}`, { binario: true, aceita: 'image/png', limiteMs: 60000 });

export const cancelarContrato = (id: string, corpo: CancelarContratoRequest) =>
  requisicao<ContratoDetalhe>(`/contratos/${seg(id)}/cancelar`, { metodo: 'POST', corpo });
export const prorrogarContrato = (id: string, corpo: ProrrogarContratoRequest) =>
  requisicao<ContratoDetalhe>(`/contratos/${seg(id)}/prorrogar`, { metodo: 'POST', corpo });
/** Troca o código do link do responsável (o anterior deixa de valer). Só RESPONSAVEL PENDENTE; 409 `CONTRATO_SEM_LINK`/`CONTRATO_NAO_PENDENTE`. */
export const renovarLinkDoContrato = (id: string) =>
  requisicao<LinkDoResponsavel & { codigo: string }>(`/contratos/${seg(id)}/link`, { metodo: 'POST' });

// ---- rotas: o próprio aluno (sempre o da sessão) ----

export const listarMeusContratos = () => requisicao<ContratoDoAlunoResumo[]>('/aluno/contratos');
export const obterMeuContrato = (id: string) => requisicao<ContratoDoAlunoDetalhe>(`/aluno/contratos/${seg(id)}`);
export const baixarMeuArquivoDeContrato = (id: string) =>
  requisicao<Blob>(`/aluno/contratos/${seg(id)}/arquivo`, { binario: true, aceita: 'application/pdf', limiteMs: 60000 });
export const baixarMinhaPaginaDeContrato = (contratoId: string, pagina: number) =>
  requisicao<Blob>(`/aluno/contratos/${seg(contratoId)}/paginas/${pagina}`, { binario: true, aceita: 'image/png', limiteMs: 60000 });
export const assinarContrato = (id: string, corpo: AssinarContratoRequest) =>
  requisicao<ContratoDoAlunoDetalhe>(`/aluno/contratos/${seg(id)}/assinar`, { metodo: 'POST', corpo });
