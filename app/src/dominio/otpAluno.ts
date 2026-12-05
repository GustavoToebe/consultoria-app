import { ErroApi, codigoApi, emailValido, mensagemApi } from '@plataforma/web';

/**
 * Login do aluno pelo código de 6 dígitos do e-mail (`POST /auth/otp/solicitar` e `/verificar`) e o mesmo código nas telas
 * de "Criar senha" e "Excluir minha conta". A API decide tudo (validade, tentativas, limites); aqui só se normaliza o que a
 * pessoa digita ou cola, se escolhem os textos e se conta o tempo do reenvio. Nunca se guarda ou registra e-mail nem código.
 */

export const TAMANHO_DO_CODIGO = 6;
/** A API invalida o código em 10 minutos (e na 5ª tentativa errada). */
export const VALIDADE_DO_CODIGO_EM_MINUTOS = 10;
/** Espera antes de oferecer "Pedir outro código" (a API limita 5 pedidos por hora por e-mail). */
export const SEGUNDOS_PARA_PEDIR_OUTRO = 60;
const LIMITE_DO_EMAIL = 254;

/** Origem de entrada do aluno, a mesma de `loja.ORIGEM_PUBLICA_DO_APP` (o teste confere): o link que vai na mensagem de acesso. */
export const LINK_DE_ENTRADA_DO_ALUNO = 'https://overtraining.app/aluno/entrar';

/** E-mail como a API o compara: sem espaços nas pontas e em minúsculas. */
export const normalizarEmailDeAcesso = (texto: string): string => texto.trim().toLowerCase();

/**
 * O que fica no campo do código: só dígitos, no máximo 6. Colar "123 456", "123-456" ou "Código: 123456" funciona; mais de
 * 6 dígitos (colou o texto todo) fica com os 6 primeiros.
 */
export const normalizarCodigoOtp = (texto: string): string => texto.replace(/\D/g, '').slice(0, TAMANHO_DO_CODIGO);

/** "123 456" para mostrar o código em duas metades (só visual; o campo guarda os dígitos). */
export const codigoEmMetades = (codigo: string): string => {
  const d = normalizarCodigoOtp(codigo);
  return d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;
};

export const codigoCompleto = (texto: string): boolean => normalizarCodigoOtp(texto).length === TAMANHO_DO_CODIGO;

export function erroDoEmail(texto: string): string | null {
  const email = texto.trim();
  if (!email) return 'Informe o seu e-mail.';
  if (email.length > LIMITE_DO_EMAIL || !emailValido(email)) return 'Informe um e-mail válido, como nome@exemplo.com.';
  return null;
}

export function erroDoCodigo(texto: string): string | null {
  const digitos = normalizarCodigoOtp(texto);
  if (!digitos) return `Digite o código de ${TAMANHO_DO_CODIGO} dígitos.`;
  if (digitos.length < TAMANHO_DO_CODIGO) return `O código tem ${TAMANHO_DO_CODIGO} dígitos.`;
  return null;
}

/** Etapas do formulário de `/aluno/entrar`: e-mail → código. `senha` é o caminho antigo (link "Entrar com senha"). */
export type EtapaDoOtp = 'email' | 'codigo';

/**
 * Por que "Receber o código" está desabilitado (ou `null`). `verificacao`: verificação humana ligada e o token ainda não veio.
 */
export function motivoParaPedirCodigo(email: string, verificacao: { ligada: boolean; tokenPronto: boolean }): string | null {
  const erro = erroDoEmail(email);
  if (erro) return erro;
  if (verificacao.ligada && !verificacao.tokenPronto) return 'Aguarde a verificação de segurança.';
  return null;
}

/** Por que "Entrar" está desabilitado (ou `null`). */
export const motivoParaEntrar = (email: string, codigo: string): string | null => erroDoEmail(email) ?? erroDoCodigo(codigo);

/** O código pode ser oferecido: e-mail de verdade ligado na plataforma (`GET /publico/configuracao`). Sem ele, só senha e convite. */
export const oferecerCodigo = (config: { otpEmailDisponivel?: boolean } | null | undefined): boolean => config?.otpEmailDisponivel === true;

// ---- Textos ----

/** Aviso depois do 202: igual exista a conta ou não (a API nunca revela), então o texto também nunca confirma. */
export const avisoDoCodigoEnviado = (email: string): string =>
  `Se ${normalizarEmailDeAcesso(email)} tiver acesso ao app, enviamos um código de ${TAMANHO_DO_CODIGO} dígitos. Ele vale por ${VALIDADE_DO_CODIGO_EM_MINUTOS} minutos.`;

export const TEXTO_CODIGO_INVALIDO = 'Código inválido ou expirado. Confira o código ou peça outro.';
export const TEXTO_MUITAS_TENTATIVAS_DO_CODIGO = 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
export const TEXTO_SEM_CONEXAO_DO_CODIGO = 'Sem conexão com o servidor. Confira a internet e tente de novo.';
export const ROTULO_ENTRAR_COM_SENHA = 'Entrar com senha';
export const ROTULO_PEDIR_OUTRO_CODIGO = 'Pedir outro código';

/**
 * Texto do erro do pedido ou da verificação do código. 401 é sempre o mesmo ("inválido ou expirado": a API não diz se o
 * e-mail existe); 429 não diz quantos minutos (o cliente da API não repassa o `Retry-After`); o resto é a mensagem da API.
 */
export function textoDoErroDoOtp(erro: unknown): string {
  if (erro instanceof ErroApi && erro.semConexao) return TEXTO_SEM_CONEXAO_DO_CODIGO;
  if (erro instanceof ErroApi && erro.status === 401) return TEXTO_CODIGO_INVALIDO;
  if (erro instanceof ErroApi && (erro.status === 429 || codigoApi(erro) === 'LOGIN_LIMITADO')) return TEXTO_MUITAS_TENTATIVAS_DO_CODIGO;
  return mensagemApi(erro, 'Algo deu errado. Tente de novo.');
}

// ---- Reenvio ----

/** Segundos que faltam para "Pedir outro código" (0 = já pode). `pedidoEm` e `agora` em milissegundos. */
export function segundosParaPedirOutro(pedidoEm: number | null, agora: number, espera: number = SEGUNDOS_PARA_PEDIR_OUTRO): number {
  if (pedidoEm === null) return 0;
  return Math.max(0, Math.ceil((pedidoEm + espera * 1000 - agora) / 1000));
}

/** "Pedir outro código em 42 s" enquanto espera; depois, "Pedir outro código". */
export const rotuloDoPedirOutro = (segundos: number): string =>
  segundos > 0 ? `${ROTULO_PEDIR_OUTRO_CODIGO} em ${segundos} s` : ROTULO_PEDIR_OUTRO_CODIGO;
