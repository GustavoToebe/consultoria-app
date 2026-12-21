import { emailValido } from '@plataforma/web';
import { erroDoTelefonePais, linkDoWhatsApp } from './telefone';

/**
 * Contato da consultoria (N1 de `docs/planos/contato-da-consultoria.md`): os três campos do bloco "Contato" da Marca e o
 * link de "Falar com o treinador" do aluno. A validação do WhatsApp e do nome espelha `MarcaService.conferirContato` (422
 * `MARCA_INVALIDA`; o nome, a regra da biblioteca `EnviadorDeEmail.nomeValido`): mudou uma, mude a outra. O e-mail de resposta
 * não espelha: a API é mais estrita e o 422 dela cai no campo. As mensagens nunca repetem o valor digitado.
 */

export const NOME_DO_REMETENTE_MAXIMO = 60;
export const RESPONDER_PARA_MAXIMO = 254;

/** O que o bloco "Contato" guarda enquanto a pessoa digita (vazio = sem; o `PUT` manda os três sempre, em branco apaga). */
export interface ContatoDaConsultoria {
  whatsapp: string;
  emailRemetenteNome: string;
  emailResponderPara: string;
}

// Controle, `<`, `>`, aspas, barra invertida, os separadores de linha e de parágrafo (U+2028 e U+2029) e a categoria de formatação
// do Unicode (\p{Cf}: bidi, largura zero, BOM): o que o cabeçalho do e-mail não aceita (mesmo conjunto da biblioteca).
const PROIBIDO_NO_NOME = /[\u0000-\u001f\u007f-\u009f<>"\\\u2028\u2029\p{Cf}]/u;

/** Erros por campo, com as chaves do `fieldErrors` da API (`whatsapp`, `emailRemetenteNome`, `emailResponderPara`). Vazio = pode salvar. */
export function problemasDoContato(c: ContatoDaConsultoria): Record<string, string> {
  const erros: Record<string, string> = {};
  const whatsapp = c.whatsapp.trim();
  if (erroDoTelefonePais(whatsapp)) erros.whatsapp = 'Informe o WhatsApp com DDD, por exemplo (45) 99999-8888.';
  const nome = c.emailRemetenteNome.trim();
  if (nome && ([...nome].length > NOME_DO_REMETENTE_MAXIMO || PROIBIDO_NO_NOME.test(nome)))
    erros.emailRemetenteNome = `O nome do remetente pode ter até ${NOME_DO_REMETENTE_MAXIMO} caracteres, sem aspas, barra invertida, < nem >.`;
  // O `emailValido` do `@plataforma/web` é mais permissivo que o da API (que também recusa controle e formatação): o 422 da API cai neste campo.
  const responder = c.emailResponderPara.trim();
  if (responder && (responder.length > RESPONDER_PARA_MAXIMO || !emailValido(responder))) erros.emailResponderPara = 'E-mail inválido.';
  return erros;
}

/**
 * "Falar com o treinador" (C3): `https://wa.me/<número>`, aberto fora do app, sem token. O número vem do `GET /eu` do aluno
 * (`whatsappDaConsultoria`): DDD e número sem o 55 (Brasil) ou `+351 912345678` (outro país). `null` = a consultoria não tem
 * número: o botão não aparece. Sem `mensagem` (o caso da Conta) não há texto pronto; com ela, vai no `?text=` (a tela de
 * acesso pausado).
 */
export function linkParaFalarComOTreinador(whatsappDaConsultoria: string | null | undefined, mensagem?: string): string | null {
  return linkDoWhatsApp(whatsappDaConsultoria, mensagem?.trim());
}

/**
 * Texto pronto do "Falar com meu treinador" da tela de acesso pausado sem o mês (pedido do Gustavo em 21/12); com as vencidas,
 * `dominio/acessoPausado.mensagemDoAcessoPausado` acrescenta "a cobrança de 09/2026".
 */
export const MENSAGEM_DO_ACESSO_PAUSADO = 'Oi! Meu acesso está pausado e quero regularizar.';

/** Endereço simples, sem nada que mude o `mailto:` (`?`, `&`, `#`, espaço, vírgula para outro destinatário). */
const ENDERECO_SIMPLES = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

/**
 * Contato da tela de acesso pausado: o WhatsApp da consultoria com a mensagem pronta; sem número válido, o e-mail de contato
 * (`emailDaConsultoria` do `GET /eu`) como `mailto:`; sem nenhum dos dois, `null` (a tela só não oferece contato).
 */
export type ContatoDoAcessoPausado =
  | { tipo: 'whatsapp'; link: string }
  | { tipo: 'email'; email: string; link: string };

export function contatoDoAcessoPausado(
  whatsappDaConsultoria: string | null | undefined,
  emailDaConsultoria: string | null | undefined,
  mensagem: string = MENSAGEM_DO_ACESSO_PAUSADO,
): ContatoDoAcessoPausado | null {
  const whatsapp = linkParaFalarComOTreinador(whatsappDaConsultoria, mensagem);
  if (whatsapp) return { tipo: 'whatsapp', link: whatsapp };
  const email = emailDaConsultoria?.trim();
  return email && ENDERECO_SIMPLES.test(email) ? { tipo: 'email', email, link: `mailto:${email}` } : null;
}
