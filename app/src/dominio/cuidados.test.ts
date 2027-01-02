import type { Cuidado } from '../api/tipos';
import {
  alergenosDoTipo, analisarCuidado, analisarLiberacao, camposDoTipo, contagemDeCuidados, CUIDADO_EM_BRANCO, cuidadoAlterado,
  cuidadosNaOrdem, escolherAlvo, escolherRegiao, formularioDoCuidado, nivelEfetivo, periodoDoCuidado, seloDaLiberacao,
  seloDaSituacao, seloDoNivel, temLado, textoDaRegiao, tituloDoCuidado,
} from './cuidados';

const cuidado = (id: string, c: Partial<Cuidado> = {}): Cuidado => ({
  id, tipo: 'LESAO', codigo: null, alimentoId: null, catalogoAlimentoId: null, grupoDoAlimento: null, oQue: null, nomeDoAlimento: null, regiao: 'JOELHO',
  regiaoTexto: null, lado: null, gravidadeInformada: null, intensidade: null, inicio: null, fim: null, situacao: 'CONFIRMADO',
  emRecuperacao: false, nivel: null, orientacao: null, anotacaoInterna: null, origem: 'FICHA', informadoPor: 'Pessoa fictícia',
  informadoEm: '2026-12-01T10:00:00Z', confirmadoEm: '2026-12-01T10:00:00Z', revisao: 1, versao: 0, ...c,
});

describe('campos por tipo', () => {
  it('região só em lesão e dor; alérgeno só em alergia alimentar e intolerância', () => {
    expect(camposDoTipo('LESAO')).toEqual({ alimento: false, regiao: true, intensidade: false, emRecuperacao: true });
    expect(camposDoTipo('DOR')).toEqual({ alimento: false, regiao: true, intensidade: true, emRecuperacao: false });
    expect(camposDoTipo('ALERGIA_ALIMENTAR').alimento).toBe(true);
    expect(camposDoTipo('INTOLERANCIA').alimento).toBe(true);
    expect(camposDoTipo('OUTRA_ALERGIA')).toEqual({ alimento: false, regiao: false, intensidade: false, emRecuperacao: false });
    expect(camposDoTipo(null).regiao).toBe(false);
  });

  it('lactose e glúten só em intolerância, e lá primeiro', () => {
    expect(alergenosDoTipo('INTOLERANCIA').slice(0, 2).map((a) => a.valor)).toEqual(['LACTOSE', 'GLUTEN']);
    expect(alergenosDoTipo('ALERGIA_ALIMENTAR').map((a) => a.valor)).not.toContain('LACTOSE');
    expect(alergenosDoTipo('ALERGIA_ALIMENTAR')).toHaveLength(26);
    expect(alergenosDoTipo('ALERGIA_ALIMENTAR')).toContainEqual({ valor: 'TRIGO_SARRACENO', rotulo: 'Trigo-sarraceno' });
    expect(alergenosDoTipo('LESAO')).toEqual([]);
  });
});

describe('região e lado', () => {
  it('coluna não tem lado', () => {
    expect(['CERVICAL', 'TORACICA', 'LOMBAR'].map((r) => temLado(r as 'CERVICAL'))).toEqual([false, false, false]);
    expect(temLado('PE')).toBe(true);
    expect(temLado(null)).toBe(false);
  });

  it('o texto da região', () => {
    expect(textoDaRegiao({ regiao: 'OMBRO', regiaoTexto: null, lado: 'DIREITO' })).toBe('Ombro direito');
    expect(textoDaRegiao({ regiao: 'PE', regiaoTexto: null, lado: 'AMBOS' })).toBe('Pé (ambos os lados)');
    expect(textoDaRegiao({ regiao: 'LOMBAR', regiaoTexto: null, lado: 'DIREITO' })).toBe('Lombar');
    expect(textoDaRegiao({ regiao: 'OUTRA', regiaoTexto: 'Antebraço', lado: 'ESQUERDO' })).toBe('Antebraço (lado esquerdo)');
    expect(textoDaRegiao({ regiao: null, regiaoTexto: null, lado: null })).toBeNull();
  });

  it('título: o escrito, o alérgeno, o grupo ou o tipo', () => {
    expect(tituloDoCuidado(cuidado('1', { oQue: 'Entorse fictícia' }))).toBe('Entorse fictícia');
    expect(tituloDoCuidado(cuidado('1', { tipo: 'ALERGIA_ALIMENTAR', codigo: 'OVOS' }))).toBe('Ovos');
    expect(tituloDoCuidado(cuidado('1', { tipo: 'INTOLERANCIA', grupoDoAlimento: 'Laticínios' }))).toBe('Laticínios');
    expect(tituloDoCuidado(cuidado('1'))).toBe('Lesão');
  });
});

