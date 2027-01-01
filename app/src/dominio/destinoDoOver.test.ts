import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { TelaDoDestino } from '../api/tipos';
import { botaoDoDestino } from './destinoDoOver';
import { podeAcessarTela } from './permissoes';

const CODIGOS = [...readFileSync(resolve(__dirname, '../../../api/src/main/java/br/com/treinos/api/agente/ferramentas/DestinoNoApp.java'), 'utf8')
  .matchAll(/^ {4}([A-Z_]+)\("/gm)].map((m) => m[1] as TelaDoDestino);
const destino = (tela: TelaDoDestino) => ({ tela, alunoId: 'a1', aluno: 'Ana Fictícia' });
const administrador = (caminho: string) => podeAcessarTela(caminho, () => true, true, true, true, false);

it('todo código da API tem botão e endereço que o app abre', () => {
  expect(CODIGOS).toHaveLength(11);
  for (const tela of CODIGOS) {
    const botao = botaoDoDestino(destino(tela), administrador);
    expect(botao?.rotulo).toMatch(/^Abrir /);
    expect(botao?.href).toMatch(/^\/treinador\//);
  }
  expect(botaoDoDestino(destino('PLANOS_DO_ALUNO'), administrador)).toEqual({ rotulo: 'Abrir os planos de Ana Fictícia', href: '/treinador/alunos/a1?aba=planos' });
});

it('sem botão: tela que a pessoa não abre, código desconhecido e tela de aluno sem o aluno', () => {
  expect(botaoDoDestino(destino('COBRANCAS'), (c) => podeAcessarTela(c, () => true, false, true, true, false))).toBeNull();
  expect(botaoDoDestino(destino('PLANOS_DO_ALUNO'), () => false)).toBeNull();
  expect(botaoDoDestino(destino('toString' as TelaDoDestino), () => true)).toBeNull();
  expect(botaoDoDestino({ tela: 'ACESSO_DO_ALUNO', alunoId: null, aluno: null }, () => true)).toBeNull();
});
