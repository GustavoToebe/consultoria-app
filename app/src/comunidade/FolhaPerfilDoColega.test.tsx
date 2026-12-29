/* eslint-disable @typescript-eslint/no-require-imports */
import { ErroApi } from '@plataforma/web';
import type { ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { obterPerfilDaComunidade } from '../api/comunidade';
import type { PerfilDaComunidade } from '../api/comunidadeTipos';
import { FolhaPerfilDoColega } from './FolhaPerfilDoColega';

/** A folha com as regras de verdade e as peças de UI trocadas por nós simples: estados, reservado, offline e "Editar meu perfil". */
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('lucide-react-native', () => new Proxy({} as Record<string | symbol, unknown>, { get: (alvo, nome) => (alvo[nome] ??= () => null) }));
jest.mock('../ui/Emblema', () => ({ Emblema: () => null }));
jest.mock('../ui/Patente', () => ({ Patente: () => null }));
jest.mock('./EloComBrilho', () => ({ EloComBrilho: () => null }));
jest.mock('../api/comunidade', () => ({ obterPerfilDaComunidade: jest.fn(), baixarFotoDoColega: jest.fn() }));
jest.mock('../aluno/AvisoDoPerfil', () => ({ CHAVE_DO_MEU_PERFIL: 'meu-perfil' }));
jest.mock('../aluno/MapaDeTreinos', () => ({ MapaDeTreinos: () => require('react').createElement(require('react-native').Text, null, 'Mapa dos treinos') }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, modo: 'CLARO', variante: 'claro' }) }));
jest.mock('../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => 'kg' }));
jest.mock('../ui/Folha', () => ({
  Folha: ({ visivel, children }: { visivel: boolean; children?: ReactNode }) =>
    (visivel ? require('react').createElement(require('react-native').View, null, children) : null),
}));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto) }));
jest.mock('../ui/Estados', () => {
  const { createElement } = require('react');
  const { Pressable, Text, View } = require('react-native');
  return {
    Alerta: ({ texto, children }: { texto: string; children?: ReactNode }) => createElement(View, null, createElement(Text, null, texto), children),
    Vazio: ({ texto }: { texto: string }) => createElement(Text, null, texto),
    MensagemErro: ({ tentarDeNovo }: { tentarDeNovo?: () => void }) => createElement(Pressable, { accessibilityLabel: 'Tentar de novo', onPress: tentarDeNovo }),
  };
});
jest.mock('../ui/Esqueleto', () => ({ Esqueleto: () => require('react').createElement(require('react-native').Text, null, 'carregando') }));
jest.mock('../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: ({ children }: { children?: ReactNode }) => children }));
jest.mock('../ui/FotoDePerfil', () => ({ IniciaisDePerfil: () => null, FotoDePerfil: () => null }));
jest.mock('./FotoDoColega', () => {
  const { createElement, Fragment } = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    fotoDoColega: jest.fn(),
    FotoDoColega: ({ temFoto, aoAbrir }: { temFoto: boolean; aoAbrir?: () => void }) => createElement(Fragment, null,
      createElement(Text, null, temFoto ? 'foto' : 'iniciais'), aoAbrir ? createElement(Pressable, { accessibilityLabel: 'Ver foto', onPress: aoAbrir }) : null),
  };
});
jest.mock('../ui/RedesSociais', () => ({
  RedesSociais: ({ redes, de }: { redes: { rede: string; url: string }[]; de?: string }) =>
    require('react').createElement(require('react-native').Text, null, redes.map((r) => `Abrir ${r.rede} de ${de}: ${r.url}`).join(' | ')),
}));
jest.mock('../fotos/VisualizadorDeImagens', () => ({
  VisualizadorDeImagens: ({ titulo }: { titulo: string }) => require('react').createElement(require('react-native').Text, null, `Visualizador: ${titulo}`),
}));

