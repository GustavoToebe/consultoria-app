/** `configuracoes` não está na lista (10/12: a engrenagem do rodapé do menu e a linha própria do Perfil), só o ícone dela. */
export type IdDoItemDoMenu = 'configuracoes' | 'meus-dados' | 'seguranca' | 'minha-conta' | 'marca' | 'ajustes' | 'sair';

export interface ItemDoMenuDoUsuario {
  id: IdDoItemDoMenu;
  rotulo: string;
  /** `null` em Sair: não abre tela, pede a confirmação. */
  href: string | null;
}

/**
 * Itens do menu do cartão do usuário (PC) e da tela Perfil (celular), na ordem em que aparecem: só a conta da pessoa (o
 * hub de Configurações tem a engrenagem própria no rodapé do menu, 10/12). Assinatura e faturas (`minha-conta`) só entra com `CONTA_LER`.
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
