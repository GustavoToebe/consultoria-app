import type { RespostasApi } from '../api-falsa';
import { resposta as respostaDasRegras } from '../regras-de-atencao-falsas';

/** Respostas da API falsa de cada item de Configurações (id do catálogo), onde o item carrega dados. Só dados fictícios. */
export const DADOS_DOS_ITENS: Record<string, RespostasApi> = {
  'regras-de-atencao': { 'GET /regras-de-atencao': { corpo: respostaDasRegras() } },
  reengajamento: { 'GET /reengajamento/configuracao': { corpo: { ligado: true, dias: 7, texto: 'Oi, {primeiro_nome}! Sentimos sua falta.', versao: 1 } } },
};
