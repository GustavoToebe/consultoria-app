import type { PerfilProfissional, PerfilPublico } from '../api/profissionais';
import { CLARO, contraste, ESCURO } from '../tema/tokens';
import {
  BUSCA_VAZIA, buscaDoEndereco, coresDaMarcaNaPagina, enderecoDaBusca, enderecoDigitado, erroDoEndereco, filtrosDaPagina,
  linkDoProfissional, oQueFaltaNaPagina, pareceTerTelefone, planoEmPartes, precoNoCartao, previaAoVivo, secoesDoPerfil, svgDoQr,
} from './paginaDoProfissional';
import { rascunhoDoPerfil } from './profissionais';

const PERFIL: PerfilProfissional = {
  id: 'p1', codigo: 'codigo-ficticio-1', publicado: true, nomePublico: 'Profissional Fictício', apresentacao: null, formacao: null,
  especialidades: null, atendeOnline: true, atendePresencial: false, cidade: null, uf: null, precoMensalCentavos: null,
  mostrarPlanos: false, avaliacaoInicial: null, whatsapp: null, registroProfissional: 'CREF 000000-G/PR',
  verificacao: { verificadoEm: '2026-12-01', validaAte: '2027-12-01', fonte: 'fictícia', vigente: true }, temFoto: false, endereco: null,
  fotoAtualizadaEm: null, versao: 1, oferta: [], planoDestacadoId: null, temCapa: false, capaAtualizadaEm: null,
};
const MARCA: PerfilPublico['marca'] = {
  nome: 'Consultoria Fictícia', corPrimaria: '#C62828', fonteTitulo: 'PADRAO', temaPadrao: 'CLARO', logoUrl: null,
};
const PLANOS = [{ id: 'a', nome: 'Acompanhamento', periodicidade: 'TRIMESTRAL', valorCentavos: 45000 }];
const previa = (mudanca: Partial<Parameters<typeof previaAoVivo>[0]> = {}) =>
  previaAoVivo({ previa: null, marca: MARCA, gravado: PERFIL, rascunho: rascunhoDoPerfil(PERFIL), planos: PLANOS, ...mudanca });

