import type { AlunoDetalhe, ConviteGerado } from '../api/tipos';
import { acessoPorEmail, mensagemDeAcessoNoWhatsApp } from './acessoAoApp';
import { mensagemDoConvite, validadeCurta } from './convitesEmLote';
import { podeAplicarModelo } from './modelos';

/** As partes da folha que abre depois de cadastrar o aluno; cada uma pede a permissão do cartão dela na ficha. */
export interface PartesDeLiberar { acesso: boolean; pacote: boolean; plano: boolean }

/** `null` = nada a oferecer: a folha não abre. */
export function partesDeLiberar({ pode, pagamentosHabilitados }: { pode: (codigo: string) => boolean; pagamentosHabilitados: boolean }): PartesDeLiberar | null {
  const partes = {
    acesso: pode('ALUNO_CONVITE'),
    // O aluno novo não tem pasta: sem poder criar uma, o pacote não teria onde entrar.
    pacote: podeAplicarModelo('PASTA_PLANO', pode) && pode('PASTA_ALTERAR'),
    plano: pagamentosHabilitados && pode('FINANCEIRO_LER') && pode('FINANCEIRO_ALTERAR'),
  };
  return partes.acesso || partes.pacote || partes.plano ? partes : null;
}

/** O que enviar ao aluno: entrar pelo e-mail (acesso liberado) ou o link do convite recém-gerado; `null` = falta gerar o convite. */
export function mensagemParaLiberar(
  aluno: Pick<AlunoDetalhe, 'nome' | 'temAcesso' | 'emailDeAcesso' | 'temSenhaDefinida' | 'acessoDesativadoMotivo'>,
  convite: Pick<ConviteGerado, 'link' | 'expiraEm'> | null, consultoria: string | null | undefined,
): string | null {
  if (acessoPorEmail(aluno).podeEnviarAcesso) {
    return mensagemDeAcessoNoWhatsApp({ nome: aluno.nome, consultoria, email: aluno.emailDeAcesso ?? '', comSenha: aluno.temSenhaDefinida === true });
  }
  return convite ? mensagemDoConvite({ nome: aluno.nome, consultoria, link: convite.link, validade: validadeCurta(convite.expiraEm) ?? '—' }) : null;
}
