import { ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { type EscolhaDaLigacao, type LinhaDaLigacao, ondeEsta, porqueDaEscolha } from '../../../dominio/ligarExercicios';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Cartao } from '../../../ui/Cartao';
import { CaixaDaLinha, LinhaDaLista, ListaDeLinhas } from '../../../ui/LinhaDaLista';
import { Texto } from '../../../ui/Texto';

const POR_VEZ = 50;

/** Um grupo de nomes sem ligação. A caixa só vale depois que o nome tem para onde ir (a sugestão segura ou a escolha da pessoa). */
export function CartaoDosNomes({ titulo, descricao, linhas, escolhaDe, marcados, aoMarcar, aoEscolher }: {
  titulo: string;
  descricao: string;
  linhas: readonly LinhaDaLigacao[];
  escolhaDe: (linha: LinhaDaLigacao) => EscolhaDaLigacao | null;
  marcados: ReadonlySet<string>;
  aoMarcar: (chaves: readonly string[], marcar: boolean) => void;
  aoEscolher: (linha: LinhaDaLigacao) => void;
}) {
  const { cores } = useTema();
  const [limite, setLimite] = useState(POR_VEZ);
  if (!linhas.length) return null;
  const prontas = linhas.filter((l) => escolhaDe(l)).map((l) => l.chave);
  const todas = prontas.every((c) => marcados.has(c));
  const emLote = `${todas ? 'Desmarcar' : 'Selecionar'} os ${prontas.length}`;
  const faltam = linhas.length - limite;
  return (
    <Cartao titulo={`${titulo} · ${linhas.length}`} descricao={descricao}
      acoes={prontas.length > 1 ? <Botao rotulo={emLote} rotuloAcessivel={`${emLote}: ${titulo}`} tipo="secundario" aoTocar={() => aoMarcar(prontas, !todas)} /> : undefined}>
      <ListaDeLinhas divisorias>
        {linhas.slice(0, limite).map((l) => {
          const escolha = escolhaDe(l);
          const marcado = marcados.has(l.chave);
          const alternar = () => aoMarcar([l.chave], !marcado);
          const rotulo = escolha ? 'Escolher outro' : 'Escolher';
          return (
            <LinhaDaLista key={l.chave} titulo={l.nome} metadados={[l.cardio ? 'Cardio' : '', ondeEsta(l)].filter(Boolean).join(' · ')} marcado={marcado}
              inicio={<CaixaDaLinha rotulo={escolha ? `${l.nome}: ligar a ${escolha.nome}` : `${l.nome}: escolha um exercício antes de marcar`} marcado={marcado} desabilitado={!escolha} aoMudar={alternar} />}
              aoTocarTextos={escolha ? alternar : undefined}
              valores={escolha ? (
                <View style={estilos.escolha}>
                  <ArrowRight size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
                  <Texto style={estilos.exercicio}>{escolha.nome}</Texto>
                  <Texto variante="pequeno" numerico>{porqueDaEscolha(escolha)}</Texto>
                </View>
              ) : <Texto variante="suave">Sem sugestão segura</Texto>}
              acoes={<Botao rotulo={rotulo} rotuloAcessivel={`${rotulo}: ${l.nome}`} tipo={escolha ? 'fantasma' : 'secundario'} tamanho="pequeno" aoTocar={() => aoEscolher(l)} />} />
          );
        })}
      </ListaDeLinhas>
      {faltam > 0 ? <Botao rotulo={`Mostrar mais ${Math.min(faltam, POR_VEZ)}`} rotuloAcessivel={`Mostrar mais ${Math.min(faltam, POR_VEZ)}: ${titulo}`} tipo="secundario" aoTocar={() => setLimite(limite + POR_VEZ)} /> : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  escolha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2 },
  exercicio: { fontFamily: fontes.semi, flexShrink: 1 },
});
