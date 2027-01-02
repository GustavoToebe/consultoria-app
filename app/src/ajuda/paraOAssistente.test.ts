import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { FRASE_DO_CICLO, FRASE_DO_LEMBRETE_DIARIO, GUIAS, secoesDoGuia } from './conteudo';
import { topicosDoAssistente } from './paraOAssistente';

const gerado = JSON.parse(readFileSync(resolve(__dirname, '../../../api/src/main/resources/ajuda/ajuda-do-assistente.json'), 'utf8'));

describe('Ajuda do assistente (espelho na API)', () => {
  it('está em dia com o conteudo.ts (se falhar: node scripts/guias/gerar-ajuda-do-assistente.mjs)', () => {
    expect(gerado).toEqual({ frasesDoCiclo: [FRASE_DO_CICLO, FRASE_DO_LEMBRETE_DIARIO], topicos: topicosDoAssistente(GUIAS) });
  });

  it('marca o que depende de recurso da instalação', () => {
    const requer = (titulo: string) => topicosDoAssistente(GUIAS).find((t) => t.titulo === titulo)?.requer;
    expect(requer('Google Agenda')).toBe('googleAgenda');
    expect(requer('Domínio de e-mail')).toBe('dominioDeEmail');
    expect(requer('Ciclo menstrual')).toBe('ciclo');
    expect(requer('Avisos enviados pelo WhatsApp')).toBe('whatsapp');
    expect(requer('O prazo de 24 horas')).toBe('whatsappConversas');
    expect(requer('Créditos')).toBe('agente');
    expect(requer('Gamificação')).toBeUndefined();
  });

  it('a tela da Ajuda só mostra o tópico do recurso ligado', () => {
    const titulos = (recursos?: { googleAgenda?: boolean; dominioDeEmail?: boolean; whatsapp?: boolean; whatsappConversas?: boolean }) =>
      secoesDoGuia(GUIAS.treinador, true, true, true, true, true, true, recursos).flatMap((s) => s.itens.map((i) => i.titulo));
    for (const titulo of ['Google Agenda', 'Domínio de e-mail', 'Avisos enviados pelo WhatsApp']) expect(titulos()).not.toContain(titulo);
    expect(titulos({ googleAgenda: true, dominioDeEmail: true, whatsapp: true })).toEqual(expect.arrayContaining(['Google Agenda', 'Domínio de e-mail', 'Avisos enviados pelo WhatsApp']));
    expect(titulos({ googleAgenda: true, dominioDeEmail: true })).toEqual(expect.arrayContaining(['Google Agenda', 'Domínio de e-mail']));
    // Mensagens (WhatsApp): a seção inteira some com a chave desligada.
    const secoes = (whatsappConversas: boolean) => secoesDoGuia(GUIAS.treinador, true, true, true, true, true, true, { whatsappConversas }).map((s) => s.id);
    expect(secoes(false)).not.toContain('mensagens');
    expect(secoes(true)).toContain('mensagens');
  });

  it('o ciclo da aluna, no guia do treinador, some inteiro com o módulo desligado', () => {
    const doTreinador = (ciclo: boolean) => secoesDoGuia(GUIAS.treinador, true, true, true, true, true, true, { ciclo }).flatMap((s) => s.itens);
    expect(topicosDoAssistente(GUIAS).find((t) => t.titulo === 'Ciclo menstrual da aluna')?.requer).toBe('ciclo');
    expect(doTreinador(true).map((i) => i.titulo)).toContain('Ciclo menstrual da aluna');
    expect(doTreinador(false).map((i) => i.texto).join('\n')).not.toMatch(/fases do ciclo|ciclo menstrual/i);
  });
});
