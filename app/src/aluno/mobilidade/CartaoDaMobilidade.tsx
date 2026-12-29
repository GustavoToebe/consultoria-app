import { router } from 'expo-router';
import { Check, ChevronRight, PersonStanding, Play } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { contagemDoDia } from '../../dominio/mobilidadeFeita';
import { acaoDoDia, textoDosFeitosNoDia } from '../../dominio/mobilidadePassoAPasso';
import { contornoDoCartao } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { LinhaDeAtalho } from '../treino/AtalhosDoTreino';
import { useMobilidadeDoDia, type VersaoDaMobilidade } from './useMobilidadeDoDia';

/**
 * A mobilidade de hoje num cartão compacto (Início): "3 de 7 feitos hoje", a barra e
 * Começar ou Continuar. O cartão inteiro é um link só, para `/aluno/mobilidade`. Tudo feito vira uma linha "Concluída hoje".
 * Sem dia para marcar hoje (fora do período, sem o recurso, plano de consulta) não há cartão; com `consulta` (topo
 * da aba Treino no celular, `AtalhosDoTreino`) é uma linha só, sem a barra, e aparece mesmo sem dia para marcar.
 */
export function CartaoDaMobilidade({ versao, consulta = false }: { versao: VersaoDaMobilidade | null; consulta?: boolean }) {
  const { cores, preferencias } = useTema();
  const { hoje, datas, podeMarcar, feitosEm } = useMobilidadeDoDia(versao);
  if (!versao) return null;
  const contagem = contagemDoDia(versao.conteudo, feitosEm(hoje));
  const hojeDaParaMarcar = podeMarcar && datas.includes(hoje) && contagem.total > 0;
  if (!hojeDaParaMarcar && !consulta) return null;
  const acao = acaoDoDia(contagem);
  const tudoFeito = hojeDaParaMarcar && acao === 'resumo';
  const detalhe = !hojeDaParaMarcar ? (podeMarcar ? 'Marcar os últimos dias' : 'Só para consulta') : tudoFeito ? 'Concluída hoje' : textoDosFeitosNoDia(contagem, hoje, hoje);
  const comBarra = hojeDaParaMarcar && !tudoFeito;
  const rotulo = acao === 'comecar' ? 'Começar' : 'Continuar';
  const rotuloAcessivel = `Mobilidade, ${detalhe}.${comBarra ? ` ${rotulo}` : ''}`;
  if (consulta) {
    return <LinhaDeAtalho testID="cartao-mobilidade" titulo="Mobilidade" detalhe={detalhe} rotulo={rotuloAcessivel} href="/aluno/mobilidade" feito={tudoFeito} icone={<PersonStanding size={22} color={cores.texto} />} />;
  }
  return (
    <Pressable
      testID="cartao-mobilidade"
      accessibilityRole="link"
      accessibilityLabel={rotuloAcessivel}
      {...propsDeLink('/aluno/mobilidade', () => router.navigate('/aluno/mobilidade'))}
      style={(estado) => [estilos.cartao, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie, borderColor: contornoDoCartao(cores, preferencias.contraste) }]}>
      <View style={estilos.linha}>
        <View aria-hidden style={[estilos.icone, tudoFeito ? { backgroundColor: cores.sucessoSuave, borderColor: cores.sucessoSuave } : { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
          {tudoFeito ? <Check size={20} color={cores.sucesso} strokeWidth={3} /> : <PersonStanding size={22} color={cores.texto} />}
        </View>
        <View style={estilos.textos}>
          <Texto style={estilos.nome}>Mobilidade</Texto>
          <Texto variante="suave" numerico>{detalhe}</Texto>
        </View>
        <ChevronRight size={20} color={cores.textoSuave} aria-hidden />
      </View>
      {comBarra ? (
        <>
          <BarraProgresso feitas={contagem.feitos} total={contagem.total} trilho={cores.superficie3} rotulo="Mobilidade feita hoje" valorEmTexto={detalhe} />
          {/* Desenho do `Botao` secundário: o toque é o do cartão, para não haver dois alvos com o mesmo destino. */}
          <View style={[estilos.botao, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
            <Play size={18} color={cores.texto} aria-hidden />
            <Texto style={estilos.rotulo}>{rotulo}</Texto>
          </View>
        </>
      ) : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1.25), paddingHorizontal: espaco(1.5), gap: espaco(1.25) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  icone: { width: 40, height: 40, borderRadius: RAIO, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  nome: { fontFamily: fontes.negrito, fontSize: 16, lineHeight: 22 },
  botao: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  rotulo: { fontFamily: fontes.semi },
});
