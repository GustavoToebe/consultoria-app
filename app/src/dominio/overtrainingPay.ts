import { cnpjValido, cpfValido, emailValido, formatarCnpj, formatarCpf, formatarTelefone, telefoneValido } from '@plataforma/web';

import type {
  OvertrainingPayConfigRequest,
  OvertrainingPayConfigResponse,
  SituacaoCobrancaTeste,
  SituacaoHomologacao,
  TipoDeEmpresa,
  TipoPessoaTitular,
} from '../api/financeiroOvertrainingPay';
import { dataDaTelaNaFaixa } from './datasValidas';
import type { TomDoSelo } from './financeiro';

/**
 * Regras puras do Overtraining Pay (homologação, cobrança teste e prévia do aluno).
 * Sem React nem storage local: o documento completo vive apenas enquanto o usuário digita.
 */

export const OPCOES_TIPO_PESSOA: readonly { valor: TipoPessoaTitular; rotulo: string }[] = [
  { valor: 'PF', rotulo: 'Pessoa física (CPF)' },
  { valor: 'PJ', rotulo: 'Pessoa jurídica (CNPJ)' },
];

export const OPCOES_TIPO_EMPRESA: readonly { valor: TipoDeEmpresa; rotulo: string }[] = [
  { valor: 'MEI', rotulo: 'MEI' },
  { valor: 'LIMITED', rotulo: 'Limitada' },
  { valor: 'INDIVIDUAL', rotulo: 'Individual' },
  { valor: 'ASSOCIATION', rotulo: 'Associação' },
];

export interface SeloHomologacao {
  texto: string;
  tipo: TomDoSelo;
}

const SELOS_DA_SITUACAO: Readonly<Record<SituacaoHomologacao, SeloHomologacao>> = {
  NAO_CONFIGURADA: { texto: 'Não configurado', tipo: 'neutro' },
  DOCUMENTOS_PENDENTES: { texto: 'Documentos pendentes', tipo: 'atencao' },
  PRONTA_PARA_TESTE: { texto: 'Pronto para teste', tipo: 'atencao' },
  ATIVA: { texto: 'Ativo e homologado', tipo: 'sucesso' },
  REJEITADA: { texto: 'Rejeitada', tipo: 'perigo' },
};

export function seloDaHomologacao(situacao: SituacaoHomologacao | null | undefined): SeloHomologacao {
  return situacao && SELOS_DA_SITUACAO[situacao] ? SELOS_DA_SITUACAO[situacao] : SELOS_DA_SITUACAO.NAO_CONFIGURADA;
}

export type EstadoDaEtapa = 'concluida' | 'atual' | 'pendente' | 'erro';

export interface EtapaDaHomologacao {
  id: 'titular' | 'documentos' | 'cobrancaTeste';
  numero: 1 | 2 | 3;
  titulo: string;
  estado: EstadoDaEtapa;
}

/** Trilha de 3 passos da homologação: 1. Titular -> 2. Documentos -> 3. Cobrança teste. */
export function etapasDaHomologacao(
  situacao: SituacaoHomologacao | null | undefined,
  etapasApi?: OvertrainingPayConfigResponse['etapas'],
): EtapaDaHomologacao[] {
  const s = situacao ?? 'NAO_CONFIGURADA';
  const titularOk = (etapasApi?.titular ?? etapasApi?.dadosCadastrados) === true;
  const docsOk = (etapasApi?.documentos ?? etapasApi?.documentosAprovados) === true;
  const testeOk = (etapasApi?.cobrancaTeste ?? etapasApi?.testeHomologado ?? etapasApi?.ativa) === true;
  const trilha = (titular: EstadoDaEtapa, documentos: EstadoDaEtapa, teste: EstadoDaEtapa): EtapaDaHomologacao[] => [
    { id: 'titular', numero: 1, titulo: 'Titular', estado: titular },
    { id: 'documentos', numero: 2, titulo: 'Documentos', estado: documentos },
    { id: 'cobrancaTeste', numero: 3, titulo: 'Cobrança teste', estado: teste },
  ];

  if (s === 'ATIVA' || etapasApi?.ativa === true) return trilha('concluida', 'concluida', 'concluida');
  if (s === 'PRONTA_PARA_TESTE') return trilha('concluida', 'concluida', 'atual');
  if (s === 'DOCUMENTOS_PENDENTES') return trilha('concluida', 'atual', 'pendente');
  if (s === 'REJEITADA') {
    return trilha(titularOk ? 'concluida' : 'erro', docsOk ? 'concluida' : 'erro', testeOk ? 'concluida' : 'pendente');
  }
  // NAO_CONFIGURADA
  return trilha(
    titularOk ? 'concluida' : 'atual',
    docsOk ? 'concluida' : titularOk ? 'atual' : 'pendente',
    testeOk ? 'concluida' : docsOk ? 'atual' : 'pendente',
  );
}

