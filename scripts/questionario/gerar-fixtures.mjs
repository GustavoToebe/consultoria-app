// Gera as fixtures de paridade Java/TS em api/src/test/resources/paridade-questionario/ (`node scripts/questionario/gerar-fixtures.mjs`).
// Os esperados são escritos aqui à mão, não calculados por nenhum validador. Mudou uma regra? Ajuste o caso aqui, gere de novo
// e rode os dois lados (`mvn verify` e `npm test`). Os JSON gerados são versionados; a fábrica sai do V001__inicial.sql.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const SAIDA = `${RAIZ}/api/src/test/resources/paridade-questionario`;

const P = (id, tipo, extra = {}) => ({ id, tipo, rotulo: `Pergunta ${id}`, obrigatoria: false, ...extra });
const base = () => ({
  formato: 2, instrucoes: ['Uma instrução'],
  secoes: [{ uid: 's1', titulo: 'Geral', perguntas: [
    P('peso', 'PESO', { obrigatoria: true }),
    P('sono', 'NOTA', { obrigatoria: true, destaque: true, rotuloCurto: 'Sono' }),
  ] }],
});
const com = (...ps) => ({ formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Geral', perguntas: [P('peso', 'PESO'), ...ps] }] });
const pp = (k) => `secoes[0].perguntas[${k}]`;
const opts = (n) => Array.from({ length: n }, (_, i) => ({ id: `o${i}`, rotulo: `Opção ${i}` }));
const notas = (de, ate) => Array.from({ length: ate - de + 1 }, (_, i) => P(`n${de + i}`, 'NOTA'));
const secao = (n, perguntas) => ({ uid: `s${n}`, titulo: `Seção ${n}`, perguntas });

const casos = [];
// finalidade (padrão ATUALIZACAO): a anamnese não avisa da falta de peso e não aceita DATA_AUTOMATICA nem ajuda automática.
const c = (nome, conteudo, erros = [], avisos = [], finalidade) =>
  casos.push({ nome, conteudo, erros: [...new Set(erros)].sort(), avisos, ...(finalidade ? { finalidade } : {}) });
const ca = (nome, conteudo, erros = [], avisos = []) => c(nome, conteudo, erros, avisos, 'ANAMNESE');

c('valido_minimo', base());
c('sem_peso_so_avisa', { formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Geral', perguntas: [P('sono', 'NOTA')] }] }, [], ['secoes']);
c('sem_secoes', { formato: 2, instrucoes: [], secoes: [] }, ['secoes']);
{ const x = base(); x.secoes.push({ uid: 's2', titulo: 'Vazia', perguntas: [] }); c('secao_sem_pergunta', x, ['secoes[1].perguntas']); }
{ const x = base(); x.secoes.push({ uid: 's1', titulo: '  ', perguntas: [P('x1', 'NOTA')] });
  c('secao_sem_titulo_e_uid_repetido', x, ['secoes[1].titulo', 'secoes[1].uid']); }
{ const x = base(); x.secoes.push({ uid: 'com espaço', titulo: 'B', perguntas: [P('x1', 'NOTA')] }, { titulo: 'C', perguntas: [P('x2', 'NOTA')] });
  c('secao_uid_invalido_e_ausente', x, ['secoes[1].uid', 'secoes[2].uid']); }
c('pergunta_id_repetido', com(P('peso', 'NOTA')), [`${pp(1)}.id`]);
c('pergunta_id_invalido_e_rotulo_vazio', com({ id: 'com espaço', tipo: 'NOTA', rotulo: '', obrigatoria: false }), [`${pp(1)}.id`, `${pp(1)}.rotulo`]);
c('rotulo_200_aceito', com(P('x', 'NOTA', { rotulo: 'a'.repeat(200) })));
c('rotulo_201_recusado', com(P('x', 'NOTA', { rotulo: 'a'.repeat(201) })), [`${pp(1)}.rotulo`]);
{ const x = com(P('x', 'NOTA')); x.secoes[0].titulo = '✅' + 'a'.repeat(79); c('titulo_80_utf16_aceito', x); }
{ const x = com(P('x', 'NOTA')); x.secoes[0].titulo = '😀' + 'a'.repeat(79); c('titulo_com_emoji_conta_utf16', x, ['secoes[0].titulo']); }
c('ajuda_300_aceita', com(P('x', 'NOTA', { ajuda: 'a'.repeat(300) })));
c('ajuda_301_recusada', com(P('x', 'NOTA', { ajuda: 'a'.repeat(301) })), [`${pp(1)}.ajuda`]);
{ const x = com(P('x', 'NOTA')); x.instrucoes = Array.from({ length: 11 }, () => 'a'); c('instrucoes_11', x, ['instrucoes']); }
{ const x = com(P('x', 'NOTA')); x.instrucoes = ['', 'a'.repeat(301), 'ok']; c('instrucoes_vazia_e_longa', x, ['instrucoes[0]', 'instrucoes[1]']); }
// FOTOS deixou de ser única (até 6 perguntas): as duas daqui passam.
c('tipo_unico_repetido', com(P('peso2', 'PESO'), P('f1', 'FOTOS'), P('f2', 'FOTOS'), P('d1', 'DATA_AUTOMATICA'), P('d2', 'DATA_AUTOMATICA')),
  [`${pp(1)}.tipo`, `${pp(5)}.tipo`]);
c('tipo_ausente', com({ id: 'x', rotulo: 'Sem tipo', obrigatoria: false }), [`${pp(1)}.tipo`]);

c('escolha_unica_valida', com(P('e', 'ESCOLHA_UNICA', { opcoes: opts(3) })));
c('multipla_20_opcoes_ok', com(P('e', 'MULTIPLA_ESCOLHA', { opcoes: opts(20) })));
c('escolha_sem_opcoes', com(P('e', 'ESCOLHA_UNICA')), [`${pp(1)}.opcoes`]);
c('escolha_uma_opcao', com(P('e', 'MULTIPLA_ESCOLHA', { opcoes: opts(1) })), [`${pp(1)}.opcoes`]);
c('escolha_21_opcoes', com(P('e', 'ESCOLHA_UNICA', { opcoes: opts(21) })), [`${pp(1)}.opcoes`]);
c('opcao_repetida_sem_acento_e_caixa', com(P('e', 'ESCOLHA_UNICA', { opcoes: [{ id: 'a', rotulo: 'Não' }, { id: 'b', rotulo: ' nao ' }] })), [`${pp(1)}.opcoes[1].rotulo`]);
c('opcao_id_repetido_e_vazios', com(P('e', 'ESCOLHA_UNICA', { opcoes: [{ id: 'a', rotulo: 'x' }, { id: 'a', rotulo: '' }, { id: '', rotulo: 'y' }] })),
  [`${pp(1)}.opcoes[1].id`, `${pp(1)}.opcoes[1].rotulo`, `${pp(1)}.opcoes[2].id`]);
c('opcao_rotulo_81', com(P('e', 'ESCOLHA_UNICA', { opcoes: [{ id: 'a', rotulo: 'a'.repeat(81) }, { id: 'b', rotulo: 'b' }] })), [`${pp(1)}.opcoes[0].rotulo`]);
c('opcoes_em_tipo_sem_opcoes', com(P('n', 'NOTA', { opcoes: [] })), [`${pp(1)}.opcoes`]);

c('dias_validos', com(P('d', 'NOTAS_POR_DIA', { dias: [1, 2, 3] })));
c('dias_14_ok', com(P('d', 'NOTAS_POR_DIA', { dias: [14] })));
c('dias_vazio', com(P('d', 'NOTAS_POR_DIA', { dias: [] })), [`${pp(1)}.dias`]);
c('dias_ausente', com(P('d', 'NOTAS_POR_DIA')), [`${pp(1)}.dias`]);
c('dias_8', com(P('d', 'NOTAS_POR_DIA', { dias: [1, 2, 3, 4, 5, 6, 7, 8] })), [`${pp(1)}.dias`]);
c('dias_fora_da_faixa', com(P('d', 'NOTAS_POR_DIA', { dias: [0, 15] })), [`${pp(1)}.dias[0]`, `${pp(1)}.dias[1]`]);
c('dias_repetido', com(P('d', 'NOTAS_POR_DIA', { dias: [1, 1] })), [`${pp(1)}.dias[1]`]);
c('dias_em_nota', com(P('n', 'NOTA', { dias: [1] })), [`${pp(1)}.dias`]);

c('numero_valido', com(P('n', 'NUMERO', { min: 0, max: 10, casas: 1, unidade: 'kg' })));
c('numero_min_igual_max_ok', com(P('n', 'NUMERO', { min: 5, max: 5 })));
c('numero_min_maior_que_max', com(P('n', 'NUMERO', { min: 10, max: 1 })), [`${pp(1)}.max`]);
c('numero_limites_no_absoluto_ok', com(P('n', 'NUMERO', { min: -1000000000, max: 1000000000 })));
c('numero_limites_acima_do_absoluto', com(P('n', 'NUMERO', { min: -1000000001, max: 1e12 })), [`${pp(1)}.min`, `${pp(1)}.max`]);
c('numero_casas_3', com(P('n', 'NUMERO', { casas: 3 })), [`${pp(1)}.casas`]);
c('numero_casas_negativo', com(P('n', 'NUMERO', { casas: -1 })), [`${pp(1)}.casas`]);
c('numero_unidade_12_ok', com(P('n', 'NUMERO', { unidade: 'a'.repeat(12) })));
c('numero_unidade_13', com(P('n', 'NUMERO', { unidade: 'a'.repeat(13) })), [`${pp(1)}.unidade`]);
c('campos_de_numero_fora_de_numero', com(P('t', 'TEXTO', { min: 0, max: 1, casas: 1, unidade: 'x' })),
  [`${pp(1)}.min`, `${pp(1)}.max`, `${pp(1)}.casas`, `${pp(1)}.unidade`]);

// Descrição da seção (até 4000), escala da NOTA (min 0 ou 1, max de 2 a 10, texto nas pontas até 40) e FOTOS (até 6
// perguntas, cada uma com max de 1 a 6).
{ const x = com(P('x', 'NOTA')); x.secoes[0].descricao = 'a'.repeat(4000); c('secao_descricao_4000_ok', x); }
{ const x = com(P('x', 'NOTA')); x.secoes[0].descricao = 'a'.repeat(4001); c('secao_descricao_4001', x, ['secoes[0].descricao']); }
{ const x = com(P('x', 'NOTA')); x.secoes[0].descricao = '**Atenção**\n__leia__ antes'; c('secao_descricao_formatada_ok', x); }
c('nota_escala_1_a_5_com_pontas_ok', com(P('n', 'NOTA', { min: 1, max: 5, rotuloMin: 'Nada', rotuloMax: 'Muito' })));
c('nota_escala_0_a_2_ok', com(P('n', 'NOTA', { min: 0, max: 2 })));
c('nota_escala_padrao_explicita_ok', com(P('n', 'NOTA', { min: 0, max: 10 })));
c('nota_min_2', com(P('n', 'NOTA', { min: 2 })), [`${pp(1)}.min`]);
c('nota_min_negativo', com(P('n', 'NOTA', { min: -1 })), [`${pp(1)}.min`]);
c('nota_min_fracionado', com(P('n', 'NOTA', { min: 0.5 })), [`${pp(1)}.min`]);
c('nota_max_11', com(P('n', 'NOTA', { max: 11 })), [`${pp(1)}.max`]);
c('nota_max_fracionado', com(P('n', 'NOTA', { max: 4.5 })), [`${pp(1)}.max`]);
c('nota_min_igual_max', com(P('n', 'NOTA', { min: 1, max: 1 })), [`${pp(1)}.max`]);
c('nota_casas_e_unidade', com(P('n', 'NOTA', { casas: 0, unidade: 'x' })), [`${pp(1)}.casas`, `${pp(1)}.unidade`]);
c('rotulos_das_pontas_em_texto', com(P('t', 'TEXTO', { rotuloMin: 'a', rotuloMax: 'b' })), [`${pp(1)}.rotuloMin`, `${pp(1)}.rotuloMax`]);
c('rotulos_das_pontas_em_numero', com(P('n', 'NUMERO', { rotuloMin: 'a' })), [`${pp(1)}.rotuloMin`]);
c('rotulo_min_41', com(P('n', 'NOTA', { rotuloMin: 'a'.repeat(41), rotuloMax: 'b'.repeat(40) })), [`${pp(1)}.rotuloMin`]);
c('rotulo_max_41', com(P('n', 'NOTA', { rotuloMax: 'b'.repeat(41) })), [`${pp(1)}.rotuloMax`]);
c('min_e_max_em_notas_por_dia', com(P('d', 'NOTAS_POR_DIA', { dias: [1], min: 1, max: 5 })), [`${pp(1)}.min`, `${pp(1)}.max`]);
c('min_e_max_em_sim_nao', com(P('s', 'SIM_NAO', { min: 0, max: 1 })), [`${pp(1)}.min`, `${pp(1)}.max`]);
c('fotos_duas_perguntas_ok', com(P('f1', 'FOTOS'), P('f2', 'FOTOS', { max: 2 })));
c('fotos_seis_perguntas_ok', com(...[1, 2, 3, 4, 5, 6].map((i) => P(`f${i}`, 'FOTOS'))));
c('fotos_sete_perguntas', com(...[1, 2, 3, 4, 5, 6, 7].map((i) => P(`f${i}`, 'FOTOS'))), [`${pp(7)}.tipo`]);
c('fotos_sete_em_secoes_diferentes', { formato: 2, instrucoes: [], secoes: [
  secao(1, [P('peso', 'PESO'), ...[1, 2, 3, 4].map((i) => P(`f${i}`, 'FOTOS'))]),
  secao(2, [5, 6, 7].map((i) => P(`f${i}`, 'FOTOS')))] }, ['secoes[1].perguntas[2].tipo']);
c('fotos_max_1_e_6_ok', com(P('f1', 'FOTOS', { max: 1 }), P('f2', 'FOTOS', { max: 6 })));
c('fotos_max_0', com(P('f', 'FOTOS', { max: 0 })), [`${pp(1)}.max`]);
c('fotos_max_7', com(P('f', 'FOTOS', { max: 7 })), [`${pp(1)}.max`]);
c('fotos_max_fracionado', com(P('f', 'FOTOS', { max: 2.5 })), [`${pp(1)}.max`]);
c('fotos_com_min', com(P('f', 'FOTOS', { min: 1 })), [`${pp(1)}.min`]);
c('fotos_com_casas_e_pontas', com(P('f', 'FOTOS', { casas: 0, rotuloMin: 'a' })), [`${pp(1)}.casas`, `${pp(1)}.rotuloMin`]);
// Lugares da FOTOS (opcional): de 1 ao max (sem ele, 6) nomes de 1 a 40 depois do strip e do NFC, sem repetir (caixa e acento), só na FOTOS.
const LUGARES = ['Frente', 'Costas', 'Lado direito'];
c('fotos_lugares_ok', com(P('f', 'FOTOS', { lugares: LUGARES })));
c('fotos_lugares_com_max_igual_ok', com(P('f', 'FOTOS', { max: 2, lugares: ['Frente', 'Costas'] })));
c('fotos_lugares_seis_ok', com(P('f', 'FOTOS', { lugares: ['a', 'b', 'c', 'd', 'e', 'f'] })));
c('fotos_lugares_nome_40_ok', com(P('f', 'FOTOS', { lugares: ['a'.repeat(40)] })));
c('fotos_lugares_nome_41', com(P('f', 'FOTOS', { lugares: ['a'.repeat(41)] })), [`${pp(1)}.lugares[0]`]);
c('fotos_lugares_nome_40_com_espacos_nas_pontas_ok', com(P('f', 'FOTOS', { lugares: [` ${'a'.repeat(40)} `] })));
c('fotos_lugares_nome_vazio', com(P('f', 'FOTOS', { lugares: ['Frente', '  '] })), [`${pp(1)}.lugares[1]`]);
c('fotos_lugares_repetido', com(P('f', 'FOTOS', { lugares: ['Frente', ' frente '] })), [`${pp(1)}.lugares[1]`]);
c('fotos_lugares_repetido_com_acento', com(P('f', 'FOTOS', { lugares: ['Pé', 'PE'] })), [`${pp(1)}.lugares[1]`]);
// NFC: 'e' + acento combinante vale 1 caractere depois do NFC (2 unidades UTF-16 antes dele).
c('fotos_lugares_nome_40_decomposto_ok', com(P('f', 'FOTOS', { lugares: ['é'.repeat(40)] })));
c('fotos_lugares_nome_41_decomposto', com(P('f', 'FOTOS', { lugares: ['é'.repeat(41)] })), [`${pp(1)}.lugares[0]`]);
c('fotos_lugares_mais_que_max', com(P('f', 'FOTOS', { max: 2, lugares: LUGARES })), [`${pp(1)}.lugares`]);
c('fotos_lugares_sete', com(P('f', 'FOTOS', { lugares: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })), [`${pp(1)}.lugares`]);
c('fotos_lugares_lista_vazia', com(P('f', 'FOTOS', { lugares: [] })), [`${pp(1)}.lugares`]);
c('fotos_lugares_em_nota', com(P('n', 'NOTA', { lugares: ['a'] })), [`${pp(1)}.lugares`]);
c('fotos_lugares_em_texto', com(P('t', 'TEXTO', { lugares: ['a'] })), [`${pp(1)}.lugares`]);
ca('anamnese_fotos_lugares_ok', { formato: 2, instrucoes: [], secoes: [secao(1, [P('f', 'FOTOS', { lugares: LUGARES })])] });
ca('anamnese_fotos_lugares_repetido', { formato: 2, instrucoes: [], secoes: [secao(1, [P('f', 'FOTOS', { lugares: ['Frente', 'frente'] })])] },
  ['secoes[0].perguntas[0].lugares[1]']);
ca('anamnese_fotos_duas_e_nota_escala_ok', { formato: 2, instrucoes: [], secoes: [secao(1, [P('f1', 'FOTOS', { max: 3 }), P('f2', 'FOTOS'), P('n', 'NOTA', { min: 1, max: 5 })])] });

c('destaques_4_ok', com(...notas(1, 4).map((p) => ({ ...p, destaque: true }))));
c('destaques_5', com(...notas(1, 5).map((p) => ({ ...p, destaque: true }))), [`${pp(5)}.destaque`]);
c('destaque_sim_nao_e_escolha_ok', com(P('s', 'SIM_NAO', { destaque: true, rotuloCurto: 'Sim' }), P('e', 'ESCOLHA_UNICA', { destaque: true, opcoes: opts(2) })));
c('destaque_em_texto', com(P('t', 'TEXTO', { destaque: true })), [`${pp(1)}.destaque`]);
c('rotulo_curto_sem_destaque', com(P('n', 'NOTA', { rotuloCurto: 'Curto' })), [`${pp(1)}.rotuloCurto`]);
c('rotulo_curto_com_destaque_false', com(P('n', 'NOTA', { destaque: false, rotuloCurto: 'X' })), [`${pp(1)}.rotuloCurto`]);
c('rotulo_curto_21', com(P('n', 'NOTA', { destaque: true, rotuloCurto: 'a'.repeat(21) })), [`${pp(1)}.rotuloCurto`]);
c('rotulo_curto_20_ok', com(P('n', 'NOTA', { destaque: true, rotuloCurto: 'a'.repeat(20) })));
c('rotulo_curto_em_branco_ok', com(P('n', 'NOTA', { rotuloCurto: '  ' })));

c('ajuda_automatica_texto_e_numero_ok', com(P('t', 'TEXTO', { ajudaAutomatica: 'MEDIA_DIAS_TREINO' }), P('n', 'NUMERO', { ajudaAutomatica: 'MEDIA_DIAS_TREINO' })));
c('ajuda_automatica_em_nota', com(P('n', 'NOTA', { ajudaAutomatica: 'MEDIA_DIAS_TREINO' })), [`${pp(1)}.ajudaAutomatica`]);

c('perguntas_40_na_secao_ok', { formato: 2, instrucoes: [], secoes: [secao(1, [P('peso', 'PESO'), ...notas(1, 39)])] });
c('perguntas_41_na_secao', { formato: 2, instrucoes: [], secoes: [secao(1, [P('peso', 'PESO'), ...notas(1, 40)])] }, ['secoes[0].perguntas']);
c('perguntas_80_no_total_ok', { formato: 2, instrucoes: [], secoes: [secao(1, [P('peso', 'PESO'), ...notas(1, 39)]), secao(2, notas(40, 79))] });
c('perguntas_81_no_total', { formato: 2, instrucoes: [], secoes: [secao(1, [P('peso', 'PESO'), ...notas(1, 39)]), secao(2, notas(40, 79)), secao(3, notas(80, 80))] }, ['secoes']);
c('secoes_15_ok', { formato: 2, instrucoes: [], secoes: Array.from({ length: 15 }, (_, i) => secao(i + 1, i === 0 ? [P('peso', 'PESO')] : [P(`n${i}`, 'NOTA')])) });
c('secoes_16', { formato: 2, instrucoes: [], secoes: Array.from({ length: 16 }, (_, i) => secao(i + 1, i === 0 ? [P('peso', 'PESO')] : [P(`n${i}`, 'NOTA')])) }, ['secoes']);
const longos = (n) => Array.from({ length: n }, (_, i) => P(`t${i}`, 'TEXTO_LONGO'));
c('capacidade_de_texto_40000_ok', com(...longos(20)));
c('capacidade_de_texto_acima', com(...longos(21)), ['secoes']);

// ---- Anamnese: finalidade, tipos novos, imagem e condição ----
const IMG = '0b6f9a1e-5c3d-4e2a-9f7b-1a2b3c4d5e6f';
const so = (...ps) => ({ formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Geral', perguntas: ps }] });
const lin = (n, pre = 'l') => Array.from({ length: n }, (_, i) => ({ id: `${pre}${i}`, rotulo: `Linha ${i}` }));
const col = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, rotulo: `Coluna ${i}` }));
const ACE = (extra = {}) => P('a', 'ACEITE', { texto: 'Regras da consultoria (texto fictício).', declaracao: 'Li e concordo.', ...extra });
const G = (extra = {}) => P('g', 'GRADE', { linhas: lin(2), colunas: col(3), ...extra });

ca('anamnese_sem_peso_nao_avisa', so(P('n', 'NOTA')));
ca('anamnese_com_peso_ok', so(P('peso', 'PESO'), P('n', 'NOTA')));
ca('anamnese_data_automatica', so(P('d', 'DATA_AUTOMATICA')), ['secoes[0].perguntas[0].tipo']);
ca('anamnese_ajuda_automatica', so(P('t', 'TEXTO', { ajudaAutomatica: 'MEDIA_DIAS_TREINO' })), ['secoes[0].perguntas[0].ajudaAutomatica']);
ca('tipos_novos_validos', so(P('nasc', 'DATA', { somentePassado: true }), P('fone', 'TELEFONE'), P('mail', 'EMAIL'), G(), ACE(),
  P('info', 'INFORMATIVO', { texto: 'Explicação (fictícia).', imagemId: IMG }), P('info2', 'INFORMATIVO')));
c('tipos_novos_na_atualizacao_ok', com(P('d', 'DATA'), P('t', 'TELEFONE'), P('e', 'EMAIL')));
c('somente_passado_fora_de_data', com(P('t', 'TEXTO', { somentePassado: true })), [`${pp(1)}.somentePassado`]);
c('grade_sem_linhas_e_uma_coluna', com(G({ linhas: [], colunas: col(1) })), [`${pp(1)}.linhas`, `${pp(1)}.colunas`]);
c('grade_ausentes', com(P('g', 'GRADE')), [`${pp(1)}.linhas`, `${pp(1)}.colunas`]);
c('grade_30_linhas_10_colunas_ok', com(G({ linhas: lin(30), colunas: col(10) })));
c('grade_31_linhas_11_colunas', com(G({ linhas: lin(31), colunas: col(11) })), [`${pp(1)}.linhas`, `${pp(1)}.colunas`]);
c('grade_repetidos_e_vazios', com(G({ linhas: [{ id: 'l0', rotulo: 'Dor' }, { id: 'l1', rotulo: ' dor ' }, { id: 'l1', rotulo: '' }],
  colunas: [{ id: 'com espaço', rotulo: 'A' }, { id: 'c1', rotulo: 'B' }] })),
  [`${pp(1)}.linhas[1].rotulo`, `${pp(1)}.linhas[2].id`, `${pp(1)}.linhas[2].rotulo`, `${pp(1)}.colunas[0].id`]);
c('grade_linha_com_imagem', com(G({ linhas: [{ id: 'l0', rotulo: 'A', imagemId: IMG }] })), [`${pp(1)}.linhas[0].imagemId`]);
c('linhas_em_tipo_errado', com(P('n', 'NOTA', { linhas: lin(1), colunas: col(2) })), [`${pp(1)}.linhas`, `${pp(1)}.colunas`]);
c('aceite_sem_texto_e_declaracao', com(P('a', 'ACEITE')), [`${pp(1)}.texto`, `${pp(1)}.declaracao`]);
c('aceite_em_branco', com(ACE({ texto: '  ', declaracao: ' ' })), [`${pp(1)}.texto`, `${pp(1)}.declaracao`]);
c('aceite_texto_4000_ok', com(ACE({ texto: 'a'.repeat(4000), declaracao: 'b'.repeat(200) })));
c('aceite_texto_4001_declaracao_201', com(ACE({ texto: 'a'.repeat(4001), declaracao: 'b'.repeat(201) })), [`${pp(1)}.texto`, `${pp(1)}.declaracao`]);
c('informativo_texto_4001', com(P('i', 'INFORMATIVO', { texto: 'a'.repeat(4001) })), [`${pp(1)}.texto`]);
c('texto_e_declaracao_em_tipo_errado', com(P('t', 'TEXTO', { texto: 'x', declaracao: 'y' })), [`${pp(1)}.texto`, `${pp(1)}.declaracao`]);
c('imagem_valida_na_pergunta_e_opcao', com(P('e', 'ESCOLHA_UNICA', { imagemId: IMG, opcoes: [{ id: 'a', rotulo: 'A', imagemId: IMG }, { id: 'b', rotulo: 'B' }] })));
c('imagem_invalida', com(P('e', 'ESCOLHA_UNICA', { imagemId: 'abc', opcoes: [{ id: 'a', rotulo: 'A', imagemId: IMG.toUpperCase() }, { id: 'b', rotulo: 'B' }] })),
  [`${pp(1)}.imagemId`, `${pp(1)}.opcoes[0].imagemId`]);
const SQ = (id = 's', extra = {}) => P(id, 'SIM_NAO', extra);
const E2 = (id = 'e', extra = {}) => P(id, 'ESCOLHA_UNICA', { opcoes: opts(3), ...extra });
const se = (perguntaId, ...valores) => ({ mostrarSe: { perguntaId, valores } });
c('condicao_valida', { formato: 2, instrucoes: [], secoes: [
  { uid: 's1', titulo: 'A', perguntas: [P('peso', 'PESO'), SQ(), P('t', 'TEXTO', se('s', 'sim')), E2(), P('m', 'MULTIPLA_ESCOLHA', { opcoes: opts(2), ...se('e', 'o0', 'o2') }),
    P('n', 'NOTA', se('m', 'o1'))] },
  { uid: 's2', titulo: 'B', ...se('s', 'nao'), perguntas: [P('x', 'TEXTO')] },
] });
c('condicao_para_pergunta_posterior', com(P('t', 'TEXTO', se('s', 'sim')), SQ()), [`${pp(1)}.mostrarSe.perguntaId`]);
c('condicao_em_si_mesma', com(SQ('s', se('s', 'sim'))), [`${pp(1)}.mostrarSe.perguntaId`]);
c('condicao_para_tipo_errado', com(P('n', 'NOTA'), P('t', 'TEXTO', se('n', '5'))), [`${pp(2)}.mostrarSe.perguntaId`]);
c('condicao_para_inexistente', com(P('t', 'TEXTO', se('fantasma', 'sim'))), [`${pp(1)}.mostrarSe.perguntaId`]);
c('condicao_sem_valores', com(SQ(), P('t', 'TEXTO', se('s'))), [`${pp(2)}.mostrarSe.valores`]);
c('condicao_valor_inexistente', com(E2(), P('t', 'TEXTO', se('e', 'o0', 'zz'))), [`${pp(2)}.mostrarSe.valores`]);
c('condicao_sim_nao_com_valor_de_opcao', com(SQ(), P('t', 'TEXTO', se('s', 'true'))), [`${pp(2)}.mostrarSe.valores`]);
c('condicao_valores_repetidos', com(SQ(), P('t', 'TEXTO', se('s', 'sim', 'sim'))), [`${pp(2)}.mostrarSe.valores`]);
c('condicao_de_secao_para_pergunta_da_propria_secao', { formato: 2, instrucoes: [], secoes: [
  { uid: 's1', titulo: 'A', ...se('s', 'sim'), perguntas: [P('peso', 'PESO'), SQ()] }] }, ['secoes[0].mostrarSe.perguntaId']);

// Destino no perfil (fase C): só na anamnese, tipo compatível, um por campo; a data da pesagem é uma DATA "só hoje ou antes".
const DP = (extra = {}) => P('peso', 'PESO', { destino: 'PESO', ...extra });
const DS = (id = 'pesagem', extra = {}) => P(id, 'DATA', { somentePassado: true, ...extra });
ca('destino_peso_e_objetivo_ok', so(DS(), DP({ destinoData: 'pesagem' }), P('obj', 'TEXTO', { destino: 'OBJETIVO' })));
ca('destino_data_da_pesagem_depois_ok', so(DP({ destinoData: 'pesagem' }), DS()));
ca('destino_peso_sem_data_ok', so(DP()));
c('destino_na_atualizacao', com(P('o', 'TEXTO', { destino: 'OBJETIVO' })), [`${pp(1)}.destino`]);
ca('destino_tipo_errado', so(P('o', 'TEXTO_LONGO', { destino: 'OBJETIVO' }), P('n', 'NUMERO', { destino: 'PESO' })),
  ['secoes[0].perguntas[0].destino', 'secoes[0].perguntas[1].destino']);
ca('destino_repetido', so(P('a', 'TEXTO', { destino: 'OBJETIVO' }), P('b', 'TEXTO', { destino: 'OBJETIVO' })), ['secoes[0].perguntas[1].destino']);
ca('destino_data_sem_destino_peso', so(DS(), P('peso', 'PESO', { destinoData: 'pesagem' })), ['secoes[0].perguntas[1].destinoData']);
ca('destino_data_sem_somente_passado', so(DS('pesagem', { somentePassado: undefined }), DP({ destinoData: 'pesagem' })),
  ['secoes[0].perguntas[1].destinoData']);
ca('destino_data_inexistente_e_de_texto', { formato: 2, instrucoes: [], secoes: [
  { uid: 's1', titulo: 'A', perguntas: [P('t', 'TEXTO'), DP({ destinoData: 'fantasma' })] },
  { uid: 's2', titulo: 'B', perguntas: [P('p2', 'NOTA', {}), P('x', 'TEXTO', { destinoData: 't' })] }] },
  ['secoes[0].perguntas[1].destinoData', 'secoes[1].perguntas[1].destinoData']);
ca('destino_data_aponta_para_texto', so(P('t', 'TEXTO'), DP({ destinoData: 't' })), ['secoes[0].perguntas[1].destinoData']);

// CPF, telefone e endereço no cadastro (destinos novos) e o tipo ENDERECO, que só existe na anamnese.
const DCPF = (id = 'cpf', extra = {}) => P(id, 'TEXTO', { destino: 'CPF', ...extra });
const DTEL = (id = 'tel', extra = {}) => P(id, 'TELEFONE', { destino: 'TELEFONE', ...extra });
const DEND = (id = 'end', extra = {}) => P(id, 'ENDERECO', { destino: 'ENDERECO', ...extra });
ca('destino_cpf_telefone_endereco_ok', so(DCPF(), DTEL(), DEND()));
ca('endereco_sem_destino_ok', so(P('end', 'ENDERECO', { obrigatoria: true })));
ca('destino_tipo_errado_dos_novos', so(DCPF('a', { tipo: 'TEXTO_LONGO' }), DTEL('b', { tipo: 'TEXTO' }), DEND('c', { tipo: 'TEXTO' })),
  ['secoes[0].perguntas[0].destino', 'secoes[0].perguntas[1].destino', 'secoes[0].perguntas[2].destino']);
ca('destino_cpf_em_pergunta_de_endereco', so(DEND('a', { destino: 'CPF' }), P('b', 'TELEFONE', { destino: 'CPF' })),
  ['secoes[0].perguntas[0].destino', 'secoes[0].perguntas[1].destino']);
ca('destino_cpf_telefone_endereco_repetidos', so(DCPF('a'), DCPF('b'), DTEL('c'), DTEL('d'), DEND('e'), DEND('f')),
  ['secoes[0].perguntas[1].destino', 'secoes[0].perguntas[3].destino', 'secoes[0].perguntas[5].destino']);
ca('destino_data_em_cpf', so(DS(), DCPF('c', { destinoData: 'pesagem' })), ['secoes[0].perguntas[1].destinoData']);
c('endereco_na_atualizacao', com(P('e', 'ENDERECO')), [`${pp(1)}.tipo`]);
c('endereco_com_destino_na_atualizacao', com(DEND('e')), [`${pp(1)}.tipo`, `${pp(1)}.destino`]);
c('destino_cpf_e_telefone_na_atualizacao', com(DCPF('a'), DTEL('b')), [`${pp(1)}.destino`, `${pp(2)}.destino`]);

const opcoesDeSexo = [
  { id: 'm', rotulo: 'Masculino', valorNoCadastro: 'MASCULINO' },
  { id: 'f', rotulo: 'Feminino', valorNoCadastro: 'FEMININO' },
  { id: 'n', rotulo: 'Prefiro não dizer' },
];
const DSEXO = (id = 'sexo', extra = {}) => P(id, 'ESCOLHA_UNICA', { destino: 'SEXO', opcoes: opcoesDeSexo, ...extra });
ca('destino_sexo_ok', so(DSEXO()));
ca('destino_sexo_sem_valor', so(DSEXO('sexo', { opcoes: [{ id: 'a', rotulo: 'A' }, { id: 'b', rotulo: 'B' }] })), ['secoes[0].perguntas[0].opcoes']);
ca('destino_sexo_valor_invalido', so(DSEXO('sexo', { opcoes: [{ id: 'a', rotulo: 'A', valorNoCadastro: 'X' }, { id: 'b', rotulo: 'B' }] })),
  ['secoes[0].perguntas[0].opcoes', 'secoes[0].perguntas[0].opcoes[0].valorNoCadastro']);
ca('destino_sexo_repetido', so(DSEXO('a'), DSEXO('b')), ['secoes[0].perguntas[1].destino']);
ca('destino_sexo_tipo_errado', so(P('t', 'TEXTO', { destino: 'SEXO' })), ['secoes[0].perguntas[0].destino', 'secoes[0].perguntas[0].opcoes']);
c('destino_sexo_na_atualizacao', com(DSEXO()), [`${pp(1)}.destino`]);

// Data de nascimento (V070): só da pergunta DATA, uma por questionário, só na anamnese. Nome e e-mail seguem sem efeito.
const DNASC = (id = 'nasc', extra = {}) => P(id, 'DATA', { destino: 'DATA_NASCIMENTO', ...extra });
ca('destino_nascimento_ok', so(DNASC()));
ca('destino_nascimento_e_pesagem_ok', so(DS(), DP({ destinoData: 'pesagem' }), DNASC()));
ca('destino_nascimento_tipo_errado', so(DNASC('a', { tipo: 'TEXTO' })), ['secoes[0].perguntas[0].destino']);
ca('destino_nascimento_repetido', so(DNASC('a'), DNASC('b')), ['secoes[0].perguntas[1].destino']);
ca('destino_nome_e_email_sem_efeito', so(P('n', 'TEXTO', { destino: 'NOME' }), P('e', 'EMAIL', { destino: 'EMAIL' })),
  ['secoes[0].perguntas[0].destino', 'secoes[0].perguntas[1].destino']);
c('destino_nascimento_na_atualizacao', com(DNASC()), [`${pp(1)}.destino`]);

// Inscrição (página "Quero ser aluno", D5 e D6 de docs/planos/inscricao-com-perguntas-proprias.md): sem FOTOS, ENDERECO,
// PESO, NOTAS_POR_DIA e DATA_AUTOMATICA, sem destino no cadastro, sem imagem e sem ajuda automática; sem aviso de peso.
const ci = (nome, conteudo, erros = [], avisos = []) => c(nome, conteudo, erros, avisos, 'INSCRICAO');
ci('inscricao_tipos_permitidos_ok', so(P('obs', 'TEXTO_LONGO'), P('t', 'TEXTO'), P('n', 'NOTA'), SQ(), E2(), P('m', 'MULTIPLA_ESCOLHA', { opcoes: opts(2) }),
  P('num', 'NUMERO', { unidade: 'kg' }), P('d', 'DATA', { somentePassado: true }), P('fone', 'TELEFONE'), P('mail', 'EMAIL'), G(), ACE(),
  P('info', 'INFORMATIVO', { texto: 'Explicação (fictícia).' }), P('cond', 'TEXTO', se('s', 'sim'))));
ci('inscricao_tipos_proibidos', so(P('f', 'FOTOS'), P('e', 'ENDERECO'), P('peso', 'PESO'), P('nd', 'NOTAS_POR_DIA', { dias: [1] }), P('da', 'DATA_AUTOMATICA')),
  [0, 1, 2, 3, 4].map((k) => `secoes[0].perguntas[${k}].tipo`));
ci('inscricao_sem_peso_nao_avisa', so(P('t', 'TEXTO')));
ci('inscricao_imagem_na_pergunta_e_na_opcao', so(P('e', 'ESCOLHA_UNICA', { imagemId: IMG, opcoes: [{ id: 'a', rotulo: 'A', imagemId: IMG }, { id: 'b', rotulo: 'B' }] }),
  P('i', 'INFORMATIVO', { texto: 'x', imagemId: 'abc' })),
  ['secoes[0].perguntas[0].imagemId', 'secoes[0].perguntas[0].opcoes[0].imagemId', 'secoes[0].perguntas[1].imagemId']);
ci('inscricao_destinos', so(P('o', 'TEXTO', { destino: 'OBJETIVO' }), DCPF('c'), DTEL('f'), DSEXO('s')),
  ['secoes[0].perguntas[0].destino', 'secoes[0].perguntas[1].destino', 'secoes[0].perguntas[2].destino', 'secoes[0].perguntas[3].destino']);
ci('inscricao_destino_nascimento', so(DNASC()), ['secoes[0].perguntas[0].destino']);
// Profissão: o único destino que também vale na inscrição; TEXTO e um por formulário.
const DPROF = (id = 'p') => P(id, 'TEXTO', { destino: 'PROFISSAO' });
ci('inscricao_destino_profissao_ok', so(DPROF()));
ci('inscricao_destino_profissao_repetido', so(DPROF('a'), DPROF('b')), ['secoes[0].perguntas[1].destino']);
ca('destino_profissao_ok', so(DPROF()));
ca('destino_profissao_tipo_errado', so(P('p', 'TEXTO_LONGO', { destino: 'PROFISSAO' })), ['secoes[0].perguntas[0].destino']);
ci('inscricao_ajuda_automatica', so(P('t', 'TEXTO', { ajudaAutomatica: 'MEDIA_DIAS_TREINO' })), ['secoes[0].perguntas[0].ajudaAutomatica']);
// O padrão de inscrição que a V050 cria em toda consultoria (a mesma pergunta "Observação").
ci('inscricao_padrao_da_v050', JSON.parse(readFileSync(`${RAIZ}/api/src/main/resources/db/migration/V050__inscricao_com_perguntas_proprias.sql`, 'utf8')
  .match(/modelo jsonb := '(.*?)'::jsonb;/)[1].replace(/''/g, "'")));

// ITENS_DO_PLANO (só na atualização): `fonte` obrigatória, `max` de 1 a 20 (o mesmo campo das FOTOS), `motivo` NENHUM (padrão),
// OPCIONAL ou OBRIGATORIO e `rotuloMotivo` (até 60, só com motivo; cada pergunta com motivo soma max (ou 20) x 300 à capacidade de texto).
const IT = (extra = {}) => P('i', 'ITENS_DO_PLANO', extra);
const ITF = (extra = {}) => IT({ fonte: 'ALIMENTOS_DA_DIETA', ...extra });
c('itens_sem_fonte', com(IT()), [`${pp(1)}.fonte`]);
c('itens_max_1_sem_fonte', com(IT({ max: 1 })), [`${pp(1)}.fonte`]);
c('itens_max_20_sem_fonte', com(IT({ max: 20 })), [`${pp(1)}.fonte`]);
c('itens_max_0', com(IT({ max: 0 })), [`${pp(1)}.fonte`, `${pp(1)}.max`]);
c('itens_max_21', com(IT({ max: 21 })), [`${pp(1)}.fonte`, `${pp(1)}.max`]);
c('itens_max_decimal', com(IT({ max: 1.5 })), [`${pp(1)}.fonte`, `${pp(1)}.max`]);
c('max_em_texto_continua_recusado', com(P('t', 'TEXTO', { max: 1 })), [`${pp(1)}.max`]);
ca('itens_na_anamnese', so(IT()), ['secoes[0].perguntas[0].tipo', 'secoes[0].perguntas[0].fonte']);
ci('itens_na_inscricao', so(IT()), ['secoes[0].perguntas[0].tipo', 'secoes[0].perguntas[0].fonte']);
{
  for (const fonte of ['ALIMENTOS_DA_DIETA', 'EXERCICIOS_DO_TREINO', 'DIAS_TREINADOS']) c(`itens_fonte_${fonte.toLowerCase()}_ok`, com(IT({ fonte })));
  c('itens_fonte_desconhecida', com(IT({ fonte: 'SUPLEMENTOS' })), [`${pp(1)}.fonte`]);
  c('itens_completo_ok', com(ITF({ max: 1, motivo: 'OBRIGATORIO', rotuloMotivo: 'a'.repeat(60) })));
  c('itens_motivo_opcional_ok', com(ITF({ motivo: 'OPCIONAL', rotuloMotivo: 'Onde e como doeu?' })));
  c('itens_motivo_nenhum_explicito_ok', com(ITF({ motivo: 'NENHUM' })));
  c('itens_motivo_desconhecido', com(ITF({ motivo: 'TALVEZ' })), [`${pp(1)}.motivo`]);
  c('itens_rotulo_do_motivo_61', com(ITF({ motivo: 'OPCIONAL', rotuloMotivo: 'a'.repeat(61) })), [`${pp(1)}.rotuloMotivo`]);
  c('itens_rotulo_do_motivo_sem_motivo', com(ITF({ rotuloMotivo: 'Por quê?' })), [`${pp(1)}.rotuloMotivo`]);
  c('itens_rotulo_do_motivo_com_motivo_nenhum', com(ITF({ motivo: 'NENHUM', rotuloMotivo: 'Por quê?' })), [`${pp(1)}.rotuloMotivo`]);
  c('itens_max_1_e_20_ok', com(ITF({ max: 1 }), ITF({ id: 'j', max: 20 })));
  c('fonte_em_texto', com(P('t', 'TEXTO', { fonte: 'DIAS_TREINADOS' })), [`${pp(1)}.fonte`]);
  c('motivo_em_texto', com(P('t', 'TEXTO', { motivo: 'OPCIONAL' })), [`${pp(1)}.motivo`]);
  c('rotulo_do_motivo_em_texto', com(P('t', 'TEXTO', { rotuloMotivo: 'x' })), [`${pp(1)}.rotuloMotivo`]);
  // capacidade de texto: cada pergunta com motivo soma max (ou 20) x 300; 40000 no total.
  c('itens_capacidade_de_texto_ok', com(...Array.from({ length: 6 }, (_, k) => ITF({ id: `i${k}`, motivo: 'OPCIONAL' }))));
  c('itens_capacidade_de_texto_estoura', com(...Array.from({ length: 7 }, (_, k) => ITF({ id: `i${k}`, motivo: 'OPCIONAL' }))), ['secoes']);
}

// Fábrica: o questionário de onde sai o Padrão de cada consultoria, como está no V001 (o teste de integração confere o banco).
{
  const sql = readFileSync(`${RAIZ}/api/src/main/resources/db/migration/V001__inicial.sql`, 'utf8');
  const m = sql.match(/INSERT INTO public\.atualizacao_modelo VALUES \('[0-9a-f-]+', \d+, '(.*?)', '[^']*'\);/);
  const v2 = JSON.parse(m[1].replace(/''/g, "'"));
  c('fabrica_v2', v2);
  // V058: só o texto do cartão e da data da primeira seção mudou (ids, tipos e regras são os mesmos).
  const v3 = structuredClone(v2);
  v3.secoes[0].titulo = 'Seu envio';
  v3.secoes[0].perguntas[0].rotulo = 'Data marcada';
  c('fabrica_v3', v3);
}

writeFileSync(`${SAIDA}/questionarios.json`, JSON.stringify(casos, null, 1) + '\n');

// ---- respostas ----
const Q = (...perguntas) => ({ secoes: [{ perguntas }] });
const E = (id, extra = {}) => ({ id, tipo: 'ESCOLHA_UNICA', rotulo: id, obrigatoria: false, opcoes: [{ id: 'a', rotulo: 'A' }, { id: 'b', rotulo: 'B' }], ...extra });
const M = (extra = {}) => E('m', { tipo: 'MULTIPLA_ESCOLHA', ...extra });
const N = (extra = {}) => ({ id: 'n', tipo: 'NUMERO', rotulo: 'n', obrigatoria: false, ...extra });
const S = (extra = {}) => ({ id: 's', tipo: 'SIM_NAO', rotulo: 's', obrigatoria: false, ...extra });
const respostas = [];
// fotosLigadas (padrão true): com as fotos desligadas na API a pergunta FOTOS é ignorada. hoje (padrão o dia de hoje):
// limita DATA com somentePassado. chavesAceitas: sem erro, as respostas que sobram depois de descartar as escondidas.
const r = (nome, modelo, resp, campos = [], extra = {}) => respostas.push({ nome, modelo, respostas: resp, camposComErro: [...campos].sort(), ...extra });
const F = (extra = {}) => ({ id: 'f', tipo: 'FOTOS', rotulo: 'f', obrigatoria: false, ...extra });
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

r('escolha_unica_valida', Q(E('e')), { e: 'a' });
r('escolha_unica_opcao_inexistente', Q(E('e')), { e: 'z' }, ['e']);
r('escolha_unica_numero', Q(E('e')), { e: 5 }, ['e']);
r('escolha_unica_obrigatoria_ausente', Q(E('e', { obrigatoria: true })), {}, ['e']);
r('multipla_valida', Q(M()), { m: ['a', 'b'] });
r('multipla_vazia_obrigatoria', Q(M({ obrigatoria: true })), { m: [] }, ['m']);
r('multipla_vazia_opcional', Q(M()), { m: [] });
r('multipla_repetida', Q(M()), { m: ['a', 'a'] }, ['m']);
r('multipla_opcao_inexistente', Q(M()), { m: ['a', 'z'] }, ['m']);
r('multipla_nao_e_lista', Q(M()), { m: 'a' }, ['m']);
r('multipla_item_nao_texto', Q(M()), { m: [1] }, ['m']);
r('numero_valido', Q(N({ min: 0, max: 10 })), { n: 5 });
r('numero_zero_obrigatorio_e_resposta', Q(N({ obrigatoria: true })), { n: 0 });
r('numero_acima_do_maximo', Q(N({ min: 0, max: 10 })), { n: 11 }, ['n']);
r('numero_abaixo_do_minimo', Q(N({ min: 0, max: 10 })), { n: -1 }, ['n']);
r('numero_nos_limites', Q(N({ min: 0, max: 10 })), { n: 10 });
r('numero_casas_a_mais', Q(N()), { n: 2.5 }, ['n']);
r('numero_casas_ok', Q(N({ casas: 1 })), { n: 2.5 });
r('numero_duas_casas', Q(N({ casas: 2 })), { n: 2.25 });
r('numero_como_texto', Q(N()), { n: '5' }, ['n']);
r('numero_sem_limites', Q(N()), { n: 1000000 });
r('numero_acima_do_absoluto', Q(N()), { n: 1000000001 }, ['n']);
r('sim_nao_verdadeiro', Q(S()), { s: true });
r('sim_nao_falso_obrigatorio_e_resposta', Q(S({ obrigatoria: true })), { s: false });
r('sim_nao_como_texto', Q(S()), { s: 'sim' }, ['s']);
r('sim_nao_nulo_obrigatorio', Q(S({ obrigatoria: true })), { s: null }, ['s']);
r('nota_valida_e_invalida', Q({ id: 'a', tipo: 'NOTA', rotulo: 'a', obrigatoria: false }, { id: 'b', tipo: 'NOTA', rotulo: 'b', obrigatoria: false }), { a: 0, b: 11 }, ['b']);
r('peso_invalido', Q({ id: 'peso', tipo: 'PESO', rotulo: 'p', obrigatoria: true }), { peso: 80.55 }, ['peso']);
r('texto_501', Q({ id: 't', tipo: 'TEXTO', rotulo: 't', obrigatoria: false }), { t: 'x'.repeat(501) }, ['t']);
r('texto_longo_2000_ok', Q({ id: 't', tipo: 'TEXTO_LONGO', rotulo: 't', obrigatoria: false }), { t: 'x'.repeat(2000) });
const NT = (extra = {}) => ({ id: 'n', tipo: 'NOTA', rotulo: 'n', obrigatoria: false, ...extra });
r('nota_escala_1_a_5_nas_pontas', Q(NT({ min: 1, max: 5 }), NT({ id: 'm', min: 1, max: 5 })), { n: 1, m: 5 });
r('nota_zero_com_min_1', Q(NT({ min: 1 })), { n: 0 }, ['n']);
r('nota_10_com_max_5', Q(NT({ max: 5 })), { n: 10 }, ['n']);
r('nota_6_com_escala_1_a_5', Q(NT({ min: 1, max: 5 })), { n: 6 }, ['n']);
r('nota_0_e_10_sem_escala', Q(NT(), NT({ id: 'm' })), { n: 0, m: 10 });
r('nota_fracionada_na_escala', Q(NT({ min: 1, max: 5 })), { n: 2.5 }, ['n']);
r('nota_2_com_escala_0_a_2', Q(NT({ min: 0, max: 2 })), { n: 2 });
r('notas_por_dia_vazia_obrigatoria', Q({ id: 'd', tipo: 'NOTAS_POR_DIA', rotulo: 'd', obrigatoria: true, dias: [1, 2] }), { d: {} }, ['d']);
r('notas_por_dia_dia_fora', Q({ id: 'd', tipo: 'NOTAS_POR_DIA', rotulo: 'd', obrigatoria: false, dias: [1, 2] }), { d: { 3: 5 } }, ['d']);
r('resposta_desconhecida_e_ignorada', Q(E('e')), { e: 'a', fantasma: 'x' });
r('tipo_desconhecido_respondido', Q({ id: 'x', tipo: 'TIPO_NOVO', rotulo: 'x', obrigatoria: false }), { x: 'a' }, ['x']);
r('tipo_desconhecido_sem_resposta', Q({ id: 'x', tipo: 'TIPO_NOVO', rotulo: 'x', obrigatoria: false }), {});
r('fotos_validas', Q(F()), { f: [U(1), U(2)] });
r('fotos_no_limite', Q(F()), { f: [1, 2, 3, 4, 5, 6].map(U) });
r('fotos_acima_do_limite', Q(F()), { f: [1, 2, 3, 4, 5, 6, 7].map(U) }, ['f']);
r('fotos_obrigatoria_ausente', Q(F({ obrigatoria: true })), {}, ['f']);
r('fotos_vazia_obrigatoria', Q(F({ obrigatoria: true })), { f: [] }, ['f']);
r('fotos_vazia_opcional', Q(F()), { f: [] });
r('fotos_repetida', Q(F()), { f: [U(1), U(1)] }, ['f']);
r('fotos_repetida_em_maiuscula', Q(F()), { f: [U(10), U(10).toUpperCase()] }, ['f']);
r('fotos_nao_e_uuid', Q(F()), { f: ['foto.jpg'] }, ['f']);
r('fotos_item_nao_texto', Q(F()), { f: [1] }, ['f']);
r('fotos_nao_e_lista', Q(F()), { f: U(1) }, ['f']);
r('fotos_duas_com_max_1', Q(F({ max: 1 })), { f: [U(1), U(2)] }, ['f']);
r('fotos_uma_com_max_1', Q(F({ max: 1 })), { f: [U(1)] });
r('fotos_tres_com_max_3', Q(F({ max: 3 })), { f: [U(1), U(2), U(3)] });
r('fotos_duas_perguntas', Q(F(), F({ id: 'g', max: 2 })), { f: [U(1)], g: [U(2), U(3)] });
r('fotos_duas_perguntas_uma_acima', Q(F({ max: 2 }), F({ id: 'g', max: 2 })), { f: [U(1), U(2)], g: [U(3), U(4), U(5)] }, ['g']);
// Com lugares, a foto de posição i é o lugar i: no máximo uma por lugar (o max, se vier maior, não vale mais que eles).
const LG = ['Frente', 'Costas'];
r('fotos_lugares_uma_por_lugar', Q(F({ lugares: LG })), { f: [U(1), U(2)] });
r('fotos_lugares_menos_fotos_que_lugares', Q(F({ lugares: LG })), { f: [U(1)] });
r('fotos_lugares_seis_ok', Q(F({ lugares: ['a', 'b', 'c', 'd', 'e', 'f'] })), { f: [1, 2, 3, 4, 5, 6].map(U) });
r('fotos_lugares_mais_fotos_que_lugares', Q(F({ lugares: LG })), { f: [U(1), U(2), U(3)] }, ['f']);
r('fotos_lugares_manda_mais_que_o_max', Q(F({ max: 6, lugares: LG })), { f: [U(1), U(2), U(3)] }, ['f']);
r('fotos_lugares_max_igual_aos_lugares', Q(F({ max: 2, lugares: LG })), { f: [U(1), U(2)] });
r('fotos_lugares_repetida', Q(F({ lugares: LG })), { f: [U(1), U(1)] }, ['f']);
r('fotos_lugares_obrigatoria_ausente', Q(F({ obrigatoria: true, lugares: LG })), {}, ['f']);
r('fotos_desligadas_ignora_a_pergunta', Q(F({ obrigatoria: true })), { f: 'lixo' }, [], { fotosLigadas: false });
r('fotos_desligadas_sem_resposta_obrigatoria', Q(F({ obrigatoria: true })), {}, [], { fotosLigadas: false });

// Tipos novos (dados fictícios).
const D = (extra = {}) => ({ id: 'd', tipo: 'DATA', rotulo: 'd', obrigatoria: false, ...extra });
const HOJE = { hoje: '2026-10-19' };
r('data_valida', Q(D()), { d: '1990-05-10' }, [], HOJE);
r('data_inexistente', Q(D()), { d: '1990-02-30' }, ['d'], HOJE);
r('data_formato_br', Q(D()), { d: '10/05/1990' }, ['d'], HOJE);
// Faixa da pergunta DATA (C76): de 01/01/1900 até 31/12 do ano de hoje + 5 (2031, com hoje fixo em 2026); com somentePassado, até hoje.
r('data_ano_1899', Q(D()), { d: '1899-12-31' }, ['d'], HOJE);
r('data_ano_1900_primeiro_dia_ok', Q(D()), { d: '1900-01-01' }, [], HOJE);
r('data_ano_0260', Q(D()), { d: '0260-11-01' }, ['d'], HOJE);
r('data_ultimo_dia_do_ano_mais_5_ok', Q(D()), { d: '2031-12-31' }, [], HOJE);
r('data_primeiro_dia_do_ano_mais_6', Q(D()), { d: '2032-01-01' }, ['d'], HOJE);
r('data_ano_2101', Q(D()), { d: '2101-01-01' }, ['d'], HOJE);
r('data_hoje_somente_passado_ok', Q(D({ somentePassado: true })), { d: '2026-10-19' }, [], HOJE);
r('data_amanha_somente_passado', Q(D({ somentePassado: true })), { d: '2026-10-20' }, ['d'], HOJE);
r('data_1900_somente_passado_ok', Q(D({ somentePassado: true })), { d: '1900-01-01' }, [], HOJE);
r('data_1899_somente_passado', Q(D({ somentePassado: true })), { d: '1899-12-31' }, ['d'], HOJE);
r('data_futura_sem_restricao_ok', Q(D()), { d: '2030-01-01' }, [], HOJE);
r('data_numero', Q(D()), { d: 19900510 }, ['d'], HOJE);
const T = (extra = {}) => ({ id: 'f', tipo: 'TELEFONE', rotulo: 'f', obrigatoria: false, ...extra });
r('telefone_valido', Q(T()), { f: '(45) 99999-8888' });
r('telefone_com_55', Q(T()), { f: '+55 45 99999-8888' });
r('telefone_curto', Q(T()), { f: '9999-8888' }, ['f']);
r('telefone_com_letra', Q(T()), { f: '(45) 9999A-8888' }, ['f']);
r('telefone_14_digitos', Q(T()), { f: '55 45 999998888 1' }, ['f']);
r('telefone_obrigatorio_vazio', Q(T({ obrigatoria: true })), { f: '  ' }, ['f']);
const M2 = (extra = {}) => ({ id: 'e', tipo: 'EMAIL', rotulo: 'e', obrigatoria: false, ...extra });
r('email_valido', Q(M2()), { e: 'pessoa@exemplo.com.br' });
r('email_sem_arroba', Q(M2()), { e: 'pessoa.exemplo.com' }, ['e']);
r('email_com_espaco', Q(M2()), { e: 'pes soa@exemplo.com' }, ['e']);
r('email_sem_dominio', Q(M2()), { e: 'pessoa@exemplo' }, ['e']);
r('email_255', Q(M2()), { e: `${'a'.repeat(243)}@exemplo.com` }, ['e']);
const GR = (extra = {}) => ({ id: 'g', tipo: 'GRADE', rotulo: 'g', obrigatoria: false,
  linhas: [{ id: 'l0', rotulo: 'A' }, { id: 'l1', rotulo: 'B' }], colunas: [{ id: 'c0', rotulo: 'Nunca' }, { id: 'c1', rotulo: 'Sempre' }], ...extra });
r('grade_completa', Q(GR({ obrigatoria: true })), { g: { l0: 'c0', l1: 'c1' } });
r('grade_parcial_opcional', Q(GR()), { g: { l0: 'c1' } });
r('grade_parcial_obrigatoria', Q(GR({ obrigatoria: true })), { g: { l0: 'c1' } }, ['g']);
r('grade_vazia_obrigatoria', Q(GR({ obrigatoria: true })), { g: {} }, ['g']);
r('grade_linha_inexistente', Q(GR()), { g: { l9: 'c0' } }, ['g']);
r('grade_coluna_inexistente', Q(GR()), { g: { l0: 'c9' } }, ['g']);
r('grade_valor_nao_texto', Q(GR()), { g: { l0: 1 } }, ['g']);
r('grade_nao_objeto', Q(GR()), { g: ['c0'] }, ['g']);
const AC = (extra = {}) => ({ id: 'a', tipo: 'ACEITE', rotulo: 'a', obrigatoria: false, texto: 't', declaracao: 'd', ...extra });
r('aceite_marcado', Q(AC({ obrigatoria: true })), { a: true });
r('aceite_falso', Q(AC()), { a: false }, ['a']);
r('aceite_obrigatorio_ausente', Q(AC({ obrigatoria: true })), {}, ['a']);
r('aceite_texto', Q(AC()), { a: 'sim' }, ['a']);
r('informativo_ignorado', Q({ id: 'i', tipo: 'INFORMATIVO', rotulo: 'i', obrigatoria: true }), { i: 'lixo' }, [], { chavesAceitas: [] });
// Condição: escondida não é obrigatória e a resposta dela é descartada (nunca vira "não").
const SN = (id, extra = {}) => ({ id, tipo: 'SIM_NAO', rotulo: id, obrigatoria: false, ...extra });
const TX = (id, extra = {}) => ({ id, tipo: 'TEXTO', rotulo: id, obrigatoria: false, ...extra });
const quando = (perguntaId, ...valores) => ({ mostrarSe: { perguntaId, valores } });
r('condicao_escondida_nao_obriga', Q(SN('s'), TX('t', { obrigatoria: true, ...quando('s', 'sim') })), { s: false }, [], { chavesAceitas: ['s'] });
r('condicao_visivel_obriga', Q(SN('s'), TX('t', { obrigatoria: true, ...quando('s', 'sim') })), { s: true }, ['t']);
r('condicao_escondida_descarta_resposta', Q(SN('s'), TX('t', quando('s', 'sim'))), { s: false, t: 'texto fictício' }, [], { chavesAceitas: ['s'] });
r('condicao_escondida_resposta_invalida_ignorada', Q(SN('s'), TX('t', quando('s', 'sim'))), { s: false, t: 5 }, [], { chavesAceitas: ['s'] });
r('condicao_sem_resposta_de_controle_esconde', Q(SN('s'), TX('t', { obrigatoria: true, ...quando('s', 'nao') })), {}, [], { chavesAceitas: [] });
r('condicao_nao_mostra', Q(SN('s'), TX('t', { obrigatoria: true, ...quando('s', 'nao') })), { s: false }, ['t']);
r('condicao_multipla_alguma_marcada', Q(M(), TX('t', { obrigatoria: true, ...quando('m', 'b') })), { m: ['a', 'b'] }, ['t']);
r('condicao_multipla_nenhuma_marcada', Q(M(), TX('t', { obrigatoria: true, ...quando('m', 'b') })), { m: ['a'], t: 'x' }, [], { chavesAceitas: ['m'] });
r('condicao_escolha_unica', Q(E('e'), TX('t', quando('e', 'a'))), { e: 'a', t: 'x' }, [], { chavesAceitas: ['e', 't'] });
r('condicao_controle_invalido_esconde', Q(E('e'), TX('t', { obrigatoria: true, ...quando('e', 'a') })), { e: 'z' }, ['e']);
r('condicao_em_cadeia', Q(SN('s'), E('e', quando('s', 'sim')), TX('t', { obrigatoria: true, ...quando('e', 'a') })),
  { s: false, e: 'a' }, [], { chavesAceitas: ['s'] });
r('condicao_de_secao', { secoes: [{ perguntas: [SN('s')] }, { ...quando('s', 'sim'), perguntas: [TX('t', { obrigatoria: true }), TX('u')] }] },
  { s: false, u: 'x' }, [], { chavesAceitas: ['s'] });
r('condicao_de_secao_visivel', { secoes: [{ perguntas: [SN('s')] }, { ...quando('s', 'sim'), perguntas: [TX('t', { obrigatoria: true })] }] },
  { s: true }, ['t']);

// Texto que vai para o objetivo do cadastro cabe nele (200).
const OB = (extra = {}) => ({ id: 'o', tipo: 'TEXTO', rotulo: 'o', obrigatoria: false, destino: 'OBJETIVO', ...extra });
r('objetivo_200_ok', Q(OB()), { o: 'x'.repeat(200) });
r('objetivo_201', Q(OB()), { o: 'x'.repeat(201) }, ['o']);
r('texto_sem_destino_500_ok', Q(TX('t')), { t: 'x'.repeat(500) });
const PF = () => OB({ destino: 'PROFISSAO' });
r('profissao_80_ok', Q(PF()), { o: 'x'.repeat(80) });
r('profissao_81', Q(PF()), { o: 'x'.repeat(81) }, ['o']);

// CPF, telefone e endereço que alimentam o cadastro (dados fictícios; os CPFs têm dígitos verificadores corretos).
const CP = (extra = {}) => ({ id: 'c', tipo: 'TEXTO', rotulo: 'c', obrigatoria: false, destino: 'CPF', ...extra });
r('cpf_destino_formatado_ok', Q(CP()), { c: '529.982.247-25' });
r('cpf_destino_so_digitos_ok', Q(CP()), { c: '52998224725' });
r('cpf_destino_outro_valido_ok', Q(CP()), { c: '123.456.789-09' });
r('cpf_destino_digito_errado', Q(CP()), { c: '529.982.247-26' }, ['c']);
r('cpf_destino_digitos_iguais', Q(CP()), { c: '111.111.111-11' }, ['c']);
r('cpf_destino_15_caracteres', Q(CP()), { c: '529.982.247-250' }, ['c']);
r('cpf_destino_curto', Q(CP()), { c: '5299822472' }, ['c']);
r('cpf_destino_texto', Q(CP()), { c: 'abc' }, ['c']);
r('cpf_destino_obrigatorio_ausente', Q(CP({ obrigatoria: true })), {}, ['c']);
r('cpf_destino_opcional_em_branco_ok', Q(CP()), { c: '  ' });
r('texto_sem_destino_nao_confere_cpf', Q(TX('c')), { c: '123' });
const TD = (extra = {}) => ({ id: 'f', tipo: 'TELEFONE', rotulo: 'f', obrigatoria: false, destino: 'TELEFONE', ...extra });
r('telefone_destino_celular_ok', Q(TD()), { f: '(45) 99999-8888' });
r('telefone_destino_com_55_ok', Q(TD()), { f: '+55 45 99999-8888' });
r('telefone_destino_fixo_ok', Q(TD()), { f: '(45) 3333-8888' });
r('telefone_destino_fixo_com_9_recusado', Q(TD()), { f: '(45) 9999-8888' }, ['f']);
r('telefone_sem_destino_fixo_com_9_ok', Q(T()), { f: '(45) 9999-8888' });
r('telefone_destino_ddd_com_zero_recusado', Q(TD()), { f: '(05) 99999-8888' }, ['f']);
r('telefone_sem_destino_ddd_com_zero_ok', Q(T()), { f: '(05) 99999-8888' });
const EN = (extra = {}) => ({ id: 'e', tipo: 'ENDERECO', rotulo: 'e', obrigatoria: false, ...extra });
const ENDERECO_OK = { cep: '85800-000', logradouro: 'Rua das Flores', numero: '100', complemento: 'Apto 2', bairro: 'Centro', cidade: 'Cidade Exemplo', uf: 'PR' };
// Endereço (regra única, sem endereço parcial): vazio é "não respondida"; não vazio exige CEP, logradouro, número, cidade e UF
// (complemento e bairro opcionais); o limite de cada campo conta depois do strip.
const SEM = (...chaves) => Object.fromEntries(Object.entries(ENDERECO_OK).filter(([k]) => !chaves.includes(k)));
const COM = (extra) => ({ ...ENDERECO_OK, ...extra });
const SETE_EM_BRANCO = { cep: '', logradouro: ' ', numero: '', complemento: '  ', bairro: '', cidade: ' ', uf: '' };
r('endereco_completo_ok', Q(EN({ obrigatoria: true })), { e: ENDERECO_OK });
r('endereco_so_cidade_e_uf', Q(EN({ obrigatoria: true })), { e: { cidade: 'Cidade Exemplo', uf: 'sp' } }, ['e']);
r('endereco_so_cidade', Q(EN()), { e: { cidade: 'Cidade Exemplo' } }, ['e']);
r('endereco_so_cep', Q(EN()), { e: { cep: '85800000' } }, ['e']);
r('endereco_sem_numero', Q(EN()), { e: SEM('numero') }, ['e']);
r('endereco_numero_em_branco', Q(EN()), { e: COM({ numero: '   ' }) }, ['e']);
r('endereco_numero_sn_ok', Q(EN()), { e: COM({ numero: 's/n' }) });
r('endereco_sem_cep', Q(EN()), { e: SEM('cep') }, ['e']);
r('endereco_sem_logradouro', Q(EN()), { e: SEM('logradouro') }, ['e']);
r('endereco_logradouro_em_branco', Q(EN()), { e: COM({ logradouro: ' ' }) }, ['e']);
r('endereco_sem_cidade', Q(EN()), { e: SEM('cidade') }, ['e']);
r('endereco_sem_uf', Q(EN()), { e: SEM('uf') }, ['e']);
r('endereco_sem_complemento_e_bairro_ok', Q(EN()), { e: SEM('complemento', 'bairro') });
r('endereco_com_complemento_sem_bairro_ok', Q(EN()), { e: SEM('bairro') });
r('endereco_sem_complemento_com_bairro_ok', Q(EN()), { e: SEM('complemento') });
r('endereco_complemento_e_bairro_em_branco_ok', Q(EN()), { e: COM({ complemento: ' ', bairro: '' }) });
r('endereco_cep_so_digitos_ok', Q(EN()), { e: COM({ cep: '85800000' }) });
r('endereco_pontas_com_espaco_ok', Q(EN()), { e: COM({ cep: ' 85800-000 ', uf: ' PR ', cidade: ' Cidade ', numero: ' 10 ' }) });
r('endereco_chave_desconhecida', Q(EN()), { e: { rua: 'x' } }, ['e']);
r('endereco_chave_desconhecida_junto_de_valida', Q(EN()), { e: COM({ pais: 'BR' }) }, ['e']);
r('endereco_cep_curto', Q(EN()), { e: COM({ cep: '1234' }) }, ['e']);
r('endereco_cep_10_caracteres', Q(EN()), { e: COM({ cep: '85800-0000' }) }, ['e']);
r('endereco_cep_com_letras', Q(EN()), { e: COM({ cep: 'abcde-fgh' }) }, ['e']);
r('endereco_uf_inexistente', Q(EN()), { e: COM({ uf: 'XX' }) }, ['e']);
r('endereco_uf_3_letras', Q(EN()), { e: COM({ uf: 'sps' }) }, ['e']);
r('endereco_uf_minuscula_ok', Q(EN()), { e: COM({ uf: 'sp' }) });
r('endereco_vazio_opcional_ok', Q(EN()), { e: {} }, [], { chavesAceitas: [] });
r('endereco_vazio_obrigatorio', Q(EN({ obrigatoria: true })), { e: {} }, ['e']);
r('endereco_ausente_obrigatorio', Q(EN({ obrigatoria: true })), {}, ['e']);
r('endereco_em_branco_opcional_ok', Q(EN()), { e: { cep: '', cidade: ' ' } }, [], { chavesAceitas: [] });
r('endereco_em_branco_obrigatorio', Q(EN({ obrigatoria: true })), { e: { cep: '', cidade: ' ' } }, ['e']);
r('endereco_sete_campos_em_branco_opcional_ok', Q(EN()), { e: SETE_EM_BRANCO }, [], { chavesAceitas: [] });
r('endereco_sete_campos_em_branco_obrigatorio', Q(EN({ obrigatoria: true })), { e: SETE_EM_BRANCO }, ['e']);
r('endereco_valor_nao_texto', Q(EN()), { e: COM({ numero: 10 }) }, ['e']);
r('endereco_valor_nulo', Q(EN()), { e: COM({ complemento: null }) }, ['e']);
r('endereco_nao_e_objeto', Q(EN()), { e: 'Rua das Flores, 100' }, ['e']);
r('endereco_lista', Q(EN()), { e: ['Rua'] }, ['e']);
r('endereco_logradouro_200_ok', Q(EN()), { e: COM({ logradouro: 'x'.repeat(200) }) });
r('endereco_logradouro_201', Q(EN()), { e: COM({ logradouro: 'x'.repeat(201) }) }, ['e']);
r('endereco_logradouro_200_com_espacos_nas_pontas_ok', Q(EN()), { e: COM({ logradouro: ` ${'x'.repeat(200)} ` }) });
r('endereco_logradouro_201_com_espacos_nas_pontas', Q(EN()), { e: COM({ logradouro: ` ${'x'.repeat(201)} ` }) }, ['e']);
r('endereco_numero_20_ok', Q(EN()), { e: COM({ numero: '1'.repeat(20) }) });
r('endereco_numero_21', Q(EN()), { e: COM({ numero: '1'.repeat(21) }) }, ['e']);
r('endereco_numero_20_com_espacos_nas_pontas_ok', Q(EN()), { e: COM({ numero: `  ${'1'.repeat(20)}  ` }) });
r('endereco_complemento_100_ok', Q(EN()), { e: COM({ complemento: 'x'.repeat(100) }) });
r('endereco_complemento_101', Q(EN()), { e: COM({ complemento: 'x'.repeat(101) }) }, ['e']);
r('endereco_bairro_100_ok', Q(EN()), { e: COM({ bairro: 'x'.repeat(100) }) });
r('endereco_bairro_101', Q(EN()), { e: COM({ bairro: 'x'.repeat(101) }) }, ['e']);
r('endereco_cidade_100_ok', Q(EN()), { e: COM({ cidade: 'x'.repeat(100) }) });
r('endereco_cidade_101', Q(EN()), { e: COM({ cidade: 'x'.repeat(101) }) }, ['e']);
r('endereco_cidade_100_com_espacos_nas_pontas_ok', Q(EN()), { e: COM({ cidade: ` ${'x'.repeat(100)} ` }) });

// ITENS_DO_PLANO: `itens` é o que o servidor lê da versão publicada da pasta e dos registros do aluno (ver `ItensDoPlano`):
// o cliente manda [{id, motivo?}] e o servidor grava [{id, nome, motivo?}] com o nome da lista (`respostaLimpa`).
// Sem `itens`, não há lista: toda resposta é recusada. Dado fictício.
const IP = (extra = {}) => ({ id: 'i', tipo: 'ITENS_DO_PLANO', rotulo: 'i', obrigatoria: false, fonte: 'ALIMENTOS_DA_DIETA', ...extra });
const LISTA_DE_ITENS = {
  ALIMENTOS_DA_DIETA: [{ id: U(1), nome: 'Frango grelhado' }, { id: U(2), nome: 'Batata-doce' }, { id: U(3), nome: 'frango  grelhado' }],
  DIAS_TREINADOS: [{ id: '2026-11-17', nome: 'Seg 17/11 · Treino A' }, { id: '2026-11-19', nome: 'Qua 19/11' }],
};
const VINTE_E_UM = Array.from({ length: 21 }, (_, k) => ({ id: U(100 + k), nome: `Exercício ${k}` }));
const ri = (nome, modelo, resp, campos = [], extra = {}) => r(nome, modelo, resp, campos, { itens: LISTA_DE_ITENS, ...extra });
const MOTIVO = (m) => ({ motivo: m });
ri('itens_grava_o_nome_da_lista', Q(IP({ motivo: 'OPCIONAL' })), { i: [{ id: U(1), motivo: '  enjoei  ' }, { id: U(2) }] }, [],
  { chavesAceitas: ['i'], respostaLimpa: { i: [{ id: U(1), nome: 'Frango grelhado', motivo: 'enjoei' }, { id: U(2), nome: 'Batata-doce' }] } });
ri('itens_motivo_em_branco_some', Q(IP({ motivo: 'OPCIONAL' })), { i: [{ id: U(2), motivo: '   ' }, { id: U(1), motivo: null }] }, [],
  { chavesAceitas: ['i'], respostaLimpa: { i: [{ id: U(2), nome: 'Batata-doce' }, { id: U(1), nome: 'Frango grelhado' }] } });
ri('itens_sem_motivo_na_pergunta_ok', Q(IP()), { i: [{ id: U(1) }] }, [], { chavesAceitas: ['i'] });
ri('itens_vazio_opcional_ok', Q(IP()), { i: [] }, [], { chavesAceitas: [] });
ri('itens_ausente_obrigatorio', Q(IP({ obrigatoria: true })), {}, ['i']);
ri('itens_vazio_obrigatorio', Q(IP({ obrigatoria: true })), { i: [] }, ['i']);
ri('itens_nome_do_cliente_recusado', Q(IP()), { i: [{ id: U(1), nome: 'Outro nome' }] }, ['i']);
ri('itens_chave_desconhecida', Q(IP()), { i: [{ id: U(1), quantidade: 3 }] }, ['i']);
ri('itens_id_fora_da_lista', Q(IP()), { i: [{ id: U(99) }] }, ['i']);
ri('itens_id_de_outra_fonte', Q(IP()), { i: [{ id: '2026-11-17' }] }, ['i']);
ri('itens_id_repetido', Q(IP()), { i: [{ id: U(1) }, { id: U(1) }] }, ['i']);
ri('itens_mesmo_nome_de_outro_item', Q(IP()), { i: [{ id: U(1) }, { id: U(3) }] }, ['i']);
ri('itens_nao_e_lista', Q(IP()), { i: { id: U(1) } }, ['i']);
ri('itens_item_texto', Q(IP()), { i: [U(1)] }, ['i']);
ri('itens_id_numero', Q(IP()), { i: [{ id: 1 }] }, ['i']);
ri('itens_item_sem_id', Q(IP()), { i: [{ motivo: 'x' }] }, ['i']);
ri('itens_max_1_dois_itens', Q(IP({ max: 1 })), { i: [{ id: U(1) }, { id: U(2) }] }, ['i']);
ri('itens_max_1_um_item_ok', Q(IP({ max: 1 })), { i: [{ id: U(2) }] }, [], { chavesAceitas: ['i'] });
ri('itens_max_2_dois_itens_ok', Q(IP({ max: 2 })), { i: [{ id: U(1) }, { id: U(2) }] }, [], { chavesAceitas: ['i'] });
ri('itens_max_fora_da_regra_vale_o_teto', Q(IP({ fonte: 'EXERCICIOS_DO_TREINO', max: 0 })),
  { i: VINTE_E_UM.slice(0, 20).map(({ id }) => ({ id })) }, [], { itens: { EXERCICIOS_DO_TREINO: VINTE_E_UM }, chavesAceitas: ['i'] });
ri('itens_sem_max_21_itens', Q(IP({ fonte: 'EXERCICIOS_DO_TREINO' })), { i: VINTE_E_UM.map(({ id }) => ({ id })) }, ['i'], { itens: { EXERCICIOS_DO_TREINO: VINTE_E_UM } });
ri('itens_motivo_obrigatorio_ausente', Q(IP({ motivo: 'OBRIGATORIO' })), { i: [{ id: U(1) }] }, ['i']);
ri('itens_motivo_obrigatorio_em_branco', Q(IP({ motivo: 'OBRIGATORIO' })), { i: [{ id: U(1), motivo: '  ' }] }, ['i']);
ri('itens_motivo_obrigatorio_ok', Q(IP({ motivo: 'OBRIGATORIO' })), { i: [{ id: U(1), ...MOTIVO('enjoei') }] }, [], { chavesAceitas: ['i'] });
ri('itens_motivo_obrigatorio_em_so_um_dos_itens', Q(IP({ motivo: 'OBRIGATORIO' })), { i: [{ id: U(1), ...MOTIVO('x') }, { id: U(2) }] }, ['i']);
ri('itens_motivo_300_ok', Q(IP({ motivo: 'OPCIONAL' })), { i: [{ id: U(1), ...MOTIVO('x'.repeat(300)) }] }, [], { chavesAceitas: ['i'] });
ri('itens_motivo_300_com_espacos_nas_pontas_ok', Q(IP({ motivo: 'OPCIONAL' })), { i: [{ id: U(1), ...MOTIVO(` ${'x'.repeat(300)} `) }] }, [], { chavesAceitas: ['i'] });
ri('itens_motivo_301', Q(IP({ motivo: 'OPCIONAL' })), { i: [{ id: U(1), ...MOTIVO('x'.repeat(301)) }] }, ['i']);
ri('itens_motivo_nao_e_texto', Q(IP({ motivo: 'OPCIONAL' })), { i: [{ id: U(1), motivo: 7 }] }, ['i']);
ri('itens_motivo_sem_pedir', Q(IP()), { i: [{ id: U(1), ...MOTIVO('sem pedir') }] }, ['i']);
ri('itens_motivo_nenhum_explicito_sem_pedir', Q(IP({ motivo: 'NENHUM' })), { i: [{ id: U(1), ...MOTIVO('sem pedir') }] }, ['i']);
ri('itens_motivo_desconhecido_no_modelo', Q(IP({ motivo: 'TALVEZ' })), { i: [{ id: U(1) }] }, ['i']);
ri('itens_fonte_desconhecida_no_modelo', Q(IP({ fonte: 'SUPLEMENTOS' })), { i: [{ id: U(1) }] }, ['i']);
ri('itens_dias_treinados_data_ok', Q(IP({ fonte: 'DIAS_TREINADOS', motivo: 'OBRIGATORIO', max: 1 })), { i: [{ id: '2026-11-17', ...MOTIVO('cansaço') }] }, [],
  { chavesAceitas: ['i'], respostaLimpa: { i: [{ id: '2026-11-17', nome: 'Seg 17/11 · Treino A', motivo: 'cansaço' }] } });
ri('itens_dias_treinados_dia_da_semana_com_registro_recusado', Q(IP({ fonte: 'DIAS_TREINADOS' })), { i: [{ id: '1' }] }, ['i']);
ri('itens_dias_treinados_sem_registro_semana_ok', Q(IP({ fonte: 'DIAS_TREINADOS' })), { i: [{ id: '1' }, { id: '7' }] }, [],
  { itens: { DIAS_TREINADOS: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ id: String(d), nome: `Dia ${d}` })) }, chavesAceitas: ['i'] });
ri('itens_dias_treinados_sem_registro_data_recusada', Q(IP({ fonte: 'DIAS_TREINADOS' })), { i: [{ id: '2026-11-17' }] }, ['i'],
  { itens: { DIAS_TREINADOS: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ id: String(d), nome: `Dia ${d}` })) } });
