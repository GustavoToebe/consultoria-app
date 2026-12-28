import { Zap } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { QUEM_PODE_ADICIONAR } from '../../../ajuda/conteudo';
import { comoEuTrabalho, salvarSecaoDoMetodo } from '../../../api/rotas';
import type { ComoEuTrabalho, PerguntaRapida, SecaoDoMetodo, TextoDaSecao } from '../../../api/tipos';
import { useFecharComAviso } from '../../../comunidade/useFecharComAviso';
import { podeAlterarPreferencias } from '../../../dominio/agente';
import {
  combinadosDaSecao, comSecao, erroComALinha, erroDaSecao, juntarTextos, linhasDoTexto, perguntasQueFaltam, usoDosCombinados,
} from '../../../dominio/comoEuTrabalho';
import { plural } from '../../../dominio/formatos';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, LARGURA_FOLHA_LARGA, LARGURA_FORMULARIO, RAIO_CONTROLE } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Cartao } from '../../../ui/Cartao';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro } from '../../../ui/Estados';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { Folha } from '../../../ui/Folha';
import { Grade } from '../../../ui/Grade';
import { useSaidaGuardada } from '../../../ui/GuardaDeSaida';
import { coresDaSelecao } from '../../../ui/selecao';
import { sobre } from '../../../ui/sobre';
import { Texto } from '../../../ui/Texto';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import type { useCarregar } from '../../../ui/useCarregar';
import { RodapeDeSalvar } from '../../marca/RodapeDeSalvar';
import { ehConflito, useDesligou } from '../agente';
import { CartaoDaExplicacao, emTres } from '../explicacao/CartaoDaExplicacao';
import type { ExplicacaoDaArea } from '../explicacao/explicacoes';
import { QUEBRA } from '../fontes/CartaoDaFonte';
import { EditorDaSecao, type ErroDaSecao, TextoGuardado } from './EditorDaSecao';
import { FolhaComecoRapido } from './FolhaComecoRapido';

/** O que a pessoa está escrevendo e ainda não salvou. Um só: trocar de seção pergunta antes. */
interface Rascunho { secao: SecaoDoMetodo; texto: string; versao: TextoDaSecao['versao']; conflito: boolean }
/** Recusas que a pessoa resolve mexendo no texto. */
const NO_CAMPO = new Set(['AGENTE_INVALIDO', 'AGENTE_PREFERENCIA_REPETIDA', 'AGENTE_PREFERENCIAS_LIMITE']);
const emLinhas = (texto: string) => linhasDoTexto(texto).join('\n');

