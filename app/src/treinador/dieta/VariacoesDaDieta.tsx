import { CalendarDays, CalendarPlus, Copy, Layers, Trash2 } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta, VariacaoDaDieta } from '../../api/tipos';
import {
  alternarDia, diasSemVariacao, dividirPorDia, duplicarVariacao, excluirVariacao, LIMITE_DE_VARIACOES, novaVariacao,
  renomearVariacao, ROTULO_MAXIMO, textoDosDiasCurtos, usarEmTodosOsDias,
} from '../../dominio/variacoesDaDieta';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Alerta } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { type ItemComIcone, ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { AbasDeVariacao } from './AbasDeVariacao';
import { FaixaDaSemana } from './FaixaDaSemana';

const SEM_VARIACAO: ItemComIcone[] = [
  { icone: CalendarDays, texto: 'A mesma dieta vale em todos os dias.' },
  { icone: CalendarPlus, texto: 'Para refeições diferentes em alguns dias, crie uma variação.' },
];
const COMO_VALEM: ItemComIcone[] = [
  { icone: CalendarDays, texto: 'Cada variação tem as próprias refeições e vale nos dias marcados.' },
  { icone: Layers, texto: 'Orientações, observações, suplementação e água valem para todas.' },
];

const nomeDe = (v: VariacaoDaDieta) => v.rotulo.trim() || 'Variação sem nome';
const limiteDe = (c: ConteudoDieta) => (c.variacoes.length >= LIMITE_DE_VARIACOES ? `No máximo ${LIMITE_DE_VARIACOES} variações, uma por dia.` : null);

interface Props {
  conteudo: ConteudoDieta;
  /** A variação aberta (`null` = dieta sem variação). */
  aberta: VariacaoDaDieta | null;
  aoAbrir: (uid: string) => void;
  /** Mudança sem desfazer (nome, dias). */
  alterar: (mudanca: (a: ConteudoDieta) => ConteudoDieta) => void;
  comDesfazer: (rotulo: string, mudanca: (a: ConteudoDieta) => ConteudoDieta) => void;
}

/**
 * "Dias da semana" dentro da "Configuração do plano" da dieta (30/11: as abas e o aviso dos dias ficam fora, à vista, em
 * `VariacoesNoTopo`). Sem variação, o convite "Criar variação por dia"; com variações, da aberta, numa linha só no PC: o
 * nome (até 420 px, contador no canto), a faixa da semana (o número da variação de cada dia; tocar passa o dia para a
 * aberta) e as ações. No celular, o nome em cima e a faixa numa linha. Seção simples (sem cartão dentro do cartão).
 */
export function VariacoesDaDieta({ conteudo: c, aberta, aoAbrir, alterar, comDesfazer }: Props) {
  const [saiuDoNome, setSaiuDoNome] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  if (!aberta) {
    return (
      // O rótulo e a frase formam um bloco só (o rótulo ficava solto, 33-44 px acima da frase, que centrava com o botão).
      <View style={estilos.convite}>
        <View style={estilos.textoDoConvite}>
          <Texto variante="rotulo" nivel={3}>Dias da semana</Texto>
          <ListaComIcones itens={SEM_VARIACAO} />
        </View>
        <Botao rotulo="Criar variação por dia" tipo="acao" Icone={CalendarDays} aoTocar={() => {
          const dividida = dividirPorDia(c);
          comDesfazer('Variação criada. A dieta de antes virou a “Variação 1”.', () => dividida);
          aoAbrir(dividida.variacoes[1].uid);
        }} />
      </View>
    );
  }

  const nomeVazio = aberta.rotulo.trim() === '';
  const limite = limiteDe(c);
  const duplicar = () => {
    const indice = c.variacoes.findIndex((v) => v.uid === aberta.uid);
    const depois = duplicarVariacao(c, aberta.uid);
    const copia = depois.variacoes[indice + 1];
    if (depois === c || !copia) return;
    comDesfazer(`Variação “${nomeDe(aberta)}” duplicada. Marque os dias da cópia.`, () => depois);
    aoAbrir(copia.uid);
  };
  const excluir = () => {
    setExcluindo(false);
    comDesfazer(`Variação “${nomeDe(aberta)}” excluída.`, (a) => excluirVariacao(a, aberta.uid));
  };

  return (
    <View style={estilos.secao}>
      <Texto variante="rotulo" nivel={3}>{`Dias da semana · ${nomeDe(aberta)}`}</Texto>
      <ListaComIcones itens={COMO_VALEM} />
      <View style={estilos.linha}>
        <View style={estilos.nome}>
          <Campo
            rotulo="Nome da variação"
            valor={aberta.rotulo}
            aoMudar={(t) => alterar((a) => renomearVariacao(a, aberta.uid, t))}
            onBlur={() => setSaiuDoNome(aberta.uid)}
            maxLength={ROTULO_MAXIMO}
            placeholder="Ex.: Dia de treino"
            erro={nomeVazio && saiuDoNome === aberta.uid ? 'Dê um nome à variação. Ele aparece para o aluno: “Hoje: <nome>”.' : null}
          />
          {/* O contador fica no canto de cima, na linha do rótulo: o erro, embaixo, não o empurra. */}
          <Texto variante="pequeno" numerico style={estilos.contador} accessibilityLabel={`${aberta.rotulo.length} de ${ROTULO_MAXIMO} caracteres`}>
            {`${aberta.rotulo.length}/${ROTULO_MAXIMO}`}
          </Texto>
        </View>
        <View style={estilos.semana}>
          <FaixaDaSemana conteudo={c} aberta={aberta} nomeDe={nomeDe} aoAlternar={(dia) => alterar((a) => alternarDia(a, aberta.uid, dia))} />
        </View>
        <LinhaDeAcoes alinhar="fim" style={estilos.acoes}>
          <Botao rotulo="Duplicar" rotuloAcessivel={`Duplicar a variação ${nomeDe(aberta)}`} tipo="acao" Icone={Copy} aoTocar={duplicar}
            desabilitado={limite !== null} motivo={limite ?? undefined} />
          <Botao rotulo="Usar em todos os dias" rotuloAcessivel={`Usar a variação ${nomeDe(aberta)} em todos os dias e tirar as variações`} tipo="secundario"
            aoTocar={() => comDesfazer(
              c.variacoes.length > 1 ? `A dieta voltou a ser uma só, com “${nomeDe(aberta)}”. As outras variações saíram.` : 'A dieta voltou a valer igual em todos os dias.',
              (a) => usarEmTodosOsDias(a, aberta.uid),
            )} />
          {c.variacoes.length > 1 ? (
            <Botao rotulo="Excluir" rotuloAcessivel={`Excluir a variação ${nomeDe(aberta)}`} tipo="perigoTexto" Icone={Trash2} aoTocar={() => setExcluindo(true)} />
          ) : null}
        </LinhaDeAcoes>
      </View>
      <PainelConfirmacao visivel={excluindo} titulo={`Excluir a variação “${nomeDe(aberta)}”?`}
        mensagem={`As refeições dela saem e ${aberta.dias.length ? `${textoDosDiasCurtos(aberta.dias)} ficam` : 'os dias dela ficam'} sem dieta até você marcar em outra variação. Dá para desfazer logo depois.`}
        rotuloConfirmar="Excluir variação" perigo aoConfirmar={excluir} aoCancelar={() => setExcluindo(false)} />
    </View>
  );
}

/**
 * O que das variações fica à vista fora da configuração (30/11): as abas (navegação, como as sessões do treino; o
 * "+ Nova variação" no fim), o "Desfazer" das mudanças de variação e o aviso dos dias (variação sem dia trava a publicação;
 * dia sem variação só avisa, o "dia de descanso" é permitido). Sem variação e sem aviso, nada.
 */
export function VariacoesNoTopo({ conteudo: c, aberta, comProblema, aoAbrir, comDesfazer, aoCriar, aoMover, aviso, leitura = false }: {
  conteudo: ConteudoDieta;
  aberta: VariacaoDaDieta | null;
  /** Uids com problema na validação: ícone de erro na aba da variação. */
  comProblema: ReadonlySet<string>;
  aoAbrir: (uid: string) => void;
  comDesfazer: (rotulo: string, mudanca: (a: ConteudoDieta) => ConteudoDieta) => void;
  /** A variação nova nasce sem dia: quem monta abre a configuração para marcar os dias dela. */
  aoCriar: () => void;
  /** Reordenar as variações (arrastar ou ⋯, 21/12); em leitura não vale. */
  aoMover?: (de: number, para: number) => void;
  /** A barra do "Desfazer" quando a última mudança desfazível foi nas variações. */
  aviso?: ReactNode;
  /** O editor em leitura (15/12): as abas só trocam a variação; os dias descobertos numa linha, sem a frase de publicar. */
  leitura?: boolean;
}) {
  if (!aberta) return aviso ? <>{aviso}</> : null;
  const semDia = diasSemVariacao(c);
  if (leitura) {
    return (
      <View style={estilos.topo}>
        <AbasDeVariacao variacoes={c.variacoes} aberta={aberta.uid} comProblema={comProblema} nomeDe={nomeDe} aoAbrir={aoAbrir} motivoDoCriar={null} />
        {semDia.length ? <Texto variante="pequeno">{`Sem dieta marcada: ${textoDosDiasCurtos(semDia)}.`}</Texto> : null}
      </View>
    );
  }
  const vazias = c.variacoes.filter((v) => v.dias.length === 0);
  const criar = () => {
    const depois = novaVariacao(c);
    const nova = depois.variacoes.at(-1);
    if (depois === c || !nova) return;
    comDesfazer(`“${nova.rotulo}” criada, sem refeições. Marque os dias e monte as refeições dela.`, () => depois);
    aoAbrir(nova.uid);
    aoCriar();
  };
  return (
    <View style={estilos.topo}>
      <AbasDeVariacao variacoes={c.variacoes} aberta={aberta.uid} comProblema={comProblema} nomeDe={nomeDe} aoAbrir={aoAbrir}
        aoCriar={criar} motivoDoCriar={limiteDe(c)} aoMover={aoMover} />
      {aviso}
      {semDia.length || vazias.length ? (
        <Alerta tom="atencao" titulo={vazias.length ? 'Para publicar, marque ao menos um dia em cada variação' : 'Dias sem dieta marcada'}
          texto={[
            semDia.length ? `Dias sem variação: ${textoDosDiasCurtos(semDia)}. Nesses dias o aluno vê "Sem dieta marcada para hoje"; pode publicar assim.` : null,
            vazias.length ? `Sem dia marcado: ${vazias.map(nomeDe).join(', ')}.` : null,
          ].filter(Boolean).join(' ')} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(1.5) },
  topo: { gap: espaco(1.5) },
  convite: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(1) },
  textoDoConvite: { flexGrow: 1, flexShrink: 1, flexBasis: 280, gap: espaco(0.5) },
  // PC: nome, faixa e ações numa linha (quebra quando não cabe); celular: cada um na largura toda, um embaixo do outro.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(3), rowGap: espaco(2) },
  nome: { position: 'relative', flexGrow: 1, flexBasis: 260, maxWidth: 420 },
  contador: { position: 'absolute', top: 0, right: 0 },
  semana: { flexGrow: 1, flexBasis: 308, maxWidth: 460 },
  // As ações descem até a linha dos campos (abaixo dos rótulos) e ficam na ponta direita.
  acoes: { flexGrow: 1, alignSelf: 'flex-end' },
});