const obter = obterPerfilDaComunidade as jest.Mock;
const VISIVEL: PerfilDaComunidade = {
  autorId: 'u2', nome: 'Aluno (Fictí)', ehVoce: false, reservado: false, treinosConcluidos: 8, patente: { codigo: 'FERRO', nome: 'Ferro', divisao: 2, inicio: 80, proximo: 160 },
  conquistas: [{ tipo: 'PRIMEIRO_TREINO', titulo: 'Primeiro treino', descricao: 'Concluiu o primeiro treino.', familia: 'PRESENCA', grau: 1, raridade: 'COMUM' }],
  destaques: [], cor: 'LARANJA', moldura: 'SIMPLES', temFoto: true,
  atividade: { diasTreinadosUltimos30: [], ultimasConquistas: [] }, maisFortes: [{ exercicio: 'Supino reto', carga: 60 }], recordes: [{ exercicio: 'Supino reto', carga: 60 }],
};
const RESERVADO: PerfilDaComunidade = { autorId: 'u2', nome: 'Aluno', ehVoce: false, reservado: true };

const folha = (autorId: string | null, online = true) => <FolhaPerfilDoColega autorId={autorId} online={online} aoFechar={() => undefined} />;
const textos = (r: ReactTestRenderer) =>
  r.root.findAll((n) => String(n.type) === 'Text').map((n) => [n.props.children].flat().join('')).filter(Boolean);
const botao = (r: ReactTestRenderer, rotulo: string) => r.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function')[0];
const abrir = async (autorId: string | null, online = true) => {
  let r!: ReactTestRenderer;
  await act(async () => { r = create(folha(autorId, online)); });
  return r;
};

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { obter.mockReset(); mockPush.mockReset(); });

it('medalhas de campeonato dizem a colocação em texto; sem medalha, o bloco não aparece', async () => {
  obter.mockResolvedValueOnce({ ...VISIVEL, medalhas: [
    { titulo: 'Supino de janeiro', data: '2027-02-01', posicao: 1, categoria: 'FEMININO' }, { titulo: 'Barra fixa', data: '2027-03-01', posicao: 3, categoria: 'GERAL' },
  ] });
  expect(textos(await abrir('u2'))).toEqual(expect.arrayContaining([
    'Medalhas de campeonato', '1º lugar · Supino de janeiro', 'Feminino', '01/02/2027', '3º lugar · Barra fixa', '01/03/2027',
  ]));
  obter.mockResolvedValueOnce(VISIVEL);
  expect(textos(await abrir('u2'))).not.toContain('Medalhas de campeonato');
});

it('perfil visível: elo, treinos, insígnias, recordes em kg e a foto pedida só com `temFoto`', async () => {
  obter.mockResolvedValueOnce(VISIVEL);
  const r = await abrir('u2');
  expect(obter).toHaveBeenCalledWith('u2');
  const t = textos(r);
  expect(t).toEqual(expect.arrayContaining(['Aluno (Fictí)', 'Ferro II', '8', 'Treinos', 'Mais fortes', 'Primeiro treino', 'Supino reto', 'foto']));
  expect(t.some((x) => /60\s*kg/.test(x))).toBe(true);
  expect(t).not.toContain('Você');
  expect(t).not.toContain('Mapa dos treinos');
  // Fora do ranking (ou quem olha está fora): a API não manda XP nem posição.
  expect(t.some((x) => /XP|no ranking/.test(x))).toBe(false);
  expect(botao(r, 'Ver todos os recordes (1)')).toBeUndefined();
  expect(botao(r, 'Editar meu perfil')).toBeUndefined();
});

it('no ranking: posição ao lado do elo e os três números; "Ver todos os recordes" abre a lista inteira', async () => {
  const recordes = [{ exercicio: 'Leg press', carga: 200 }, { exercicio: 'Supino reto', carga: 60 }];
  obter.mockResolvedValueOnce({ ...VISIVEL, ranking: { periodo: 'MES', xp: 1240, posicao: 3 }, semanasSeguidas: 1, maisFortes: [recordes[1]], recordes });
  const r = await abrir('u2');
  expect(textos(r)).toEqual(expect.arrayContaining(['3º no ranking', '1.240', 'XP no mês', '1', 'Semana seguida', '8', 'Treinos']));
  expect(textos(r)).not.toContain('Leg press');
  await act(async () => { botao(r, 'Ver todos os recordes (2)').props.onPress(); });
  expect(textos(r)).toContain('Leg press');
  await act(async () => { botao(r, 'Ocultar os outros recordes').props.onPress(); });
  expect(textos(r)).not.toContain('Leg press');
});

