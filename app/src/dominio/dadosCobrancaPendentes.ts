import { formatarCep, somenteDigitos } from '@plataforma/web';

import { documentoParaEnviar } from './assinatura';
import {
  CADASTRO_VAZIO, errosDoPasso, type PedidoDeCadastro, type TipoPessoa,
} from './cadastroDeTreinador';
import { enderecoComCep } from './cadastroDoAluno';

/**
 * Regras puras do modal bloqueante de dados faltantes (`PUT /minha-conta/dados-cobranca`, V159).
 * Reutiliza integralmente as validações, máscaras e limites dos passos 2 e 3 do cadastro de treinador
 * (`dominio/cadastroDeTreinador.ts`).
 */
export type CampoDadosCobranca =
  | 'tipoPessoa' | 'documento' | 'nomeCobranca' | 'whatsapp'
  | 'cep' | 'logradouro' | 'numero' | 'complemento' | 'bairro' | 'cidade' | 'uf';

export type FormularioDadosCobranca = Pick<PedidoDeCadastro, CampoDadosCobranca>;

export const CAMPOS_DADOS_COBRANCA: readonly CampoDadosCobranca[] = [
  'tipoPessoa', 'documento', 'nomeCobranca', 'whatsapp',
  'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf',
];

export interface CorpoDadosCobranca {
  tipoPessoa: TipoPessoa;
  documento: string;
  nomeCobranca: string;
  whatsapp: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
}

/** Estado inicial do modal: inicia em PF com o nome do usuário (editável) quando informado. */
export function dadosCobrancaIniciais(nomeUsuario?: string | null): FormularioDadosCobranca {
  return {
    tipoPessoa: 'PF',
    documento: '',
    nomeCobranca: nomeUsuario?.trim() ?? '',
    whatsapp: '',
    cep: '',
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    uf: '',
  };
}

/** Valida todos os campos do modal (os mesmos dos passos 2 e 3 do cadastro); só complemento é opcional. */
export function errosDosDadosCobranca(d: FormularioDadosCobranca): Partial<Record<CampoDadosCobranca, string>> {
  const pedido: PedidoDeCadastro = { ...CADASTRO_VAZIO, ...d };
  const brutos = { ...errosDoPasso(2, pedido), ...errosDoPasso(3, pedido) };
  const erros: Partial<Record<CampoDadosCobranca, string>> = {};
  for (const campo of CAMPOS_DADOS_COBRANCA) {
    if (brutos[campo]) erros[campo] = brutos[campo];
  }
  return erros;
}

/** Corpo normalizado do `PUT /minha-conta/dados-cobranca`: complemento vazio é omitido. */
export function corpoDosDadosCobranca(d: FormularioDadosCobranca): CorpoDadosCobranca {
  const t = (c: CampoDadosCobranca) => d[c].trim();
  return {
    tipoPessoa: d.tipoPessoa as TipoPessoa,
    documento: documentoParaEnviar(d.documento),
    nomeCobranca: t('nomeCobranca'),
    whatsapp: t('whatsapp'),
    cep: formatarCep(somenteDigitos(d.cep)),
    logradouro: t('logradouro'),
    numero: t('numero'),
    ...(t('complemento') ? { complemento: t('complemento') } : {}),
    bairro: t('bairro'),
    cidade: t('cidade'),
    uf: t('uf').toUpperCase(),
  };
}

/** Aplica o resultado da busca de CEP ao endereço do modal sem apagar número/complemento. */
export function dadosCobrancaComCep(
  d: FormularioDadosCobranca,
  achado: { logradouro: string; bairro: string; cidade: string; uf: string },
): FormularioDadosCobranca {
  const e = enderecoComCep(
    { cep: d.cep, logradouro: d.logradouro, numero: d.numero, complemento: d.complemento, bairro: d.bairro, cidade: d.cidade, uf: d.uf },
    achado,
  );
  return { ...d, logradouro: e.logradouro, bairro: e.bairro, cidade: e.cidade, uf: e.uf };
}
