import { codigoApi, emailValido, erroDeConexao } from '@plataforma/web';
import { DICA_DE_SPAM } from './dicaDeSpam';

/**
 * Regras puras do cadastro de treinador com confirmação de e-mail (`docs/planos/confirmacao-de-email-no-cadastro.md`):
 * o pedido (`POST /auth/cadastro-treinador`, sem senha, sempre 202 igual exista o e-mail ou não) e a confirmação pelo link
 * do e-mail (`/cadastro-confirmar#codigo=...`, `POST /auth/cadastro-treinador/confirmar` com o código no corpo). O código
 * do fragmento é lido por `linkDeConvite.codigoDoFragmento` e a senha conferida por `redefinirSenha.problemaDaNovaSenha`.
 */

export interface PedidoDeCadastro { nomeConsultoria: string; nome: string; email: string }

/** Erros dos campos do pedido, pelos nomes da API (a API confere de novo e é quem manda). */
export function errosDoPedido(d: PedidoDeCadastro): Partial<Record<keyof PedidoDeCadastro, string>> {
  const erros: Partial<Record<keyof PedidoDeCadastro, string>> = {};
  if (!d.nomeConsultoria.trim()) erros.nomeConsultoria = 'Informe o nome da consultoria.';
  if (!d.nome.trim()) erros.nome = 'Informe seu nome.';
  const email = d.email.trim();
  if (!email) erros.email = 'Informe o e-mail.';
  else if (email.length > 200 || !emailValido(email)) erros.email = 'Informe um e-mail válido, como nome@exemplo.com.';
  return erros;
}

/** Validade do link do e-mail (D7 do plano). */
export const HORAS_DO_LINK = 48;

/** Texto do pedido enviado: o mesmo para qualquer e-mail (a tela nunca diz se ele já tem conta). */
export function textoDoEnvio(email: string): string {
  return `Enviamos um link para ${email.trim()}. Ele vale por ${HORAS_DO_LINK} horas. Abra o link para criar sua senha e entrar.`;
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
  { rotulo: 'Falar com o Gustavo', link: linkDaDemonstracao('5545998108716') },
  { rotulo: 'Falar com o Saraiva', link: linkDaDemonstracao('5516994388112') },
] as const;
/** Corpo da tela de link inválido (o título já diz "Link inválido ou vencido", o mesmo texto da API). */
export const TEXTO_LINK_INVALIDO = 'O link vale por 48 horas e só o mais recente funciona. Faça o cadastro de novo para receber outro.';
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
 * e-mail que já tem conta dão a mesma resposta), `convite-da-contratacao` (409: o e-mail tem contratação pela Central) ou
 * `formulario` (senha recusada, limite, rede: fica no formulário).
 */
export type FalhaDaConfirmacao = 'link-invalido' | 'convite-da-contratacao' | 'formulario';

export function falhaDaConfirmacao(erro: unknown): FalhaDaConfirmacao {
  const codigo = codigoApi(erro);
  if (codigo === 'CADASTRO_LINK_INVALIDO' || statusDe(erro) === 404) return 'link-invalido';
  if (codigo === 'CADASTRO_CONVITE_DA_CONTRATACAO') return 'convite-da-contratacao';
  return 'formulario';
}
