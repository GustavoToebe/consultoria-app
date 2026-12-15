/**
 * `configuracoes` não está na lista, só o ícone dela: no PC ela entra no menu da conta como atalho do menu lateral, com a
 * Ajuda e as Novidades (14/12, `ui/CartaoDoUsuario`); no celular tem linha própria no Perfil.
 */
export type IdDoItemDoMenu = 'configuracoes' | 'meus-dados' | 'seguranca' | 'minha-conta' | 'marca' | 'ajustes' | 'sair';

export interface ItemDoMenuDoUsuario {
  id: IdDoItemDoMenu;
  rotulo: string;
  /** `null` em Sair: não abre tela, pede a confirmação. */
  href: string | null;
}

/**
 * Itens do menu do cartão do usuário (PC) e da tela Perfil (celular), na ordem em que aparecem: só a conta da pessoa (no
 * PC, Configurações, Ajuda e Novidades vêm antes, como atalhos do menu lateral, 14/12). Assinatura e faturas (`minha-conta`) só entra com `CONTA_LER`.
 * Marca só entra para o perfil Administrador. Sair vem sempre por último, separado dos demais.
 */
export function itensDoMenuDoUsuario(pode: (codigo: string) => boolean, administrador = false): ItemDoMenuDoUsuario[] {
  return [
    { id: 'meus-dados', rotulo: 'Meus dados', href: '/treinador/meus-dados' },
    { id: 'seguranca', rotulo: 'Segurança', href: '/treinador/seguranca' },
    ...(pode('CONTA_LER') ? [{ id: 'minha-conta' as const, rotulo: 'Assinatura e faturas', href: '/treinador/minha-conta' }] : []),
    ...(administrador ? [{ id: 'marca' as const, rotulo: 'Marca', href: '/treinador/marca' }] : []),
    { id: 'ajustes', rotulo: 'Aparência e preferências', href: '/treinador/ajustes' },
    { id: 'sair', rotulo: 'Sair', href: null },
  ];
}
