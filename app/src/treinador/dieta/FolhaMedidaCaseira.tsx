import { Eye, Scale } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta } from '../../api/tipos';
import { numeroParaTela, SEM_DADO } from '../../dominio/formatos';
import {
  comMedidaCaseira, contaDaMedida, faltaDaMedida, medidaCadastrada, MEDIDAS_POR_ALIMENTO_MAXIMO, medidasDoAlimento, nomeDaMedidaNoItem,
  pesoDaMedidaDoItem, semMedidaCaseira, temMedidaComONome, textoDaMedida, textoDaQuantidade, unidadeDaMedida,
} from '../../dominio/medidaCaseira';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_FOLHA_LARGA, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { CampoDoNomeDaMedida } from '../biblioteca/CampoDoNomeDaMedida';
import { CampoDaMedida, QuantasMedidas } from './CamposDaMedida';
import { salvarMedidaNoAlimento } from './salvarMedidaNoAlimento';

const EXPLICACAO = [
  { icone: Eye, texto: 'O aluno vê a medida e o peso, ex.: 4 colheres de sopa (100 g)' },
  { icone: Scale, texto: 'Valores e lista de compras usam o peso' },
];

/** Os três campos numa linha a partir desta largura da grade; abaixo (celular), um embaixo do outro. */
const GRADE_EM_LINHA = 560;

/**
 * Medida caseira do alimento (D4, lote 3A; arrumação de 14/12; campos e "Salvar no alimento" em 19/12). As medidas do
 * alimento (Biblioteca ou TACO) viram chips que preenchem nome e peso; os três campos (nome, peso de 1 medida e quantas,
 * com `[−]`/`[+]` de meia em meia) ficam sempre à mostra. A quantidade do item vira o peso real (quantas × peso, em g ou
 * ml), que conta nos valores e na lista de compras; a prévia ("O aluno vê: …") e a conta acompanham ao vivo. Medida nova
 * pode ir para o alimento ("Salvar esta medida no alimento", com `BIBLIOTECA_ALTERAR`): o item só é gravado e a janela só
 * fecha depois de o alimento salvar; falhou, o erro fica na janela com o rascunho. Rascunho local: só "Usar medida" grava;
 * "Tirar medida" (à esquerda do rodapé) tira a que está no item.
 */
