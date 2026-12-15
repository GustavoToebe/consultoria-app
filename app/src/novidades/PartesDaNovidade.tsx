import { router, type Href } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';

import { podeAcessarTela } from '../dominio/permissoes';
import { caminhoDoHref } from '../dominio/telas';
import { useSessao } from '../sessao/SessaoProvider';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { Botao } from '../ui/Botao';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { Selo } from '../ui/Selo';
import type { Novidade, TipoDaNovidade } from './leitura';
import { categoriaDoTipo } from './coresDoTipo';
import { ROTULO_DO_TIPO } from './regras';

export function SeloDoTipo({ tipo }: { tipo: TipoDaNovidade }) {
  const { cores, identificacao } = useTema();
  return <Selo texto={ROTULO_DO_TIPO[tipo]} categoria={categoriaDoTipo(tipo, cores, identificacao)} />;
}

/** A área da novidade (Treino, Dieta, Financeiro…): chip neutro ao lado do selo do tipo. */
export const ChipDaArea = ({ area }: { area: string }) => <Selo texto={area} pilula />;

/**
 * O que esta pessoa ainda não viu: um ponto na cor de ação (decorativo para a vista, mas com nome "Não vista" para o leitor
 * de tela e para os testes). Some quando a novidade conta como vista.
 */
export function PontoNaoVista({ id }: { id?: string }) {
  const { cores } = useTema();
  return <View role="img" aria-label="Não vista" testID={id ? `nao-vista-${id}` : undefined} style={[estilos.ponto, { backgroundColor: cores.acao }]} />;
}

/**
 * "Abrir no app": leva à tela da novidade pela guarda de saída. Some quando o perfil não abre a tela (o `para` decide quem
 * vê a novidade; a tela pode ter regra própria) ou quando não há link.
 */
export function AbrirNoApp({ novidade, antes }: { novidade: Novidade; antes?: () => void }) {
  const { pode, pagamentosHabilitados, perfilEquipe, vitrineHabilitada, soAlunosProprios } = useSessao();
  const { confirmar } = useSaidaGuardada();
  const link = novidade.link;
  if (!link || !podeAcessarTela(caminhoDoHref(link), pode, pagamentosHabilitados, !!perfilEquipe?.acessoTotal, vitrineHabilitada, soAlunosProprios)) return null;
  return (
    <Botao rotulo="Abrir no app" rotuloAcessivel={`Abrir no app: ${novidade.titulo}`} tipo="secundario" Icone={ArrowRight}
      aoTocar={() => confirmar(() => { antes?.(); router.navigate(link as Href); })} />
  );
}

const estilos = StyleSheet.create({
  ponto: { width: 10, height: 10, borderRadius: 5 },
});
