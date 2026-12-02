/* eslint-disable @typescript-eslint/no-require-imports */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ErroApi } from '@plataforma/web';

import type { ModoDoEditor } from '../dominio/preferencias';
import { chaveDoModoDoEditorDaConta, criarModoDoEditorDaConta, efeitosDoAparelho, lerEstadoDoModo, type EstadoDoModoDaConta } from './modoDoEditorDaConta';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../api/rotas', () => ({ alterarModoDoEditorDaConta: jest.fn() }));

/**
 * Garantia 3.2 de `docs/planos/modo-simples-padrao-e-conta.md`: a escolha feita offline não se perde. A API é simulada
 * (`alterarModoDoEditorDaConta`), o AsyncStorage é o de teste e a cópia local é uma variável (no app, o armazém de preferências).
 */
const { alterarModoDoEditorDaConta: enviar } = require('../api/rotas') as { alterarModoDoEditorDaConta: jest.Mock };

const USUARIO = 'u-ficticio';
const SEM_CONEXAO = () => new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão.');

let local: ModoDoEditor | null;
let ordem: string[];

/** Um "boot": instância nova sobre o mesmo aparelho (AsyncStorage). */
function bootar() {
  return criarModoDoEditorDaConta(efeitosDoAparelho(USUARIO, {
    modoLocal: () => local,
    aplicarLocal: (v) => { ordem.push(`aplicar:${v}`); local = v; },
  }));
}

async function guardado(): Promise<EstadoDoModoDaConta> {
  await new Promise((r) => setTimeout(r, 0));
  return lerEstadoDoModo(JSON.parse((await AsyncStorage.getItem(chaveDoModoDoEditorDaConta(USUARIO))) ?? 'null'));
}

const guardar = (estado: EstadoDoModoDaConta) => AsyncStorage.setItem(chaveDoModoDoEditorDaConta(USUARIO), JSON.stringify(estado));

beforeEach(async () => {
  await AsyncStorage.clear();
  enviar.mockReset();
  enviar.mockImplementation(async (v: unknown) => { ordem.push(`put:${v}`); return { modoDoEditor: v }; });
  local = null;
  ordem = [];
});

