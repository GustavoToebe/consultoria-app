import type { ResultadoLiberarAcesso } from '../api/tipos';
import {
  acoesPermitidas, aplicarEmFatias, avisoDoReativarAcesso, CAMPOS_VAZIOS, confirmacaoDa, motivoParaNaoAplicar, opcoesDoQueAlterar,
  precisaConfirmar, resultadoNaTela, rotuloDoAplicar, rotuloDoLiberarImportados, somarResumos, textoDaParada, textoDoProgresso,
  textoDosSelecionados, type CamposDaManutencao,
} from './manutencaoColetiva';

const comPermissoes = (...codigos: string[]) => (c: string) => codigos.includes(c);
const ids = (n: number) => Array.from({ length: n }, (_, i) => `a${i}`);
const campos = (c: Partial<CamposDaManutencao>): CamposDaManutencao => ({ ...CAMPOS_VAZIOS, ...c });
const liberacao = (r: Partial<ResultadoLiberarAcesso>): ResultadoLiberarAcesso => ({
  selecionados: 0, liberados: 0, jaTinhamAcesso: 0, semEmail: 0, emailEmUso: 0, emailRepetidoNaSelecao: 0, inativosOuDesativados: 0, anonimizados: 0, ...r,
});

describe('opções por permissão', () => {
  it('cada permissão abre só as suas ações, na ordem do seletor', () => {
    const tudo = { pode: comPermissoes('ALUNO_CONVITE', 'ALUNO_ALTERAR', 'FINANCEIRO_ALTERAR'), financeiroLigado: true, soAlunosProprios: false };
    expect(acoesPermitidas(tudo)).toEqual(['liberar', 'desativarAcesso', 'reativarAcesso', 'convites', 'pausa', 'tags', 'responsavel', 'questionario', 'situacao']);
    expect(acoesPermitidas({ ...tudo, pode: comPermissoes('ALUNO_CONVITE') })).toEqual(['liberar', 'desativarAcesso', 'reativarAcesso', 'convites']);
    expect(acoesPermitidas({ ...tudo, pode: comPermissoes('ALUNO_ALTERAR') })).toEqual(['tags', 'responsavel', 'questionario', 'situacao']);
    expect(acoesPermitidas({ ...tudo, pode: comPermissoes('FINANCEIRO_ALTERAR') })).toEqual(['pausa']);
  });

  it('a pausa some com o financeiro desligado e o responsável some com "Só os próprios alunos"', () => {
    const base = { pode: comPermissoes('ALUNO_ALTERAR', 'FINANCEIRO_ALTERAR'), financeiroLigado: false, soAlunosProprios: true };
    expect(acoesPermitidas(base)).toEqual(['tags', 'questionario', 'situacao']);
    expect(acoesPermitidas({ ...base, pode: comPermissoes() })).toEqual([]);
  });

  it('o seletor traz o rótulo e o detalhe de cada ação', () => {
    expect(opcoesDoQueAlterar(['liberar', 'situacao'])).toEqual([
      { valor: 'liberar', rotulo: 'Liberar acesso pelo e-mail', detalhe: 'Acesso ao app' },
      { valor: 'situacao', rotulo: 'Situação do cadastro', detalhe: 'Inativar ou reativar' },
    ]);
  });
});

