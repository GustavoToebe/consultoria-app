import type { ItemDoMarketplace, LojaDoMarketplace, PaginaDaVitrine } from '../api/vitrineTipos';
import {
  AVISO_DE_DEMORA_NA_LISTA, avisoDaListaDaConsultoria, caminhoDaLoja, consultoriaNaLista, interruptorDaListaDaConsultoria, interruptorDoItemNaLista, itemDoMarketplaceParaMostrar,
  itensDoCartao, lojaDoMarketplaceParaMostrar, ROTULO_DA_LISTA, TEXTO_DO_TOPO_DA_LISTA,
} from './marketplace';
import { MOTIVO_SO_DIGITAL_NA_LISTA, rascunhoVazio } from './vitrine';

const CODIGO = 'AbC_def-1234567890xyzQ';

const item: ItemDoMarketplace = {
  id: 'i1', nome: 'Fullbody', descricao: ' Planilha de 12 semanas ', tipo: 'DIGITAL', precoVigenteCentavos: 9900, temFoto: true, fotoAtualizadaEm: '2026-11-16T03:00:00Z',
};
const loja = (itens: ItemDoMarketplace[] = [item]): LojaDoMarketplace => ({
  marca: { nome: 'Time Exemplo', corPrimaria: '#336699', fonteTitulo: 'PADRAO', temaPadrao: 'ESCURO', logoUrl: null }, codigo: CODIGO, itens,
});

describe('caminho e paginação', () => {
  it('o caminho da página da consultoria é /loja/<codigo>', () => {
    expect(caminhoDaLoja(CODIGO)).toBe(`/loja/${CODIGO}`);
  });

});

describe('cartão e texto da aba', () => {
  it('o cartão mostra 3 itens e diz quantos ficaram na página', () => {
    expect(itensDoCartao([1, 2, 3])).toEqual({ visiveis: [1, 2, 3], restantes: null });
    expect(itensDoCartao([1, 2, 3, 4])).toEqual({ visiveis: [1, 2, 3], restantes: 'Mais 1 item na página' });
    expect(itensDoCartao([1, 2, 3, 4, 5]).restantes).toBe('Mais 2 itens na página');
  });

  it('o texto do topo não fala em compra nem preço (vale no celular, D6)', () => {
    expect(TEXTO_DO_TOPO_DA_LISTA).not.toMatch(/compr|preço|pag(ar|amento)|marketplace/i);
  });
});

describe('o que a lista mostra por item e por plataforma (D6)', () => {
  it('web: nome, descrição aparada, foto e o preço vigente', () => {
    expect(itemDoMarketplaceParaMostrar(item, 'web')).toEqual({
      id: 'i1', nome: 'Fullbody', descricao: 'Planilha de 12 semanas', foto: true, fotoAtualizadaEm: '2026-11-16T03:00:00Z', preco: 'R$\u00a099,00',
    });
  });

  it.each(['ios', 'android'] as const)('%s: item digital só com foto, nome e descrição (sem preço)', (plataforma) => {
    expect(itemDoMarketplaceParaMostrar(item, plataforma)).toEqual({
      id: 'i1', nome: 'Fullbody', descricao: 'Planilha de 12 semanas', foto: true, fotoAtualizadaEm: '2026-11-16T03:00:00Z', preco: null,
    });
  });

  it('sem preço, descrição em branco e sem foto: nada na tela (nunca "—", zero nem "grátis")', () => {
    const nu = { ...item, precoVigenteCentavos: null, descricao: '  ', temFoto: false, fotoAtualizadaEm: null };
    expect(itemDoMarketplaceParaMostrar(nu, 'web')).toMatchObject({ preco: null, descricao: null, foto: false });
  });

  it('a consultoria leva o nome da marca, o código, o caminho e os itens já no formato da plataforma', () => {
    const l = lojaDoMarketplaceParaMostrar(loja(), 'android');
    expect(l).toMatchObject({ codigo: CODIGO, nome: 'Time Exemplo', caminho: `/loja/${CODIGO}` });
    expect(l.itens).toEqual([itemDoMarketplaceParaMostrar(item, 'android')]);
  });
});