export function FolhaMedidaCaseira({ item, alimento, biblioteca = [], aoSalvar, aoFechar }: {
  item: ItemDieta;
  alimento: Alimento | undefined;
  /** Alimentos da biblioteca: os nomes de medida já gravados viram sugestões do "Nome da medida". */
  biblioteca?: readonly Alimento[];
  aoSalvar: (i: ItemDieta) => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const cadastradas = medidasDoAlimento(alimento);
  const atual = item.medidaCaseira ?? null;
  const inicial = atual ? null : cadastradas.find((m) => m.padrao) ?? cadastradas[0] ?? null;
  const [nome, setNome] = useState(atual ?? (inicial ? nomeDaMedidaNoItem(inicial) : ''));
  const [peso, setPeso] = useState<number | null>(() => {
    const doItem = pesoDaMedidaDoItem(item);
    if (doItem === null) return inicial?.quantidade ?? null;
    // O total do item é gravado em 1 casa: a medida cadastrada com o mesmo nome e peso quase igual é a mesma (45,55 × 3).
    const doAlimento = cadastradas.find((m) => nomeDaMedidaNoItem(m) === atual);
    if (doAlimento && Math.abs(doItem - doAlimento.quantidade) * (item.medidaCaseiraQtd ?? 1) < 0.05) return doAlimento.quantidade;
    return Math.round(doItem * 100) / 100;
  });
  const [quantas, setQuantas] = useState<number | null>(item.medidaCaseiraQtd ?? 1);
  // A caixa "Salvar no alimento": `null` = o padrão (marcada quando a medida é nova).
  const [salvarEscolhido, setSalvarEscolhido] = useState<boolean | null>(null);
  const [enviando, setEnviando] = useState(false);
  const emEnvio = useRef(false);
  const [erro, setErro] = useState<unknown>(null);
  const [larguraDaGrade, setLarguraDaGrade] = useState(0);

  const escolhida = medidaCadastrada(cadastradas, nome, peso);
  const falta = faltaDaMedida(nome, peso, quantas);
  // A cadastrada vai inteira (com a `descricao` da porção); a digitada, só nome e peso.
  const medida = falta ? null : escolhida ?? { nome: nome.replace(/\s+/g, ' ').trim(), quantidade: peso! };
  const resultado = medida ? comMedidaCaseira(item, medida, quantas!, alimento) : null;
  const unidade = unidadeDaMedida(item, alimento);

  // Nome até 40 (o teto do servidor; um nome antigo e longo do item fica só nele).
  const nova = !!nome.trim() && nome.trim().length <= 40 && !temMedidaComONome(cadastradas, nome);
  // Só alimento com id e base em g/ml (as medidas são um peso), abaixo do teto de medidas e com permissão de alterar a biblioteca.
  const podeSalvar = !!alimento?.id && (alimento.baseUnidade === 'g' || alimento.baseUnidade === 'ml')
    && cadastradas.length < MEDIDAS_POR_ALIMENTO_MAXIMO && pode('BIBLIOTECA_ALTERAR');
  const salvarNoAlimento = podeSalvar && nova && (salvarEscolhido ?? true);

  const escolherCadastrada = (nomeEscolhido: string | null) => {
    const m = cadastradas.find((c) => nomeDaMedidaNoItem(c) === nomeEscolhido);
    if (!m) return;
    setNome(nomeDaMedidaNoItem(m));
    setPeso(m.quantidade);
    setErro(null);
  };
  const usar = async () => {
    if (!resultado || emEnvio.current) return;
    if (salvarNoAlimento && alimento && peso !== null) {
      emEnvio.current = true;
      setEnviando(true);
      setErro(null);
      try {
        await salvarMedidaNoAlimento(alimento, nome, peso);
      } catch (e) {
        setErro(e);
        return;
      } finally {
        emEnvio.current = false;
        setEnviando(false);
      }
    }
    aoSalvar(resultado);
    aoFechar();
  };
  const fechar = enviando ? () => undefined : aoFechar;
  const emLinha = larguraDaGrade >= GRADE_EM_LINHA;

  return (
    <Folha visivel titulo="Medida caseira" aoFechar={fechar} largura={LARGURA_FOLHA_LARGA}
      statusDoRodape={atual ? <Botao rotulo="Tirar medida" tipo="fantasma" desabilitado={enviando} aoTocar={() => { aoSalvar(semMedidaCaseira(item)); aoFechar(); }} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={enviando} />
        <Botao rotulo="Usar medida" aoTocar={() => void usar()} desabilitado={!resultado} carregando={enviando} motivo={falta ?? undefined} />
      </>}>
      <View style={estilos.corpo}>
        <ListaComIcones itens={EXPLICACAO} />
        {cadastradas.length ? (
          <Escolha<string | null> chips rotulo="Medidas do alimento" valor={escolhida ? nomeDaMedidaNoItem(escolhida) : null} aoMudar={escolherCadastrada}
            opcoes={cadastradas.map((m) => ({ valor: nomeDaMedidaNoItem(m), rotulo: `${m.descricao ?? textoDaMedida(m.nome, 1)} · ${numeroParaTela(m.quantidade)} ${unidade}` }))} />
        ) : alimento ? (
          <Texto variante="pequeno" cor="suave">Este alimento ainda não tem medidas cadastradas.</Texto>
        ) : null}
        {/* Os três no mesmo feitio (rótulo em cima, caixa de 44): numa linha na folha larga, empilhados no celular. */}
        <View testID="campos-da-medida" style={[estilos.grade, emLinha && estilos.gradeEmLinha]}
          onLayout={(e) => setLarguraDaGrade(Math.round(e.nativeEvent.layout.width))}>
          <View style={emLinha ? estilos.nome : null}>
            <CampoDoNomeDaMedida rotulo="Nome da medida" rotuloEmCima valor={nome} aoMudar={(n) => { setNome(n); setErro(null); }} alimentos={biblioteca} />
          </View>
          <View style={emLinha ? estilos.numero : null}>
            <CampoDaMedida rotulo="Peso de 1 medida" rotuloAcessivel={`Peso de 1 medida (${unidade})`} sufixo={unidade} valor={peso}
              aoMudar={(p) => { setPeso(p); setErro(null); }} />
          </View>
          <View style={emLinha ? estilos.quantas : null}>
            <QuantasMedidas valor={quantas} aoMudar={setQuantas} />
          </View>
        </View>
        <View style={[estilos.resultado, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
          <Eye size={18} color={cores.textoSuave} strokeWidth={2} aria-hidden />
          <View style={estilos.textosDoResultado}>
            <Texto testID="resultado-da-medida" accessibilityLiveRegion="polite" aria-live="polite">
              {'O aluno vê: '}
              <Texto numerico style={estilos.valorDoResultado}>{resultado ? textoDaQuantidade(resultado) : SEM_DADO}</Texto>
            </Texto>
            {resultado && medida ? (
              <Texto testID="conta-da-medida" variante="pequeno" numerico>{contaDaMedida(quantas!, medida.quantidade, resultado.quantidade!, unidade)}</Texto>
            ) : null}
          </View>
        </View>
        {podeSalvar && nova ? (
          <CaixaSelecao rotulo="Salvar esta medida no alimento (vale para outras dietas)" marcado={salvarNoAlimento} aoMudar={setSalvarEscolhido}
            desabilitado={enviando} />
        ) : null}
        {erro ? (
          <MensagemErro texto={`A medida não foi salva no alimento. ${textoDoErro(erro)} Tente de novo ou desmarque “Salvar esta medida no alimento” para usá-la só nesta dieta.`} />
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  grade: { gap: espaco(2) },
  // Rótulos em cima: as caixas começam na mesma altura.
  gradeEmLinha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  nome: { flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  numero: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  quantas: { flexGrow: 1.2, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  resultado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(2), borderWidth: 1, borderRadius: RAIO },
  textosDoResultado: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  valorDoResultado: { fontFamily: fontes.semi },
});