describe('antes de aplicar', () => {
  it('motivo de cada campo que falta', () => {
    expect(motivoParaNaoAplicar('liberar', CAMPOS_VAZIOS, 0)).toBe('Marque ao menos um aluno.');
    expect(motivoParaNaoAplicar(null, CAMPOS_VAZIOS, 3)).toBe('Escolha o que alterar.');
    expect(motivoParaNaoAplicar('liberar', CAMPOS_VAZIOS, 3)).toBeUndefined();
    expect(motivoParaNaoAplicar('tags', CAMPOS_VAZIOS, 3)).toBe('Escolha ao menos uma tag.');
    expect(motivoParaNaoAplicar('tags', campos({ modoDasTags: 'REMOVER' }), 3)).toBe('Escolha ao menos uma tag.');
    // Substituir sem tag = limpar todas: vale.
    expect(motivoParaNaoAplicar('tags', campos({ modoDasTags: 'SUBSTITUIR' }), 3)).toBeUndefined();
    const onze = Array.from({ length: 11 }, (_, i) => `t${i}`);
    expect(motivoParaNaoAplicar('tags', campos({ tagIds: onze.slice(0, 10) }), 3)).toBeUndefined();
    expect(motivoParaNaoAplicar('tags', campos({ modoDasTags: 'SUBSTITUIR', tagIds: onze }), 3)).toBe('Escolha até 10 tags.');
    expect(motivoParaNaoAplicar('responsavel', CAMPOS_VAZIOS, 3)).toBe('Escolha o novo responsável.');
    expect(motivoParaNaoAplicar('questionario', CAMPOS_VAZIOS, 3)).toBe('Escolha o questionário.');
    expect(motivoParaNaoAplicar('situacao', CAMPOS_VAZIOS, 3)).toBe('Escolha inativar ou reativar.');
    expect(motivoParaNaoAplicar('pausa', CAMPOS_VAZIOS, 3)).toBe('Escolha a regra da pausa.');
    expect(motivoParaNaoAplicar('pausa', campos({ pausa: 'NUNCA' }), 3)).toBeUndefined();
  });

  it('só desativar acesso, inativar e substituir tags pedem confirmação', () => {
    expect(precisaConfirmar('desativarAcesso', CAMPOS_VAZIOS)).toBe(true);
    expect(precisaConfirmar('situacao', campos({ situacao: 'INATIVAR' }))).toBe(true);
    expect(precisaConfirmar('situacao', campos({ situacao: 'REATIVAR' }))).toBe(false);
    expect(precisaConfirmar('tags', campos({ modoDasTags: 'SUBSTITUIR' }))).toBe(true);
    expect(precisaConfirmar('tags', campos({ modoDasTags: 'ADICIONAR' }))).toBe(false);
    for (const a of ['liberar', 'reativarAcesso', 'convites', 'pausa', 'responsavel', 'questionario'] as const) expect(precisaConfirmar(a, CAMPOS_VAZIOS)).toBe(false);
  });

  it('botão com verbo, objeto e quantos; faixa com os selecionados', () => {
    expect(rotuloDoAplicar('liberar', CAMPOS_VAZIOS, 340)).toBe('Liberar acesso (340)');
    expect(rotuloDoAplicar('tags', campos({ modoDasTags: 'REMOVER' }), 2)).toBe('Remover tags (2)');
    expect(rotuloDoAplicar('situacao', campos({ situacao: 'REATIVAR' }), 2)).toBe('Reativar alunos (2)');
    expect(rotuloDoAplicar(null, CAMPOS_VAZIOS, 2)).toBe('Aplicar (2)');
    expect(textoDosSelecionados(1)).toBe('1 aluno selecionado');
    expect(textoDosSelecionados(340)).toBe('340 alunos selecionados');
  });

  it('confirmação: substituir sem tag diz que remove todas', () => {
    expect(confirmacaoDa('tags', campos({ modoDasTags: 'SUBSTITUIR' }), 3)).toEqual({ titulo: 'Remover todas as tags?', rotulo: 'Remover todas as tags', mensagem: 'Todas as tags de 3 alunos são removidas.' });
    expect(confirmacaoDa('tags', campos({ modoDasTags: 'SUBSTITUIR', tagIds: ['t1'] }), 1).mensagem).toBe('As tags de 1 aluno passam a ser só a escolhida; as outras saem.');
    expect(confirmacaoDa('desativarAcesso', CAMPOS_VAZIOS, 1).mensagem).toBe('1 aluno deixa de entrar no app e as sessões abertas são encerradas. Dá para reativar depois.');
    expect(confirmacaoDa('situacao', campos({ situacao: 'INATIVAR' }), 2).titulo).toBe('Inativar os alunos selecionados?');
  });

  it('o aviso do reativar acesso só existe com o financeiro ligado e explica a falta da permissão', () => {
    expect(avisoDoReativarAcesso(false, true)).toBeNull();
    expect(avisoDoReativarAcesso(true, true)).toContain('pode pausar de novo');
    expect(avisoDoReativarAcesso(true, false)).toContain('permissão de alterar o Financeiro');
  });
});

