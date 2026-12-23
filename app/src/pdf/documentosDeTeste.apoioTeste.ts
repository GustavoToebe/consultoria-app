import type { Marca } from '../api/tipos';
import type { DocumentoDoPdf } from '../dominio/secoesDoPdf';
import { EXEMPLO_DO_DOCUMENTO } from './exemplos';
import type { Documento } from './html';

/** Apoio de teste: os seis documentos dos PDFs com dados 100% fictícios (os mesmos da prévia), cada um pelo gerador de verdade. */
const emitidoEm = new Date('2026-10-11T19:30:00Z');
export const CONTATO_DE_TESTE = { whatsapp: '(45) 99999-8888', redes: { instagram: 'https://www.instagram.com/consultoria.exemplo', site: 'https://consultoria.example/planos' } };
const gerador = (documento: DocumentoDoPdf) => (m: Marca) => EXEMPLO_DO_DOCUMENTO[documento](m, emitidoEm, null, CONTATO_DE_TESTE);

export const GERADORES_DE_TESTE: Record<string, (m: Marca) => Documento> = {
  treino: gerador('treino'),
  dieta: gerador('dieta'),
  mobilidade: gerador('mobilidade'),
  cargas: gerador('cargas'),
  'lista de compras': gerador('listaDeCompras'),
  'avaliação física': gerador('avaliacaoFisica'),
};
