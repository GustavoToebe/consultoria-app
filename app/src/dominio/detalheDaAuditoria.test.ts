import type { EventoAuditoria } from '../api/equipeTipos';
import { detalheDoEvento, nomesDosCampos } from './detalheDaAuditoria';

const CATALOGO = { ALUNO_ALTERADO: 'Aluno editado', LOGIN_SUCESSO: 'Login realizado' };
const BASE: EventoAuditoria = {
  id: 'e-1', usuarioId: 'u-1', nomeUsuario: 'Bia Fictícia', usuarioPerfil: 'Treinador', acao: 'ALUNO_ALTERADO', entidade: 'ALUNO',
  entidadeId: '00000000-0000-4000-8000-000000000001', resumo: 'Aluno editado', criadoEm: '2026-10-19T13:13:00Z',
  objetoNome: 'Vitor Exemplo', origem: ' Web ',
};

describe('detalhe do evento da auditoria', () => {
  test('blocos: o quê, quem, quando, origem, objeto com link e os campos alterados', () => {
    expect(detalheDoEvento({ ...BASE, camposAlterados: ['Telefone', 'Data de nascimento'] }, CATALOGO)).toEqual({
      oQue: { acao: 'Aluno editado', categoria: 'Alunos' },
      quem: 'Bia Fictícia · Treinador',
      quando: '19/10/2026 às 10:13:00',
      origem: 'Web',
      objeto: { texto: 'Aluno Vitor Exemplo', rota: `/treinador/alunos/${BASE.entidadeId}`, rotuloDoLink: 'Abrir ficha do aluno' },
      camposAlterados: ['Telefone', 'Data de nascimento'],
    });
  });

  test('sem dado, o bloco não existe: login sem objeto, sem origem, sem perfil e sem campos', () => {
    const d = detalheDoEvento({ ...BASE, acao: 'LOGIN_SUCESSO', entidade: 'USUARIO', objetoNome: null, origem: '  ', usuarioPerfil: null }, CATALOGO);
    expect(d.objeto).toBeNull();
    expect(d.origem).toBeNull();
    expect(d.quem).toBe('Bia Fictícia');
    expect(d.camposAlterados).toEqual([]);
    expect(d.oQue).toEqual({ acao: 'Login realizado', categoria: 'Acesso' });
  });

  test('ação desconhecida e objeto sem tela: nome genérico e sem link', () => {
    const d = detalheDoEvento({ ...BASE, acao: 'NOVA_ACAO', entidade: 'PERFIL', objetoNome: 'Estagiário' }, CATALOGO);
    expect(d.oQue.acao).toBe('Ação registrada');
    expect(d.objeto).toEqual({ texto: 'Perfil “Estagiário”', rota: null, rotuloDoLink: null });
    expect(detalheDoEvento({ ...BASE, entidade: 'QUESTIONARIO', objetoNome: 'Padrão' }, CATALOGO).objeto?.rotuloDoLink).toBe('Abrir questionário');
  });

  test('feito pelo assistente: quem fez e quem pediu no mesmo bloco, sem repetir na origem', () => {
    const d = detalheDoEvento({ ...BASE, nomeUsuario: 'Over', usuarioPerfil: null, origem: 'Over, a pedido de Bia Fictícia', aPedidoDe: 'Bia Fictícia' }, CATALOGO);
    expect([d.quem, d.origem]).toEqual(['Over, a pedido de Bia Fictícia', null]);
  });

  test('nomes dos campos: na ordem, sem branco nem repetidos; ausente ou nulo = nenhum', () => {
    expect(nomesDosCampos([' Telefone ', '', 'telefone', 'E-mail', '   '])).toEqual(['Telefone', 'E-mail']);
    expect(nomesDosCampos(undefined)).toEqual([]);
    expect(nomesDosCampos(null)).toEqual([]);
  });
});
