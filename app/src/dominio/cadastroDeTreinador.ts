import {
  cepValido, cnpjValido, codigoApi, cpfValido, emailValido, erroDeConexao, formatarCep, formatarCnpj, formatarCpf, somenteDigitos, ufValida,
} from '@plataforma/web';

import { documentoParaEnviar, mascaraDoDocumento } from './assinatura';
import { enderecoComCep } from './cadastroDoAluno';
import { primeiroNome } from './inscricoes';
import { erroDoTelefonePais } from './telefone';
import { DICA_DE_SPAM } from './dicaDeSpam';

/**
 * Regras puras do cadastro de treinador com confirmação de e-mail (`docs/planos/confirmacao-de-email-no-cadastro.md`):
 * o pedido em 3 passos com os dados de cobrança (`docs/planos/cadastro-em-teste.md`; `POST /auth/cadastro-treinador`, sem senha, sempre 202 igual exista o e-mail ou não) e a confirmação pelo link
 * do e-mail (`/cadastro-confirmar#codigo=...`, `POST /auth/cadastro-treinador/confirmar` com o código no corpo). O código
 * do fragmento é lido por `linkDeConvite.codigoDoFragmento` e a senha conferida por `redefinirSenha.problemaDaNovaSenha`.
 */

/** Pessoa física (CPF) ou jurídica (CNPJ); vazio = ainda não escolheu. */
export type TipoPessoa = 'PF' | 'PJ';

/**
 * O que a pessoa digita nos 3 passos (só na memória da tela, nunca no aparelho). Todos os campos são obrigatórios menos o
 * complemento (decisão do Gustavo, 15/12); "Seu nome" é o contato principal e `nomeCobranca` é o nome completo (PF) ou a razão
 * social (PJ) da cobrança.
 */
export interface PedidoDeCadastro {
  nomeConsultoria: string; nome: string; email: string;
  tipoPessoa: TipoPessoa | ''; documento: string; nomeCobranca: string; whatsapp: string;
  cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string;
}
export type CampoDoCadastro = keyof PedidoDeCadastro;

export const CADASTRO_VAZIO: PedidoDeCadastro = {
  nomeConsultoria: '', nome: '', email: '', tipoPessoa: '', documento: '', nomeCobranca: '', whatsapp: '',
  cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '',
};

export type PassoDoCadastro = 1 | 2 | 3;
export const PASSOS_DO_CADASTRO = ['Conta', 'Dados', 'Endereço'] as const;
/** Os campos de cada passo, na ordem da tela (a do cadastro de Cliente da Central, 15/12). */
export const CAMPOS_DO_PASSO: Record<PassoDoCadastro, readonly CampoDoCadastro[]> = {
  1: ['nomeConsultoria', 'nome', 'email'],
  2: ['tipoPessoa', 'documento', 'nomeCobranca', 'whatsapp'],
  3: ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'],
};
export const CAMPOS_DO_CADASTRO: readonly CampoDoCadastro[] = [...CAMPOS_DO_PASSO[1], ...CAMPOS_DO_PASSO[2], ...CAMPOS_DO_PASSO[3]];

/** Tamanhos da API (os da Central). */
export const LIMITES_DO_CADASTRO = {
  nomeConsultoria: 120, nome: 120, email: 200, tipoPessoa: 2, whatsapp: 30, documento: 20, nomeCobranca: 200,
  cep: 9, logradouro: 200, numero: 20, complemento: 100, bairro: 100, cidade: 100, uf: 2,
} as const;

/** Máscara do documento enquanto digita, pelo tipo: CPF com 11 dígitos; CNPJ com 14 letras e dígitos (o alfanumérico também). */
export function mascaraDoDocumentoDoTipo(tipo: TipoPessoa | '', texto: string): string {
  if (tipo === 'PJ') return formatarCnpj(documentoParaEnviar(texto).slice(0, 14));
  if (tipo === 'PF') return formatarCpf(somenteDigitos(texto).slice(0, 11));
  return mascaraDoDocumento(texto.slice(0, LIMITES_DO_CADASTRO.documento));
}

/** Rótulo do documento pelo tipo. */
export const rotuloDoDocumento = (tipo: TipoPessoa | '') => (tipo === 'PJ' ? 'CNPJ' : tipo === 'PF' ? 'CPF' : 'CPF ou CNPJ');

/** Rótulo do nome da cobrança pelo tipo. */
export const rotuloDoNomeCobranca = (tipo: TipoPessoa | '') => (tipo === 'PJ' ? 'Razão social' : tipo === 'PF' ? 'Nome completo' : 'Nome completo ou razão social');

