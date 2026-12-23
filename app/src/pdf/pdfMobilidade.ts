import type { Marca } from '../api/tipos';
import type { ConteudoMobilidade, SecaoMobilidade } from '../dominio/mobilidade';
import { tituloDoPlano } from '../dominio/tituloDoPlano';
import { cabecalhoDoPdf, cssBase, esc, escLinhas, link, valoresDoPdf, type Documento } from './html';
import { cssDasSecoes, rodapeDaConsultoria, secoesMontadas, type ContatoDoPdf } from './secoes';

export interface DadosPdfMobilidade {
  marca: Marca;
  logoDataUri: string | null;
  aluno: string;
  titulo: string;
  /** Número da versão publicada; `null` = rascunho (sai marcado). */
  versao: number | null;
  conteudo: ConteudoMobilidade;
  rodapePdf: string | null;
  emitidoEm: Date;
  /** WhatsApp e redes da consultoria para o rodapé (`pdf/secoes`); só saem se ela ligou. */
  contato?: ContatoDoPdf;
}

function blocoSecao(s: SecaoMobilidade): string {
  const linhas = s.itens
    .map((i) => {
      // Observação do item: texto secundário abaixo da prescrição; vazia ou nula não gera linha.
      const obs = i.observacao?.trim();
      return `<tr>
<td><strong>${esc(i.nome.trim() || '—')}</strong></td>
<td>${i.prescricao.trim() ? escLinhas(i.prescricao) : '—'}${obs ? `<div class="pequeno">${escLinhas(obs)}</div>` : ''}</td>
<td>${link(i.videoUrl, 'Vídeo')}</td>
</tr>`;
    })
    .join('');
  // Seção curta fica inteira numa página; o título nunca sobra sozinho.
  return `<section class="${s.itens.length <= 8 ? 'bloco' : ''}">
<h2>${esc(s.titulo.trim() || 'Mobilidade')}</h2>
<table><thead><tr><th style="width:38%">Exercício</th><th>Prescrição</th><th style="width:9%">Vídeo</th></tr></thead>
<tbody>${linhas}</tbody></table>
</section>`;
}

/** PDF da mobilidade: orientações e, por seção, a tabela de exercícios com prescrição e só o link do vídeo. */
export function documentoMobilidade(d: DadosPdfMobilidade): Documento {
  const c = d.conteudo;
  const valores = valoresDoPdf(d.marca);
  const titulo = tituloDoPlano(d.titulo, 'mobilidade', d.aluno);
  const corpo = [
    cabecalhoDoPdf({
      marca: d.marca,
      logoDataUri: d.logoDataUri,
      documento: 'Mobilidade',
      titulo,
      versao: d.versao,
      aluno: d.aluno,
      emitidoEm: d.emitidoEm,
    }),
    ...secoesMontadas('mobilidade', valores, {
      ORIENTACOES: c.orientacoes.trim() ? `<div class="suave">${escLinhas(c.orientacoes)}</div>` : '',
      SECOES: c.secoes.filter((s) => s.itens.length).map(blocoSecao).join('\n'),
    }).map((s) => s.html),
    (d.rodapePdf?.trim() ? `<div class="rodape">${esc(d.rodapePdf)}</div>` : '') + rodapeDaConsultoria(valores, d.emitidoEm, d.contato),
  ].join('\n');
  return { titulo: `Mobilidade - ${d.aluno} - ${titulo}`, css: cssBase(d.marca.corPrimaria, d.marca.temaPdf, d.marca.opcoesPdf) + cssDasSecoes('mobilidade', valores), corpo };
}
