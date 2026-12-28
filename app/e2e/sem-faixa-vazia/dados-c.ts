import type { RespostasApi } from '../api-falsa';
import { regrasDaEquipe } from '../regrasDaGamificacao';
import { resposta as respostaDasRegras } from '../regras-de-atencao-falsas';

/** Respostas da API falsa de cada item de Configurações (id do catálogo), onde o item carrega dados. Só dados fictícios. */
export const DADOS_DOS_ITENS: Record<string, RespostasApi> = {
  'regras-de-atencao': { 'GET /regras-de-atencao': { corpo: respostaDasRegras() } },
  gamificacao: { 'GET /consultoria/gamificacao/regras': { corpo: regrasDaEquipe({ FERRO: [{ id: 'a1', nome: 'Pessoa Um', xp: 30 }], BRONZE: [{ id: 'a2', nome: 'Pessoa Dois', xp: 300 }] }, 1) } },
  reengajamento: { 'GET /reengajamento/configuracao': { corpo: { ligado: true, dias: 7, texto: 'Oi, {primeiro_nome}! Sentimos sua falta.', versao: 1 } } },
};
