import fs from 'node:fs';
import path from 'node:path';

import { ACOES_AUDITORIA } from '../treinador/equipe/acoesAuditoria';
import {
  ACOES_DE_LOGIN, acoesCombinadas, acoesDoAtalho, atalhoDoEndereco, atalhoParaEndereco, categoriaDaAcao, CODIGOS_DA_CATEGORIA,
  type CategoriaDeAuditoria,
} from './categoriasDeAuditoria';
import { pedidoComAtalho, SEM_FILTROS } from './filtrosDeAuditoria';

const CODIGOS = Object.keys(ACOES_AUDITORIA);

describe('categorias da auditoria', () => {
  it('todo código do catálogo tem exatamente uma categoria', () => {
    const semCategoria = CODIGOS.filter((c) => categoriaDaAcao(c) === null);
    expect(semCategoria).toEqual([]);
    const todas = Object.values(CODIGOS_DA_CATEGORIA).flat();
    const repetidos = todas.filter((c, i) => todas.indexOf(c) !== i);
    expect(repetidos).toEqual([]);
  });

  it('nenhuma categoria tem código que o catálogo não conhece', () => {
    expect(Object.values(CODIGOS_DA_CATEGORIA).flat().filter((c) => !ACOES_AUDITORIA[c])).toEqual([]);
  });

  it('pontos de conferência das exceções ao prefixo', () => {
    const casos: [string, CategoriaDeAuditoria][] = [
      ['INSCRICAO_PAGAMENTO_CONFIRMADO', 'FINANCEIRO'], ['INSCRICAO_ACEITA', 'ALUNOS'], ['INSCRICAO_LINK_RENOVADO', 'CONFIGURACOES'],
      ['ALUNO_ACESSO_PAUSADO', 'FINANCEIRO'], ['ALUNO_QUESTIONARIO_ALTERADO', 'ALUNOS'], ['PASTA_QUESTIONARIO_ALTERADO', 'PLANOS'],
      ['MFA_ATIVADO', 'ACESSO'], ['TAG_ALUNO_CRIADA', 'CONFIGURACOES'], ['ALUNO_TAGS_ALTERADAS', 'ALUNOS'], ['PERFIL_CRIADO', 'EQUIPE'], ['GRUPOS_MUSCULARES_UNIDOS', 'PLANOS'],
      ['TEXTO_DA_FASE_DO_CICLO_ALTERADO', 'CONFIGURACOES'], ['POD_EXCLUIDO', 'CONFIGURACOES'],
      ['AGENTE_FONTE_ENVIADA', 'CONFIGURACOES'], ['AGENTE_FONTE_ALTERADA', 'CONFIGURACOES'], ['AGENTE_FONTE_EXCLUIDA', 'CONFIGURACOES'], ['LEITURA_IA_FALHOU', 'CONFIGURACOES'],
      ['ALUNO_PAUSA_AUTOMATICA_ALTERADA', 'FINANCEIRO'], ['ALUNO_ACESSO_PAUSADO_AUTOMATICAMENTE', 'FINANCEIRO'],
    ];
    for (const [codigo, categoria] of casos) expect([codigo, categoriaDaAcao(codigo)]).toEqual([codigo, categoria]);
    expect(categoriaDaAcao('CODIGO_NOVO_DA_API')).toBeNull();
  });

  // A `acao` de `GET /auditoria` aceita até 150 valores; "Sem logins" vai por `acaoExceto` (até 50) e não entra aqui.
  it('as categorias cabem no teto da acao (150)', () => {
    const tamanhos = Object.fromEntries((['ALUNOS', 'PLANOS', 'FINANCEIRO', 'EQUIPE'] as const).map((a) => [a, acoesDoAtalho(a, ACOES_AUDITORIA)!.length]));
    // Planos: 31 com o modelo aplicado pelo assistente (`AGENTE_MODELO_APLICADO`) e a exclusão de plano (`PLANO_EXCLUIDO`), as duas de 22/12; 29 com as duas ações de rascunho do assistente (`AGENTE_RASCUNHO_ALTERADO` e `_DESFEITO`, 21/12); 27 com as atualizações da pasta (`PASTA_ATUALIZACAO_ADICIONADA` e `_REMOVIDA`, 11/12). Alunos: 86 com o compromisso cancelado excluído (`COMPROMISSO_EXCLUIDO`, 22/12); 85 com as duas ações em lote de interessados (`INSCRICAO_RESPONSAVEL_LOTE` e `INSCRICAO_ENCERRADA_LOTE`, 22/12); 82 com o arquivo do laudo removido (`EXAME_ARQUIVO_REMOVIDO`, 22/12); 82 com o interessado cadastrado à mão (`INSCRICAO_CRIADA_MANUAL`, 22/12); 81 com as notas para ver marcadas como vistas (`NOTAS_MARCADAS_VISTAS`, 21/12),  a foto antiga adicionada e removida (`FOTO_HISTORICA_ADICIONADA` e `_REMOVIDA`, 2), a meta de água (`AGUA_META_*`, 2) e os exames de sangue (`EXAME_*`, 21/12; antes 70 com a atualização marcada como revisada sem feedback (`ATUALIZACAO_REVISADA`, 10/12); 69 com o acesso liberado pelo e-mail (`ALUNO_ACESSO_LIBERADO`), o link da anamnese (`ANAMNESE_LINK_GERADO`) e a aprovação em um passo (`INSCRICAO_APROVADA`, 04/12; antes 66 com `PESO_DA_PLACA_ALTERADO`, 01/12). Financeiro: 59 com a inadimplência
    // (pausa automática, exceção por aluno, vencimento e desconto, 30/11); 63 com o link de pagamento do interessado (`COBRANCA_ONLINE_*` e `PAGAMENTO_ONLINE_VINCULADO`, 22/12). Equipe: 12 com o código do aceite do convite (`CONVITE_EQUIPE_CODIGO_ENVIADO`, 10/12).
    // +5 ações sensíveis do assistente em Alunos (22/12). +2: foto de evolução baixada e excluída (`FOTO_BAIXADA`, `FOTO_EXCLUIDA`, 23/12). +2: proposta do assistente aplicada e recusada (Planos). +1: anamnese importada de documento (`ANAMNESE_IMPORTADA`, 24/12). +2: plano agendado e liberado na data (`PLANO_AGENDADO`, `PLANO_LIBERADO`, 24/12). +2: o aluno liga e desliga o treino ao vivo (Alunos, 24/12).
    // +1 em Financeiro: a desativação do Overtraining Pay iniciada (`OVERTRAINING_PAY_DESATIVACAO_INICIADA`, 28/12).
    // +8 em Alunos: a coleta de avaliação e as fotos dela (os blocos da avaliação ficam em Configurações).
    // +3 em Alunos (Over, 24/12): lesões e respostas de atualização lidas pelo assistente (`LESAO_LIDA_POR_IA`, `ATUALIZACAO_LIDA_POR_IA`) e a opção da ficha sobre IA com dados de saúde (`ALUNO_IA_NA_SAUDE_ALTERADA`).
    // +1 em Alunos: a profissão preenchida pelas respostas (`ALUNO_PROFISSOES_PREENCHIDAS`, 28/12).
    // +8 em Financeiro: contas, transferências e categorias das Movimentações (29/12).
    // +1 em Planos: o plano movido para outra pasta (`PLANO_MOVIDO`); +2: vídeo próprio do exercício enviado e removido.
    // +7 em Alunos: cuidados de saúde (`CUIDADO_*`, 5) e liberação médica (`LIBERACAO_MEDICA_*`, 2); as `LESAO_*` ficam pelo histórico.
    // +1 em Financeiro: a troca de plano da contratação (`CONTRATACAO_PLANO_TROCADO`).
    // +2 em Alunos: o aluno autoriza e retira o uso do que escreveu em posts (`FEEDBACK_EM_POST_*`, 01/01/2027).
        // +2 em Financeiro: a renovação da parcela única e as mensalidades adiantadas.
    // +3 em Financeiro: o pagamento parcial e o desconto nas próximas mensalidades, dado e cancelado.
    // +2 em Financeiro: o reajuste em lote e a porcentagem do repasse.
    // +2 em Planos: a ligação de um nome do treino à biblioteca e o desfazer (item 52).
    expect(tamanhos).toEqual({ ALUNOS: 123, PLANOS: 40, FINANCEIRO: 81, EQUIPE: 12 });
    for (const n of Object.values(tamanhos)) expect(n).toBeLessThanOrEqual(150);
    expect(ACOES_DE_LOGIN.length).toBeLessThanOrEqual(50);
  });
});

