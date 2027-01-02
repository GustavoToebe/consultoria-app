import {
  contatoDaConsultoriaNaConta, cpfMascarado, envioDoMeuPerfil, existeContratosNaConta, meuPerfilMudou, resumoDoApelido, resumoDoContratoNaConta, resumoDosDados, SECOES_DA_CONTA, secoesVisiveis, seloDoPlano,
  SEM_EDICAO_DO_PERFIL, type EdicaoDoMeuPerfil,
} from './contaDoAluno';
import type { PreferenciasLidas } from './perfilDaComunidade';

const LIDO: PreferenciasLidas = { perfilReservado: false, reservadoEfetivo: false, destaques: ['A'], cor: 'AZUL', moldura: 'SIMPLES', exibicaoDoNome: 'NOME' };

describe('secoesVisiveis', () => {
  it('na ordem de leitura de 04/12, com Perfil, App, Privacidade, Conta e a zona de perigo por último', () => {
    expect(secoesVisiveis({ plano: true, convite: true, consultoria: true }).map((s) => s.chave))
      .toEqual(['perfil', 'consultoria', 'saude', 'plano', 'convite', 'app', 'privacidade', 'seguranca', 'perigo']);
    expect(secoesVisiveis({ plano: false, convite: false }).map((s) => s.chave))
      .toEqual(['perfil', 'saude', 'app', 'privacidade', 'seguranca', 'perigo']);
  });

  it('a zona de perigo some sem sessão no servidor (modo offline); "Conta" (Trocar senha, Sair) fica', () => {
    const chaves = secoesVisiveis({ plano: false, convite: false, perigo: false }).map((s) => s.chave);
    expect(chaves).not.toContain('perigo');
    expect(chaves.at(-1)).toBe('seguranca');
    expect(SECOES_DA_CONTA.find((s) => s.chave === 'seguranca')?.titulo).toBe('Conta');
  });

  it('o Perfil preso à primeira coluna e "Sua consultoria", logo depois, à segunda', () => {
    const secoes = secoesVisiveis({ plano: true, convite: true, consultoria: true });
    expect(secoes.slice(0, 2).map((s) => [s.chave, s.coluna])).toEqual([['perfil', 0], ['consultoria', 1]]);
    expect(secoes.slice(2).every((s) => s.coluna === undefined)).toBe(true);
  });

  it('"Meus contratos" vem depois de "Meu plano" e só com existe.contratos', () => {
    expect(secoesVisiveis({ plano: true, convite: true, contratos: true }).map((s) => s.chave))
      .toEqual(['perfil', 'saude', 'plano', 'contratos', 'convite', 'app', 'privacidade', 'seguranca', 'perigo']);
    expect(secoesVisiveis({ plano: true, convite: true, contratos: false }).map((s) => s.chave)).not.toContain('contratos');
    // Ausente = não existe (contratos e "Sua consultoria").
    expect(secoesVisiveis({ plano: true, convite: true }).map((s) => s.chave)).not.toContain('contratos');
    expect(secoesVisiveis({ plano: true, convite: true }).map((s) => s.chave)).not.toContain('consultoria');
  });
});

describe('contatoDaConsultoriaNaConta', () => {
  it('WhatsApp e redes juntos; cada um sozinho também faz o cartão existir', () => {
    expect(contatoDaConsultoriaNaConta('45999998888', { instagram: 'https://www.instagram.com/ficticia' }))
      .toEqual({ whatsapp: 'https://wa.me/5545999998888', redes: [{ rede: 'instagram', url: 'https://www.instagram.com/ficticia' }] });
    expect(contatoDaConsultoriaNaConta('45999998888', null)).toEqual({ whatsapp: 'https://wa.me/5545999998888', redes: [] });
    expect(contatoDaConsultoriaNaConta(null, { site: 'https://exemplo.test' })?.whatsapp).toBeNull();
  });

  it('sem WhatsApp nem rede segura, o cartão não existe', () => {
    expect(contatoDaConsultoriaNaConta(null, null)).toBeNull();
    expect(contatoDaConsultoriaNaConta(undefined, {})).toBeNull();
    expect(contatoDaConsultoriaNaConta('', { instagram: 'http://inseguro.test', x: '' })).toBeNull();
  });
});

describe('contratos na Conta', () => {
  it('existe com a chave, internet e ao menos um contrato', () => {
    expect(existeContratosNaConta(true, true, [{}])).toBe(true);
    expect(existeContratosNaConta(false, true, [{}])).toBe(false);
    expect(existeContratosNaConta(true, false, [{}])).toBe(false);
    expect(existeContratosNaConta(true, true, [])).toBe(false);
    expect(existeContratosNaConta(true, true, null)).toBe(false);
  });

  it('a linha de cada contrato', () => {
    expect(resumoDoContratoNaConta({ situacao: 'ASSINADO', assinadoEm: '2026-11-27T01:00:00Z', prazoAte: null, vencido: false })).toBe('Assinado em 26/11/2026');
    expect(resumoDoContratoNaConta({ situacao: 'PENDENTE', assinadoEm: null, prazoAte: '2026-11-30T02:59:59Z', vencido: false })).toBe('Para assinar · até 29/11');
    expect(resumoDoContratoNaConta({ situacao: 'PENDENTE', assinadoEm: null, prazoAte: null, vencido: false })).toBe('Para assinar');
    expect(resumoDoContratoNaConta({ situacao: 'PENDENTE', assinadoEm: null, prazoAte: '2026-11-10T02:59:59Z', vencido: true })).toBe('Prazo terminou');
  });
});