describe('textos do treinador', () => {
  const pagina = (extra: Partial<PaginaDaVitrine> = {}): PaginaDaVitrine => ({ paginaLigada: true, codigo: CODIGO, noMarketplace: false, versao: 1, ...extra });
  const textos = (...partes: (string | null)[]) => partes.filter((p): p is string => p !== null).join(' ');

  it('nenhum texto de tela diz "marketplace"; o nome vem da constante', () => {
    const todos = textos(
      ROTULO_DA_LISTA, AVISO_DE_DEMORA_NA_LISTA, MOTIVO_SO_DIGITAL_NA_LISTA,
      ...Object.values(interruptorDaListaDaConsultoria(pagina({ noMarketplace: true, paginaLigada: false }), true)).filter((v): v is string => typeof v === 'string'),
      ...Object.values(interruptorDoItemNaLista({ ...rascunhoVazio(), tipo: 'FISICO' }, true, true)).filter((v): v is string => typeof v === 'string'),
    );
    expect(todos).not.toMatch(/marketplace/i);
    expect(ROTULO_DA_LISTA).toBe('Aparece na vitrine de consultorias');
  });

  it('consultoria: visível só com a chave; explica a regra e a demora; nunca travado', () => {
    const i = interruptorDaListaDaConsultoria(pagina(), true);
    expect(i).toMatchObject({ visivel: true, habilitado: true, motivo: null, rotulo: ROTULO_DA_LISTA, semEfeito: null });
    expect(i.explicacao).toContain('página pública ligada');
    expect(i.explicacao).toContain('até 1 minuto');
    expect(interruptorDaListaDaConsultoria(pagina(), false).visivel).toBe(false);
  });

  it('consultoria: marcada com a página desligada ou sem código fica "sem efeito"; desmarcada ou carregando, não avisa', () => {
    expect(interruptorDaListaDaConsultoria(pagina({ noMarketplace: true }), true).semEfeito).toBeNull();
    expect(interruptorDaListaDaConsultoria(pagina({ noMarketplace: true, paginaLigada: false }), true).semEfeito).toBe('Sem efeito enquanto a página pública estiver desligada.');
    expect(interruptorDaListaDaConsultoria(pagina({ noMarketplace: true, codigo: null }), true).semEfeito).not.toBeNull();
    expect(interruptorDaListaDaConsultoria(pagina({ paginaLigada: false }), true).semEfeito).toBeNull();
    expect(interruptorDaListaDaConsultoria(null, true)).toMatchObject({ visivel: true, semEfeito: null });
  });

  it('consultoria na lista = participa e com a página no ar; o aviso de gravar diz o que ficou', () => {
    expect(consultoriaNaLista(pagina({ noMarketplace: true }))).toBe(true);
    expect(consultoriaNaLista(pagina({ noMarketplace: true, paginaLigada: false }))).toBe(false);
    expect(consultoriaNaLista(pagina())).toBe(false);
    expect(avisoDaListaDaConsultoria({ noMarketplace: true })).toBe('Participação na vitrine de consultorias ligada.');
    expect(avisoDaListaDaConsultoria({ noMarketplace: false })).toBe('Participação na vitrine de consultorias desligada.');
  });

  it('item: habilitado só se digital, com o motivo; visível só com a chave', () => {
    expect(interruptorDoItemNaLista(rascunhoVazio(), true, true)).toMatchObject({ visivel: true, habilitado: true, motivo: null });
    expect(interruptorDoItemNaLista({ ...rascunhoVazio(), tipo: 'FISICO' }, true, true)).toMatchObject({ habilitado: false, motivo: MOTIVO_SO_DIGITAL_NA_LISTA });
    expect(interruptorDoItemNaLista(rascunhoVazio(), false, true).visivel).toBe(false);
    expect(interruptorDoItemNaLista(rascunhoVazio(), true, true).explicacao).toMatch(/digital.*ativo.*página pública.*até 1 minuto/);
  });

  it('item marcado: sem efeito se inativo, fora da página pública ou com a consultoria fora da lista; senão aparece', () => {
    const marcado = { ...rascunhoVazio(), noMarketplace: true, naPaginaPublica: true };
    expect(interruptorDoItemNaLista(marcado, true, true).semEfeito).toBeNull();
    expect(interruptorDoItemNaLista({ ...marcado, ativo: false }, true, true).semEfeito).toBe('Sem efeito enquanto o item estiver inativo.');
    expect(interruptorDoItemNaLista({ ...marcado, naPaginaPublica: false }, true, true).semEfeito).toBe('Sem efeito enquanto o item não aparecer na página pública.');
    expect(interruptorDoItemNaLista(marcado, true, false).semEfeito).toBe('Sem efeito enquanto a consultoria não aparecer na vitrine de consultorias.');
  });

  it('item não marcado não leva aviso de "sem efeito"', () => {
    expect(interruptorDoItemNaLista({ ...rascunhoVazio(), ativo: false }, true, false).semEfeito).toBeNull();
  });
});