const FALTA: Partial<Record<CampoDoCadastro, string>> = {
  nomeConsultoria: 'Informe o nome da consultoria.', nome: 'Informe seu nome.', email: 'Informe o e-mail.',
  tipoPessoa: 'Escolha pessoa física ou jurídica.', whatsapp: 'Informe o WhatsApp.',
  cep: 'Informe o CEP.', logradouro: 'Informe a rua ou avenida.', numero: 'Informe o número (ou s/n).', bairro: 'Informe o bairro.',
  cidade: 'Informe a cidade.', uf: 'Escolha a UF.',
};

function erroDoDocumentoDoTipo(tipo: TipoPessoa | '', texto: string): string | undefined {
  const limpo = documentoParaEnviar(texto);
  if (tipo === 'PJ') {
    if (!limpo) return 'Informe o CNPJ.';
    return limpo.length === 14 && cnpjValido(limpo) ? undefined : 'CNPJ inválido. Confira os 14 caracteres.';
  }
  if (!limpo) return 'Informe o CPF.';
  return /^\d{11}$/.test(limpo) && cpfValido(limpo) ? undefined : 'CPF inválido. Confira os 11 números.';
}

/**
 * Erros dos campos de um passo, pelos nomes da API (a API confere de novo e é quem manda). O Continuar só olha o passo atual;
 * as mensagens nunca repetem o valor digitado.
 */
export function errosDoPasso(passo: PassoDoCadastro, d: PedidoDeCadastro): Partial<Record<CampoDoCadastro, string>> {
  const erros: Partial<Record<CampoDoCadastro, string>> = {};
  for (const campo of CAMPOS_DO_PASSO[passo]) {
    const valor = d[campo].trim();
    if (!valor && campo !== 'complemento' && campo !== 'documento' && campo !== 'nomeCobranca') erros[campo] = FALTA[campo];
    else if (valor.length > LIMITES_DO_CADASTRO[campo]) erros[campo] = `Use no máximo ${LIMITES_DO_CADASTRO[campo]} caracteres.`;
  }
  if (passo === 1 && !erros.email && !emailValido(d.email.trim())) erros.email = 'Informe um e-mail válido, como nome@exemplo.com.';
  if (passo === 2) {
    // Sem o tipo, só a falta do documento: conferir o dígito depende de saber se é CPF ou CNPJ.
    const doc = d.tipoPessoa ? erroDoDocumentoDoTipo(d.tipoPessoa, d.documento) : documentoParaEnviar(d.documento) ? undefined : 'Informe o CPF ou o CNPJ.';
    if (doc) erros.documento = doc;
    if (!d.nomeCobranca.trim()) erros.nomeCobranca = { PF: 'Informe o nome completo.', PJ: 'Informe a razão social.', '': 'Informe o nome completo ou a razão social.' }[d.tipoPessoa];
    if (!erros.whatsapp) {
      const tel = erroDoTelefonePais(d.whatsapp);
      if (tel) erros.whatsapp = tel;
    }
  }
  if (passo === 3) {
    if (!erros.cep && !cepValido(d.cep.trim())) erros.cep = 'CEP inválido. Use 8 dígitos.';
    if (!erros.uf && !ufValida(d.uf.trim().toUpperCase())) erros.uf = 'Escolha a UF.';
  }
  return erros;
}

/** Os erros dos três passos juntos (o envio confere tudo de novo, para nada passar por um passo pulado). */
export function errosDoPedido(d: PedidoDeCadastro): Partial<Record<CampoDoCadastro, string>> {
  return { ...errosDoPasso(1, d), ...errosDoPasso(2, d), ...errosDoPasso(3, d) };
}

/** O primeiro passo com algum dos campos marcados (erro local ou `fieldErrors` da API); `null` se nenhum é de passo. */
export function passoComErro(campos: Record<string, string | undefined>): PassoDoCadastro | null {
  for (const passo of [1, 2, 3] as const) if (CAMPOS_DO_PASSO[passo].some((c) => campos[c])) return passo;
  return null;
}