describe('selos, período e ordem', () => {
  it('nível vazio: padrão só para alergia e intolerância', () => {
    expect(nivelEfetivo(cuidado('1', { tipo: 'ALERGIA_ALIMENTAR' }))).toBe('NAO_USAR');
    expect(nivelEfetivo(cuidado('1', { tipo: 'INTOLERANCIA' }))).toBe('COM_CUIDADO');
    expect(nivelEfetivo(cuidado('1', { tipo: 'INTOLERANCIA', nivel: 'SO_INFORMAR' }))).toBe('SO_INFORMAR');
    expect(seloDoNivel(cuidado('1'))).toEqual({ texto: 'Definir nível', tipo: 'atencao' });
    expect(seloDoNivel(cuidado('1', { nivel: 'NAO_USAR' }))).toEqual({ texto: 'Não usar', tipo: 'perigo' });
  });

  it('situação', () => {
    expect(seloDaSituacao(cuidado('1')).texto).toBe('Ativo');
    expect(seloDaSituacao(cuidado('1', { emRecuperacao: true })).texto).toBe('Em recuperação');
    expect(seloDaSituacao(cuidado('1', { situacao: 'INFORMADO' })).texto).toBe('Falta confirmar');
    expect(seloDaSituacao(cuidado('1', { situacao: 'RESOLVIDO' }))).toEqual({ texto: 'Resolvido', tipo: 'neutro' });
  });

  it('período: "Desde" em aberto e "a" quando fechado', () => {
    expect(periodoDoCuidado({ inicio: '2026-11-01', fim: null })).toBe('Desde 01/11/2026');
    expect(periodoDoCuidado({ inicio: '2026-11-01', fim: '2026-11-15' })).toBe('01/11/2026 a 15/11/2026');
    expect(periodoDoCuidado({ inicio: null, fim: '2026-11-15' })).toBe('Até 15/11/2026');
    expect(periodoDoCuidado({ inicio: null, fim: null })).toBe('—');
  });

  it('a confirmar à parte, ativos pelo nível e pela data, resolvidos do que terminou por último, sem os descartados', () => {
    const { aConfirmar, ativos, resolvidos } = cuidadosNaOrdem([
      cuidado('r1', { situacao: 'RESOLVIDO', fim: '2026-02-01' }),
      cuidado('semNivel', { inicio: '2026-11-01' }),
      cuidado('recuperando', { nivel: 'NAO_USAR', emRecuperacao: true }),
      cuidado('informar', { nivel: 'SO_INFORMAR' }),
      cuidado('naoUsar', { nivel: 'NAO_USAR' }),
      cuidado('novo', { situacao: 'INFORMADO' }),
      cuidado('r2', { situacao: 'RESOLVIDO', fim: '2026-06-01' }),
      cuidado('fora', { situacao: 'DESCARTADO' }),
    ]);
    expect(aConfirmar.map((c) => c.id)).toEqual(['novo']);
    expect(ativos.map((c) => c.id)).toEqual(['naoUsar', 'recuperando', 'semNivel', 'informar']);
    expect(resolvidos.map((c) => c.id)).toEqual(['r2', 'r1']);
  });

  it('contagem', () => {
    expect(contagemDeCuidados([cuidado('a'), cuidado('r', { situacao: 'RESOLVIDO' })])).toBe('1 ativo · 2 no total');
    expect(contagemDeCuidados([cuidado('r', { situacao: 'RESOLVIDO' })])).toBe('Nenhum ativo · 1 no total');
    expect(contagemDeCuidados([cuidado('x', { situacao: 'DESCARTADO' })])).toBeNull();
    expect(contagemDeCuidados([])).toBeNull();
  });
});

describe('liberação médica', () => {
  it('validade: válida, vence em até 30 dias, hoje e vencida', () => {
    expect(seloDaLiberacao(null, '2026-12-30')).toBeNull();
    expect(seloDaLiberacao('2027-03-10', '2026-12-30')).toEqual({ texto: 'Válida até 10/03/2027', tipo: 'sucesso' });
    expect(seloDaLiberacao('2027-01-29', '2026-12-30')?.texto).toBe('Vence em 30 dias');
    expect(seloDaLiberacao('2027-01-30', '2026-12-30')?.texto).toBe('Válida até 30/01/2027');
    expect(seloDaLiberacao('2026-12-31', '2026-12-30')?.texto).toBe('Vence em 1 dia');
    expect(seloDaLiberacao('2026-12-30', '2026-12-30')?.texto).toBe('Vence hoje');
    expect(seloDaLiberacao('2026-12-29', '2026-12-30')).toEqual({ texto: 'Vencida', tipo: 'perigo' });
  });

  it('data ou anexo, e validade não antes da data', () => {
    expect(analisarLiberacao('', '', false).motivo).toBe('Informe a data ou anexe a liberação');
    expect(analisarLiberacao('', '', true).corpo).toEqual({ data: null, validade: null });
    expect(analisarLiberacao('10/09/2026', '10/09/2027', false).corpo).toEqual({ data: '2026-09-10', validade: '2027-09-10' });
    expect(analisarLiberacao('10/09/2026', '09/09/2026', false).motivo).toBe('A validade não pode ser antes da data');
    expect(analisarLiberacao('31/02/2026', '', false).motivo).toBe('Corrija a data');
  });
});