/** Pode gerar cobrança teste? Somente quando documentos foram aprovados (`PRONTA_PARA_TESTE`) ou já `ATIVA`. */
export function podeGerarCobrancaTeste(situacao: SituacaoHomologacao | null | undefined): boolean {
  return situacao === 'PRONTA_PARA_TESTE' || situacao === 'ATIVA';
}

export function motivoBloqueioCobrancaTeste(situacao: SituacaoHomologacao | null | undefined): string | undefined {
  switch (situacao) {
    case 'PRONTA_PARA_TESTE':
    case 'ATIVA':
      return undefined;
    case 'DOCUMENTOS_PENDENTES':
      return 'Conclua o envio e a aprovação dos documentos do titular primeiro.';
    case 'REJEITADA':
      return 'Corrija os dados do titular e salve a homologação novamente.';
    default:
      return 'Salve os dados do titular primeiro.';
  }
}

export interface ItemChecklistTeste {
  id: 'criada' | 'identificado' | 'webhook' | 'ativa';
  rotulo: string;
  concluido: boolean;
}

/** Checklist de 4 itens da Folha de Cobrança Teste (Prancha 3). */
export function checklistCobrancaTeste(situacao: SituacaoCobrancaTeste | null | undefined): ItemChecklistTeste[] {
  const paga = situacao === 'PAGA' || situacao === 'HOMOLOGADA';
  const homologada = situacao === 'HOMOLOGADA';
  return [
    { id: 'criada', rotulo: 'Cobrança Pix criada', concluido: situacao === 'CRIADA' || paga },
    { id: 'identificado', rotulo: 'Pagamento identificado', concluido: paga },
    { id: 'webhook', rotulo: 'Webhook validado', concluido: paga },
    { id: 'ativa', rotulo: 'Conta homologada e ativa', concluido: homologada },
  ];
}

