import type { Marca } from '../api/tipos';
import type { OpcoesPdf } from '../dominio/configuracaoPdf';
import { DOCUMENTOS_DO_PDF, type DocumentoDoPdf } from '../dominio/secoesDoPdf';
import { EXEMPLO_DO_DOCUMENTO } from './exemplos';
import { cssDaPrevia } from './html';
import type { ContatoDoPdf } from './secoes';

/** Seções, texto livre e rodapé (N2 e N3) nos seis geradores de verdade, com os documentos de exemplo. */

const emitidoEm = new Date('2026-10-11T19:30:00Z');
const contato: ContatoDoPdf = { whatsapp: '(45) 99999-8888', redes: { instagram: 'https://www.instagram.com/consultoria.exemplo' } };
const gerar = (doc: DocumentoDoPdf, opcoesPdf?: OpcoesPdf, c: ContatoDoPdf | undefined = contato) => {
  const marca: Marca = { id: 'm', nome: 'Consultoria de Exemplo', corPrimaria: '#C62828', fonteTitulo: 'METAL', temaPadrao: 'ESCURO', logoUrl: null, temaPdf: 'CLASSICO', opcoesPdf };
  return EXEMPLO_DO_DOCUMENTO[doc](marca, emitidoEm, null, c);
};
/** Em que ordem os trechos aparecem no documento (todos têm de existir). */
const emOrdem = (corpo: string, trechos: string[]) => {
  const onde = trechos.map((t) => corpo.indexOf(t));
  expect(onde.every((i) => i >= 0)).toBe(true);
  expect(onde).toEqual([...onde].sort((a, b) => a - b));
};

describe.each(DOCUMENTOS_DO_PDF)('%s', (doc) => {
  it('sem opções: nem rodapé próprio, nem texto livre, nem regra de CSS deles', () => {
    const d = gerar(doc);
    expect(d.corpo + d.css).not.toMatch(/da-consultoria|texto-livre|nova-pagina/);
  });

  it('texto livre: no lugar dele, com negrito, quebra de linha e o HTML escapado', () => {
    const textoLivre = 'Recado **importante**\n<b>x</b>';
    const recado = '<div class="bloco texto-livre">Recado <strong>importante</strong><br>&lt;b&gt;x&lt;/b&gt;</div>';
    const noFim = gerar(doc, { [doc]: { textoLivre } }).corpo;
    expect(noFim).toContain(recado);
    const noComeco = gerar(doc, { [doc]: { textoLivre, ordem: ['TEXTO'] } }).corpo;
    expect(noComeco.indexOf(recado)).toBeLessThan(noFim.indexOf(recado));
    expect(gerar(doc, { [doc]: { textoLivre: ' \n ' } }).corpo).toBe(gerar(doc).corpo);
  });

  it('rodapé: texto, WhatsApp, redes e data, no fim do documento; sem o contato, só o que existe', () => {
    const rodape = { texto: 'Atendimento de **segunda a sexta**', whatsapp: true, redes: true, emissao: true };
    const { corpo } = gerar(doc, { rodape });
    const fim = corpo.slice(corpo.lastIndexOf('<div class="rodape da-consultoria">'));
    emOrdem(fim, ['Atendimento de <strong>segunda a sexta</strong>', 'WhatsApp: <a href="https://wa.me/5545999998888">', 'Instagram: <a href="https://www.instagram.com/consultoria.exemplo">', 'Emitido em 11/10/2026']);
    const semContato = gerar(doc, { rodape: { whatsapp: true, redes: true } }, {}).corpo;
    expect(semContato).toBe(gerar(doc).corpo);
  });

  it('opção inválida na gravação não quebra o documento: sai como o padrão', () => {
    const hostil = { [doc]: { ordem: ['<script>'], ocultas: ['TEXTO', 'NADA'], textoLivre: 7 }, rodape: { texto: ['x'], emissao: 'sim' } } as unknown as OpcoesPdf;
    expect(gerar(doc, hostil)).toEqual(gerar(doc));
  });
});

describe('cada seção que se esconde some, e só ela', () => {
  const MARCAS: Partial<Record<DocumentoDoPdf, Record<string, string>>> = {
    treino: { GLOSSARIO: 'Como ler', INSTRUCOES: 'Instruções' },
    // Medicação e ergogênicos ficam de fora: o exemplo não traz (o app não sugere nada desse assunto); o caso é o de `pdf.test`.
    dieta: { IDENTIFICACAO: 'class="id"', SUPLEMENTOS: 'suplementação', PESO: 'acompanhamento de peso' },
    cargas: { RESUMO: 'class="resumo"' },
    avaliacaoFisica: { GRAFICO: '<img', OBSERVACOES: 'Observações' },
  };
  const casos = Object.entries(MARCAS).flatMap(([doc, secoes]) => Object.entries(secoes).map(([id, trecho]) => [doc as DocumentoDoPdf, id, trecho, Object.values(secoes)] as const));
  it.each(casos)('%s sem %s', (doc, id, trecho, todos) => {
    const tem = (corpo: string, t: string) => corpo.toLowerCase().includes(t.toLowerCase());
    const antes = gerar(doc).corpo;
    expect(tem(antes, trecho)).toBe(true);
    const depois = gerar(doc, { [doc]: { ocultas: [id] } } as OpcoesPdf).corpo;
    expect(tem(depois, trecho)).toBe(false);
    for (const outro of todos.filter((t) => t !== trecho)) expect(tem(depois, outro)).toBe(true);
  });
});

describe('treino', () => {
  const COMECO_DAS_SESSOES = '<th style="width:25%">Dia</th>';
  const exercicios = (corpo: string) => corpo.match(/<div class="serie">/g)?.length;

  it('a ordem escolhida é a do PDF', () => {
    const { corpo } = gerar('treino', { treino: { ordem: ['INSTRUCOES', 'GLOSSARIO', 'SESSOES'] } });
    emOrdem(corpo, ['<h2>Instruções', '<h2>Como ler', COMECO_DAS_SESSOES]);
  });

  it('sem a tabela da semana, as sessões continuam', () => {
    const padrao = gerar('treino').corpo;
    const sem = gerar('treino', { treino: { tabelaDaSemana: false } }).corpo;
    expect(padrao).toContain(COMECO_DAS_SESSOES);
    expect(sem).not.toContain(COMECO_DAS_SESSOES);
    expect(exercicios(sem)).toBe(exercicios(padrao));
  });

  it('nova página por sessão: a quebra é CSS do código e a prévia a marca', () => {
    const d = gerar('treino', { treino: { paginaPorSessao: true } });
    expect((d.corpo.match(/nova-pagina/g) ?? []).length).toBeGreaterThan(1);
    expect(exercicios(d.corpo)).toBe(exercicios(gerar('treino').corpo));
    expect(d.css).toContain('.doc .nova-pagina { break-before: page;');
    expect(cssDaPrevia(d.css, 'k')).toContain('Nova página no PDF');
    expect(cssDaPrevia(gerar('treino').css, 'k')).not.toContain('Nova página no PDF');
  });
});

it('dieta: a lista de compras acompanha a ordem e só existe no detalhado', () => {
  const simples = gerar('dieta').corpo;
  expect(simples.toLowerCase()).not.toContain('lista de compras');
  const { corpo } = gerar('dieta', { dieta: { formaPadrao: 'DETALHADO', ordem: ['LISTA', 'REFEICOES'] } });
  emOrdem(corpo.toLowerCase(), ['lista de compras', 'refeição']);
});