describe('atalhos', () => {
  it('Tudo não restringe; Sem logins é o catálogo menos os logins', () => {
    expect(acoesDoAtalho('TUDO', ACOES_AUDITORIA)).toBeNull();
    const semLogins = acoesDoAtalho('SEM_LOGINS', ACOES_AUDITORIA)!;
    for (const l of ACOES_DE_LOGIN) expect(semLogins).not.toContain(l);
    expect(semLogins).toContain('SENHA_ALTERADA');
    expect(semLogins).toContain('MFA_DESATIVADO');
  });

  it('endereço: ida e volta; valor desconhecido é Tudo', () => {
    for (const a of ['SEM_LOGINS', 'ALUNOS', 'PLANOS', 'FINANCEIRO', 'EQUIPE'] as const) expect(atalhoDoEndereco(atalhoParaEndereco(a))).toBe(a);
    expect(atalhoParaEndereco('TUDO')).toBeUndefined();
    expect(atalhoDoEndereco('Equipe')).toBe('EQUIPE');
    expect(atalhoDoEndereco('outra')).toBe('TUDO');
    expect(atalhoDoEndereco(undefined)).toBe('TUDO');
  });

  it('combina com o filtro Ação por interseção', () => {
    expect(acoesCombinadas([], 'TUDO', ACOES_AUDITORIA)).toEqual({ acoes: [] });
    expect(acoesCombinadas(['ALUNO_CRIADO'], 'TUDO', ACOES_AUDITORIA)).toEqual({ acoes: ['ALUNO_CRIADO'] });
    expect(acoesCombinadas([], 'EQUIPE', ACOES_AUDITORIA)).toEqual({ acoes: CODIGOS_DA_CATEGORIA.EQUIPE.filter((c) => ACOES_AUDITORIA[c]) });
    expect(acoesCombinadas(['PERFIL_CRIADO', 'ALUNO_CRIADO'], 'EQUIPE', ACOES_AUDITORIA)).toEqual({ acoes: ['PERFIL_CRIADO'] });
    // Sem nada em comum: nunca uma lista vazia (que a API leria como "todas").
    expect(acoesCombinadas(['LOGIN_SUCESSO'], 'SEM_LOGINS', ACOES_AUDITORIA)).toBe('NENHUMA');
  });

  it('pedido da API com atalho mantém pessoa e período', () => {
    const f = { ...SEM_FILTROS, pessoas: ['sistema'], periodo: { de: '2026-11-01', ate: '2026-11-27' } };
    expect(pedidoComAtalho(f, 'PLANOS', ACOES_AUDITORIA)).toEqual({
      de: '2026-11-01', ate: '2026-11-27', usuarioId: ['sistema'], acao: acoesDoAtalho('PLANOS', ACOES_AUDITORIA),
    });
    expect(pedidoComAtalho(f, 'TUDO', ACOES_AUDITORIA)).toEqual({ de: '2026-11-01', ate: '2026-11-27', usuarioId: ['sistema'] });
    expect(pedidoComAtalho({ ...f, acoes: ['LOGIN_SUCESSO'] }, 'SEM_LOGINS', ACOES_AUDITORIA)).toBe('NENHUMA');
  });

  it('Sem logins: acaoExceto sem o filtro Ação; com ele, a acao já sem os logins e sem acaoExceto', () => {
    expect(pedidoComAtalho(SEM_FILTROS, 'SEM_LOGINS', ACOES_AUDITORIA)).toEqual({ acaoExceto: ['LOGIN_SUCESSO', 'LOGIN_BLOQUEADO'] });
    expect(pedidoComAtalho({ ...SEM_FILTROS, acoes: ['LOGIN_SUCESSO', 'ALUNO_CRIADO'] }, 'SEM_LOGINS', ACOES_AUDITORIA)).toEqual({ acao: ['ALUNO_CRIADO'] });
  });

  // O número do e2e já ficou velho duas vezes (01/01 e 02/01/2027) e só aparecia na suíte inteira.
  it('o e2e do atalho "Alunos" conta as mesmas ações', () => {
    const spec = fs.readFileSync(path.join(__dirname, '../../e2e/auditoria-treinador.spec.ts'), 'utf8');
    expect(spec).toContain(`getAll('acao').length).toBe(${acoesDoAtalho('ALUNOS', ACOES_AUDITORIA)!.length});`);
  });
});
