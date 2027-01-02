import type { Page, Route } from '@playwright/test';

import type { ativarCiclo } from '../src/api/rotas';
import type { CicloDaAluna, DiaDeCicloApi, EuResponse, MomentoDoCicloApi, RegistroDeCicloApi } from '../src/api/tipos';
import { ALUNO, json } from './api-falsa';
import { sessaoDeAluno } from './aluno';

/** O ciclo da aluna na API falsa, com o estado guardado no teste. Só datas e registros fictícios. */
export const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';

export function hoje(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

export function cicloInicial(): CicloDaAluna {
  return {
    disponivel: true, ativo: false, consentimentoVersaoAtual: 2,
    duracaoHabitual: null, mostrarFases: true, registros: [], dias: [], textosDasFases: null,
    momentos: [], compartilhamento: 'NADA', consentimentoVersao: null, revisaoPendente: false, mostrarConvite: true,
  };
}

export async function rotasDaAluna(page: Page, sexo: 'FEMININO' | 'MASCULINO' | 'OUTRO' | null, ligado = true) {
  const rotas = await sessaoDeAluno(page);
  const eu = (rotas['GET /eu'] as { corpo: EuResponse }).corpo;
  rotas['GET /eu'] = { corpo: { ...eu, cicloHabilitado: ligado, aluno: { id: ALUNO_ID, nome: ALUNO.nome, sexo } } };
  return rotas;
}

/** Rotas do ciclo da aluna, com o estado guardado no teste. */
export function rotasDoCiclo(ciclo: { atual: CicloDaAluna }) {
  const responder = (_pedido: unknown, route: Route) => json(route, ciclo.atual);
  return {
    'GET /aluno/ciclo': responder,
    'POST /aluno/ciclo/ativar': (p: { corpo: unknown }, route: Route) => {
      const { duracaoHabitual, compartilhamento, momento } = p.corpo as Parameters<typeof ativarCiclo>[0];
      ciclo.atual = {
        ...ciclo.atual, ativo: true, duracaoHabitual: duracaoHabitual ?? ciclo.atual.duracaoHabitual, compartilhamento, momentos: [momento],
        consentimentoVersao: 2, revisaoPendente: false,
      };
      return json(route, ciclo.atual);
    },
    // Como a API: os registros ficam, e a escolha do que o treinador vê volta a Nada.
    'POST /aluno/ciclo/desativar': (_p: unknown, route: Route) => {
      ciclo.atual = { ...ciclo.atual, ativo: false, compartilhamento: 'NADA', compartilhamentoEm: null };
      return json(route, ciclo.atual);
    },
    'POST /aluno/ciclo/convite/dispensar': (_p: unknown, route: Route) => {
      ciclo.atual = { ...ciclo.atual, mostrarConvite: false, avisoDeRevisaoNoInicio: false };
      return route.fulfill({ status: 204 });
    },
    'GET /aluno/ciclo/exportacao': responder,
    'DELETE /aluno/ciclo': (_p: unknown, route: Route) => {
      ciclo.atual = { ...cicloInicial(), mostrarConvite: false };
      return route.fulfill({ status: 204 });
    },
    'DELETE /aluno/ciclo/registros/{id}': (p: { caminho: string }, route: Route) => {
      ciclo.atual = { ...ciclo.atual, registros: (ciclo.atual.registros ?? []).filter((r) => r.id !== p.caminho.split('/').pop()) };
      return route.fulfill({ status: 204 });
    },
    'POST /aluno/ciclo/momentos': (p: { corpo: unknown }, route: Route) => {
      ciclo.atual = { ...ciclo.atual, momentos: [p.corpo as MomentoDoCicloApi, ...(ciclo.atual.momentos ?? [])] };
      return json(route, ciclo.atual);
    },
    'PUT /aluno/ciclo/compartilhamento': (p: { corpo: unknown }, route: Route) => {
      ciclo.atual = { ...ciclo.atual, ...(p.corpo as Pick<CicloDaAluna, 'compartilhamento'>) };
      return json(route, ciclo.atual);
    },
    'POST /aluno/ciclo/registros': (p: { corpo: unknown }, route: Route) => {
      const registro = p.corpo as RegistroDeCicloApi;
      ciclo.atual = { ...ciclo.atual, registros: [registro, ...(ciclo.atual.registros ?? [])] };
      return json(route, registro);
    },
    'PUT /aluno/ciclo/configuracao': (p: { corpo: unknown }, route: Route) => {
      const config = p.corpo as { duracaoHabitual: number | null; mostrarFases: boolean };
      ciclo.atual = { ...ciclo.atual, duracaoHabitual: config.duracaoHabitual, mostrarFases: config.mostrarFases };
      return json(route, ciclo.atual);
    },
    'PUT /aluno/ciclo/registros/{id}': (p: { corpo: unknown; caminho: string }, route: Route) => {
      const id = p.caminho.split('/').pop();
      const registro = p.corpo as RegistroDeCicloApi;
      ciclo.atual = { ...ciclo.atual, registros: (ciclo.atual.registros ?? []).map((r) => r.id === id ? { ...r, ...registro } : r) };
      return json(route, registro);
    },
    'PUT /aluno/ciclo/dias': (p: { corpo: unknown }, route: Route) => {
      const { data } = p.corpo as DiaDeCicloApi;
      const dia: DiaDeCicloApi = { ...(p.corpo as DiaDeCicloApi), id: 'dia' };
      ciclo.atual = { ...ciclo.atual, dias: [...(ciclo.atual.dias ?? []).filter((d) => d.data !== data), dia] };
      return json(route, dia);
    },
    'POST /aluno/ciclo/dias/apagar': (p: { corpo: unknown }, route: Route) => {
      const { data } = p.corpo as { data: string };
      ciclo.atual = { ...ciclo.atual, dias: (ciclo.atual.dias ?? []).filter((d) => d.data !== data) };
      return route.fulfill({ status: 204 });
    },
  };
}

export function deslocar(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}
