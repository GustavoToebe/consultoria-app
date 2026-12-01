import { linkParaFalarComOTreinador } from './contatoDaConsultoria';
import { NOME_DA_REDE, redesDoAluno, rotuloCurto, type MarcaDoBotao, type RedeSocialDoAluno } from './redesSociais';

/**
 * Cartão "Redes sociais" da ficha do aluno (lote 01/12, item 12): uma linha por rede com o identificador visível, tocável
 * para abrir o perfil e com "Copiar". Monta-se sobre `redesDoAluno` (só link https seguro; Instagram e TikTok viram link
 * pelo usuário) e o WhatsApp sobre o telefone (`linkParaFalarComOTreinador`, o mesmo `wa.me` do botão da linha Telefone).
 * O WhatsApp entra no cartão só quando há alguma rede; sem rede ele fica na linha do telefone, como antes (26/11).
 */

export const NENHUMA_REDE = 'Nenhuma rede informada';

export interface LinhaDeRede {
  marca: MarcaDoBotao;
  /** "Instagram", "WhatsApp": o rótulo da linha. */
  nome: string;
  /** O que aparece: "@usuario", o host e caminho de um link sem usuário, ou o telefone como a ficha o mostra. */
  identificador: string;
  /** O link que abre fora do app (https, sem token). */
  url: string;
  /** O que o "Copiar" põe na área de transferência: o @ ou o telefone; sem @, o link inteiro (o identificador corta a busca). */
  copiar: string;
}

export function redesDaFicha(aluno: Partial<Record<RedeSocialDoAluno, string | null>> & { telefone?: string | null }): {
  linhas: LinhaDeRede[];
  /** `true` = o WhatsApp mora no cartão e sai da linha do telefone. */
  whatsappNoCartao: boolean;
} {
  const redes = redesDoAluno(aluno).links.map(({ rede, url }): LinhaDeRede => {
    const identificador = rotuloCurto(rede, url);
    return { marca: rede, nome: NOME_DA_REDE[rede], identificador, url, copiar: identificador.startsWith('@') ? identificador : url };
  });
  if (!redes.length) return { linhas: [], whatsappNoCartao: false };
  const telefone = aluno.telefone?.trim();
  const whatsapp = telefone ? linkParaFalarComOTreinador(telefone) : null;
  return {
    linhas: whatsapp && telefone ? [{ marca: 'whatsapp', nome: 'WhatsApp', identificador: telefone, url: whatsapp, copiar: telefone }, ...redes] : redes,
    whatsappNoCartao: true,
  };
}

/** Nome acessível da linha tocável: "Instagram, @usuario, abre em nova aba" (no celular, o aplicativo ou o navegador). */
export const nomeDaLinhaDeRede = (linha: LinhaDeRede, web: boolean): string =>
  `${linha.nome}, ${linha.identificador}, ${web ? 'abre em nova aba' : 'abre o aplicativo ou o navegador'}`;
