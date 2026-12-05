import {
  erroDoTextoDoReengajamento, fraseDoAvisoEnviado, rotuloDoReengajamento, TEXTO_MAXIMO_DO_REENGAJAMENTO, TEXTO_PADRAO_DO_REENGAJAMENTO, textoDaPrevia,
} from './reengajamento';

describe('texto do aviso de reengajamento', () => {
  it('o padrão vale e usa os dois marcadores', () => {
    expect(erroDoTextoDoReengajamento(TEXTO_PADRAO_DO_REENGAJAMENTO)).toBeNull();
    expect(TEXTO_PADRAO_DO_REENGAJAMENTO.length).toBeLessThanOrEqual(TEXTO_MAXIMO_DO_REENGAJAMENTO);
  });

  it('vazio ou só espaços pede o texto', () => {
    expect(erroDoTextoDoReengajamento('')).toBe('Escreva o texto do aviso.');
    expect(erroDoTextoDoReengajamento('   \n ')).toBe('Escreva o texto do aviso.');
  });

  it('conta o texto cru, com os marcadores: 300 passa, 301 não', () => {
    const base = '{primeiro_nome} ';
    expect(erroDoTextoDoReengajamento(base + 'a'.repeat(300 - base.length))).toBeNull();
    expect(erroDoTextoDoReengajamento(base + 'a'.repeat(301 - base.length))).toBe('Use até 300 caracteres (o texto tem 301).');
  });

  it('só {primeiro_nome} e {consultoria}, quantas vezes for; outro marcador, maiúscula ou espaço são recusados', () => {
    expect(erroDoTextoDoReengajamento('{primeiro_nome}, {primeiro_nome} e {consultoria}{consultoria}')).toBeNull();
    expect(erroDoTextoDoReengajamento('Oi, {Primeiro_Nome}')).toBe('{Primeiro_Nome} não é reconhecido. Use só {primeiro_nome} e {consultoria}.');
    expect(erroDoTextoDoReengajamento('Oi, { consultoria }')).toBe('{ consultoria } não é reconhecido. Use só {primeiro_nome} e {consultoria}.');
    expect(erroDoTextoDoReengajamento('Oi, {nome}')).toMatch(/^\{nome\} não é reconhecido/);
    expect(erroDoTextoDoReengajamento('Oi, {}')).toMatch(/^\{\} não é reconhecido/);
  });

  it('chave solta e < ou > são recusados, como na API', () => {
    expect(erroDoTextoDoReengajamento('Oi {primeiro_nome, tudo bem?')).toBe('Feche a chave do marcador. Use só {primeiro_nome} e {consultoria}.');
    expect(erroDoTextoDoReengajamento('Oi, {primeiro_nome}}')).toBe('Feche a chave do marcador. Use só {primeiro_nome} e {consultoria}.');
    expect(erroDoTextoDoReengajamento('Oi <b>{primeiro_nome}</b>')).toBe('Não use < nem >.');
  });
});

describe('prévia "Como o aluno vê"', () => {
  it('troca os dois marcadores, todas as vezes', () => {
    expect(textoDaPrevia('{primeiro_nome}! {primeiro_nome}, volte à {consultoria}.', { primeiroNome: 'Ana', consultoria: 'Equipe Teste' }))
      .toBe('Ana! Ana, volte à Equipe Teste.');
  });

  it('o padrão fica legível', () => {
    expect(textoDaPrevia(TEXTO_PADRAO_DO_REENGAJAMENTO, { primeiroNome: 'Ana', consultoria: 'Equipe Teste' }))
      .toBe('Oi, Ana! Faz alguns dias que você não registra um treino. Que tal voltar hoje? Seu treino na Equipe Teste está esperando.');
  });

  it('marcador desconhecido fica como está', () => {
    expect(textoDaPrevia('Oi, {nome}', { primeiroNome: 'Ana', consultoria: 'X' })).toBe('Oi, {nome}');
  });
});

describe('estado e aviso enviado', () => {
  it('rótulo do estado', () => {
    expect(rotuloDoReengajamento(true, 7)).toBe('Ligado: avisa quem ficar 7 dias sem registrar, 1 vez por sumiço.');
    expect(rotuloDoReengajamento(true, 1)).toBe('Ligado: avisa quem ficar 1 dia sem registrar, 1 vez por sumiço.');
    expect(rotuloDoReengajamento(false, 14)).toBe('Desligado: nenhum aviso automático é enviado.');
  });

  it('data de Brasília, sem o ano corrente', () => {
    expect(fraseDoAvisoEnviado('2026-12-03T13:00:00Z', '2026-12-05')).toBe('Aviso enviado em 03/12');
    // 01:00 UTC ainda é o dia anterior em Brasília.
    expect(fraseDoAvisoEnviado('2026-12-03T01:00:00Z', '2026-12-05')).toBe('Aviso enviado em 02/12');
    expect(fraseDoAvisoEnviado('2025-12-30T13:00:00Z', '2026-01-02')).toBe('Aviso enviado em 30/12/2025');
  });

  it('ausente ou inválido: sem frase', () => {
    expect(fraseDoAvisoEnviado(null, '2026-12-05')).toBeNull();
    expect(fraseDoAvisoEnviado(undefined, '2026-12-05')).toBeNull();
    expect(fraseDoAvisoEnviado('ontem', '2026-12-05')).toBeNull();
  });
});
