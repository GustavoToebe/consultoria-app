import { contatoDoAcessoPausado, linkParaFalarComOTreinador, MENSAGEM_DO_ACESSO_PAUSADO, problemasDoContato } from './contatoDaConsultoria';

const vazio = { whatsapp: '', emailRemetenteNome: '', emailResponderPara: '' };

describe('problemasDoContato', () => {
  it('os três campos são opcionais', () => {
    expect(problemasDoContato(vazio)).toEqual({});
    expect(problemasDoContato({ whatsapp: '  ', emailRemetenteNome: ' ', emailResponderPara: ' ' })).toEqual({});
  });

  it('aceita contato bem preenchido', () => {
    expect(
      problemasDoContato({ whatsapp: '(45) 99999-8888', emailRemetenteNome: 'Equipe Exemplo', emailResponderPara: 'contato@exemplo.com.br' }),
    ).toEqual({});
  });

  it('acusa cada campo pela chave da API, sem repetir o valor', () => {
    const erros = problemasDoContato({ whatsapp: '123', emailRemetenteNome: 'Equipe <Exemplo>', emailResponderPara: 'sem-arroba' });
    expect(Object.keys(erros).sort()).toEqual(['emailRemetenteNome', 'emailResponderPara', 'whatsapp']);
    expect(Object.values(erros).join(' ')).not.toMatch(/123|Exemplo>|sem-arroba/);
  });

  it('nome do remetente: até 60 caracteres, sem aspas nem quebra de linha', () => {
    const com = (emailRemetenteNome: string) => problemasDoContato({ ...vazio, emailRemetenteNome });
    expect(com('a'.repeat(60))).toEqual({});
    expect(com('a'.repeat(61)).emailRemetenteNome).toBeTruthy();
    expect(com('Equipe "Exemplo"').emailRemetenteNome).toBeTruthy();
    expect(com('Equipe\nExemplo').emailRemetenteNome).toBeTruthy();
    expect(com(`Equipe${String.fromCharCode(0x2028)}Exemplo`).emailRemetenteNome).toBeTruthy();
  });

  it('nome do remetente: recusa barra invertida e formatação do Unicode (bidi, largura zero, BOM), como a biblioteca', () => {
    const com = (emailRemetenteNome: string) => problemasDoContato({ ...vazio, emailRemetenteNome });
    expect(com('Equipe\\Exemplo').emailRemetenteNome).toBeTruthy();
    // Montados por código: o Error Prone, do lado Java, recusa bidi escapado no fonte; aqui o mesmo cuidado, sem caractere cru.
    for (const ponto of [0x202e, 0x2066, 0x200b, 0x200f, 0xfeff]) {
      expect(com(`Equipe${String.fromCodePoint(ponto)}Exemplo`).emailRemetenteNome).toBeTruthy();
    }
    expect(com('Academia São José, Treino: A@B (1)')).toEqual({});
  });
});

describe('linkParaFalarComOTreinador', () => {
  it('monta o wa.me com o 55, sem texto quando não há mensagem', () => {
    expect(linkParaFalarComOTreinador('45999998888')).toBe('https://wa.me/5545999998888');
    expect(linkParaFalarComOTreinador('4533334444')).toBe('https://wa.me/554533334444');
  });

  it('número de outro país (+DDI nacional) vai com o DDI, sem o 55; o contato o aceita', () => {
    expect(linkParaFalarComOTreinador('+351 912345678')).toBe('https://wa.me/351912345678');
    expect(linkParaFalarComOTreinador('+595 981234567', 'Oi')).toBe('https://wa.me/595981234567?text=Oi');
    expect(problemasDoContato({ ...vazio, whatsapp: '+351 912345678' })).toEqual({});
    expect(problemasDoContato({ ...vazio, whatsapp: '+351 12' }).whatsapp).toBeDefined();
  });

  it('sem número válido não há link', () => {
    expect(linkParaFalarComOTreinador(null)).toBeNull();
    expect(linkParaFalarComOTreinador(undefined)).toBeNull();
    expect(linkParaFalarComOTreinador('')).toBeNull();
    expect(linkParaFalarComOTreinador('123')).toBeNull();
    expect(linkParaFalarComOTreinador('123', MENSAGEM_DO_ACESSO_PAUSADO)).toBeNull();
  });

  it('com mensagem, leva o texto codificado no ?text=; mensagem vazia é o link de sempre', () => {
    const link = linkParaFalarComOTreinador('45999998888', MENSAGEM_DO_ACESSO_PAUSADO)!;
    const url = new URL(link);
    expect(url.origin + url.pathname).toBe('https://wa.me/5545999998888');
    expect(url.searchParams.get('text')).toBe('Oi! Meu acesso está pausado e quero regularizar.');
    expect(link).not.toMatch(/ /);
    expect(linkParaFalarComOTreinador('45999998888', '')).toBe('https://wa.me/5545999998888');
    expect(linkParaFalarComOTreinador('45999998888', '   ')).toBe('https://wa.me/5545999998888');
  });
});

describe('contatoDoAcessoPausado', () => {
  it('o WhatsApp vem primeiro, com a mensagem pronta', () => {
    expect(contatoDoAcessoPausado('45999998888', 'contato@exemplo.com.br')).toEqual({
      tipo: 'whatsapp', link: `https://wa.me/5545999998888?text=${encodeURIComponent(MENSAGEM_DO_ACESSO_PAUSADO)}`,
    });
  });

  it('com a mensagem das vencidas, ela vai no wa.me', () => {
    expect(contatoDoAcessoPausado('45999998888', null, 'Oi! Meu acesso está pausado e quero regularizar a cobrança de 09/2026.')).toEqual({
      tipo: 'whatsapp', link: `https://wa.me/5545999998888?text=${encodeURIComponent('Oi! Meu acesso está pausado e quero regularizar a cobrança de 09/2026.')}`,
    });
  });

  it('sem WhatsApp, o e-mail como mailto:', () => {
    expect(contatoDoAcessoPausado(null, ' contato@exemplo.com.br ')).toEqual({ tipo: 'email', email: 'contato@exemplo.com.br', link: 'mailto:contato@exemplo.com.br' });
    expect(contatoDoAcessoPausado('123', 'contato@exemplo.com.br')?.tipo).toBe('email');
  });

  it('e-mail que mudaria o mailto: (outro destinatário, cópia, assunto) não vira link', () => {
    for (const email of ['a@b.com?cc=x@y.com', 'a@b.com,c@d.com', 'a b@c.com', 'a@b.com#x', 'a@b.com&body=x', 'sem-arroba']) {
      expect(contatoDoAcessoPausado(undefined, email)).toBeNull();
    }
  });

  it('sem nenhum dos dois, nada', () => {
    expect(contatoDoAcessoPausado(undefined, undefined)).toBeNull();
    expect(contatoDoAcessoPausado(null, null)).toBeNull();
    expect(contatoDoAcessoPausado('', '  ')).toBeNull();
  });
});
