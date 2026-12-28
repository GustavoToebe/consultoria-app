import type { PrevisaoDaFonte } from '../api/tipos';
import {
  buscarFontes, camposDosUsos, emAndamento, linhaDaFonte, motivoDaPrevisao, motivoDoArquivoDaFonte, motivoParaNaoEnviar, nomesNoTrecho, quantasFontes, resumoDoEnvio, textoDosUsos, textoDoOcultado,
  usoDoEspaco, usosDoEnvio, usosMarcados,
} from './fontesDoAgente';

const previsao = (p: Partial<PrevisaoDaFonte> = {}): PrevisaoDaFonte =>
  ({ tipo: 'IMAGEM', precisaDoProvedor: true, paginas: null, creditosPrevistos: 3, creditosDisponiveis: 10, envioPermitido: true, ...p });

describe('fontes do Over', () => {
  it('recusa antes de subir o que a API não aceita', () => {
    expect(motivoDoArquivoDaFonte({ nome: 'Livro.PDF', tamanho: 10 })).toBeNull();
    expect(motivoDoArquivoDaFonte({ nome: 'foto.jpeg' })).toBeNull();
    expect(motivoDoArquivoDaFonte({ nome: 'antigo.doc', tamanho: 10 })).toMatch(/Formato/);
    expect(motivoDoArquivoDaFonte({ nome: 'sem-extensao', tamanho: 10 })).toMatch(/Formato/);
    expect(motivoDoArquivoDaFonte({ nome: 'vazio.pdf', tamanho: 0 })).toMatch(/vazio/);
    expect(motivoDoArquivoDaFonte({ nome: 'a.csv', tamanho: 900 * 1024 })).toBeNull();
    expect(motivoDoArquivoDaFonte({ nome: 'a.xlsx', tamanho: 900 * 1024 + 1 })).toMatch(/900 KB/);
    expect(motivoDoArquivoDaFonte({ nome: 'a.pdf', tamanho: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
  });

  it('a previsão barra a leitura desligada e a falta de crédito, sem contar o resumo', () => {
    expect(motivoDaPrevisao(previsao())).toBeNull();
    expect(motivoDaPrevisao(previsao({ creditosDisponiveis: 2 }))).toBeNull();
    expect(motivoDaPrevisao(previsao({ creditosDisponiveis: 1 }))).toMatch(/pede 2 e há 1/);
    expect(motivoDaPrevisao(previsao({ envioPermitido: false }))).toMatch(/desligada/);
    // Arquivo com texto entra mesmo sem crédito: só fica sem resumo.
    expect(motivoDaPrevisao(previsao({ tipo: 'PDF', precisaDoProvedor: false, creditosDisponiveis: 0 }))).toBeNull();
  });

  it('soma os créditos do envio inteiro', () => {
    const texto = previsao({ tipo: 'DOCX', precisaDoProvedor: false, creditosPrevistos: 1 });
    expect(resumoDoEnvio([])).toEqual({ aoProvedor: 0, previstos: 0, disponiveis: 0, faltam: false });
    expect(resumoDoEnvio([previsao(), texto])).toEqual({ aoProvedor: 1, previstos: 4, disponiveis: 10, faltam: false });
    expect(resumoDoEnvio([previsao({ creditosDisponiveis: 3 }), previsao({ creditosDisponiveis: 3 })]).faltam).toBe(true);
  });

  it('textos da fonte', () => {
    const usos = camposDosUsos(['usarEmDietas', 'usarEmTreinos']);
    // Sem `usarEmPosts`: mudar os usos no detalhe conserva o que está guardado.
    expect(usos).toEqual({ usarEmTreinos: true, usarEmDietas: true });
    expect(usosMarcados(usos)).toEqual(['usarEmTreinos', 'usarEmDietas']);
    expect(textoDosUsos(usos)).toBe('Treinos e Dietas');
    expect(usosDoEnvio(['usarEmTreinos'])).toEqual({ usarEmTreinos: true, usarEmDietas: false, usarEmPosts: false });
    // A antiga marcada só para Posts conta como sem uso: a tela pede para escolher.
    const soPosts = { usarEmTreinos: false, usarEmDietas: false, usarEmPosts: true };
    expect(textoDosUsos(soPosts)).toBeNull();
    expect(usosMarcados(soPosts)).toEqual([]);
    expect([0, 1, 3].map(quantasFontes)).toEqual(['Nenhuma fonte', '1 fonte', '3 fontes']);
    expect(textoDosUsos(camposDosUsos([]))).toBeNull();
    expect(textoDoOcultado({ CPF: 2, EMAIL: 1, CEP: 0 })).toBe('2 CPFs e 1 e-mail');
    expect(textoDoOcultado({})).toBeNull();
    expect(linhaDaFonte({ tipo: 'PDF', paginas: 1, enviadaEm: '2026-12-25T01:00:00Z' })).toBe('PDF · 1 página · 24/12/2026');
    expect(usoDoEspaco([{ caracteres: 1200 }, { caracteres: 300 }])).toBe('2 de 100 fontes · 1.500 de 3.000.000 caracteres');
  });

  it('acha o nome no trecho só como palavra inteira', () => {
    const t = { titulo: 'Caso do João', texto: 'Mariana treinou. Ana, não.' };
    expect(nomesNoTrecho(t, ['Joao', 'Ana', 'Maria'])).toEqual(['Joao', 'Ana']);
  });

  it('andamento e busca', () => {
    expect(emAndamento({ situacao: 'PRONTA', resumoPendente: true })).toBe(true);
    expect(emAndamento({ situacao: 'LENDO', resumoPendente: false })).toBe(true);
    expect(emAndamento({ situacao: 'FALHOU', resumoPendente: false })).toBe(false);
    expect(buscarFontes([{ nome: 'Periodização', tipo: 'PDF' }, { nome: 'Dieta', tipo: 'DOCX' }], ' periodizacao')).toHaveLength(1);
  });

  it('diz o que falta para enviar, um motivo por vez', () => {
    const pronto = { arquivos: ['PRONTO', 'RECUSADO'] as const, texto: '', faltamCreditos: false, usos: ['usarEmDietas'] as const, possoUsar: true };
    expect(motivoParaNaoEnviar(pronto)).toBeNull();
    expect(motivoParaNaoEnviar({ ...pronto, arquivos: [] })).toMatch(/pelo menos um/);
    expect(motivoParaNaoEnviar({ ...pronto, arquivos: ['PRONTO', 'CONFERINDO'] })).toMatch(/conferência/);
    expect(motivoParaNaoEnviar({ ...pronto, arquivos: ['RECUSADO'] })).toMatch(/Nenhum/);
    expect(motivoParaNaoEnviar({ ...pronto, faltamCreditos: true })).toMatch(/créditos/);
    expect(motivoParaNaoEnviar({ ...pronto, usos: [] })).toMatch(/onde/);
    expect(motivoParaNaoEnviar({ ...pronto, possoUsar: false })).toMatch(/Posso usar/);
    expect(motivoParaNaoEnviar({ ...pronto, arquivos: null, texto: ' ' })).toBe('Cole o texto.');
    expect(motivoParaNaoEnviar({ ...pronto, arquivos: null, texto: 'a'.repeat(200_001) })).toMatch(/200\.000/);
    expect(motivoParaNaoEnviar({ ...pronto, arquivos: null, texto: 'a' })).toBeNull();
  });
});
