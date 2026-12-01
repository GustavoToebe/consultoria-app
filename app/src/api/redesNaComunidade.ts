import type { MeusDadosRequest, MeusDadosResponse, RedeDaConsultoria } from './tipos';

/**
 * Contrato das redes do aluno no perfil da Comunidade (V129, 01/12). Arquivo à parte porque `tipos.ts` é do coordenador:
 * na integração, `mostrarRedesNaComunidade?: boolean` entra em `MeusDadosResponse` e em `MeusDadosRequest` e estes
 * aliases podem sair (quem os usa passa a usar os tipos de lá).
 */

/**
 * `GET /aluno/meus-dados` traz se outro aluno vê as redes no perfil da Comunidade (desligado por padrão). Opcional no tipo
 * para a resposta antiga continuar valendo (ausente = desligado).
 */
export type MeusDadosComRedesNaComunidade = MeusDadosResponse & { mostrarRedesNaComunidade?: boolean };

/** `PUT /aluno/meus-dados`: o campo é a exceção ao "substitui": ausente mantém a escolha gravada; o app só o manda quando muda. */
export type MeusDadosRequestComRedesNaComunidade = MeusDadosRequest & { mostrarRedesNaComunidade?: boolean };

/**
 * Redes de outro aluno no `GET /aluno/comunidade/perfis/{autorId}` (`redes`), no formato de Meus dados: Instagram e TikTok
 * só o usuário, as outras o link https normalizado; só as preenchidas. Vem só quando o dono ligou a opção e o perfil não
 * está reservado; senão o campo fica ausente. Dado pessoal: nunca em log.
 */
export type RedesDoColega = Partial<Record<Exclude<RedeDaConsultoria, 'x' | 'site'>, string | null>>;