describe('fatiar em 100 e somar', () => {
  it('340 ids viram 4 chamadas em sequência (100, 100, 100, 40), com o progresso e a soma', async () => {
    const chamadas: string[][] = [];
    const progresso: string[] = [];
    const d = await aplicarEmFatias(ids(340), async (lote) => {
      chamadas.push(lote);
      return { selecionados: lote.length, alterados: lote.length - 1, recusados: [{ alunoId: lote[0], codigo: 'X', mensagem: 'M.' }] };
    }, (a, t) => progresso.push(textoDoProgresso(a, t)));
    expect(chamadas.map((c) => c.length)).toEqual([100, 100, 100, 40]);
    expect(chamadas.flat()).toEqual(ids(340));
    expect(progresso).toEqual(['Aplicando 100 de 340', 'Aplicando 200 de 340', 'Aplicando 300 de 340', 'Aplicando 340 de 340']);
    expect(d.resumo).toEqual({ selecionados: 340, alterados: 336, recusados: chamadas.map((c) => ({ alunoId: c[0], codigo: 'X', mensagem: 'M.' })) });
    expect(d.pendentes).toEqual([]);
    expect(d.erro).toBeNull();
  });

  it('para na primeira fatia que falha: o resumo é o que passou e os pendentes são a fatia que falhou e as seguintes', async () => {
    let n = 0;
    const erro = new Error('caiu');
    const d = await aplicarEmFatias(ids(340), async (lote) => {
      n++;
      if (n === 2) throw erro;
      return liberacao({ selecionados: lote.length, liberados: lote.length });
    }, () => {});
    expect(n).toBe(2);
    expect(d.resumo).toEqual(liberacao({ selecionados: 100, liberados: 100 }));
    expect(d.aplicados).toEqual(ids(100));
    expect(d.pendentes).toEqual(ids(340).slice(100));
    expect(d.erro).toBe(erro);
  });

  it('falha na primeira fatia: resumo nulo e tudo pendente', async () => {
    const d = await aplicarEmFatias(ids(3), () => Promise.reject(new Error('x')), () => {});
    expect(d.resumo).toBeNull();
    expect(d.pendentes).toEqual(ids(3));
  });

  it('somar junta números e listas; campo opcional de um só lado entra como veio', () => {
    expect(somarResumos(liberacao({ liberados: 2, semEmail: 1 }), liberacao({ liberados: 3, emailEmUso: 4 })))
      .toEqual(liberacao({ liberados: 5, semEmail: 1, emailEmUso: 4 }));
    expect(somarResumos<{ selecionados: number; alterados: number; extra?: number }>({ selecionados: 1, alterados: 1 }, { selecionados: 2, alterados: 0, extra: 2 }))
      .toEqual({ selecionados: 3, alterados: 1, extra: 2 });
  });
});