describe('formulário', () => {
  const lesao = { ...CUIDADO_EM_BRANCO, tipo: 'LESAO' as const, regiao: 'OMBRO' as const, lado: 'DIREITO' as const };

  it('diz a primeira coisa que falta', () => {
    expect(analisarCuidado(CUIDADO_EM_BRANCO).motivo).toBe('Escolha o tipo');
    expect(analisarCuidado({ ...CUIDADO_EM_BRANCO, tipo: 'DOR' }).motivo).toBe('Escolha a região do corpo');
    expect(analisarCuidado({ ...lesao, regiao: 'OUTRA' }).motivo).toBe('Escreva qual é a região');
    expect(analisarCuidado({ ...CUIDADO_EM_BRANCO, tipo: 'MEDICAMENTO' }).motivo).toBe('Escreva o que é');
    expect(analisarCuidado({ ...CUIDADO_EM_BRANCO, tipo: 'INTOLERANCIA' }).motivo).toBe('Escolha na lista ou escreva o que é');
    expect(analisarCuidado({ ...CUIDADO_EM_BRANCO, tipo: 'GESTACAO_E_POS_PARTO' }).corpo).not.toBeNull();
    const antes = analisarCuidado({ ...lesao, inicio: '10/09/2026', fim: '09/09/2026' });
    expect(antes.corpo).toBeNull();
    expect(antes.erroDoFim).toBe('O fim não pode ser antes do início.');
  });

  it('só envia o que é do tipo', () => {
    const tudo = {
      ...lesao, codigo: 'OVOS' as const, intensidade: 5, emRecuperacao: true, oQue: '  Entorse  ', anotacaoInterna: ' ',
    };
    expect(analisarCuidado(tudo).corpo).toMatchObject({
      tipo: 'LESAO', codigo: null, regiao: 'OMBRO', lado: 'DIREITO', intensidade: null, emRecuperacao: true, oQue: 'Entorse',
      anotacaoInterna: null, situacao: 'CONFIRMADO', inicio: null, fim: null,
    });
    expect(analisarCuidado({ ...tudo, tipo: 'ALERGIA_ALIMENTAR' }).corpo).toMatchObject({
      codigo: 'OVOS', regiao: null, lado: null, emRecuperacao: false,
    });
    expect(analisarCuidado({ ...tudo, situacao: 'RESOLVIDO' }).corpo?.emRecuperacao).toBe(false);
  });

  it('coluna descarta o lado; um alvo alimentar de cada vez', () => {
    expect(escolherRegiao(lesao, 'LOMBAR').lado).toBeNull();
    expect(escolherRegiao(lesao, 'JOELHO').lado).toBe('DIREITO');
    const comAlimento = { ...CUIDADO_EM_BRANCO, alimentoId: 'a', oQue: 'Alimento fictício' };
    // Regra do dono (30/12): trocar ou tirar o alimento não apaga o detalhe escrito.
    expect(escolherAlvo(comAlimento, { codigo: 'SOJA' })).toMatchObject({ codigo: 'SOJA', alimentoId: null, oQue: 'Alimento fictício' });
    expect(escolherAlvo({ ...CUIDADO_EM_BRANCO, oQue: 'Escrito' }, { codigo: 'SOJA' }).oQue).toBe('Escrito');
  });

  it('o nome do alimento é o título, com o detalhe à parte, e alergia alimentar sem nome não salva', () => {
    expect(tituloDoCuidado(cuidado('1', { tipo: 'ALERGIA_ALIMENTAR', nomeDoAlimento: 'Kiwi fictício', oQue: 'coceira' }))).toBe('Kiwi fictício');
    const alergia = { ...CUIDADO_EM_BRANCO, tipo: 'ALERGIA_ALIMENTAR' as const, oQue: 'coceira' };
    expect(analisarCuidado(alergia)).toMatchObject({ corpo: null, motivo: 'Escolha na lista ou escreva o nome do alimento' });
    expect(analisarCuidado({ ...alergia, nomeDoAlimento: ' Kiwi fictício ' }).corpo).toMatchObject({ nomeDoAlimento: 'Kiwi fictício', oQue: 'coceira' });
    // Com alvo, quem dá o nome é o servidor.
    expect(analisarCuidado({ ...alergia, codigo: 'OVOS', nomeDoAlimento: 'sobra' }).corpo).toMatchObject({ nomeDoAlimento: null });
  });

  it('abre o gravado e sabe se mudou', () => {
    const aberto = formularioDoCuidado(cuidado('1', { inicio: '2026-09-01', oQue: 'x' }));
    expect(aberto).toMatchObject({ inicio: '01/09/2026', fim: '', situacao: 'CONFIRMADO', oQue: 'x' });
    expect(cuidadoAlterado(aberto, { ...aberto })).toBe(false);
    expect(cuidadoAlterado(aberto, { ...aberto, nivel: 'NAO_USAR' })).toBe(true);
    expect(formularioDoCuidado(null)).toBe(CUIDADO_EM_BRANCO);
  });
});