describe('modo do editor na conta (3.2)', () => {
  it('(a) pendência + rede ok: o PUT sai antes de aplicar o servidor, o local fica o pendente e o do servidor é descartado', async () => {
    local = 'SIMPLES';
    await guardar({ pendente: { valor: 'SIMPLES' }, sincronizado: true });
    await bootar().sincronizar('AVANCADO');
    expect(ordem).toEqual(['put:SIMPLES']);
    expect(local).toBe('SIMPLES');
    expect(await guardado()).toEqual({ pendente: null, sincronizado: true });
  });

  it('(b) pendência + PUT falha (sem conexão, 5xx, 404 da API antiga): local e pendência mantidos, servidor ignorado', async () => {
    for (const erro of [SEM_CONEXAO(), new ErroApi(503, null, 'Fora do ar'), new ErroApi(404, null, 'Não encontrado')]) {
      local = 'SIMPLES';
      ordem = [];
      await guardar({ pendente: { valor: 'SIMPLES' }, sincronizado: true });
      enviar.mockRejectedValueOnce(erro);
      await bootar().sincronizar('AVANCADO');
      expect(ordem).toEqual([]);
      expect(local).toBe('SIMPLES');
      expect(await guardado()).toEqual({ pendente: { valor: 'SIMPLES' }, sincronizado: true });
    }
  });

  it('(c) sem pendência: o servidor vence, inclusive o nulo (Restaurar padrão feito em outro aparelho)', async () => {
    await guardar({ pendente: null, sincronizado: true });
    local = 'AVANCADO';
    await bootar().sincronizar('SIMPLES');
    expect(local).toBe('SIMPLES');
    await bootar().sincronizar(null);
    expect(local).toBeNull();
    expect(enviar).not.toHaveBeenCalled();
  });

  it('(d) servidor nulo + escolha antiga do aparelho: sobe uma vez; no boot seguinte o servidor vence e nada sobe', async () => {
    local = 'SIMPLES';
    await bootar().sincronizar(null);
    expect(ordem).toEqual(['put:SIMPLES']);
    expect(await guardado()).toEqual({ pendente: null, sincronizado: true });

    ordem = [];
    await bootar().sincronizar('SIMPLES');
    // Outro aparelho restaurou o padrão depois: o nulo do servidor limpa o local em vez de subir de novo.
    await bootar().sincronizar(null);
    expect(ordem).toEqual(['aplicar:null']);
    expect(local).toBeNull();
  });

  it('(d) servidor não nulo vence a escolha antiga do aparelho, sem subir nada', async () => {
    local = 'SIMPLES';
    await bootar().sincronizar('AVANCADO');
    expect(ordem).toEqual(['aplicar:AVANCADO']);
    expect(await guardado()).toEqual({ pendente: null, sincronizado: true });
  });

  it('(e) mudança durante o envio: o envio velho não limpa a pendência nova e a mais nova é a última a sair', async () => {
    const respostas: (() => void)[] = [];
    enviar.mockImplementation((v: unknown) => new Promise((r) => { ordem.push(`put:${v}`); respostas.push(() => r({ modoDoEditor: v })); }));
    const conta = bootar();
    const primeiro = conta.escolher('SIMPLES');
    await new Promise((r) => setTimeout(r, 0));
    expect(ordem).toEqual(['put:SIMPLES']);
    const segundo = conta.escolher('AVANCADO');
    respostas[0]!();
    await new Promise((r) => setTimeout(r, 0));
    // O PUT do Simples voltou, mas a escolha mudou no meio: a pendência do Avançado continua e é enviada em seguida.
    expect(await guardado()).toEqual({ pendente: { valor: 'AVANCADO' }, sincronizado: false });
    expect(ordem).toEqual(['put:SIMPLES', 'put:AVANCADO']);
    respostas[1]!();
    expect(await primeiro).toBe('enviado');
    expect(await segundo).toBe('enviado');
    expect(await guardado()).toEqual({ pendente: null, sincronizado: true });
  });

  it('(f) "Restaurar padrão" offline vira pendência nula e o PUT sai no próximo boot, antes do valor do servidor', async () => {
    enviar.mockRejectedValueOnce(SEM_CONEXAO());
    local = null; // o armazém já gravou o padrão
    expect(await bootar().escolher(null)).toBe('falhou');
    expect(await guardado()).toEqual({ pendente: { valor: null }, sincronizado: false });

    await bootar().sincronizar('SIMPLES');
    expect(ordem).toEqual(['put:null']);
    expect(local).toBeNull();
    expect(await guardado()).toEqual({ pendente: null, sincronizado: true });
  });

  it('o /eu omite a chave nula: ausente vale nulo e a escolha antiga sobe; com a API antiga o PUT falha e vira pendência', async () => {
    local = 'SIMPLES';
    enviar.mockRejectedValueOnce(new ErroApi(404, null, 'Não encontrado'));
    await bootar().sincronizar(undefined);
    expect(local).toBe('SIMPLES');
    expect(await guardado()).toEqual({ pendente: { valor: 'SIMPLES' }, sincronizado: false });
    // A API nova chegou: a pendência sai antes de qualquer valor do servidor.
    await bootar().sincronizar(undefined);
    expect(ordem).toEqual(['put:SIMPLES']);
    expect(local).toBe('SIMPLES');
    expect(await guardado()).toEqual({ pendente: null, sincronizado: true });
  });

  it('texto desconhecido do servidor (API mais nova) é ignorado: fica o local e nada sobe', async () => {
    local = 'SIMPLES';
    await bootar().sincronizar('FUTURO');
    expect(ordem).toEqual([]);
    expect(local).toBe('SIMPLES');
  });

  it('recusa definitiva (422): a pendência sai e o servidor vale', async () => {
    local = 'SIMPLES';
    await guardar({ pendente: { valor: 'SIMPLES' }, sincronizado: true });
    enviar.mockRejectedValueOnce(new ErroApi(422, 'MODO_DO_EDITOR_INVALIDO', 'Confira.'));
    await bootar().sincronizar('AVANCADO');
    expect(local).toBe('AVANCADO');
    expect(await guardado()).toEqual({ pendente: null, sincronizado: true });
  });

  it('o guardado ilegível vale como nada guardado', () => {
    for (const v of [null, 'x', 1, { pendente: { valor: 'simples' } }, { pendente: 'SIMPLES', sincronizado: 'sim' }]) {
      expect(lerEstadoDoModo(v)).toEqual({ pendente: null, sincronizado: false });
    }
    expect(lerEstadoDoModo({ pendente: { valor: null }, sincronizado: true })).toEqual({ pendente: { valor: null }, sincronizado: true });
  });
});
