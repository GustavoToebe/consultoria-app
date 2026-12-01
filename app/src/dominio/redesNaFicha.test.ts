import { NENHUMA_REDE, nomeDaLinhaDeRede, redesDaFicha } from './redesNaFicha';

const TELEFONE = '(45) 99999-8888';

describe('redesDaFicha', () => {
  it('cada rede do aluno vira uma linha, na ordem fixa, com o identificador, o link e o que copiar', () => {
    const { linhas, whatsappNoCartao } = redesDaFicha({
      instagram: 'parker.d_', tiktok: 'aluno.tt', youtube: 'https://www.youtube.com/@canal', facebook: 'https://www.facebook.com/perfil.ficticio',
      linkedin: 'https://www.linkedin.com/in/pessoa-ficticia', telegram: 'https://t.me/ficticio',
    });
    expect(whatsappNoCartao).toBe(true);
    expect(linhas).toEqual([
      { marca: 'instagram', nome: 'Instagram', identificador: '@parker.d_', url: 'https://www.instagram.com/parker.d_', copiar: '@parker.d_' },
      { marca: 'tiktok', nome: 'TikTok', identificador: '@aluno.tt', url: 'https://www.tiktok.com/@aluno.tt', copiar: '@aluno.tt' },
      { marca: 'youtube', nome: 'YouTube', identificador: '@canal', url: 'https://www.youtube.com/@canal', copiar: '@canal' },
      { marca: 'facebook', nome: 'Facebook', identificador: '@perfil.ficticio', url: 'https://www.facebook.com/perfil.ficticio', copiar: '@perfil.ficticio' },
      { marca: 'linkedin', nome: 'LinkedIn', identificador: '@pessoa-ficticia', url: 'https://www.linkedin.com/in/pessoa-ficticia', copiar: '@pessoa-ficticia' },
      { marca: 'telegram', nome: 'Telegram', identificador: '@ficticio', url: 'https://t.me/ficticio', copiar: '@ficticio' },
    ]);
  });

  it('usuário gravado com @ não sai com @ dobrado', () => {
    expect(redesDaFicha({ instagram: '@parker.d_' }).linhas[0]).toMatchObject({ identificador: '@parker.d_', url: 'https://www.instagram.com/parker.d_' });
  });

  it('sem rede (vazias, em branco ou link que não é https): nenhuma linha e o WhatsApp fica na linha do telefone', () => {
    expect(redesDaFicha({ telefone: TELEFONE })).toEqual({ linhas: [], whatsappNoCartao: false });
    expect(redesDaFicha({ instagram: '  ', tiktok: null, youtube: 'http://www.youtube.com/@canal', telefone: TELEFONE })).toEqual({ linhas: [], whatsappNoCartao: false });
    expect(NENHUMA_REDE).toBe('Nenhuma rede informada');
  });

  it('com rede, o WhatsApp entra primeiro com o telefone como a ficha o mostra e o wa.me da linha Telefone', () => {
    const { linhas } = redesDaFicha({ instagram: 'parker.d_', telefone: TELEFONE });
    expect(linhas[0]).toEqual({ marca: 'whatsapp', nome: 'WhatsApp', identificador: TELEFONE, url: 'https://wa.me/5545999998888', copiar: TELEFONE });
    expect(linhas.map((l) => l.marca)).toEqual(['whatsapp', 'instagram']);
  });

  it('telefone que não vira número de WhatsApp (ou sem telefone) não dá linha de WhatsApp', () => {
    expect(redesDaFicha({ instagram: 'parker.d_', telefone: '123' }).linhas.map((l) => l.marca)).toEqual(['instagram']);
    expect(redesDaFicha({ instagram: 'parker.d_', telefone: null }).linhas.map((l) => l.marca)).toEqual(['instagram']);
  });

  it('link longo sem usuário: o identificador é host e caminho, e copiar leva o link inteiro (com a busca)', () => {
    const url = 'https://www.facebook.com/profile.php?id=100000000000000000000';
    const [linha] = redesDaFicha({ facebook: url }).linhas;
    expect(linha).toMatchObject({ identificador: 'facebook.com/profile.php', copiar: url, url });
    const longo = 'https://www.youtube.com/channel/UC000000000000000000000000000000000000000000';
    expect(redesDaFicha({ youtube: longo }).linhas[0]).toMatchObject({ identificador: 'youtube.com/channel/UC000000000000000000000000000000000000000000', copiar: longo });
  });
});

describe('nomeDaLinhaDeRede', () => {
  it('na web abre em nova aba; no celular, o aplicativo ou o navegador', () => {
    const [linha] = redesDaFicha({ instagram: 'parker.d_' }).linhas;
    expect(nomeDaLinhaDeRede(linha!, true)).toBe('Instagram, @parker.d_, abre em nova aba');
    expect(nomeDaLinhaDeRede(linha!, false)).toBe('Instagram, @parker.d_, abre o aplicativo ou o navegador');
  });
});
