import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { ReengajamentoConfiguracao } from '../../api/tipos';
import { salvarReengajamento } from '../../api/rotas';
import { arranjoDoAviso, VAO_DO_AVISO } from '../../dominio/arranjoDoAviso';
import {
  erroDoTextoDoReengajamento, OPCOES_DIAS_DO_REENGAJAMENTO, rotuloDoReengajamento, TEXTO_MAXIMO_DO_REENGAJAMENTO, TEXTO_PADRAO_DO_REENGAJAMENTO,
} from '../../dominio/reengajamento';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Switch } from '../../components/ui/switch';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { Escolha, type OpcaoEscolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { LinhaDeConfiguracao } from '../../ui/LinhaDeConfiguracao';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { ContadorDeCaracteres } from '../dieta/ContadorDeCaracteres';
import { avisoDeConflito, ehConflito } from '../financeiro/comum';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { PreviaDoAviso } from './PreviaDoAviso';

const NOME_DO_INTERRUPTOR = 'Avisar quem parou de registrar';
const REGRA_DO_ENVIO = '1 aviso por sumiço, às 10h (nunca de madrugada), só para alunos ativos com o app instalado e as notificações ligadas. Fica de fora quem nunca registrou treino ou está com a pasta vencida.';
const NOME_DOS_DIAS = 'Dias sem registro';
const AJUDA_DO_TEXTO = 'Use {primeiro_nome} e {consultoria}: o app troca pelo primeiro nome do aluno e pelo nome da consultoria.';
const MOTIVO_SEM_PERMISSAO = 'Para mudar o aviso, peça a quem administra a consultoria.';
const ID_DO_CONTADOR = 'contador-do-texto-do-aviso';
/** O mesmo corte da `SecaoDeConfiguracao` (largura medida da lista). */
const LARGURA_LADO_A_LADO = 400;

const rotuloDosDias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** As opções de dias do aviso (as da API: 3, 7 ou 14). */
const OPCOES_DOS_DIAS: OpcaoEscolha<number>[] = OPCOES_DIAS_DO_REENGAJAMENTO.map((n) => ({ valor: n, rotulo: rotuloDosDias(n) }));

/**
 * O formulário do aviso: "Quando avisar" (interruptor e dias, com a regra do envio à vista), "Texto do aviso" (campo de
 * várias linhas com contador e "Usar o texto padrão") e a prévia "Como o aluno vê". O arranjo dos três cartões vem de
 * `dominio/arranjoDoAviso`, pela área medida do item (08/12): um embaixo do outro; "Quando avisar" em cima e o texto com a
 * prévia ao lado; ou os três numa linha. Os da mesma linha têm a mesma altura e a prévia nunca passa da largura de uma
 * notificação (nada de coluna larga com o cartão pequeno e o resto vazio). A mesma árvore nos três arranjos: cruzar o limite
 * não remonta o campo do texto. Salvar pelo rodapé fixo das telas da consultoria, depois dos cartões
 * e na largura deles (`RodapeDeSalvar`: só com alteração, Cancelar volta ao salvo e segura a saída). Texto inválido trava o Salvar
 * com o motivo; o erro aparece no campo ao sair dele. 409 `CONFLITO_EDICAO` avisa e recarrega (como os lembretes); 422 vai
 * ao campo. Sem `podeAlterar`, os valores em leitura, sem controles nem rodapé.
 */
export function FormularioDoReengajamento({ dados, podeAlterar, aoSalvar, aoRecarregar }: {
  dados: ReengajamentoConfiguracao;
  podeAlterar: boolean;
  aoSalvar: (novo: ReengajamentoConfiguracao) => void;
  aoRecarregar: () => void;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [ligado, setLigado] = useState(dados.ligado);
  const [dias, setDias] = useState(dados.dias);
  const [texto, setTexto] = useState(dados.texto);
  const [saiuDoTexto, setSaiuDoTexto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const campoDoTexto = useRef<TextInput>(null);
  // Lista estreita (390 px): os dias descem para baixo do nome, alinhados à esquerda, como na `SecaoDeConfiguracao`.
  const { largura, aoMedir } = useFaixaDeLargura();
  const estreita = largura > 0 && largura < LARGURA_LADO_A_LADO;
  const arranjo = arranjoDoAviso(useAreaDaTela().largura);
  const emLinha = arranjo.tipo !== 'pilha';

  const erroDoTexto = erroDoTextoDoReengajamento(texto);
  const doServidor = errosPorCampo(erro);
  const mudou = podeAlterar && (ligado !== dados.ligado || dias !== dados.dias || texto !== dados.texto);
  const erroGeral = erro && !doServidor.texto && !doServidor.dias ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null;

  const cancelar = () => {
    setLigado(dados.ligado);
    setDias(dados.dias);
    setTexto(dados.texto);
    setSaiuDoTexto(false);
    setErro(null);
  };

  const salvar = () => {
    if (enviando || erroDoTexto) return;
    setEnviando(true);
    setErro(null);
    salvarReengajamento({ ligado, dias, texto: texto.trim(), versao: dados.versao }).then(
      (novo) => {
        setEnviando(false);
        avisar('Aviso para quem sumiu salvo.', 'sucesso');
        aoSalvar(novo);
      },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) {
          avisar(avisoDeConflito('O aviso foi alterado'), 'neutro');
          aoRecarregar();
          return;
        }
        setErro(e);
        focarPrimeiroComErro(errosPorCampo(e), [['texto', campoDoTexto]]);
      },
    );
  };

  const ligadoNaTela = podeAlterar ? ligado : dados.ligado;
  const diasNaTela = podeAlterar ? dias : dados.dias;
  const textoNaTela = podeAlterar ? texto : dados.texto;

  const quando = (
    <Cartao titulo="Quando avisar" descricao={rotuloDoReengajamento(ligadoNaTela, diasNaTela)} style={estilos.esticado}>
      {!podeAlterar ? <Texto variante="suave" cor={cores.texto}>{MOTIVO_SEM_PERMISSAO}</Texto> : null}
      <View onLayout={aoMedir} style={estilos.lista}>
        <View style={[estilos.linha, { borderBottomColor: cores.divisor }]}>
          <LinhaDeConfiguracao nome={NOME_DO_INTERRUPTOR} descricao={REGRA_DO_ENVIO} forma="interruptor">
            {podeAlterar
              ? <Switch checked={ligado} onCheckedChange={setLigado} accessibilityLabel={NOME_DO_INTERRUPTOR} />
              : <Texto cor={cores.texto}>{dados.ligado ? 'Ligado' : 'Desligado'}</Texto>}
          </LinhaDeConfiguracao>
        </View>
        <LinhaDeConfiguracao nome={NOME_DOS_DIAS} descricao="Contados a partir do último treino registrado." forma={estreita && podeAlterar ? 'grade' : 'segmento'}>
          {podeAlterar
            ? <Escolha descricao={NOME_DOS_DIAS} opcoes={OPCOES_DOS_DIAS} valor={dias} aoMudar={setDias} erro={doServidor.dias ?? null} />
            : <Texto cor={cores.texto} numerico>{rotuloDosDias(dados.dias)}</Texto>}
        </LinhaDeConfiguracao>
      </View>
    </Cartao>
  );
  const cartaoDoTexto = (
    <Cartao titulo="Texto do aviso" style={estilos.esticado}>
      {podeAlterar ? (
        <View style={estilos.campo}>
          <Campo ref={campoDoTexto} rotulo="Texto" valor={texto} aoMudar={(t) => { setTexto(t); setErro(null); }} linhas={4}
            onBlur={() => setSaiuDoTexto(true)} ajuda={AJUDA_DO_TEXTO}
            ajudaForaDoCampo={{ id: ID_DO_CONTADOR, texto: `${texto.length} de ${TEXTO_MAXIMO_DO_REENGAJAMENTO} caracteres` }}
            erro={doServidor.texto ?? (saiuDoTexto || texto.length > TEXTO_MAXIMO_DO_REENGAJAMENTO ? erroDoTexto : null)} />
          <ContadorDeCaracteres usados={texto.length} maximo={TEXTO_MAXIMO_DO_REENGAJAMENTO} nativeID={ID_DO_CONTADOR} />
          {texto !== TEXTO_PADRAO_DO_REENGAJAMENTO ? (
            <View style={estilos.padrao}>
              <Botao rotulo="Usar o texto padrão" tipo="secundario" tamanho="pequeno"
                aoTocar={() => { setTexto(TEXTO_PADRAO_DO_REENGAJAMENTO); setErro(null); }} />
            </View>
          ) : null}
        </View>
      ) : <CampoLeitura rotulo="Texto" valor={dados.texto} />}
      {erroGeral}
    </Cartao>
  );

  return (
    <>
      <View testID="cartoes-do-aviso" style={emLinha ? estilos.linhas : estilos.pilha}>
        <View testID="coluna-quando-avisar" style={arranjo.tipo === 'linha' ? estilos.flexivel : arranjo.tipo === 'previaAoLado' ? estilos.linhaInteira : null}>{quando}</View>
        <View testID="coluna-do-texto-do-aviso" style={emLinha ? estilos.flexivel : null}>{cartaoDoTexto}</View>
        <View testID="coluna-da-previa-do-aviso" role="complementary" aria-label="Como o aluno vê" style={emLinha ? { width: arranjo.previa, flexShrink: 0 } : null}>
          <PreviaDoAviso texto={textoNaTela} style={estilos.esticado} />
        </View>
      </View>
      {podeAlterar ? (
        <RodapeDeSalvar alterado={mudou} rotulo="Salvar aviso" aoSalvar={salvar} salvando={enviando}
          motivo={erroDoTexto ? 'Confira o texto do aviso.' : null} aoCancelar={cancelar} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  // Os cartões da mesma linha esticam até a altura do mais alto; a linha quebra depois do "Quando avisar" de largura inteira.
  linhas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', columnGap: VAO_DO_AVISO, rowGap: espaco(2) },
  linhaInteira: { flexBasis: '100%' },
  flexivel: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  esticado: { flexGrow: 1 },
  // O respiro da primeira e da última linha soma com o do cartão (como a `SecaoDeConfiguracao`).
  lista: { marginVertical: -espaco(1) },
  linha: { borderBottomWidth: 1 },
  campo: { gap: espaco(1) },
  padrao: { alignItems: 'flex-start' },
});