ri('itens_fonte_sem_nenhum_item', Q(IP({ fonte: 'EXERCICIOS_DO_TREINO' })), { i: [{ id: U(1) }] }, ['i'], { itens: { ALIMENTOS_DA_DIETA: LISTA_DE_ITENS.ALIMENTOS_DA_DIETA } });
r('itens_sem_contexto_de_plano', Q(IP()), { i: [{ id: U(1) }] }, ['i']);
ri('itens_escondida_nao_obriga_e_descarta', Q(SN('s'), IP({ obrigatoria: true, ...quando('s', 'sim') })), { s: false, i: [{ id: U(99) }] }, [],
  { chavesAceitas: ['s'] });
ri('itens_visivel_valida', Q(SN('s'), IP({ ...quando('s', 'sim') })), { s: true, i: [{ id: U(99) }] }, ['i']);

writeFileSync(`${SAIDA}/respostas.json`, JSON.stringify(respostas, null, 1) + '\n');

const limites = {
  secoes: 15, perguntasPorSecao: 40, perguntasTotal: 80, instrucoes: 10, instrucaoTamanho: 300, tituloTamanho: 80,
  rotuloTamanho: 200, ajudaTamanho: 300, rotuloCurtoTamanho: 20, opcoesMinimo: 2, opcoesMaximo: 20, opcaoTamanho: 80,
  unidadeTamanho: 12, casasMaximo: 2, diasMaximo: 7, diaValorMaximo: 14, destaquesMaximo: 4, textoCurtoCapacidade: 500,
  textoLongoCapacidade: 2000, capacidadeDeTextoTotal: 40000, rascunhoBytes: 262144, respostasBytes: 262144, idTamanho: 40,
  numeroAbsoluto: 1000000000, fotosPorPergunta: 6, perguntasFotos: 6, lugarTamanho: 40, notaMinPadrao: 0, notaMinMaximo: 1, notaMaxMinimo: 2,
  notaMaxPadrao: 10, rotuloPontaTamanho: 40, descricaoSecaoTamanho: 4000, linhasMinimo: 1, linhasMaximo: 30, colunasMinimo: 2, colunasMaximo: 10,
  textoInformativoTamanho: 4000, declaracaoTamanho: 200, telefoneTamanho: 25, telefoneDigitosMinimo: 10,
  telefoneDigitosMaximo: 13, emailTamanho: 254, dataAnoMinimo: 1900, dataAnosAFrente: 5, imagemBytes: 300000, imagemLado: 1600,
  objetivoTamanho: 200, profissaoTamanho: 80, cpfTamanho: 14, enderecoCepTamanho: 9, enderecoLogradouroTamanho: 200, enderecoNumeroTamanho: 20,
  enderecoComplementoTamanho: 100, enderecoBairroTamanho: 100, enderecoCidadeTamanho: 100, enderecoUfTamanho: 2,
};
writeFileSync(`${SAIDA}/limites.json`, JSON.stringify(limites, null, 1) + '\n');
console.log(`${casos.length} casos de questionário, ${respostas.length} de respostas`);
