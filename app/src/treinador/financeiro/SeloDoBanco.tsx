import { Banknote, Landmark, type LucideIcon, Smartphone } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { TipoDeConta } from '../../api/financeiroTipos';
import { bancoPeloCodigo } from '../../dominio/contaBancaria';
import { useTema } from '../../tema/TemaProvider';
import { type ChaveDeIdentificacao, fontes, RAIO_CONTROLE, textoSobre } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

const DO_TIPO: Record<TipoDeConta, { Icone: LucideIcon; cor: ChaveDeIdentificacao }> = {
  BANCO: { Icone: Landmark, cor: 'VIOLETA' },
  DINHEIRO: { Icone: Banknote, cor: 'CIANO' },
  RECEBIMENTO: { Icone: Smartphone, cor: 'AZUL' },
};

/**
 * Iniciais do banco na cor dele, ou na paleta do app quando a cor não é conhecida; sem banco, o ícone do tipo. Só desenho: o nome
 * fica sempre ao lado. O contorno do tema (3:1) separa do cartão o banco de cor muito clara ou muito escura.
 */
export function SeloDoBanco({ codigo, tipo, pequeno }: { codigo: string | null; tipo: TipoDeConta; pequeno?: boolean }) {
  const { cores, identificacao } = useTema();
  const banco = bancoPeloCodigo(codigo);
  const { Icone, cor } = DO_TIPO[tipo];
  const doApp = identificacao[cor];
  const caixa = [estilos.selo, pequeno ? estilos.pequeno : null];
  if (!banco) return <View aria-hidden style={[caixa, { backgroundColor: doApp.fundo }]}><Icone size={pequeno ? 16 : 20} color={doApp.cor} /></View>;
  return (
    <View aria-hidden testID="selo-do-banco" style={[caixa, banco.cor ? { backgroundColor: banco.cor, borderColor: cores.bordaCampo, borderWidth: 1 } : { backgroundColor: doApp.fundo }]}>
      <Texto style={[estilos.sigla, pequeno ? estilos.siglaPequena : null]} cor={banco.cor ? textoSobre(banco.cor) : doApp.cor} numberOfLines={1}>{banco.sigla}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  selo: { width: 40, height: 40, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  pequeno: { width: 32, height: 32 },
  sigla: { fontFamily: fontes.semi, fontSize: 15 },
  siglaPequena: { fontSize: 13 },
});
