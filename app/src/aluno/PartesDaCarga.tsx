import { Check, Dumbbell, Info, Plus, Rows4, Smartphone, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { textoDoPedido, type MontagemPronta, type OpcaoDeMontagem } from '../dominio/anilhasMontadas';
import { NOME_DO_EQUIPAMENTO, opcoesDeEquipamento, type Academia, type TipoDeEquipamento } from '../dominio/cargasPossiveis';
import { textoDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { GradeDeOpcoes } from '../ui/GradeDeOpcoes';
import { ListaComIcones } from '../ui/ListaComIcones';
import { OpcaoCartao } from '../ui/OpcaoCartao';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { AnilhasDaAcademia } from './conta/FolhaMinhaAcademia';

/** As partes da folha "Carga e ajustes" (`FolhaDoAparelho`) que não guardam nada: quem monta e grava é a folha. */

const ICONE: Record<TipoDeEquipamento, LucideIcon> = { PILHA: Rows4, PILHA_COM_AUXILIARES: Rows4, PLACAS_POR_LADO: Dumbbell, BARRA: Dumbbell, HALTER: Dumbbell };

/** "Máquina com anilhas · Trocar". */
export function LinhaDoEquipamento({ tipo, aoTrocar }: { tipo: TipoDeEquipamento; aoTrocar: () => void }) {
  const { cores } = useTema();
  const Icone = ICONE[tipo];
  return (
    <View style={estilos.linha}>
      <Icone size={20} color={cores.textoSuave} strokeWidth={2} />
      <Texto variante="suave" style={estilos.equipamento}>{NOME_DO_EQUIPAMENTO[tipo]}</Texto>
      <Botao rotulo="Trocar" rotuloAcessivel={`Trocar o equipamento: ${NOME_DO_EQUIPAMENTO[tipo]}`} tipo="secundario" tamanho="pequeno" aoTocar={aoTrocar} />
    </View>
  );
}

/** A tela "Onde fica o peso?": a escolha vale na hora e fica guardada por exercício. */
export function OndeFicaOPeso({ tipo, academia, aoEscolher }: { tipo: TipoDeEquipamento | null; academia: Academia | null; aoEscolher: (t: TipoDeEquipamento) => void }) {
  const { cores } = useTema();
  return (
    <View style={estilos.tela}>
      <GradeDeOpcoes rotulo="Onde fica o peso?" rotuloVisivel={false} maximo={1}>
        {opcoesDeEquipamento(academia, tipo).map(({ valor, rotulo, detalhe }) => {
          const Icone = ICONE[valor];
          return <OpcaoCartao key={valor} titulo={rotulo} descricao={detalhe} selecionada={valor === tipo} aoEscolher={() => aoEscolher(valor)} amostra={<Icone size={22} color={cores.texto} strokeWidth={2} />} />;
        })}
      </GradeDeOpcoes>
      <ListaComIcones compacta itens={[tipo ? { icone: Info, nome: 'O app já escolhe pelo exercício', texto: 'Troque só se a sua academia for diferente.' } : { icone: Info, nome: 'Só na primeira vez', texto: 'Fica guardado para este exercício, e dá para trocar depois.' }]} />
    </View>
  );
}

/** A tela "Minhas anilhas": as da Minha academia, sem sair do treino. */
export function MinhasAnilhas({ marcadas, aoMudar }: { marcadas: readonly number[]; aoMudar: (kg: number[]) => void }) {
  return (
    <View style={estilos.tela}>
      <View style={estilos.grupo}>
        <Texto variante="rotulo">Quais a sua academia tem?</Texto>
        <AnilhasDaAcademia marcadas={marcadas} aoMudar={aoMudar} />
      </View>
      <ListaComIcones compacta itens={[
        { icone: Dumbbell, nome: 'A carga já vem montada', texto: 'Só com as anilhas que você marcou.' },
        { icone: Info, nome: 'A barra não entra na conta', texto: 'O total é só o das anilhas.' },
        { icone: Smartphone, nome: 'Fica neste aparelho', texto: 'É a mesma lista de Conta › Minha academia.' },
      ]} />
    </View>
  );
}

function Caixa({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.caixa, { borderColor: cores.divisor, backgroundColor: cores.superficie }]}>
      <View>
        <Texto numerico style={estilos.titulo}>{titulo}</Texto>
        <Texto variante="pequeno">{texto}</Texto>
      </View>
      {children}
    </View>
  );
}

/** Sem as anilhas da academia informadas, o convite no lugar da montagem pronta. */
export function ConviteDasAnilhas({ aoInformar }: { aoInformar: () => void }) {
  return (
    <Caixa titulo="Quais anilhas a sua academia tem?" texto="Diga uma vez e a carga já vem montada.">
      <View style={estilos.naLinha}><Botao rotulo="Informar anilhas" tipo="acao" Icone={Plus} aoTocar={aoInformar} /></View>
    </Caixa>
  );
}

/** O peso pedido que não fecha com as anilhas, com a mais próxima e a vizinha; o pedido continua à vista depois da escolha. */
export function PesoQueNaoFecha({ peso, totalKg, aoEscolher }: { peso: NonNullable<MontagemPronta['naoFecha']>; totalKg: number | null; aoEscolher: (o: OpcaoDeMontagem) => void }) {
  const unidade = useUnidadeDeCarga();
  const titulo = textoDoPedido(peso, unidade);
  return (
    <Caixa titulo={titulo} texto="Com as suas anilhas dá para montar:">
      <GradeDeOpcoes rotulo={`${titulo}. Com as suas anilhas dá para montar`} rotuloVisivel={false} minimo={110}>
        {peso.opcoes.map((o) => (
          <OpcaoCartao key={o.kg} titulo={textoDaCarga(o.kg, unidade)} descricao={o.rotulo} selecionada={o.kg === totalKg} aoEscolher={() => aoEscolher(o)} />
        ))}
      </GradeDeOpcoes>
    </Caixa>
  );
}

/** A linha fica no lugar mesmo sem o texto: mexer nas anilhas não empurra a grade. */
export function JaMontado({ visivel }: { visivel: boolean }) {
  const { cores } = useTema();
  return (
    <View style={estilos.montado}>
      {visivel ? <Check size={18} color={cores.sucesso} strokeWidth={2.5} /> : null}
      <Texto variante="suave" style={estilos.cresce}>{visivel ? 'Já montado com as anilhas da sua academia' : ' '}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE },
  equipamento: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
  tela: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  caixa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1.5) },
  titulo: { fontFamily: fontes.semi },
  naLinha: { flexDirection: 'row' },
  montado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  cresce: { flex: 1, minWidth: 0 },
});