it('redes (V129): aparecem com o nome do colega só quando a API manda; tocar na foto abre o visualizador', async () => {
  obter.mockResolvedValueOnce({ ...VISIVEL, redes: { instagram: 'aluno.ficticio', tiktok: null, youtube: 'https://www.youtube.com/@canalficticio' } });
  const r = await abrir('u2');
  expect(textos(r)).toContain('Abrir instagram de Aluno (Fictí): https://www.instagram.com/aluno.ficticio | Abrir youtube de Aluno (Fictí): https://www.youtube.com/@canalficticio');
  await act(async () => { botao(r, 'Ver foto').props.onPress(); });
  expect(textos(r)).toContain('Visualizador: Foto de Aluno (Fictí)');

  obter.mockResolvedValueOnce(VISIVEL);
  expect(textos(await abrir('u3')).some((x) => x.startsWith('Abrir '))).toBe(false);
  // No próprio perfil a API sempre manda as redes do dono; a fileira não aparece (diria que os colegas veem).
  obter.mockResolvedValueOnce({ ...VISIVEL, ehVoce: true, redes: { instagram: 'aluno.ficticio' } });
  expect(textos(await abrir('u4')).some((x) => x.startsWith('Abrir '))).toBe(false);
});

it('reservado para outro aluno: só nome e o aviso, nada de elo, foto, insígnia ou recorde', async () => {
  obter.mockResolvedValueOnce(RESERVADO);
  const t = textos(await abrir('u2'));
  expect(t).toEqual(expect.arrayContaining(['Aluno', 'Este aluno reservou o perfil.']));
  for (const fora of ['foto', 'iniciais', 'Insígnias', 'Mais fortes', 'Atividade recente']) expect(t).not.toContain(fora);
  expect(t.some((x) => x.startsWith('Ferro'))).toBe(false);
});

it('o próprio aluno, mesmo reservado, vê tudo e o atalho leva ao cartão da Conta', async () => {
  obter.mockResolvedValueOnce({ ...VISIVEL, ehVoce: true, reservado: true });
  const fechar = jest.fn();
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<FolhaPerfilDoColega autorId="u2" online aoFechar={fechar} />); });
  expect(textos(r)).toEqual(expect.arrayContaining(['Mapa dos treinos', 'Você', 'Ferro II', 'Seu perfil está reservado: os colegas veem só o seu nome.']));
  await act(async () => { botao(r, 'Editar meu perfil').props.onPress(); });
  expect(fechar).toHaveBeenCalled();
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/aluno/conta', params: { secao: 'meu-perfil' } });
});

it('404 é "Perfil não encontrado." sem tentar de novo; 429 tem o texto fixo e tenta de novo', async () => {
  obter.mockRejectedValueOnce(new ErroApi(404, 'Perfil não encontrado.', 'NAO_ENCONTRADO'));
  const r = await abrir('u2');
  expect(textos(r)).toContain('Perfil não encontrado.');
  expect(botao(r, 'Tentar de novo')).toBeUndefined();

  obter.mockRejectedValueOnce(new ErroApi(429, 'Muitas.', 'LIMITE'));
  await act(async () => { r.update(folha('u3')); });
  expect(textos(r)).toContain('Muitos perfis abertos em pouco tempo. Espere alguns minutos e tente de novo.');
  obter.mockResolvedValueOnce(VISIVEL);
  await act(async () => { botao(r, 'Tentar de novo').props.onPress(); });
  expect(textos(r)).toContain('Ferro II');
});

it('sem internet diz isso e não mostra o que já tinha lido; na volta lê de novo', async () => {
  obter.mockResolvedValueOnce(VISIVEL);
  const r = await abrir('u2');
  expect(textos(r)).toContain('Ferro II');

  await act(async () => { r.update(folha('u2', false)); });
  expect(textos(r)).toEqual(['Sem conexão. O perfil aparece quando o aparelho voltar a ter internet.']);

  let responder!: (p: PerfilDaComunidade) => void;
  obter.mockReturnValueOnce(new Promise((ok) => { responder = ok; }));
  await act(async () => { r.update(folha('u2', true)); });
  expect(obter).toHaveBeenCalledTimes(2);
  // Enquanto a leitura nova não chega, nada do perfil antigo.
  expect(textos(r)).toEqual(['carregando']);
  await act(async () => { responder({ ...VISIVEL, patente: { codigo: 'BRONZE', nome: 'Bronze', divisao: 3, inicio: 250, proximo: 410 } }); });
  expect(textos(r)).toContain('Bronze III');
});
