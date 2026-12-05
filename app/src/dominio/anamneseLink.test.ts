import {
  codigoDaAnamnese, ehLinkDaAnamnese, linkDoWhatsAppDaAnamnese, mensagemDaAnamneseNoWhatsApp, podeTerLink,
} from './anamnese';

const LINK = 'https://overtraining.app/anamnese#codigo=AbC-_123';

describe('link de uso único da anamnese', () => {
  it('só a forma esperada: https (ou http em localhost), /anamnese e #codigo= preenchido', () => {
    expect(ehLinkDaAnamnese(LINK)).toBe(true);
    expect(ehLinkDaAnamnese('http://localhost:8081/anamnese#codigo=x')).toBe(true);
    expect(ehLinkDaAnamnese('http://overtraining.app/anamnese#codigo=x')).toBe(false);
    expect(ehLinkDaAnamnese('https://overtraining.app/convite#codigo=x')).toBe(false);
    expect(ehLinkDaAnamnese('https://overtraining.app/anamnese?codigo=x')).toBe(false);
    expect(ehLinkDaAnamnese('https://overtraining.app/anamnese#codigo=')).toBe(false);
    expect(ehLinkDaAnamnese('anamnese#codigo=x')).toBe(false);
    expect(ehLinkDaAnamnese(null)).toBe(false);
  });
  it('lê o código do fragmento, com ou sem o #', () => {
    expect(codigoDaAnamnese('#codigo=AbC-_123')).toBe('AbC-_123');
    expect(codigoDaAnamnese('codigo=AbC')).toBe('AbC');
    expect(codigoDaAnamnese('')).toBe('');
    expect(codigoDaAnamnese(undefined)).toBe('');
  });
  it('só a anamnese aguardando resposta tem link', () => {
    expect(podeTerLink({ situacao: 'PENDENTE' })).toBe(true);
    expect(['ENVIADA', 'REVISADA', 'DISPENSADA'].some((s) => podeTerLink({ situacao: s as never }))).toBe(false);
  });
  it('mensagem do WhatsApp: nome, consultoria e o link, sem emoji; wa.me/55 só com link e telefone válidos', () => {
    const m = mensagemDaAnamneseNoWhatsApp({ nome: 'Ana Souza', consultoria: 'Equipe Fictícia', link: LINK });
    expect(m).toBe(`Oi, Ana! Para montar o seu acompanhamento na Equipe Fictícia, responda a anamnese por este link (ele vale uma vez): ${LINK}`);
    expect(m).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(mensagemDaAnamneseNoWhatsApp({ nome: '', consultoria: null, link: LINK }).startsWith('Oi! Para montar o seu acompanhamento na sua consultoria')).toBe(true);
    expect(linkDoWhatsAppDaAnamnese('(45) 99999-8888', m, LINK)).toBe(`https://wa.me/5545999998888?text=${encodeURIComponent(m)}`);
    expect(linkDoWhatsAppDaAnamnese(null, m, LINK)).toBeNull();
    expect(linkDoWhatsAppDaAnamnese('(45) 99999-8888', m, 'https://exemplo.test/x')).toBeNull();
  });
});
