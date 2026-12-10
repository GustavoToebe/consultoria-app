import { codigoApi, emailValido, errosPorCampo, mensagemApi } from '@plataforma/web';

import type { AlunoDetalhe } from '../api/tipos';
import { dataEmBrasilia, hojeEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { dataSemAnoCorrente } from './datasRelativas';
import { dataParaTela } from './formatos';
import { linkDoWhatsAppComTexto, primeiroNome } from './inscricoes';
import { LINK_DE_ENTRADA_DO_ALUNO, TAMANHO_DO_CODIGO } from './otpAluno';

/**
 * Linha do último login no cartão Acesso ao app (24/11; plano `docs/planos/ficha-acesso-ao-app.md`). O rótulo segue a
 * regra da ficha: `LOGIN` é "Último login" e só `ACESSO` é "Último acesso ao app" (login nunca é chamado de acesso). O
 * texto é curto, no fuso de Brasília qualquer que seja o do aparelho: "Hoje, 18:38", "Ontem, 18:38", senão "17/10 18:38"
 * (com o ano só se for outro). A data completa vai na dica. Nunca entrou, instante malformado ou tipo desconhecido: rótulo
 * "Último login" e texto `null` (a linha mostra "—").
 */
export function ultimoLoginNaLinha(
  u: AlunoDetalhe['ultimoAcesso'], agora: Date = new Date(),
): { rotulo: string; texto: string | null; exata: string | null } {
  const rotulo = u?.tipo === 'ACESSO' ? 'Último acesso ao app' : 'Último login';
  if (!u?.em || Number.isNaN(Date.parse(u.em)) || (u.tipo !== 'LOGIN' && u.tipo !== 'ACESSO')) return { rotulo: 'Último login', texto: null, exata: null };
  const dia = dataEmBrasilia(u.em);
  const hoje = hojeEmBrasilia(agora);
  const hora = horaEmBrasilia(u.em);
  const dias = Math.round((Date.parse(dia) - Date.parse(hoje)) / 86_400_000);
  const texto = dias === 0 ? `Hoje, ${hora}` : dias === -1 ? `Ontem, ${hora}` : `${dataSemAnoCorrente(dia, hoje)} ${hora}`;
  return { rotulo, texto, exata: `${dataParaTela(dia)} às ${hora}` };
}

/** Motivo da desativação (25/11 e 26/11): `MANUAL` = a equipe desativou (o aluno não entra); `ATRASO` = pausado até quitar. */
export type MotivoDoAcesso = 'MANUAL' | 'ATRASO';
export const motivoDoAcesso = (aluno: Pick<AlunoDetalhe, 'acessoDesativadoMotivo'>): MotivoDoAcesso | null => aluno.acessoDesativadoMotivo ?? null;

/**
 * Quem não tem `FINANCEIRO_LER` não fica sabendo que o aluno está em atraso (26/11): o `ATRASO` vira `MANUAL` ("Acesso
 * desativado" neutro, sem "pausado", sem a nota de cobrança vencida e sem as ações de pausa). A API já manda `MANUAL` a
 * essas pessoas; isto garante o mesmo no app. É o ponto único: as telas passam o aluno (ou o motivo) por aqui antes de usá-lo.
 */
export const motivoVisivel = (motivo: MotivoDoAcesso | null | undefined, veFinanceiro: boolean): MotivoDoAcesso | null =>
  motivo === 'ATRASO' && !veFinanceiro ? 'MANUAL' : motivo ?? null;

export function comMotivoVisivel<T extends Pick<AlunoDetalhe, 'acessoDesativadoMotivo'>>(aluno: T, veFinanceiro: boolean): T {
  const motivo = motivoVisivel(aluno.acessoDesativadoMotivo, veFinanceiro);
  return motivo === (aluno.acessoDesativadoMotivo ?? null) ? aluno : { ...aluno, acessoDesativadoMotivo: motivo };
}

/**
 * As mesmas palavras no cartão Acesso ao app, no cabeçalho da ficha e na lista de alunos (26/11, pedido do Gustavo). O
 * pausado é âmbar (alguém precisa agir: o aluno quitar, 4.5); o desativado é neutro com o "●" (encerrado pela equipe, e o
 * ponto o separa do "Sem acesso" de quem nunca teve conta).
 */
export const TEXTO_ACESSO_PAUSADO = 'Acesso pausado';
export const TEXTO_ACESSO_DESATIVADO = 'Acesso desativado';
export function seloDoMotivo(motivo: MotivoDoAcesso | null | undefined): { texto: string; tipo: 'atencao' | 'neutro'; ponto?: true } | null {
  if (motivo === 'ATRASO') return { texto: TEXTO_ACESSO_PAUSADO, tipo: 'atencao' };
  if (motivo === 'MANUAL') return { texto: TEXTO_ACESSO_DESATIVADO, tipo: 'neutro', ponto: true };
  return null;
}

/**
 * Nota da Situação no cartão: a data (Brasília, o ano só se for outro) e o que vale para o aluno. A data fica na nota,
 * nunca no selo (o selo tem as mesmas palavras nos três lugares). Instante ausente ou malformado: só a frase, sem data.
 * O pausado "vê só as cobranças em aberto": no celular com a chave da loja desligada não há tela de pagamento.
 */
export function notaDoAcessoDesativado(motivo: MotivoDoAcesso, em: string | null | undefined, agora: Date = new Date()): string {
  const data = em && !Number.isNaN(Date.parse(em)) ? dataSemAnoCorrente(dataEmBrasilia(em), hojeEmBrasilia(agora)) : null;
  if (motivo === 'ATRASO') {
    return `${data ? `Pausado em ${data} por cobrança vencida. ` : ''}O aluno só vê as cobranças em aberto; o acesso volta ao quitar.`;
  }
  return `${data ? `Desativado em ${data}. ` : ''}O aluno não entra até ser reativado. Nada foi apagado.`;
}

export const MOTIVO_SEM_COBRANCA_VENCIDA = 'Sem cobrança vencida';

/**
 * O que o cartão oferece (26/11). Duas permissões independentes: `convite` (`ALUNO_CONVITE`: desativar e o "Reativar" do
 * MANUAL, pela `/acesso/reativar`) e `financeiro` (`FINANCEIRO_ALTERAR`: pausar e o "Reativar" do ATRASO, pela
 * `/reativar-acesso`). `pausarVisivel` também pede o financeiro ligado (é de lá que vem a cobrança vencida). `emAtraso`:
 * `true`/`false` pelas cobranças do aluno (`GET /alunos/{id}/cobrancas`, alguma `vencida`; 30/11, a rota de alunos em atraso
 * saiu); `null` = não se sabe (carregando ou falhou), e o item fica habilitado: a API decide com o 409
 * `SEM_COBRANCA_VENCIDA`. Inativo ou anonimizado: nada (reativar primeiro). Sem conta não há o que pausar nem desativar (a
 * API recusa desativar com `ALUNO_SEM_ACESSO`). `pausaAutomatica` (30/11, `docs/planos/inadimplencia.md`): o "Nunca pausar
 * automaticamente este aluno" e o desfazer, com `FINANCEIRO_ALTERAR`, o financeiro à vista e `pausaAutomaticaNunca` vindo
 * na ficha (a API só o manda com `FINANCEIRO_LER`); o desativado pela equipe não tem (só a reativação o libera).
 * `senha` e `conviteNaLinha` (05/12): a ação da linha Senha (com `ALUNO_CONVITE`, menos no MANUAL, que a API recusa com
 * `ACESSO_DESATIVADO`) e o convite da conta ainda sem senha (o convite não serve a quem já tem). Desde 10/12 esse convite fica
 * na linha Convite, como o de quem não tem conta, e saiu do ⋯ (o treinador achava que o convite não gerava).
 */
export interface AcoesDoAcesso {
  /** Rota do "Reativar acesso" da Situação: `pausa` (`/reativar-acesso`), `desativacao` (`/acesso/reativar`) ou sem botão. */
  reativar: 'pausa' | 'desativacao' | null;
  /** "Pausar acesso até quitar" no ⋯: `null` não aparece; `motivo` não nulo = desabilitado com ele. */
  pausar: { motivo: string | null } | null;
  /** "Desativar acesso" no ⋯ (em ATRASO também: troca para MANUAL). */
  desativar: boolean;
  /** Item do ⋯ da exceção à pausa automática: `nunca` é o valor atual (o item troca para o contrário); `null` não aparece. */
  pausaAutomatica: { nunca: boolean } | null;
  /** Ação da linha Senha: sem conta, cria e-mail e senha; conta sem senha, a provisória; com senha (ou provisória), outra. */
  senha: AcaoDaSenha | null;
  /** Linha Convite com "Gerar convite" para quem tem conta e ainda não criou senha (sem conta, a linha vem sempre). */
  conviteNaLinha: boolean;
}

export type AcaoDaSenha = 'EMAIL_E_SENHA' | 'PROVISORIA' | 'NOVA';
export const ROTULO_DA_SENHA: Record<AcaoDaSenha, string> = {
  EMAIL_E_SENHA: 'Definir e-mail e senha',
  PROVISORIA: 'Definir senha provisória',
  NOVA: 'Definir nova senha',
};

/**
 * Conta sem senha nenhuma: a mesma regra do "Senha: não criada" da linha (`temSenhaDefinida` falso e sem provisória
 * pendente). Sem o campo na ficha, a linha diz "definida", e aqui também vale como com senha.
 */
export const contaSemSenha = (aluno: Pick<AlunoDetalhe, 'temAcesso'> & Partial<Pick<AlunoDetalhe, 'temSenhaDefinida' | 'aguardandoPrimeiroAcesso'>>): boolean =>
  aluno.temAcesso && aluno.temSenhaDefinida === false && !aluno.aguardandoPrimeiroAcesso;

export function acoesDoAcesso(
  aluno: Pick<AlunoDetalhe, 'ativo' | 'anonimizado' | 'temAcesso' | 'acessoDesativadoMotivo' | 'pausaAutomaticaNunca'>
    & Partial<Pick<AlunoDetalhe, 'temSenhaDefinida' | 'aguardandoPrimeiroAcesso'>>,
  pode: { convite: boolean; financeiro: boolean; pausarVisivel: boolean },
  emAtraso: boolean | null,
): AcoesDoAcesso {
  if (!aluno.ativo || aluno.anonimizado) return { reativar: null, pausar: null, desativar: false, pausaAutomatica: null, senha: null, conviteNaLinha: false };
  const motivo = motivoDoAcesso(aluno);
  const naConta = pode.convite && motivo !== 'MANUAL';
  const semSenha = contaSemSenha(aluno);
  const senha: AcaoDaSenha | null = !naConta ? null : !aluno.temAcesso ? 'EMAIL_E_SENHA' : semSenha ? 'PROVISORIA' : 'NOVA';
  const reativar = motivo === 'MANUAL' && pode.convite ? 'desativacao' : motivo === 'ATRASO' && pode.financeiro ? 'pausa' : null;
  const pausar = !motivo && aluno.temAcesso && pode.financeiro && pode.pausarVisivel
    ? { motivo: emAtraso === false ? MOTIVO_SEM_COBRANCA_VENCIDA : null } : null;
  const pausaAutomatica = aluno.pausaAutomaticaNunca !== undefined && aluno.temAcesso && motivo !== 'MANUAL' && pode.financeiro && pode.pausarVisivel
    ? { nunca: aluno.pausaAutomaticaNunca } : null;
  return { reativar, pausar, desativar: pode.convite && aluno.temAcesso && motivo !== 'MANUAL', pausaAutomatica, senha, conviteNaLinha: naConta && semSenha };
}

/** O ⋯ "Ações do acesso" só aparece com algum item (sem a senha e o convite, que ficam nas linhas deles). */
export const temAcoesNoMenu = (a: AcoesDoAcesso): boolean => !!a.pausar || a.desativar || !!a.pausaAutomatica;

/** A nota da ficha quando o aluno tem a exceção (o `pausaAutomaticaNunca` só vem a quem vê o financeiro). */
export const TEXTO_NUNCA_PAUSA = 'Nunca pausa automaticamente';

/** O item do ⋯ e o aviso de sucesso da exceção à pausa automática; `nunca` é o valor atual. */
export function textosDaPausaAutomatica(nunca: boolean): { rotulo: string; detalhe: string; sucesso: string } {
  return nunca
    ? { rotulo: 'Voltar a pausar automaticamente', detalhe: 'O aluno volta a seguir a pausa automática da consultoria.', sucesso: 'O aluno voltou a seguir a pausa automática.' }
    : {
      rotulo: 'Nunca pausar automaticamente este aluno',
      detalhe: 'Mesmo com a pausa automática ligada, o atraso não pausa o acesso dele.',
      sucesso: 'Este aluno não será pausado automaticamente.',
    };
}

/** Aviso depois de trocar o e-mail de acesso: `emailEnviado` é o da API (aviso entregue ao provedor para o e-mail novo). */
export const textoDoEmailAlterado = (emailEnviado: boolean): string =>
  `E-mail de acesso alterado. As sessões do aluno foram encerradas. ${emailEnviado ? 'Avisamos o aluno no e-mail novo.' : 'O envio de e-mails está desligado; avise o aluno.'}`;

/** Limite do e-mail (o mesmo `maxLength` do formulário de definir acesso). */
export const LIMITE_DO_EMAIL = 254;
export type ErrosDoNovoEmail = { email?: string; confirmacao?: string };

/** Folha "Alterar e-mail de acesso": formato, os dois iguais e diferente do atual (sem diferença de caixa nem espaços). */
export function errosDoNovoEmail(novo: string, confirmacao: string, atual: string | null | undefined): ErrosDoNovoEmail {
  const erros: ErrosDoNovoEmail = {};
  const email = novo.trim();
  if (!email) erros.email = 'Informe o novo e-mail.';
  else if (email.length > LIMITE_DO_EMAIL || !emailValido(email)) erros.email = 'Informe um e-mail válido, como nome@exemplo.com.';
  else if (atual && email.toLowerCase() === atual.trim().toLowerCase()) erros.email = 'Este já é o e-mail de acesso do aluno. Informe outro.';
  const repetido = confirmacao.trim();
  if (!repetido) erros.confirmacao = 'Repita o novo e-mail.';
  else if (email && repetido.toLowerCase() !== email.toLowerCase()) erros.confirmacao = 'Os dois e-mails não são iguais.';
  return erros;
}

/** Recusas do acesso pelo código (nunca pelo texto da API); o que é do campo vai para `campos.email`. */
const MENSAGENS_DO_ACESSO: Record<string, string> = {
  ACESSO_DESATIVADO: 'O acesso deste aluno está desativado. Reative o acesso antes de mudar o e-mail, a senha ou o convite.',
  ALUNO_SEM_ACESSO: 'Este aluno ainda não tem conta no app. Gere um convite ou defina o e-mail e a senha.',
  ALUNO_INATIVO: 'Aluno inativo: reative pelo menu ⋯ do aluno, no topo da ficha, para mudar o acesso.',
  // O mesmo texto fixo da API (26/11): pausar ou o "Reativar" do Financeiro em quem a equipe desativou.
  ACESSO_JA_DESATIVADO: 'O acesso deste aluno foi desativado pela equipe. Só "Reativar acesso", em Acesso ao app, o libera.',
  SEM_COBRANCA_VENCIDA: 'Este aluno não tem cobrança vencida em aberto: o acesso só pausa com uma cobrança vencida.',
  ALUNO_ANONIMIZADO: 'Aluno anonimizado: o acesso não muda mais.',
};
export const MENSAGEM_EMAIL_EM_USO = 'Este e-mail já é usado por outra conta.';

/** Pausar consulta o Financeiro: 503 `FINANCEIRO_INDISPONIVEL` é aviso passageiro (toast), não erro do acesso nem do aluno. */
export const MENSAGEM_FINANCEIRO_INDISPONIVEL = 'Não foi possível verificar as cobranças agora. Tente de novo em instantes.';
export const ehFinanceiroIndisponivel = (e: unknown): boolean => codigoApi(e) === 'FINANCEIRO_INDISPONIVEL';

export function traduzirErroDoAcesso(e: unknown): { campos: { email?: string }; mensagem: string | null } {
  const codigo = codigoApi(e);
  if (codigo === 'EMAIL_EM_USO') return { campos: { email: MENSAGEM_EMAIL_EM_USO }, mensagem: null };
  if (codigo && MENSAGENS_DO_ACESSO[codigo]) return { campos: {}, mensagem: MENSAGENS_DO_ACESSO[codigo] };
  const email = errosPorCampo(e).email;
  if (email) return { campos: { email }, mensagem: null };
  return { campos: {}, mensagem: mensagemApi(e, 'Algo deu errado. Tente de novo.') };
}

// ---- Acesso pelo e-mail (login por código, 04/12; plano `docs/planos/onboarding-otp-anamnese-04-12.md`, D4 e D5) ----

/**
 * Situação do acesso no cartão da ficha. `LIBERADO`: o aluno tem conta e e-mail de acesso (entra digitando o e-mail e o
 * código de 6 dígitos); `EMAIL_EM_USO`: a equipe tentou liberar mas o e-mail é de outra conta (`emailEmUso` vem da aprovação
 * ou do 409 `EMAIL_EM_USO`); `SEM_ACESSO`: nunca teve conta. Acesso desativado ou pausado (`seloDoMotivo`) vence os três.
 */
export type SituacaoDoAcessoPorEmail = 'LIBERADO' | 'EMAIL_EM_USO' | 'SEM_ACESSO' | 'DESATIVADO' | 'PAUSADO';

/** Como o aluno entra: só pelo código (nunca definiu senha), pelo código ou pela senha, ou não se sabe (a ficha não trouxe). */
export type FormaDeEntrada = 'SO_CODIGO' | 'CODIGO_OU_SENHA' | 'DESCONHECIDA';

export function formaDeEntrada(aluno: Pick<AlunoDetalhe, 'temSenhaDefinida'>): FormaDeEntrada {
  if (aluno.temSenhaDefinida === false) return 'SO_CODIGO';
  return aluno.temSenhaDefinida === true ? 'CODIGO_OU_SENHA' : 'DESCONHECIDA';
}

export interface AcessoPorEmail {
  situacao: SituacaoDoAcessoPorEmail;
  selo: { texto: string; tipo: 'sucesso' | 'atencao' | 'neutro'; ponto?: true };
  /** Frase abaixo do selo; `null` sem o que dizer. Nunca promete e-mail enviado. */
  nota: string | null;
  forma: FormaDeEntrada;
  /** "Enviar acesso no WhatsApp": só com acesso liberado e e-mail de acesso. */
  podeEnviarAcesso: boolean;
}

export const TEXTO_ACESSO_LIBERADO = 'Acesso liberado';
const NOTAS_DA_FORMA: Record<FormaDeEntrada, string | null> = {
  // A falta de senha fica na linha Senha (`NOTA_DA_SENHA_NAO_CRIADA`), não aqui.
  SO_CODIGO: `Entra digitando o e-mail e o código de ${TAMANHO_DO_CODIGO} dígitos que chega nele.`,
  CODIGO_OU_SENHA: `Entra com o código de ${TAMANHO_DO_CODIGO} dígitos enviado ao e-mail ou com a senha que criou.`,
  DESCONHECIDA: `Entra digitando o e-mail e o código de ${TAMANHO_DO_CODIGO} dígitos que chega nele.`,
};
/** Nota da linha "Senha: não criada" (10/12): ninguém criou senha, nem a equipe nem o sistema. */
export const NOTA_DA_SENHA_NAO_CRIADA = 'Nenhuma senha foi criada. O aluno não precisa de senha para entrar.';
export const NOTA_DO_EMAIL_EM_USO = 'Este e-mail já é usado por outra conta, então o acesso não foi liberado. Altere o e-mail, gere um convite ou defina você o e-mail e uma senha provisória.';
export const NOTA_SEM_ACESSO = 'Sem e-mail de acesso. Informe o e-mail do aluno para liberar o acesso ao app.';

export function acessoPorEmail(
  aluno: Pick<AlunoDetalhe, 'temAcesso' | 'emailDeAcesso' | 'temSenhaDefinida' | 'acessoDesativadoMotivo'>,
  emailEmUso = false,
): AcessoPorEmail {
  const forma = formaDeEntrada(aluno);
  const motivo = motivoDoAcesso(aluno);
  const selo = seloDoMotivo(motivo);
  if (selo && motivo) return { situacao: motivo === 'ATRASO' ? 'PAUSADO' : 'DESATIVADO', selo, nota: null, forma, podeEnviarAcesso: false };
  if (aluno.temAcesso && aluno.emailDeAcesso) {
    return { situacao: 'LIBERADO', selo: { texto: TEXTO_ACESSO_LIBERADO, tipo: 'sucesso' }, nota: NOTAS_DA_FORMA[forma], forma, podeEnviarAcesso: true };
  }
  if (emailEmUso) return { situacao: 'EMAIL_EM_USO', selo: { texto: 'E-mail em uso', tipo: 'atencao' }, nota: NOTA_DO_EMAIL_EM_USO, forma, podeEnviarAcesso: false };
  return { situacao: 'SEM_ACESSO', selo: { texto: 'Sem acesso', tipo: 'neutro' }, nota: NOTA_SEM_ACESSO, forma, podeEnviarAcesso: false };
}

/**
 * A mensagem pronta do "Enviar acesso no WhatsApp": só nome, consultoria, e-mail de acesso e o link de entrada do app, com as
 * instruções do código. Sem emoji. `comSenha` (o aluno já criou senha) acrescenta que a senha também serve.
 */
export function mensagemDeAcessoNoWhatsApp(d: {
  nome: string | null | undefined; consultoria: string | null | undefined; email: string; comSenha?: boolean; link?: string;
}): string {
  const nome = primeiroNome(d.nome);
  const consultoria = d.consultoria?.trim() || 'sua consultoria';
  const partes = [
    `Oi${nome ? `, ${nome}` : ''}! Seu acesso ao app da ${consultoria} está liberado.`,
    `Para entrar: abra ${d.link ?? LINK_DE_ENTRADA_DO_ALUNO}, digite o e-mail ${d.email.trim()} e toque em receber o código. Enviamos um código de ${TAMANHO_DO_CODIGO} dígitos para esse e-mail; é só digitá-lo no app. Não precisa criar senha.`,
  ];
  if (d.comSenha) partes.push('Se preferir, você também pode entrar com a senha que criou.');
  return partes.join('\n\n');
}

/** `wa.me/55...` com a mensagem de acesso; `null` sem telefone válido (o botão fica desabilitado com o motivo). */
export const linkDeAcessoNoWhatsApp = (telefone: string | null | undefined, mensagem: string): string | null =>
  linkDoWhatsAppComTexto(telefone, mensagem);
export const MOTIVO_SEM_TELEFONE_PARA_ENVIAR = 'Cadastre o telefone do aluno para abrir o WhatsApp. Você ainda pode copiar a mensagem.';
