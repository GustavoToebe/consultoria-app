import { Dumbbell, Ellipsis, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { CabecalhoDeGrupo } from '../../ui/CabecalhoDeGrupo';
import { IconeBotao } from '../../ui/IconeBotao';
import { type AcaoDoMenu, FolhaDeAcoes } from '../FolhaDeAcoes';

/**
 * Um item das listas da metodologia (tipo, técnica, combinação) dentro do cartão da lista: faixa fina com o nome e o
 * resumo numa linha; à vista só o abrir (o título) e o ⋯, que guarda mover e excluir (`FolhaDeAcoes`, 08/12: a coluna de
 * lixeiras vermelhas saiu da linha). `style` leva a barra de cor do tipo. `selo` (só o tipo de série, 11/12): o resumo da
 * prescrição padrão no selo logo depois do nome (quebra para baixo dele no item estreito); com problema, o selo é o do
 * problema e o resumo vai para o fim da linha de baixo. `Icone` (técnicas e combinações, 21/12): o ícone da lista antes do nome;
 * `IconeDoSelo`: o do selo (o tamanho da combinação), no lugar do haltere da prescrição.
 */
export function ItemDaMetodologia({ titulo, resumo, problemas, aberto, aoAlternar, acoes, style, selo, Icone, IconeDoSelo = Dumbbell, children }: {
  titulo: string; resumo: string; problemas: number; aberto: boolean; aoAlternar: () => void; acoes: AcaoDoMenu[];
  style?: StyleProp<ViewStyle>; selo?: string | null; Icone?: LucideIcon; IconeDoSelo?: LucideIcon; children: ReactNode;
}) {
  const { cores } = useTema();
  const [menu, setMenu] = useState(false);
  const comProblema = problemas > 0;
  return <View style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.borda }, style]}>
    <CabecalhoDeGrupo titulo={titulo} Icone={Icone} resumo={comProblema && selo ? `${resumo} · ${selo}` : resumo} resumoEmUmaLinha linha="fina" acoesJuntas aberto={aberto} aoAlternar={aoAlternar}
      selo={comProblema ? { texto: `${problemas} ${problemas === 1 ? 'problema' : 'problemas'}`, tipo: 'perigo' } : selo ? { texto: selo, tipo: 'neutro', Icone: IconeDoSelo } : undefined}
      acoes={<IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${titulo}`} aoTocar={() => setMenu(true)} />} />
    {aberto ? <View style={estilos.corpo}>{children}</View> : null}
    {menu ? <FolhaDeAcoes titulo={titulo} aoFechar={() => setMenu(false)} acoes={acoes} /> : null}
  </View>;
}

const estilos = StyleSheet.create({
  item: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  corpo: { padding: espaco(2), gap: espaco(2) },
});
