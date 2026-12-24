import { ErroApi } from '@plataforma/web';

import type { PerfilProfissional } from '../api/profissionais';
import {
  conferenciaDaTela, corpoDoPerfil, errosDoContato, falhaPublica, faltaParaPublicar, filtrosDaBusca, listaDeEspecialidades, ondeAtende,
  perfilMudou, precoDoPerfil, rascunhoDoPerfil, SEM_FILTROS, situacaoDaConferencia, temFiltro, textoDoPlanoDoPerfil,
} from './profissionais';

const PERFIL: PerfilProfissional = {
  id: 'p1', codigo: 'codigo-ficticio-1', publicado: false, nomePublico: 'Profissional Fictício', apresentacao: null, formacao: null,
  especialidades: null, atendeOnline: true, atendePresencial: false, cidade: null, uf: null, precoMensalCentavos: 20000,
  mostrarPlanos: false, avaliacaoInicial: null, whatsapp: null, registroProfissional: null, verificacao: null, temFoto: false,
  fotoAtualizadaEm: null, versao: 3,
};

describe('profissionais', () => {
  it('diz onde atende sem inventar cidade', () => {
    expect(ondeAtende({ atendeOnline: true, atendePresencial: true, cidade: 'Toledo', uf: 'PR' })).toBe('Online · Presencial em Toledo/PR');
    expect(ondeAtende({ atendeOnline: false, atendePresencial: true, cidade: null, uf: null })).toBe('Presencial');
    expect(ondeAtende({ atendeOnline: false, atendePresencial: false, cidade: null, uf: null })).toBeNull();
    expect(listaDeEspecialidades(' Corrida, Musculação ;;')).toEqual(['Corrida', 'Musculação']);
  });

  it('no celular não mostra preço nem filtra por ele (D6)', () => {
    expect(precoDoPerfil(20000, 'web')).toMatch(/A partir de R\$\s200,00 por mês/);
    expect(precoDoPerfil(20000, 'android')).toBeNull();
    expect(precoDoPerfil(null, 'web')).toBeNull();
    const plano = { nome: 'Acompanhamento', periodicidade: 'MENSAL', valorCentavos: 15000 };
    expect(textoDoPlanoDoPerfil(plano, 'web')).toMatch(/Acompanhamento · Mensal · R\$\s150,00/);
    expect(textoDoPlanoDoPerfil(plano, 'ios')).toBe('Acompanhamento · Mensal');
    const rascunho = { ...SEM_FILTROS, precoAte: '200,00' };
    expect(filtrosDaBusca(rascunho, 'web').precoAte).toBe(20000);
    expect(filtrosDaBusca(rascunho, 'ios').precoAte).toBeUndefined();
  });

  it('só manda o filtro preenchido', () => {
    expect(temFiltro(filtrosDaBusca(SEM_FILTROS, 'web'))).toBe(false);
    expect(filtrosDaBusca({ ...SEM_FILTROS, atendimento: ['online'], cidade: ' Toledo ' }, 'web'))
      .toMatchObject({ online: true, cidade: 'Toledo' });
  });

  it('exige nome, WhatsApp e a autorização antes de enviar o contato', () => {
    expect(errosDoContato('', '', false)).toEqual({ nome: expect.any(String), whatsapp: expect.any(String), ciencia: expect.any(String) });
    expect(errosDoContato('Pessoa Fictícia', '(45) 98888-7777', true)).toEqual({});
    expect(errosDoContato('Pessoa Fictícia', '123', true).whatsapp).toBeTruthy();
  });

  it('monta o corpo com a versão e sabe quando mudou', () => {
    const rascunho = rascunhoDoPerfil(PERFIL);
    expect(perfilMudou(rascunho, PERFIL)).toBe(false);
    expect(perfilMudou({ ...rascunho, cidade: 'Toledo' }, PERFIL)).toBe(true);
    expect(corpoDoPerfil(rascunho, PERFIL.versao)).toMatchObject({ precoMensalCentavos: 20000, versao: 3 });
    expect(corpoDoPerfil({ ...rascunho, preco: '' }, null)).toMatchObject({ precoMensalCentavos: null, versao: undefined });
  });

  it('diz o que falta para publicar', () => {
    expect(faltaParaPublicar(PERFIL)).toBeNull();
    expect(faltaParaPublicar({ ...PERFIL, id: null })).toContain('Salve');
    expect(faltaParaPublicar({ ...PERFIL, atendeOnline: false })).toContain('online');
    expect(faltaParaPublicar({ ...PERFIL, atendePresencial: true })).toContain('cidade');
  });

  it('não dá selo a registro sem conferência vigente', () => {
    expect(situacaoDaConferencia(PERFIL)).toContain('Sem registro');
    const comRegistro = { ...PERFIL, registroProfissional: 'CREF 000000-G/PR' };
    expect(situacaoDaConferencia(comRegistro)).toContain('sem o selo');
    const verificacao = { verificadoEm: '2026-01-10', validaAte: '2026-06-10', fonte: 'fictícia', vigente: false };
    expect(situacaoDaConferencia({ ...comRegistro, verificacao })).toContain('venceu');
    expect(conferenciaDaTela(' Consulta ', '10/06/2027')).toEqual({ fonte: 'Consulta', validaAte: '2027-06-10' });
    expect(conferenciaDaTela('', '10/06/2027')).toBeNull();
  });

  it('chave desligada e 404 são a mesma página não encontrada', () => {
    expect(falhaPublica(new ErroApi(404, 'NAO_ENCONTRADO', 'x')).podeTentarDeNovo).toBe(false);
    expect(falhaPublica(new ErroApi(500, 'ERRO', 'x')).podeTentarDeNovo).toBe(true);
  });
});