export function formatarCep(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function formatarDocumentoTitular(tipo: TipoPessoaTitular, texto: string): string {
  return tipo === 'PJ' ? formatarCnpj(texto).toUpperCase() : formatarCpf(texto);
}

export function formatarTelefoneTitular(texto: string): string {
  return formatarTelefone(texto);
}

/** URL de onboarding segura: apenas `https://`. */
export function urlOnboardingSegura(url: string | null | undefined): string | null {
  if (!url) return null;
  const t = url.trim();
  return /^https:\/\/[^\s]+$/i.test(t) ? t : null;
}

// ---- Estado e validação do formulário ----

export interface EstadoFormularioOvertrainingPay {
  tipoPessoa: TipoPessoaTitular;
  documento: string;
  documentoJaSalvo: boolean;
  nomeTitular: string;
  emailFinanceiro: string;
  telefone: string;
  cep: string;
  enderecoResumo: string;
  /** Os cinco a seguir só existem na criação (`versao` nula); a API não os devolve. */
  endereco: string;
  numeroEndereco: string;
  bairro: string;
  dataNascimento: string;
  tipoEmpresa: TipoDeEmpresa | '';
  /** Site próprio do titular, opcional e só na criação; em branco a API manda o endereço do app. */
  site: string;
  rendaMensalCentavos: number | null;
  repasseAutomatico: boolean;
  versao: number | null;
}

export type CampoOvertrainingPay =
  | 'documento'
  | 'nomeTitular'
  | 'emailFinanceiro'
  | 'telefone'
  | 'cep'
  | 'enderecoResumo'
  | 'endereco'
  | 'numeroEndereco'
  | 'bairro'
  | 'dataNascimento'
  | 'tipoEmpresa'
  | 'site'
  | 'rendaMensalCentavos';

export type ErrosOvertrainingPay = Partial<Record<CampoOvertrainingPay, string>>;

export function estadoInicialOvertrainingPay(dados: OvertrainingPayConfigResponse | null | undefined): EstadoFormularioOvertrainingPay {
  return {
    tipoPessoa: dados?.tipoPessoa ?? 'PF',
    documento: '',
    documentoJaSalvo: !!dados?.documentoMascarado,
    nomeTitular: dados?.nomeTitular ?? '',
    emailFinanceiro: dados?.emailFinanceiro ?? '',
    telefone: '',
    cep: dados?.cep ? formatarCep(dados.cep) : '',
    enderecoResumo: dados?.enderecoResumo ?? '',
    endereco: '',
    numeroEndereco: '',
    bairro: '',
    dataNascimento: '',
    tipoEmpresa: '',
    site: '',
    rendaMensalCentavos: dados?.rendaMensalCentavos ?? null,
    repasseAutomatico: dados?.repasseAutomatico ?? true,
    versao: dados?.versao ?? null,
  };
}

export type ResultadoValidacaoOvertrainingPay =
  | { ok: true; corpo: OvertrainingPayConfigRequest }
  | { ok: false; erros: ErrosOvertrainingPay };

export function validarFormularioOvertrainingPay(e: EstadoFormularioOvertrainingPay): ResultadoValidacaoOvertrainingPay {
  const erros: ErrosOvertrainingPay = {};
  const criando = e.versao === null;

  // 1. Documento (CPF ou CNPJ) — write-only quando já salvo e campo em branco
  const docLimpo = e.documento.trim();
  let documentoNormalizado: string | undefined;
  if (docLimpo) {
    if (e.tipoPessoa === 'PF') {
      if (!cpfValido(docLimpo)) erros.documento = 'Informe um CPF válido.';
      else documentoNormalizado = docLimpo.replace(/\D/g, '');
    } else {
      if (!cnpjValido(docLimpo)) erros.documento = 'Informe um CNPJ válido.';
      else documentoNormalizado = docLimpo.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
    }
  } else if (!e.documentoJaSalvo) {
    erros.documento = e.tipoPessoa === 'PF' ? 'Informe o CPF do titular.' : 'Informe o CNPJ da consultoria.';
  }

  // 2. Nome do titular
  const nomeTitular = e.nomeTitular.trim();
  if (nomeTitular.length < 3) erros.nomeTitular = 'Informe o nome completo ou razão social do titular.';
  else if (nomeTitular.length > 120) erros.nomeTitular = 'O nome pode ter até 120 caracteres.';

  // 3. E-mail financeiro
  const emailFinanceiro = e.emailFinanceiro.trim().toLowerCase();
  if (!emailFinanceiro) erros.emailFinanceiro = 'Informe o e-mail financeiro.';
  else if (!emailValido(emailFinanceiro)) erros.emailFinanceiro = 'Informe um e-mail válido.';

  // 4. Telefone (obrigatório na criação; depois, em branco mantém o salvo)
  const telLimpo = e.telefone.trim();
  let telefoneNormalizado: string | null | undefined;
  if (telLimpo) {
    if (!telefoneValido(telLimpo)) erros.telefone = 'Informe um telefone com DDD, como (45) 99999-8888.';
    else telefoneNormalizado = telLimpo.replace(/\D/g, '');
  } else if (criando) {
    erros.telefone = 'Informe o celular com DDD.';
  }

  // 5. CEP
  const cepDigitos = e.cep.replace(/\D/g, '');
  if (cepDigitos.length !== 8) erros.cep = 'Informe um CEP válido com 8 dígitos.';

  // 6. Endereço (e, na criação, a data de nascimento ou o tipo da empresa): o provedor exige, nada é preenchido por padrão
  const enderecoResumo = e.enderecoResumo.trim();
  const endereco = e.endereco.trim();
  const numeroEndereco = e.numeroEndereco.trim();
  const bairro = e.bairro.trim();
  let dataNascimento: string | undefined;
  if (criando) {
    if (endereco.length < 3) erros.endereco = 'Informe a rua ou avenida.';
    if (!numeroEndereco) erros.numeroEndereco = 'Informe o número ou "s/n".';
    if (!bairro) erros.bairro = 'Informe o bairro.';
    if (e.tipoPessoa === 'PF') {
      const iso = dataDaTelaNaFaixa(e.dataNascimento, 'REGISTRO');
      if (iso) dataNascimento = iso;
      else erros.dataNascimento = iso === null ? 'Informe a data de nascimento do titular.' : 'Data inválida.';
    } else if (!e.tipoEmpresa) {
      erros.tipoEmpresa = 'Escolha o tipo da empresa.';
    }
  } else if (enderecoResumo.length < 3) erros.enderecoResumo = 'Informe o endereço do titular.';
  else if (enderecoResumo.length > 200) erros.enderecoResumo = 'O endereço pode ter até 200 caracteres.';

  // 7. Renda ou faturamento mensal
  if (e.rendaMensalCentavos === null || !Number.isFinite(e.rendaMensalCentavos) || e.rendaMensalCentavos <= 0) {
    erros.rendaMensalCentavos = e.tipoPessoa === 'PF'
      ? 'Informe a renda mensal aproximada.'
      : 'Informe o faturamento mensal aproximado.';
  }

  if (Object.keys(erros).length > 0) return { ok: false, erros };

  // O servidor confere o endereço; só vai na criação (conta que já existe não muda).
  const site = criando ? e.site.trim() : '';

  const corpo: OvertrainingPayConfigRequest = {
    tipoPessoa: e.tipoPessoa,
    ...(documentoNormalizado ? { documento: documentoNormalizado } : {}),
    nomeTitular,
    emailFinanceiro,
    ...(telefoneNormalizado ? { telefone: telefoneNormalizado } : {}),
    cep: formatarCep(cepDigitos),
    ...(criando
      ? {
        endereco,
        numeroEndereco,
        bairro,
        ...(site ? { site } : {}),
        ...(dataNascimento ? { dataNascimento } : {}),
        ...(e.tipoPessoa === 'PJ' && e.tipoEmpresa ? { tipoEmpresa: e.tipoEmpresa } : {}),
      }
      : { enderecoResumo }),
    rendaMensalCentavos: e.rendaMensalCentavos!,
    repasseAutomatico: e.repasseAutomatico,
    versao: e.versao,
  };
  return { ok: true, corpo };
}
