import { router, type Href } from 'expo-router';
import { Check, ChevronRight, Hourglass } from 'lucide-react-native';
import { useCallback } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { consumoDoPlano, primeirosPassos } from '../../api/rotas';
import type { MarcaDosPrimeirosPassos } from '../../api/tipos';
import { pagarPermitidoNaPlataforma, plataformaDoApp } from '../../dominio/financeiro';
import { ALVO_PRIMEIROS_PASSOS } from '../../dominio/passeio';
import { ultimoDiaDoTeste, type RelogioDoTeste } from '../../dominio/prazoTeste';
import { montarPassosDoTeste, type PassoDoTeste } from '../../dominio/primeirosPassos';
import { alunosDoTeste, tituloDoCartao } from '../../dominio/testeGratis';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Grade } from '../../ui/Grade';
import { useAlvoDoPasseio } from '../../ui/Passeio';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FaixaDoPainel } from '../painel/FaixaDoPainel';
import { useContextoDosPassos } from '../painel/usePrimeirosPassos';
import { BotaoDoSuporte } from './EscolhaDePlano';
import { BarraDoTeste } from './testeEmCurso';

/** O que o cartão lê da API: os passos já feitos e o limite de alunos. Falhou: o cartão fica sem eles. */
export function useCartaoDoTeste(ligado: boolean) {
  const contexto = useContextoDosPassos();
  const feitos = useCarregar(ligado ? 'inicio:passos-do-teste' : null, primeirosPassos);
  const consumo = useCarregar(ligado ? 'inicio:alunos-do-teste' : null, consumoDoPlano);
  const { recarregar: recarregarFeitos } = feitos;
  const { recarregar: recarregarConsumo } = consumo;
  return {
    passos: ligado && Array.isArray(feitos.dados?.feitos) ? montarPassosDoTeste(contexto, feitos.dados) : null,
    carregando: ligado && feitos.carregando && !feitos.dados,
    alunos: alunosDoTeste(consumo.dados?.itens),
    recarregar: useCallback(() => { recarregarFeitos(); recarregarConsumo(); }, [recarregarFeitos, recarregarConsumo]),
  };
}

type AoAbrir = (marca: MarcaDosPrimeirosPassos | undefined) => void;

/**
 * Cartão do Início enquanto o teste grátis está em curso (quem tem `CONTA_LER`): dias que faltam, data final, barra, os
 * primeiros passos e os planos. Com tudo feito a lista some. No celular sem a chave de pagamento, o suporte no lugar dos planos.
 */
export function CartaoDoTeste({ relogio, dias, passos, alunos, aoAbrir }: {
  relogio: RelogioDoTeste; dias: number; passos: readonly PassoDoTeste[] | null; alunos: string | null; aoAbrir: AoAbrir;
}) {
  const { cores } = useTema();
  const { pagarNoIos, pagarNoAndroid } = useSessao();
  const alvo = useAlvoDoPasseio(ALVO_PRIMEIROS_PASSOS);
  const cor = dias <= 2 ? cores.atencao : cores.textoSuave;
  const planos = pagarPermitidoNaPlataforma(plataformaDoApp(Platform.OS), { pagarNoIos, pagarNoAndroid });
  return (
    <Cartao cabecalho={
      <FaixaDoPainel ref={alvo} antes={<Hourglass size={18} color={cor} aria-hidden />} titulo={tituloDoCartao(dias)}
        acoes={<Texto variante="suave" numerico>{`até ${ultimoDiaDoTeste(relogio.fim)}`}</Texto>} />
    }>
      <View testID="cartao-do-teste" style={estilos.corpo}>
        <BarraDoTeste dias={dias} cor={cor} altura={6} />
        {passos?.some((p) => !p.feito) ? (
          <View role="list" aria-label="Primeiros passos">
            <Grade gap={espaco(2)} colunas={(largura) => (largura >= 1240 ? 4 : largura >= 640 ? 2 : 1)}>
              {passos.map((p) => <Passo key={p.titulo} passo={p} aoAbrir={aoAbrir} />)}
            </Grade>
          </View>
        ) : null}
        <View style={estilos.pe}>
          <Texto variante="suave" numerico>{alunos ?? ''}</Texto>
          {planos ? <Botao rotulo="Ver planos" tipo="secundario" aoTocar={() => router.push('/treinador/minha-conta')} /> : <BotaoDoSuporte />}
        </View>
      </View>
    </Cartao>
  );
}

function Passo({ passo, aoAbrir }: { passo: PassoDoTeste; aoAbrir: AoAbrir }) {
  const { cores } = useTema();
  const { destino, feito } = passo;
  const conteudo = (
    <>
      <View role="img" aria-label={feito ? 'Feito' : 'Falta'}
        style={[estilos.marca, feito ? { backgroundColor: cores.sucessoSuave, borderColor: cores.sucessoSuave } : { borderColor: cores.bordaCampo }]}>
        {feito ? <Check size={16} color={cores.sucesso} strokeWidth={2.5} /> : null}
      </View>
      <View style={estilos.texto}>
        <Texto cor={feito ? cores.textoSuave : cores.texto} style={feito ? undefined : estilos.forte}>{passo.titulo}</Texto>
        {passo.bloqueio ? <Texto variante="pequeno" cor="suave">{passo.bloqueio}</Texto> : null}
      </View>
      {destino ? <ChevronRight size={18} color={cores.textoSuave} aria-hidden /> : null}
    </>
  );
  return (
    <View role="listitem" style={[estilos.item, { borderBottomColor: cores.divisor }]}>
      {destino ? (
        <Pressable accessibilityRole="button" accessibilityLabel={passo.titulo} onPress={() => { aoAbrir(passo.marca); router.push(destino as Href); }}
          style={(e) => [estilos.linha, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
          {conteudo}
        </Pressable>
      ) : <View style={estilos.linha}>{conteudo}</View>}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  item: { borderBottomWidth: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1), paddingVertical: espaco(0.5), borderRadius: RAIO_CONTROLE },
  marca: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  texto: { flex: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
  pe: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
});