function ItemDaSecao({ secao, escolhida, aoAbrir }: { secao: TextoDaSecao; escolhida: boolean; aoAbrir: () => void }) {
  const { cores } = useTema();
  const selecao = coresDaSelecao(cores, escolhida);
  const quantos = combinadosDaSecao(secao);
  return (
    <View role="listitem" style={estilos.cresce}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${secao.titulo}, ${quantos ? plural(quantos, 'combinado', 'combinados') : 'vazia'}`} aria-current={escolhida || undefined} onPress={aoAbrir}
        style={(estado) => [estilos.secao, { backgroundColor: sobre(estado) ? cores.sobre : selecao.fundo, borderColor: escolhida ? selecao.borda : cores.divisor }]}>
        <View style={estilos.linha}>
          <Texto style={estilos.nome}>{secao.titulo}</Texto>
          <Texto variante="suave" numerico>{quantos || 'Vazia'}</Texto>
        </View>
        {quantos ? <Texto variante="suave" numberOfLines={1} style={QUEBRA}>{linhasDoTexto(secao.texto)[0]}</Texto> : null}
      </Pressable>
    </View>
  );
}

/**
 * Aba "Como eu trabalho" (A3): os combinados da consultoria por seção. No PC as seções ficam ao lado do texto; na área estreita
 * cada uma abre numa folha. O rascunho mora aqui, e não no editor: a conversa que abre em coluna troca um desenho pelo outro.
 */
export function AreaComoEuTrabalho({ carga, chave, blocos, noMeio, contar }: ExplicacaoDaArea & {
  carga: ReturnType<typeof useCarregar<ComoEuTrabalho>>;
  /** A da carga: o que se salva aqui vale para ela. */
  chave: string;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const { confirmar } = useSaidaGuardada();
  const desligou = useDesligou();
  const lado = useAreaDaTela().largura >= LARGURA_FORMULARIO;
  const altera = podeAlterarPreferencias(pode);
  const [escolhida, setEscolhida] = useState<SecaoDoMetodo | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [erro, setErro] = useState<ErroDaSecao>(null);
  const [salvando, setSalvando] = useState(false);
  const [perguntas, setPerguntas] = useState<PerguntaRapida[] | null>(null);

  const m = carga.dados;
  const aberta = m?.secoes.find((s) => s.secao === (rascunho?.secao ?? escolhida)) ?? (lado ? m?.secoes[0] : undefined);
  const alterado = !!aberta && !!rascunho && emLinhas(rascunho.texto) !== emLinhas(aberta.texto);
  const descartar = () => { setRascunho(null); setErro(null); };
  const fecharSecao = () => { descartar(); setEscolhida(null); };
  const { fechar, aviso } = useFecharComAviso(!lado && !!aberta, alterado, fecharSecao);

  if (carga.erro && !m) return <MensagemErro texto={`Não foi possível carregar o Como eu trabalho. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
  if (!m) return <Esqueleto texto="Carregando o Como eu trabalho" cartoes={3} />;

  const escrever = (texto: string, conflito = rascunho?.conflito ?? false) => {
    if (!aberta) return;
    setErro(null);
    setRascunho(texto === aberta.texto ? null : { secao: aberta.secao, texto, versao: rascunho?.versao ?? aberta.versao, conflito });
  };

  const salvar = async () => {
    if (!aberta || salvando) return;
    if (!alterado || !rascunho) { fecharSecao(); return; }
    const envio = emLinhas(rascunho.texto);
    const problema = erroDaSecao(envio, aberta, m);
    if (problema) { setErro({ campo: problema }); return; }
    setSalvando(true);
    setErro(null);
    try {
      const nova = await salvarSecaoDoMetodo(aberta.secao, { texto: envio, versao: rascunho.versao });
      carga.definir(comSecao(m, nova), chave);
      // O que foi digitado durante o envio continua no campo, agora em cima da versão nova.
      setRascunho((r) => (r && r.texto !== rascunho.texto ? { ...r, versao: nova.versao, conflito: false } : null));
      if (!lado) setEscolhida(null);
      avisar('Seção salva.', 'sucesso');
    } catch (e) {
      if (desligou(e)) return;
      if (!ehConflito(e)) { setErro(NO_CAMPO.has(codigoApi(e) ?? '') ? { campo: erroComALinha(textoDoErro(e), envio) } : { geral: e }); return; }
      try {
        const atual = await comoEuTrabalho();
        const deLa = atual.secoes.find((s) => s.secao === aberta.secao);
        carga.definir(atual, chave);
        setRascunho((r) => (r && deLa ? { ...r, versao: deLa.versao, conflito: true } : r));
      } catch (naReleitura) {
        setErro({ geral: naReleitura });
      }
    } finally {
      setSalvando(false);
    }
  };

  const faltam = altera && m.total < m.maximo ? perguntasQueFaltam(m) : [];
  const comecar = () => confirmar(() => { descartar(); setPerguntas(faltam); });
  // Sem nenhum combinado o botão fica no "Comece por aqui", e só lá.
  const comecoRapido = faltam.length && m.total ? <Botao rotulo="Começo rápido" tipo="secundario" Icone={Zap} aoTocar={comecar} /> : undefined;

  const abrir = (s: TextoDaSecao) => {
    if (s.secao !== aberta?.secao) confirmar(() => { descartar(); setEscolhida(s.secao); });
  };
  const lista = (
    <View role="list" aria-label="Seções">
      <Grade>{m.secoes.map((s) => <ItemDaSecao key={s.secao} secao={s} escolhida={lado && s.secao === aberta?.secao} aoAbrir={() => abrir(s)} />)}</Grade>
    </View>
  );
  const corpo = !aberta ? null : altera ? (
    <EditorDaSecao metodo={m} secao={aberta} texto={rascunho?.texto ?? aberta.texto} conflito={!!rascunho?.conflito} erro={erro} aoEscrever={escrever}
      aoJuntar={() => { if (rascunho) escrever(juntarTextos(aberta.texto, rascunho.texto), false); }} aoFicarComOGuardado={descartar} />
  ) : aberta.texto ? <TextoGuardado texto={aberta.texto} /> : <Texto variante="suave">Nada combinado nesta seção.</Texto>;

  const [comece, ...resto] = m.total ? [] : blocos.map((b, i) => (
    <CartaoDaExplicacao key={b.titulo} bloco={b} rodape={i ? undefined : altera
      ? faltam.length ? <Botao rotulo="Começo rápido" tipo="acao" Icone={Zap} aoTocar={comecar} /> : undefined
      : <Texto variante="suave">{`Nenhum combinado ainda. ${QUEM_PODE_ADICIONAR}`}</Texto>} />
  ));

  return (
    <View style={estilos.pilha}>
      {m.total ? noMeio : lado ? <Grade gap={espaco(2)} colunas={emTres} ultimaLinha="esticar">{comece}{resto}</Grade> : <>{comece}{noMeio}{resto}</>}
      {/* Quem só vê não ganha oito seções vazias. */}
      {!m.total && !altera ? null : lado ? (
        <View style={estilos.lado}>
          <Cartao titulo="Seções" descricao={contar ? usoDosCombinados(m) : undefined} acoes={comecoRapido} preencher style={estilos.colunaDaLista}>{lista}</Cartao>
          {aberta ? (
            <View style={estilos.colunaDoTexto}>
              <Cartao titulo={aberta.titulo} preencher style={estilos.cresce}>{corpo}</Cartao>
              <RodapeDeSalvar alterado={alterado} rotulo="Salvar seção" aoSalvar={() => void salvar()} salvando={salvando} motivo={null} aoCancelar={descartar} />
            </View>
          ) : null}
        </View>
      ) : (
        <>
          {contar || comecoRapido ? (
            <View style={estilos.topo}>
              {contar ? <Texto variante="pequeno" numerico>{usoDosCombinados(m)}</Texto> : null}
              {comecoRapido}
            </View>
          ) : null}
          {lista}
          {aberta ? (
            <Folha visivel titulo={aberta.titulo} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular={altera} corpoQuePreenche aoFechar={salvando ? () => undefined : fechar}
              rodape={altera ? <>
                <Botao rotulo="Cancelar" tipo="secundario" desabilitado={salvando} motivo="Salvando a seção." aoTocar={fechar} />
                <Botao rotulo="Salvar seção" carregando={salvando} aoTocar={() => void salvar()} />
              </> : undefined}>
              {corpo}
              {aviso}
            </Folha>
          ) : null}
        </>
      )}
      {perguntas ? (
        <FolhaComecoRapido perguntas={perguntas} desligou={desligou} aoFechar={(n) => {
          setPerguntas(null);
          if (!n) return;
          carga.recarregar();
          avisar(n === 1 ? 'Combinado guardado.' : `${n} combinados guardados.`, 'sucesso');
        }} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  colunaDaLista: { flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  colunaDoTexto: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: espaco(2) },
  cresce: { flexGrow: 1 },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  secao: { flexGrow: 1, gap: espaco(0.25), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  linha: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(1) },
  nome: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
});