describe('cpfMascarado', () => {
  it('mostra só os 6 dígitos do meio, com ou sem pontuação', () => {
    expect(cpfMascarado('123.456.789-09')).toBe('***.456.789-**');
    expect(cpfMascarado('12345678909')).toBe('***.456.789-**');
  });
  it('vazio é nulo; formato estranho não mostra nenhum dígito', () => {
    expect(cpfMascarado(null)).toBeNull();
    expect(cpfMascarado('  ')).toBeNull();
    expect(cpfMascarado('1234')).toBe('****');
  });
});

describe('seloDoPlano', () => {
  it('só a situação, no tom dela (o nome do plano fica no "Meu plano"); sem plano, nada', () => {
    expect(seloDoPlano({ situacao: 'ATIVA' })).toEqual({ texto: 'Ativo', tom: 'sucesso' });
    expect(seloDoPlano({ situacao: 'PAUSADA' })).toEqual({ texto: 'Pausado', tom: 'atencao' });
    expect(seloDoPlano({ situacao: 'ENCERRADA' })).toEqual({ texto: 'Encerrado', tom: 'neutro' });
    expect(seloDoPlano(null)).toBeNull();
  });
});

describe('resumos', () => {
  it('perfil na comunidade: o apelido, ou "Sem apelido"', () => {
    expect(resumoDoApelido('Testinho')).toBe('Testinho');
    expect(resumoDoApelido(' ')).toBe('Sem apelido');
    expect(resumoDoApelido(null)).toBe('Sem apelido');
  });
  it('dados: nome e telefone', () => {
    expect(resumoDosDados('Aluno Teste', '(45) 99999-8888')).toBe('Aluno Teste · (45) 99999-8888');
    expect(resumoDosDados('Aluno Teste', null)).toBe('Aluno Teste · Sem telefone');
  });
});

describe('envioDoMeuPerfil', () => {
  it('sem mexer, nada a mandar', () => {
    expect(envioDoMeuPerfil('Testinho', LIDO, SEM_EDICAO_DO_PERFIL)).toEqual({});
    expect(meuPerfilMudou('Testinho', LIDO, SEM_EDICAO_DO_PERFIL)).toBe(false);
  });
  it('apelido igual ao salvo (com espaços) não manda; vazio apaga; novo manda limpo', () => {
    expect(envioDoMeuPerfil('Testinho', LIDO, { apelido: ' Testinho ', perfil: {} })).toEqual({});
    expect(envioDoMeuPerfil('Testinho', LIDO, { apelido: '', perfil: {} })).toEqual({ apelido: null });
    expect(envioDoMeuPerfil(null, LIDO, { apelido: ' Novo ', perfil: {} })).toEqual({ apelido: 'Novo' });
  });
  it('perfil mudado manda o corpo completo; os dois juntos vão juntos', () => {
    expect(envioDoMeuPerfil(null, LIDO, { apelido: null, perfil: { cor: 'ROXO' } })).toEqual({
      perfil: { perfilReservado: false, destaques: ['A'], cor: 'ROXO', moldura: 'SIMPLES', exibicaoDoNome: 'NOME' },
    });
    expect(Object.keys(envioDoMeuPerfil(null, LIDO, { apelido: 'Novo', perfil: { moldura: 'DUPLA' } }))).toEqual(['apelido', 'perfil']);
  });
});

describe('envio dos recordes e do ranking', () => {
  const atuais = { recordes: ['a'], participaDoRanking: true };
  const envio = (edicao: Partial<EdicaoDoMeuPerfil>, a = atuais) => envioDoMeuPerfil(null, LIDO, { ...SEM_EDICAO_DO_PERFIL, ...edicao }, null, a);

  it('só o que mudou; `[]` volta ao automático', () => {
    expect(envio({})).toEqual({});
    expect(envio({ recordes: ['a'], noRanking: true })).toEqual({});
    expect(envio({ recordes: [], noRanking: false })).toEqual({ recordes: [], participaDoRanking: false });
    expect(envio({ recordes: ['b', 'a'] })).toEqual({ recordes: ['b', 'a'] });
    expect(envio({ recordes: ['b'], noRanking: false }, {} as typeof atuais)).toEqual({});
    expect(meuPerfilMudou(null, LIDO, { ...SEM_EDICAO_DO_PERFIL, noRanking: false }, null, atuais)).toBe(true);
  });
});