describe('página do profissional', () => {
  it('mostra o plano como cadastrado, sem valor no celular, e "Consulte o valor" só na web', () => {
    const plano = { ...PLANOS[0], destaque: true };
    expect(planoEmPartes(plano, 'web')).toMatchObject({ periodo: 'Trimestral', destaque: true });
    expect(planoEmPartes(plano, 'web').valor).toMatch(/R\$\s450,00/);
    expect(planoEmPartes(plano, 'ios').valor).toBeNull();
    expect(precoNoCartao(null, 'web')).toBe('Consulte o valor');
    expect(precoNoCartao(20000, 'web')).toMatch(/A partir de/);
    expect(precoNoCartao(20000, 'android')).toBeNull();
    expect(precoNoCartao(null, 'android')).toBeNull();
  });

  it('só mostra seção com conteúdo, na ordem pedida', () => {
    expect(secoesDoPerfil(previa(), 0)).toEqual(['CONSULTORIA']);
    const cheio = {
      ...previa(), apresentacao: 'a', formacao: 'f', avaliacaoInicial: 'v', oferta: [{ icone: 'TREINO' as const, texto: 't' }],
      planos: [{ ...PLANOS[0], destaque: false }], atendimentos: [{ codigo: 'x', nome: 'Avaliação', duracaoMinutos: 30 }],
    };
    expect(secoesDoPerfil(cheio, 2))
      .toEqual(['APRESENTACAO', 'OFERTA', 'PLANOS', 'AGENDA', 'PRODUTOS', 'AVALIACAO', 'FORMACAO', 'CONSULTORIA']);
  });

  it('lista o que falta na página', () => {
    const rascunho = rascunhoDoPerfil(PERFIL);
    expect(oQueFaltaNaPagina(rascunho, false, null)).toEqual(['Foto', 'Apresentação', 'O que você recebe', 'Planos']);
    const pronto = { ...rascunho, apresentacao: 'a', mostrarPlanos: true, oferta: [{ icone: 'DIETA' as const, texto: 'Plano' }] };
    expect(oQueFaltaNaPagina(pronto, true, PLANOS)).toEqual([]);
    expect(oQueFaltaNaPagina(pronto, true, [])).toEqual(['Planos']);
    expect(oQueFaltaNaPagina({ ...pronto, oferta: [{ icone: 'DIETA', texto: '  ' }] }, true, null)).toEqual(['O que você recebe']);
  });

  it('prévia segue o rascunho, sem linha vazia e sem selo se o registro mudou', () => {
    const rascunho = rascunhoDoPerfil(PERFIL);
    expect(previa().registroConferidoEm).toBe('2026-12-01');
    expect(previa({ rascunho: { ...rascunho, registroProfissional: 'outro' } }).registroConferidoEm).toBeNull();
    const mudado = previa({
      rascunho: {
        ...rascunho, nomePublico: ' Novo ', preco: '200,00', mostrarPlanos: true, planoDestacadoId: 'a',
        oferta: [{ icone: 'TREINO', texto: ' Treino ' }, { icone: 'OUTRO', texto: ' ' }],
      },
    });
    expect(mudado).toMatchObject({ nome: 'Novo', precoMensalCentavos: 20000, marca: MARCA, oferta: [{ icone: 'TREINO', texto: 'Treino' }] });
    expect(mudado.planos).toEqual([{ nome: 'Acompanhamento', periodicidade: 'TRIMESTRAL', valorCentavos: 45000, destaque: true }]);
  });

  it('a busca vai e volta pelo endereço e ignora o que não serve', () => {
    const busca = { busca: 'Toledo', atendimento: 'online' as const, uf: 'PR', precoAte: 20000 };
    expect(buscaDoEndereco(enderecoDaBusca(busca))).toEqual(busca);
    expect(buscaDoEndereco(enderecoDaBusca(BUSCA_VAZIA))).toEqual(BUSCA_VAZIA);
    expect(buscaDoEndereco({ atendimento: 'x', uf: 'zz', precoAte: '-1' })).toEqual(BUSCA_VAZIA);
    expect(filtrosDaPagina(busca, 'web')).toMatchObject({ busca: 'Toledo', online: true, uf: 'PR', precoAte: 20000 });
    expect(filtrosDaPagina(busca, 'ios').precoAte).toBeUndefined();
  });

  it('a cor da consultoria fica legível nos dois temas, seja qual for', () => {
    for (const cores of [CLARO, ESCURO]) {
      for (const cor of ['#FFFFFF', '#000000', '#FFEB3B', '#C62828', '#1565C0', '#7F7F7F', 'vermelho']) {
        const { capa, botao } = coresDaMarcaNaPagina(cor, cores);
        expect(contraste(capa.texto, capa.fundo)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(botao.texto, botao.fundo)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(botao.texto, botao.fundoAoPassar)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(botao.fundo, cores.fundo)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('monta o link público do perfil', () => {
    expect(linkDoProfissional('abc')).toBe('https://overtraining.app/profissionais/abc');
    expect(linkDoProfissional('abc', 'http://localhost:8088/')).toBe('http://localhost:8088/profissionais/abc');
  });

  it('com nome escolhido o link é /t/nome; sem ele segue o do código', () => {
    expect(linkDoProfissional('abc', undefined, 'bruno-ficticio')).toBe('https://overtraining.app/t/bruno-ficticio');
    expect(linkDoProfissional('abc', undefined, null)).toBe('https://overtraining.app/profissionais/abc');
  });

  it('transforma o que se digita num endereço, sem travar o hífen que está sendo escrito', () => {
    expect(enderecoDigitado('  João  Fictício_2!')).toBe('joao-ficticio-2');
    expect(enderecoDigitado('Bruno ')).toBe('bruno-');
    expect(enderecoDigitado('a'.repeat(50))).toHaveLength(40);
  });

  it('confere o formato do endereço (reservado e repetido quem diz é a API)', () => {
    for (const ruim of ['', 'ab', 'a'.repeat(41), '-nome', 'nome-', 'no--me', 'Nome', 'no me']) {
      expect(erroDoEndereco(ruim)).toMatch(/3 a 40/);
    }
    for (const bom of ['abc', 'bruno-ficticio', 'treino-2']) expect(erroDoEndereco(bom)).toBeNull();
  });

  it('desenha o QR para baixar com fundo branco em qualquer tema', () => {
    const svg = svgDoQr([1, 0, 0, 1], 100);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 10 10" width="100" height="100"');
    expect(svg).toContain('fill="#ffffff"');
    // Módulo em pixels inteiros: 10 módulos não cabem em 95, vai a 100.
    expect(svgDoQr([1, 0, 0, 1], 95)).toContain('width="100" height="100"');
    expect(svg).toContain('<path d="M4 4h1v1h-1zM5 5h1v1h-1z" fill="#000000"/>');
  });
});

describe('telefone em texto público', () => {
  it.each([
    '98888-7777', '988887777', '9 8888-7777', '98888 - 7777', '3333-4444', '3333 4444', '3333.4444',
    '45988887777', '4533334444', '045 98888 7777', '45.98888.7777', '(45) 98888-7777', '(45)3333-4444', '(45) 9 8888 7777',
    '+55 45 98888-7777', '+55 (45) 98888-7777', '+5545988887777', 'wa.me/5545988887777',
    'Chame no (45) 98888-7777.', 'Zap:98888-7777', 'Formado em 2019-2023.\nFone 3333-4444', 'R$ 200,00 ou ligue 98888-7777',
  ])('avisa: %s', (texto) => expect(pareceTerTelefone(texto)).toBe(true));

  it.each([
    '', 'Treino novo todo mês', 'Desde 2015', 'Graduação 2019-2023', 'Pós 2019 – 2023', 'Turmas de 10.12.2019-2023', '2018 2019 2020',
    'R$ 200,00', 'R$ 1.200,00 por mês', 'R$ 2500 - 3000', 'R$2500,00-3000,00', 'CREF 012345-G/PR', 'CREF 000000-G/PR', 'CRN-8 12345',
    'CEP 85801-000', 'CEP 85.800-000', 'CEP 99010-090', 'CEP 22041001', 'Mais de 10.000 treinos', 'Atendo das 08:00 às 18:00', '12/05/2020',
    'Turma 3333\n4444',
  ])('não avisa: %s', (texto) => expect(pareceTerTelefone(texto)).toBe(false));
});