describe('resumo depois de aplicar (só contagens)', () => {
  it('liberar: liberados e cada impedido, com a dica quando é pelo e-mail', () => {
    const r = resultadoNaTela('liberar', CAMPOS_VAZIOS, liberacao({
      selecionados: 20, liberados: 12, jaTinhamAcesso: 3, semEmail: 2, emailEmUso: 1, emailRepetidoNaSelecao: 2, inativosOuDesativados: 0, anonimizados: 0,
    }));
    expect(r.titulo).toBe('12 acessos liberados');
    expect(r.linhas).toEqual(['3 já tinham acesso', '2 sem e-mail no cadastro', '1 com o e-mail de outra conta', '2 com o mesmo e-mail de outro aluno sem acesso (nenhum deles ganhou acesso)']);
    expect(r.dica).toContain('corrija o e-mail na ficha');
    expect(r.tom).toBe('atencao');
    const tudo = resultadoNaTela('liberar', CAMPOS_VAZIOS, liberacao({ selecionados: 2, liberados: 1, jaTinhamAcesso: 0, inativosOuDesativados: 1 }));
    expect(tudo).toEqual({ titulo: '1 acesso liberado', linhas: ['1 inativo ou com acesso desativado'], dica: null, tom: 'sucesso' });
    expect(resultadoNaTela('liberar', CAMPOS_VAZIOS, liberacao({ selecionados: 1, anonimizados: 1 })).titulo).toBe('Nenhum acesso liberado');
  });

  it('inativar: recusados por contrato fechado e os que já estavam inativos', () => {
    const recusa = (alunoId: string) => ({ alunoId, codigo: 'CONTRATO_FECHADO_VIGENTE', mensagem: 'Encerre o contrato antes de inativar (com ou sem multa).' });
    const r = resultadoNaTela('situacao', campos({ situacao: 'INATIVAR' }), { selecionados: 4, alterados: 1, recusados: [recusa('a'), recusa('b')] });
    expect(r).toEqual({ titulo: '1 aluno inativado', linhas: ['2 ficaram de fora: encerre os contratos antes (com ou sem multa)', '1 já estava inativo'], dica: null, tom: 'atencao' });
    const outro = resultadoNaTela('situacao', campos({ situacao: 'INATIVAR' }), { selecionados: 1, alterados: 0, recusados: [{ alunoId: 'a', codigo: 'OUTRO', mensagem: 'Motivo da API.' }] });
    expect(outro.linhas).toEqual(['1 ficou de fora: Motivo da API']);
  });

  it('reativar: recusados agrupados por código (limites e anonimizado)', () => {
    const rec = (codigo: string) => ({ alunoId: 'x', codigo, mensagem: 'Mensagem da API.' });
    const r = resultadoNaTela('situacao', campos({ situacao: 'REATIVAR' }), {
      selecionados: 6, alterados: 1, recusados: [rec('LIMITE_DO_PLANO'), rec('LIMITE_DO_PLANO'), rec('LIMITE_DO_TREINADOR'), rec('ALUNO_ANONIMIZADO')],
    });
    expect(r.titulo).toBe('1 aluno reativado');
    expect(r.linhas).toEqual([
      '2 ficaram de fora: limite de alunos ativos do plano', '1 ficou de fora: limite de alunos do responsável na equipe',
      '1 ficou de fora: aluno anonimizado', '1 já estava ativo',
    ]);
    expect(r.tom).toBe('atencao');
  });

  it('tags: quem passaria de 10 tags fica de fora e os outros seguem', () => {
    const r = resultadoNaTela('tags', CAMPOS_VAZIOS, { selecionados: 3, alterados: 2, recusados: [{ alunoId: 'a', codigo: 'TAGS_LIMITE', mensagem: 'M.' }] });
    expect(r.linhas).toEqual(['1 ficou de fora: já tem 10 tags']);
  });

  it('acesso e as outras ações', () => {
    expect(resultadoNaTela('desativarAcesso', CAMPOS_VAZIOS, { selecionados: 3, alterados: 2 }))
      .toEqual({ titulo: '2 acessos desativados', linhas: ['1 já estava desativado ou sem acesso'], dica: null, tom: 'sucesso' });
    expect(resultadoNaTela('reativarAcesso', CAMPOS_VAZIOS, { selecionados: 2, alterados: 0 }).titulo).toBe('Nenhum acesso reativado');
    expect(resultadoNaTela('tags', CAMPOS_VAZIOS, { selecionados: 3, alterados: 3 })).toEqual({ titulo: '3 alunos atualizados', linhas: [], dica: null, tom: 'sucesso' });
  });

  it('parada no meio diz quanto foi aplicado e quanto ficou', () => {
    expect(textoDaParada(200, 340, 140)).toEqual({ titulo: 'Parou em 200 de 340', texto: '140 alunos ficaram sem alteração. O que já foi aplicado continua valendo e não é repetido.' });
    expect(textoDaParada(0, 1, 1)).toEqual({ titulo: 'Nada foi aplicado', texto: '1 aluno ficou sem alteração.' });
  });

  it('botão da importação', () => {
    expect(rotuloDoLiberarImportados(1)).toBe('Liberar acesso do aluno importado');
    expect(rotuloDoLiberarImportados(12)).toBe('Liberar acesso dos 12 importados');
  });
});
