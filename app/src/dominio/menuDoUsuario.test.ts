import { itensDoMenuDoUsuario } from './menuDoUsuario';

describe('menu do usuário', () => {
  it('traz Meus dados, Segurança, Aparência e preferências e Sair, com Sair por último e sem endereço', () => {
    const itens = itensDoMenuDoUsuario(() => false);
    expect(itens.map((i) => i.id)).toEqual(['meus-dados', 'seguranca', 'ajustes', 'sair']);
    expect(itens[itens.length - 1].href).toBeNull();
    expect(itens.slice(0, -1).every((i) => i.href?.startsWith('/treinador/'))).toBe(true);
  });
  it('Configurações não entra nesta lista: no PC vem como atalho do menu lateral (14/12) e no celular tem linha própria, um lugar só', () => {
    for (const itens of [itensDoMenuDoUsuario(() => false), itensDoMenuDoUsuario(() => true, true)]) {
      expect(itens.some((i) => i.id === 'configuracoes' || i.href === '/treinador/configuracoes')).toBe(false);
    }
  });
  it('Assinatura e faturas entra entre Segurança e Aparência e preferências só com CONTA_LER', () => {
    const com = itensDoMenuDoUsuario((c) => c === 'CONTA_LER');
    expect(com.map((i) => i.id)).toEqual(['meus-dados', 'seguranca', 'minha-conta', 'ajustes', 'sair']);
    expect(com[2].href).toBe('/treinador/minha-conta');
    expect(itensDoMenuDoUsuario(() => false).some((i) => i.id === 'minha-conta')).toBe(false);
  });
  it('Marca entra antes de Aparência e preferências só para o perfil Administrador', () => {
    const admin = itensDoMenuDoUsuario(() => false, true);
    expect(admin.map((i) => i.id)).toEqual(['meus-dados', 'seguranca', 'marca', 'ajustes', 'sair']);
    expect(admin.find((i) => i.id === 'marca')?.href).toBe('/treinador/marca');
    expect(itensDoMenuDoUsuario((c) => c === 'MARCA_ALTERAR').some((i) => i.id === 'marca')).toBe(false);
  });
});