/** Corpo do `POST /auth/cadastro-treinador`: aparado, documento só com letras e dígitos, CEP com máscara, UF maiúscula; complemento vazio não vai. */
export function corpoDoPedido(d: PedidoDeCadastro, turnstileToken?: string | null): CorpoDoCadastro {
  const t = (c: CampoDoCadastro) => d[c].trim();
  return {
    nomeConsultoria: t('nomeConsultoria'), nome: t('nome'), email: t('email'),
    ...(turnstileToken ? { turnstileToken } : {}),
    whatsapp: t('whatsapp'), tipoPessoa: d.tipoPessoa as TipoPessoa, documento: documentoParaEnviar(d.documento), nomeCobranca: t('nomeCobranca'),
    cep: formatarCep(somenteDigitos(d.cep)), logradouro: t('logradouro'), numero: t('numero'),
    ...(t('complemento') ? { complemento: t('complemento') } : {}),
    bairro: t('bairro'), cidade: t('cidade'), uf: t('uf').toUpperCase(),
  };
}

export interface CorpoDoCadastro {
  nomeConsultoria: string; nome: string; email: string; turnstileToken?: string;
  whatsapp: string; tipoPessoa: TipoPessoa; documento: string; nomeCobranca: string;
  cep: string; logradouro: string; numero: string; complemento?: string; bairro: string; cidade: string; uf: string;
}

/** Preenche rua, bairro, cidade e UF com o que a busca de CEP achou (a regra da ficha do aluno); o resto não muda. */
export function cadastroComCep(d: PedidoDeCadastro, achado: { logradouro: string; bairro: string; cidade: string; uf: string }): PedidoDeCadastro {
  const e = enderecoComCep({ cep: d.cep, logradouro: d.logradouro, numero: d.numero, complemento: d.complemento, bairro: d.bairro, cidade: d.cidade, uf: d.uf }, achado);
  return { ...d, logradouro: e.logradouro, bairro: e.bairro, cidade: e.cidade, uf: e.uf };
}

/** Aviso do CEP que não preencheu: a pessoa segue digitando o endereço à mão. */
export function avisoDoCep(status: number): string {
  if (status === 404) return 'CEP não encontrado. Confira o número ou preencha o endereço.';
  if (status === 400) return 'CEP inválido. Use 8 dígitos.';
  return 'Não deu para buscar o endereço agora. Preencha os campos abaixo.';
}

/** "Quem recebe e por onde" (uma frase por item, com ícone na tela): só o que o produto faz hoje. */
export const QUEM_RECEBE_NO_CADASTRO = [
  'O e-mail recebe o link para criar a senha e os avisos da sua conta.',
  'O WhatsApp é só para a equipe do Overtraining falar com você.',
  'Documento e endereço servem para a cobrança, quando você assinar um plano.',
] as const;

/** WhatsApp da equipe: o mesmo número do "Falar com a gente" e do "7 dias grátis" da landing (`site/index.html`). */
export const WHATSAPP_DA_EQUIPE = '5545998108716';
/** Quem já usou o teste grátis (decisão 8 de `docs/planos/cadastro-em-teste.md`). */
export const MENSAGEM_TESTE_JA_USADO = 'Oi! Já usei o teste do Overtraining e quero continuar.';
export const LINK_TESTE_JA_USADO = `https://wa.me/${WHATSAPP_DA_EQUIPE}?text=${encodeURIComponent(MENSAGEM_TESTE_JA_USADO)}`;
/** Linha fixa do "Confira seu e-mail", para todos (o cadastro nunca diz quem já usou o teste). */
export const TEXTO_JA_USOU_O_TESTE = 'Já usou o teste antes? Fale com a gente.';
/** Dentro do app, quando a Central confirmou que o e-mail já tinha usado o teste. */
export const TITULO_TESTE_JA_USADO = 'Você já usou seu teste grátis';
export const TEXTO_TESTE_JA_USADO = 'Fale com a gente para continuar.';

/** O prazo do link como a API o configura (`cadastroValidadeHoras`); `null` sem a configuração: a tela não inventa número. */
const prazoDoLink = (horas?: number) => (horas ? `${horas} ${horas === 1 ? 'hora' : 'horas'}` : null);

/** Texto do pedido enviado: o mesmo para qualquer e-mail (a tela nunca diz se ele já tem conta). */
export function textoDoEnvio(email: string, validadeHoras?: number): string {
  const prazo = prazoDoLink(validadeHoras);
  return `Enviamos um link para ${email.trim()}.${prazo ? ` Ele vale por ${prazo}.` : ''} Abra o link para criar sua senha e entrar.`;
}

