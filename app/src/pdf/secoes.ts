import type { ConsultoriaResponse, RedeDaConsultoria } from '../api/tipos';
import type { ValoresPdf } from '../dominio/configuracaoPdf';
import { dataHoraParaTela } from '../dominio/formatos';
import { NOME_DA_REDE, redesPreenchidas, rotuloCurto } from '../dominio/redesSociais';
import { secoesVisiveis, type DocumentoDoPdf, type SecaoDe } from '../dominio/secoesDoPdf';
import { formatarTelefoneComPais, linkDoWhatsApp } from '../dominio/telefone';
import { esc } from './html';
import { htmlFormatadoNoPdf } from './textoFormatadoNoPdf';

/**
 * Seções e rodapé dos seis documentos (N2 e N3 de `docs/planos/documentos-pdf-motor.md`). O gerador monta o HTML de cada
 * seção como sempre e entrega aqui o mapa; a consultoria escolhe a ordem, o que esconde, o texto livre e o rodapé. Tudo do
 * usuário passa por `esc()`, e sem nenhuma opção o documento sai igual ao de antes (nem o CSS ganha regra).
 */

/** Contato da consultoria para o rodapé: quem gera traz (o treinador, da consultoria; o aluno, da sessão). Nunca vai na marca pública. */
export interface ContatoDoPdf {
  whatsapp?: string | null;
  redes?: Partial<Record<RedeDaConsultoria, string | null>> | null;
}

/** O da consultoria lida pelo treinador (`GET /consultoria`). */
export const contatoDaEquipe = (c: Pick<ConsultoriaResponse, 'whatsapp' | 'redesSociais'>): ContatoDoPdf => ({ whatsapp: c.whatsapp, redes: c.redesSociais });

/** O HTML de cada seção que o gerador monta (`''` = sem conteúdo); o texto livre é daqui. */
export type HtmlDasSecoes<D extends DocumentoDoPdf> = Record<Exclude<SecaoDe<D>, 'TEXTO'>, string>;

/** As seções à vista, na ordem da consultoria, com o texto livre no lugar dele. */
export function secoesMontadas<D extends DocumentoDoPdf>(documento: D, valores: ValoresPdf, html: HtmlDasSecoes<D>): { id: SecaoDe<D>; html: string }[] {
  const texto = valores[documento].textoLivre.trim();
  const daSecao: Partial<Record<string, string>> = { ...html, TEXTO: texto ? `<div class="bloco texto-livre">${htmlFormatadoNoPdf(texto)}</div>` : undefined };
  return secoesVisiveis(documento, valores).flatMap((id) => {
    const trecho = daSecao[id];
    return trecho === undefined ? [] : [{ id, html: trecho }];
  });
}

/** O rodapé da consultoria: o texto dela e, embaixo, WhatsApp, redes e a data. `''` sem nada ligado ou sem o dado. */
export function rodapeDaConsultoria({ rodape }: ValoresPdf, emitidoEm: Date, contato?: ContatoDoPdf): string {
  const whatsapp = rodape.whatsapp ? linkDoWhatsApp(contato?.whatsapp) : null;
  const linha = [
    ...(whatsapp ? [`WhatsApp: <a href="${esc(whatsapp)}">${esc(formatarTelefoneComPais(contato?.whatsapp ?? ''))}</a>`] : []),
    ...(rodape.redes ? redesPreenchidas(contato?.redes).map(({ rede, url }) => `${NOME_DA_REDE[rede]}: <a href="${esc(url)}">${esc(rotuloCurto(rede, url))}</a>`) : []),
    ...(rodape.emissao ? [`Emitido em ${esc(dataHoraParaTela(emitidoEm.toISOString()))}`] : []),
  ].join(' · ');
  const texto = rodape.texto.trim();
  const partes = [...(texto ? [`<div>${htmlFormatadoNoPdf(texto)}</div>`] : []), ...(linha ? [`<div>${linha}</div>`] : [])];
  return partes.length ? `<div class="rodape da-consultoria">${partes.join('')}</div>` : '';
}

/** Regras do que as opções acrescentam, só quando acrescentam: no padrão, `''`. */
export function cssDasSecoes(documento: DocumentoDoPdf, valores: ValoresPdf): string {
  const { texto, emissao, whatsapp, redes } = valores.rodape;
  return [
    valores[documento].textoLivre.trim() ? '.doc .texto-livre { margin-top: 10pt; margin-bottom: 10pt; overflow-wrap: anywhere; }\n' : '',
    // Embaixo de uma nota que o documento já tem, os dois rodapés são um só: uma linha em cima, não duas.
    texto.trim() || emissao || whatsapp || redes ? '.doc .da-consultoria { overflow-wrap: anywhere; }\n.doc .rodape + .da-consultoria { border-top: 0; margin-top: 2pt; padding-top: 0; }\n' : '',
    documento === 'treino' && valores.treino.paginaPorSessao ? '.doc .nova-pagina { break-before: page; page-break-before: always; }\n' : '',
  ].join('');
}
