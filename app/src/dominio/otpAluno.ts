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

/** Aviso depois do 202: a API só aceita o pedido de e-mail com acesso liberado (o sem acesso dá 404), então o envio é certo. */
export const avisoDoCodigoEnviado = (email: string): string =>
  `Enviamos um código de ${TAMANHO_DO_CODIGO} dígitos para ${normalizarEmailDeAcesso(email)}. Ele vale por ${VALIDADE_DO_CODIGO_EM_MINUTOS} minutos.`;

export const AJUDA_DO_EMAIL_DE_ACESSO = 'Use o mesmo e-mail que o seu treinador cadastrou.';
/** O convite do aluno, quando a entrada por código está ligada (quem não tem acesso pode ter recebido um código de convite). */
export const TEXTO_ATIVAR_CONVITE_COM_CODIGO = 'Recebeu um código de convite? Ativar convite';
export const TEXTO_SEM_ACESSO_PELO_EMAIL = 'Não encontramos acesso liberado para este e-mail. Confira com seu treinador o e-mail cadastrado.';
export const TEXTO_CODIGO_INDISPONIVEL = 'Entrada por código indisponível agora. Use Entrar com senha.';

export const TEXTO_CODIGO_INVALIDO = 'Código inválido ou expirado. Confira o código ou peça outro.';
export const TEXTO_MUITAS_TENTATIVAS_DO_CODIGO = 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
export const TEXTO_SEM_CONEXAO_DO_CODIGO = 'Sem conexão com o servidor. Confira a internet e tente de novo.';
export const ROTULO_ENTRAR_COM_SENHA = 'Entrar com senha';
export const ROTULO_PEDIR_OUTRO_CODIGO = 'Pedir outro código';

/**
 * Texto do erro do pedido ou da verificação do código. 401 é sempre o mesmo ("inválido ou expirado": a API não diz se o
 * e-mail existe); 429 não diz quantos minutos (só o pedido do código os mostra, `erroDoPedidoDoCodigo`); o resto é a
 * mensagem da API.
 */
export function textoDoErroDoOtp(erro: unknown): string {
  if (erro instanceof ErroApi && erro.semConexao) return TEXTO_SEM_CONEXAO_DO_CODIGO;
  if (erro instanceof ErroApi && erro.status === 401) return TEXTO_CODIGO_INVALIDO;
  if (erro instanceof ErroApi && (erro.status === 429 || codigoApi(erro) === 'LOGIN_LIMITADO')) return TEXTO_MUITAS_TENTATIVAS_DO_CODIGO;
  return mensagemApi(erro, 'Algo deu errado. Tente de novo.');
}

/**
 * Segundos de espera do `Retry-After` (a API manda segundos inteiros). Vazio, data HTTP, lixo ou zero = espera
 * desconhecida (`null`).
 */
export function segundosDoRetryAfter(valor: string | null | undefined): number | null {
  if (!valor || !/^\s*\d+\s*$/.test(valor)) return null;
  const segundos = Number(valor);
  return segundos > 0 ? segundos : null;
}

/** "Tente de novo em N minutos": sempre em minutos, arredondado para cima, no mínimo 1 (45 s = 1 minuto, 61 s = 2). */
export function textoDeTentarDeNovo(segundos: number): string {
  const minutos = Math.max(1, Math.ceil(segundos / 60));
  return `Tente de novo em ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}.`;
}

/** O fim da mensagem padrão do limite na API (login, convite e outros), que não diz quanto esperar. */
const SEM_PRAZO = 'Aguarde e tente novamente.';

/**
 * Corpo do erro 429 com os minutos do `Retry-After` no lugar do "Aguarde e tente novamente." da API. Sem o cabeçalho, ou com
 * outra mensagem (limite com texto próprio), o corpo fica como veio.
 */
export function corpoComEspera(corpo: unknown, retryAfter: string | null): unknown {
  const segundos = segundosDoRetryAfter(retryAfter);
  const { message } = (corpo ?? {}) as { message?: unknown };
  if (segundos === null || typeof message !== 'string' || !message.includes(SEM_PRAZO)) return corpo;
  return { ...(corpo as object), message: message.replace(SEM_PRAZO, textoDeTentarDeNovo(segundos)) };
}

/** Por que o pedido do código (`POST /auth/otp/solicitar`) não foi aceito, com o texto da tela. */
export type ErroDoPedidoDoCodigo =
  /** 404 `OTP_EMAIL_SEM_ACESSO`: o mesmo para e-mail inexistente, inativo ou de treinador (a API não diz qual). */
  | { tipo: 'semAcesso'; texto: string }
  /** 429: com o `Retry-After`, diz os minutos. */
  | { tipo: 'limitado'; texto: string }
  /** 503 `CODIGO_INDISPONIVEL`: o envio de e-mail caiu; a senha continua. */
  | { tipo: 'indisponivel'; texto: string }
  | { tipo: 'generico'; texto: string };

/** Classifica o erro do pedido do código. `retryAfter` é o cabeçalho cru da resposta (`retryAfterDe` do cliente da API). */
export function erroDoPedidoDoCodigo(erro: unknown, retryAfter: string | null = null): ErroDoPedidoDoCodigo {
  const codigo = codigoApi(erro);
  if (codigo === 'OTP_EMAIL_SEM_ACESSO') return { tipo: 'semAcesso', texto: mensagemApi(erro, TEXTO_SEM_ACESSO_PELO_EMAIL) };
  if (codigo === 'CODIGO_INDISPONIVEL') return { tipo: 'indisponivel', texto: TEXTO_CODIGO_INDISPONIVEL };
  if (erro instanceof ErroApi && (erro.status === 429 || codigo === 'LOGIN_LIMITADO')) {
    const segundos = segundosDoRetryAfter(retryAfter);
    return { tipo: 'limitado', texto: segundos === null ? TEXTO_MUITAS_TENTATIVAS_DO_CODIGO : `Muitas tentativas. ${textoDeTentarDeNovo(segundos)}` };
  }
  return { tipo: 'generico', texto: textoDoErroDoOtp(erro) };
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
