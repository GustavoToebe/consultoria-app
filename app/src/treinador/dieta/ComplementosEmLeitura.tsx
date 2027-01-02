import { ExternalLink } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { SUPLEMENTO_ESCRITO, suplementoNoPlano } from '../../dominio/alergenos';
import type { AbaDosComplementos } from '../../dominio/complementosDaDieta';
import { TITULO_DO_COMPLEMENTO } from '../../dominio/indiceDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { AlertaDeAlergeno } from '../../ui/AlertaDeAlergeno';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { PilhasEquilibradas } from '../../ui/PilhasEquilibradas';
import { Texto } from '../../ui/Texto';

/** Junta as partes preenchidas com " · " ("5 g · Pós-treino"); nenhuma, nulo (a linha não aparece). */
const linha = (...partes: (string | null | undefined)[]) => partes.map((p) => p?.trim()).filter(Boolean).join(' · ') || null;

type Bloco = AbaDosComplementos;
/** Abaixo disso (celular, tablet, PC estreito) uma coluna só: cada uma das duas teria menos de ~370 px. */
const LARGURA_DAS_DUAS_COLUNAS = 760;

/**
 * Os complementos da dieta só para ler (visualização, Frente 4 passo 4), com os mesmos nomes do índice do editor:
 * Orientações, Observações, Suplementação e, só quando a API mandou a lista (`ERGOGENICO_LER`, R2), Outros (medicação e
 * ergogênicos). Um cartão por complemento, em duas pilhas equilibradas pela altura (`PilhasEquilibradas`, a regra das
 * outras telas: só o último de cada pilha estica até a base, com o conteúdo no topo); vazio diz que não há. Nada aqui vem da biblioteca: só o que está gravado na dieta.
 */
export function ComplementosEmLeitura({ conteudo: c, outros, bloco }: {
  conteudo: ConteudoDieta;
  /** A lista de Outros, só para quem pode vê-la e só a que veio da API; nulo = o cartão não existe. */
  outros: NonNullable<ConteudoDieta['ergogenicos']> | null;
  /** Só este complemento, esticado até a base (a coluna do editor em leitura, escolhido no índice; 15/12). */
  bloco?: Bloco;
}) {
  const { avisar } = useAviso();
  const abrir = (url: string) => void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o link.', 'perigo'); });
  const [largura, setLargura] = useState(0);
  const observacoes = c.observacoes?.trim();
  const cartao = (b: Bloco, esticar: boolean): ReactNode => {
    const estilo = esticar ? estilos.esticar : null;
    switch (b) {
      case 'orientacoes': return (
        <Cartao titulo={TITULO_DO_COMPLEMENTO.orientacoes} style={estilo}>
          {c.orientacoes.length === 0 ? <Texto variante="suave">Nenhuma orientação.</Texto> : (
            <Lista rotulo="Orientações da dieta">
              {c.orientacoes.map((o, i) => (
                <Item key={i} primeiro={i === 0} titulo={o.titulo.trim() || 'Sem título'} linhas={[o.texto.trim() || '—']} />
              ))}
            </Lista>
          )}
        </Cartao>
      );
      case 'observacoes': return (
        <Cartao titulo={TITULO_DO_COMPLEMENTO.observacoes} style={estilo}>
          <Texto variante={observacoes ? undefined : 'suave'} style={estilos.texto}>{observacoes || 'Sem observações.'}</Texto>
        </Cartao>
      );
      case 'suplementacao': return (
        <Cartao titulo={TITULO_DO_COMPLEMENTO.suplementacao} style={estilo}>
          {c.suplementacao.length === 0 ? <Texto variante="suave">Nenhum suplemento.</Texto> : (
            <>
            {c.suplementacao.some((s) => !s.alimentoId) ? <AlertaDeAlergeno itens={SUPLEMENTO_ESCRITO} /> : null}
            <Lista rotulo="Suplementos da dieta">
              {c.suplementacao.map((s, i) => {
                const nome = s.nome.trim() || 'Suplemento sem nome';
                return (
                  <Item key={s.uid} primeiro={i === 0} titulo={nome} linhas={[linha(s.dose, s.horario) ?? '—', s.observacao, s.cupom ? `Cupom: ${s.cupom.trim()}` : null]}>
                    {s.alimentoId ? <AlertaDeAlergeno itens={[suplementoNoPlano(s)]} /> : null}
                    {s.link ? <View style={estilos.link}><Botao rotulo="Abrir link" rotuloAcessivel={`Abrir link de ${nome}`} tipo="fantasma" Icone={ExternalLink} aoTocar={() => abrir(s.link ?? '')} /></View> : null}
                  </Item>
                );
              })}
            </Lista>
            </>
          )}
        </Cartao>
      );
      case 'outros': return (
        <Cartao titulo={TITULO_DO_COMPLEMENTO.outros} descricao="Medicação e ergogênicos." style={estilo}>
          {!outros?.length ? <Texto variante="suave">Nenhum item.</Texto> : (
            <>
            <AlertaDeAlergeno itens={SUPLEMENTO_ESCRITO} />
            <Lista rotulo="Medicação e ergogênicos da dieta">
              {outros.map((e, i) => (
                <Item key={e.uid} primeiro={i === 0} titulo={e.nome.trim() || 'Item sem nome'}
                  linhas={[linha(e.principioAtivo, e.concentracao), linha(e.dose, e.horario) ?? '—', e.prescricao, e.observacao]} />
              ))}
            </Lista>
            </>
          )}
        </Cartao>
      );
    }
  };
  if (bloco) return cartao(bloco, true);
  const blocos: Bloco[] = outros ? ['orientacoes', 'observacoes', 'suplementacao', 'outros'] : ['orientacoes', 'observacoes', 'suplementacao'];
  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {largura >= LARGURA_DAS_DUAS_COLUNAS ? (
        <PilhasEquilibradas blocos={blocos} vao={espaco(2)} bloco={cartao} />
      ) : (
        <View style={estilos.pilha}>{blocos.map((b) => <View key={b}>{cartao(b, false)}</View>)}</View>
      )}
    </View>
  );
}

function Lista({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <View role="list" aria-label={rotulo} style={estilos.lista}>{children}</View>;
}

/** Um item: o nome em semibold e as linhas preenchidas embaixo; divisória suave entre os itens (o primeiro, sem: o filete da faixa do título já está em cima). */
function Item({ titulo, linhas, primeiro, children }: { titulo: string; primeiro: boolean; linhas: (string | null | undefined)[]; children?: ReactNode }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={[estilos.item, primeiro ? null : { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
      <Texto style={estilos.nome}>{titulo}</Texto>
      {linhas.map((l) => l?.trim()).filter(Boolean).map((l, i) => <Texto key={i} variante={i === 0 ? undefined : 'suave'} numerico={i === 0} style={estilos.texto}>{l}</Texto>)}
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  // O último de cada pilha cresce até a base da mais alta (o `MedidorDeBloco` já cresce; o cartão acompanha).
  esticar: { flexGrow: 1 },
  // O respiro do item vale só entre itens: nas pontas, o do cartão já basta (sem 8 px a mais em cima e no fundo).
  lista: { marginVertical: -espaco(1) },
  item: { gap: 2, paddingVertical: espaco(1) },
  nome: { fontFamily: fontes.semi },
  texto: { maxWidth: LARGURA_TEXTO_CORRIDO },
  link: { flexDirection: 'row', marginLeft: -espaco(1) },
});
