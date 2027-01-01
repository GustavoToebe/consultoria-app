import { Info } from 'lucide-react-native';
import type { ReactNode, Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { NOME_DO_AJUSTE_MAXIMO, POSICAO_MAXIMA } from '../dominio/aparelho';
import { NOMES_SUGERIDOS, type erroDoNovoAjuste, type NovoAjuste } from '../dominio/cargaEAjustes';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { BotaoDePasso } from '../ui/AjusteDeCarga';
import { Campo, MensagemDeErro } from '../ui/Campo';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { ListaComIcones } from '../ui/ListaComIcones';
import { Texto } from '../ui/Texto';

/** As telas curtas de "Ajustes da máquina" (`docs/planos/carga-e-bateria.md`, PR 3). O que se digita mora na folha: voltar não perde nada. */

/**
 * "Banco  − 4 +  ⋯": cada toque anda uma posição; sem valor, "—". Nome que não cabe ao lado dos botões fica na linha de cima.
 * `children` = o que abre embaixo, na mesma caixa.
 */
export function LinhaDePosicao({ nome, detalhe, rotulo = nome, valor, maximo = POSICAO_MAXIMA, aoMudar, acao, children }: {
  nome: string;
  detalhe?: string | null;
  /** Como os botões e o número chamam a linha no leitor de tela. */
  rotulo?: string;
  valor: number | null;
  maximo?: number;
  aoMudar: (valor: number) => void;
  acao?: ReactNode;
  children?: ReactNode;
}) {
  const { cores } = useTema();
  const andar = (sentido: 1 | -1) => aoMudar(Math.min(maximo, Math.max(0, (valor ?? 0) + sentido)));
  return (
    <View role="group" aria-label={rotulo} style={[estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.linha}>
        <View style={estilos.nome}>
          <Texto style={estilos.titulo}>{nome}</Texto>
          {detalhe ? <Texto variante="pequeno">{detalhe}</Texto> : null}
        </View>
        <View style={estilos.passos}>
          <BotaoDePasso estreito sentido={-1} passo={1} textoDoPassoNaTela="1 posição" rotulo={rotulo} aoAjustar={andar} />
          <Texto numerico accessibilityLiveRegion="polite" accessibilityLabel={`${rotulo}: ${valor ?? 'sem posição'}`} style={estilos.valor}>{valor ?? '—'}</Texto>
          <BotaoDePasso estreito sentido={1} passo={1} textoDoPassoNaTela="1 posição" rotulo={rotulo} aoAjustar={andar} />
          {acao}
        </View>
      </View>
      {children}
    </View>
  );
}

/** "Outro ajuste": nome (com sugestões) e posição. Só entra na máquina em "Adicionar", no rodapé da folha. */
export function OutroAjuste({ novo, erro, campoDoNome, aoMudar }: { novo: NovoAjuste; erro: ReturnType<typeof erroDoNovoAjuste>; campoDoNome: Ref<TextInput>; aoMudar: (n: NovoAjuste) => void }) {
  return (
    <View style={estilos.tela}>
      <View style={estilos.grupo}>
        <Campo ref={campoDoNome} rotulo="Nome" rotuloAcessivel="Nome do ajuste" valor={novo.nome} maxLength={NOME_DO_AJUSTE_MAXIMO} erro={erro?.campo === 'nome' ? erro.erro : null} aoMudar={(nome) => aoMudar({ ...novo, nome })} />
        <ChipsDeUmaOpcao rotulo="Sugestões de nome" rotuloVisivel={false} opcoes={NOMES_SUGERIDOS.map((n) => ({ valor: n, rotulo: n }))}
          valor={novo.nome.trim()} todos="" aoMudar={(nome) => aoMudar({ ...novo, nome })} />
      </View>
      <View style={estilos.grupo}>
        <LinhaDePosicao nome="Posição" rotulo={novo.nome.trim() || 'Posição'} valor={novo.posicao} aoMudar={(posicao) => aoMudar({ ...novo, posicao })} />
        {erro?.campo === 'posicao' ? <MensagemDeErro erro={erro.erro} /> : null}
      </View>
      <ListaComIcones itens={[{ icone: Info, nome: 'Use o número escrito na máquina', texto: 'Se não tiver número, conte os furos.' }]} />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  caixa: { borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  nome: { flexGrow: 1, flexShrink: 1, maxWidth: '100%' },
  titulo: { fontFamily: fontes.semi },
  passos: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), marginLeft: 'auto' },
  valor: { fontFamily: fontes.semi, fontSize: 18, lineHeight: 24, minWidth: 32, textAlign: 'center' },
});