/** Corpo da tela de link inválido (o título já diz "Link inválido ou vencido", o mesmo texto da API). */
export function textoDoLinkInvalido(validadeHoras?: number): string {
  const prazo = prazoDoLink(validadeHoras);
  return `${prazo ? `O link vale por ${prazo} e só` : 'Só'} o mais recente funciona. Faça o cadastro de novo para receber outro.`;
}

/** A caixa da confirmação, que nasce desmarcada (a API também a exige: `aceitouTermos`). */
export const TEXTO_DO_ACEITE = 'Li e aceito os Termos de uso e a Política de privacidade';
export const FALTA_O_ACEITE = 'Marque que você leu e aceita o Termo de uso e a Política de privacidade.';

export const TERMOS_NAO_CARREGADOS = 'Os termos ainda não carregaram. Confira a internet e tente de novo.';

/** Saudação da confirmação: só a primeira palavra do nome; com dígito, `/`, `:` ou `@` nela, sai sem o nome. */
export function saudacaoDoCadastro(nome: string): string {
  const primeiro = primeiroNome(nome);
  return primeiro && !/[\d/:@]/.test(primeiro) ? `Olá, ${primeiro}` : 'Olá';
}

export const TEXTO_NAO_CHEGOU = DICA_DE_SPAM;
/** Um pedido novo substitui o anterior (D7): o link do e-mail antigo deixa de valer. */
export const TEXTO_REENVIADO = 'Link reenviado. Use o e-mail mais recente: o anterior deixou de valer.';
export const TEXTO_CADASTRO_FECHADO = 'O cadastro de novas consultorias está fechado no momento.';

/** Cadastro fechado (`cadastroAberto` falso ou desconhecido no `GET /publico/configuracao`): convite pelo WhatsApp no lugar do formulário. */
export const TITULO_CADASTRO_AOS_POUCOS = 'Fale com a gente';
export const TEXTO_CADASTRO_AOS_POUCOS =
  'Estamos abrindo o cadastro aos poucos. Fale com a gente para marcar uma demonstração ou começar seus 7 dias grátis.';
/** A mesma mensagem pronta da landing (`site/index.html`). */
export const MENSAGEM_DA_DEMONSTRACAO = 'Oi! Quero marcar uma demonstração do Overtraining.';
const linkDaDemonstracao = (numero: string) => `https://wa.me/${numero}?text=${encodeURIComponent(MENSAGEM_DA_DEMONSTRACAO)}`;
/** Os cofundadores, os mesmos números públicos da landing. */
export const CONTATOS_DO_CADASTRO = [
  { rotulo: 'Falar com o Gustavo', link: linkDaDemonstracao(WHATSAPP_DA_EQUIPE) },
  { rotulo: 'Falar com o Saraiva', link: linkDaDemonstracao('5516994388112') },
] as const;
export const TEXTO_SEM_INTERNET = 'Sem conexão. Confira a internet e tente de novo.';

function statusDe(erro: unknown): number | null {
  const status = typeof erro === 'object' && erro !== null && 'status' in erro ? (erro as { status: unknown }).status : null;
  return typeof status === 'number' ? status : null;
}

/** Falha do pedido: 404 = cadastro fechado (texto fixo; a API responde 404 antes de tudo); o resto usa o texto da API (503, 429, 400/422). */
export function textoFixoDoPedido(erro: unknown): string | null {
  if (erroDeConexao(erro)) return TEXTO_SEM_INTERNET;
  return statusDe(erro) === 404 ? TEXTO_CADASTRO_FECHADO : null;
}

/**
 * Como a tela de confirmação trata a falha: `link-invalido` (qualquer 404: código inexistente, vencido, usado ou de
 * e-mail que já tem conta dão a mesma resposta), `convite-da-contratacao` (409: o e-mail tem contratação pela Central),
 * `termos-desatualizados` (409: a versão enviada não é a vigente; a pessoa lê e marca de novo) ou
 * `formulario` (senha recusada, limite, rede: fica no formulário).
 */
export type FalhaDaConfirmacao = 'link-invalido' | 'convite-da-contratacao' | 'termos-desatualizados' | 'formulario';

export function falhaDaConfirmacao(erro: unknown): FalhaDaConfirmacao {
  const codigo = codigoApi(erro);
  if (codigo === 'CADASTRO_LINK_INVALIDO' || statusDe(erro) === 404) return 'link-invalido';
  if (codigo === 'CADASTRO_CONVITE_DA_CONTRATACAO') return 'convite-da-contratacao';
  if (codigo === 'TERMOS_DESATUALIZADOS') return 'termos-desatualizados';
  return 'formulario';
}
