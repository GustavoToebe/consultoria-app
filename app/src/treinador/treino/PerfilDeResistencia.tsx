import { ArrowDown, ArrowUp, BookPlus, Check, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { createContext, useContext, useId, useRef, useState } from 'react';
import { StyleSheet, type TextInput, useWindowDimensions, View } from 'react-native';

import type { ExercicioPlano, PerfilPrescrito, PontoDaDivisao, Serie } from '../../api/tipos';
import {
  comPerfil, comPontoMovido, comPontoNovo, comUmPasso, divisaoPronta, divisaoVazia, errosDoPerfil, faltaNaDivisao, LEGENDA_DA_REGIAO, linhaDoPerfil,
  MAXIMO_DE_PONTOS, MINIMO_DE_PONTOS, NOME_DO_PONTO_MAXIMO, PASSO_DA_DIVISAO, PERFIS_PRONTOS, RECADO_MAXIMO, regiaoDaPosicao, semPonto, somaDaDivisao,
  temDesenho, textoDoPerfil,
} from '../../dominio/perfilDeResistencia';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { BotaoDePasso } from '../../ui/AjusteDeCarga';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { Alerta } from '../../ui/Estados';
import { InterruptorComMotivo } from '../../ui/InterruptorComMotivo';
import { Texto } from '../../ui/Texto';
import { CURVA_DA_RESISTENCIA, CurvaDaResistencia, TresPontos } from '../../ui/TresPontos';
import { BotaoDeInfo, Explicacao } from './BotaoDeAbrir';
import { ErroDoCampo } from './CamposBasicos';
import { LinhaDoFormulario } from './LinhaDoFormulario';

/**
 * Perfil de resistência no editor do treinador (`docs/planos/perfil-de-resistencia.md`): os campos do exercício
 * (`PerfilDoExercicio`, na seção do Avançado e na folha do Simples) e a linha da série aberta (`LinhaDoPerfilDaSerie`). As regras
 * moram em `dominio/perfilDeResistencia`; aqui nada é calculado nem recomendado; os atalhos põem 100% no ponto que o treinador escolheu.
 */

export const O_QUE_E_O_PERFIL = 'Em máquina com mais de um ponto de anilha, diga quanto do peso vai em cada um. Com três pontos, em cima pesa mais no começo do movimento, no meio pesa mais no meio e embaixo pesa mais no final. O aluno lança o peso de cada ponto e o app soma.';

/**
 * O exercício está fora da biblioteca: o aluno só lança por ponto em exercício dela, então quem pede a divisão é avisado.
 * `aoSalvar` abre o "Adicionar à biblioteca" do editor; sem permissão (ou sem nome no exercício) fica só o aviso.
 */
export const ForaDaBiblioteca = createContext<{ aoSalvar?: () => void } | null>(null);

/** Os três pontos pela posição, para o campo do nome. */
const POSICOES = ['de cima', 'do meio', 'de baixo'];
const ALTURA_DO_PASSO = 52;

/** Só o inteiro digitado: "33,5" vira 33 e o sinal cai. */
const soInteiro = (t: string) => t.replace(/[,.].*$/, '').replace(/\D/g, '').slice(0, 3);

/** "Soma dos três pontos ✓ 100%"; fora de 100, quanto falta (ou passou) e, logo abaixo, o erro. */
function SomaDosPontos({ soma, quantos, erro }: { soma: number; quantos: number; erro?: string }) {
  const { cores } = useTema();
  const falta = faltaNaDivisao(soma);
  return <View style={estilos.blocoDaSoma}>
    <View style={[estilos.soma, { backgroundColor: cores.superficie2, borderColor: erro ? cores.perigo : cores.divisor }]}>
      <Texto variante="suave" style={estilos.nome}>{quantos === 3 ? 'Soma dos três pontos' : 'Soma dos pontos'}</Texto>
      {erro ? null : <Check size={18} color={cores.sucesso} strokeWidth={2.5} />}
      {falta ? <Texto numerico variante="suave">{falta}</Texto> : null}
      <Texto numerico cor={erro ? cores.texto : cores.sucesso} style={estilos.forte}>{`${soma}%`}</Texto>
    </View>
    <ErroDoCampo mensagem={erro} />
  </View>;
}

/**
 * Os pontos da máquina (de 2 a 6): uma linha por ponto e a soma; com três, também os atalhos, as curvas e o desenho (à direita com
 * espaço, senão em cima). "Editar pontos" abre o nome, a ordem e o "Remover ponto" de cada um; o ponto novo já nasce nele, no nome.
 */
function PontosDaMaquina({ divisao, erros, aoMudar }: { divisao: PontoDaDivisao[]; erros: Record<string, string>; aoMudar: (d: PontoDaDivisao[]) => void }) {
  const { fatorTexto } = useTema();
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const mudarPonto = (i: number, parcial: Partial<PontoDaDivisao>) => aoMudar(divisao.map((p, j) => (j === i ? { ...p, ...parcial } : p)));
  // Abre sozinho quando a pendência é num nome.
  const [editando, setEditando] = useState(() => divisao.some((_, i) => erros[`divisao[${i}].nome`]));
  const nomes = useRef<(TextInput | null)[]>([]);
  const botoes = useRef<Record<string, View | null>>({});
  /** Depois da tela mudar: o campo ou o botão pode ainda não existir. */
  const focar = (alvo: () => { focus: () => void } | null | undefined) => setTimeout(() => alvo()?.focus(), 0);
  const cheia = divisao.length >= MAXIMO_DE_PONTOS;
  const podeRemover = divisao.length > MINIMO_DE_PONTOS;
  const adicionar = () => { setEditando(true); aoMudar(comPontoNovo(divisao)); focar(() => nomes.current[divisao.length]); };
  // O foco acompanha o ponto; na ponta, passa ao botão do outro sentido.
  const mover = (i: number, delta: 1 | -1) => {
    const para = i + delta;
    aoMudar(comPontoMovido(divisao, i, delta));
    focar(() => botoes.current[`${para}:${divisao[para + delta] ? delta : -delta}`]);
  };
  const remover = (i: number) => {
    aoMudar(semPonto(divisao, i));
    // O botão some com o último ponto e quando sobram dois: o foco não pode se perder.
    if (i === divisao.length - 1 || divisao.length - 1 === MINIMO_DE_PONTOS) focar(() => botoes.current.adicionar);
  };
  return <View style={estilos.maquina}>
    <View style={[estilos.pontos, temDesenho(divisao) ? null : estilos.semDesenho]}>
      {temDesenho(divisao) ? <View role="group" aria-label="Começar por um perfil" style={estilos.atalhos}>
        <Texto variante="suave">Começar por um perfil</Texto>
        <View style={estilos.botoes}>
          {PERFIS_PRONTOS.map((p) => (
            <Botao key={p.regiao} rotulo={p.nome} rotuloAcessivel={`${p.nome}: ${textoDoPerfil({ divisao: divisaoPronta(p.regiao, divisao) })}`} tipo="secundario" tamanho="pequeno"
              // No celular os três cabem numa linha só sem o ícone.
              Icone={largo ? CURVA_DA_RESISTENCIA[p.regiao] : undefined} aoTocar={() => aoMudar(divisaoPronta(p.regiao, divisao))} />
          ))}
        </View>
      </View> : null}
      {divisao.map((p, i) => {
        const erroDoNome = erros[`divisao[${i}].nome`];
        const erroDoValor = erros[`divisao[${i}].percentual`];
        const nome = p.nome.trim() || `Ponto ${i + 1}`;
        const regiao = regiaoDaPosicao(i, divisao.length);
        return <View key={i} style={estilos.doPonto}>
          <View style={estilos.ponto}>
            <View style={[estilos.quem, editando ? estilos.quemEditando : null]}>
              {regiao ? <CurvaDaResistencia regiao={regiao} /> : null}
              <View style={[estilos.nome, estilos.nomeELegenda]}>
                {/* Editando, o campo do nome entra no lugar do nome, com o rótulo dentro da caixa. */}
                {editando ? <Campo ref={(no: TextInput | null) => { nomes.current[i] = no; }} rotulo={`Nome do ponto ${divisao.length === POSICOES.length ? POSICOES[i] : i + 1}`} rotuloDentro valor={p.nome}
                  aoMudar={(t) => mudarPonto(i, { nome: t })} maxLength={NOME_DO_PONTO_MAXIMO} erro={erroDoNome} /> : <Texto style={estilos.forte}>{nome}</Texto>}
                {regiao ? <Texto variante="pequeno">{LEGENDA_DA_REGIAO[regiao]}</Texto> : null}
              </View>
            </View>
            <View style={[estilos.peso, editando ? estilos.pesoEditando : null]}>
              <BotaoDePasso estreito sentido={-1} passo={PASSO_DA_DIVISAO} textoDoPassoNaTela={`${PASSO_DA_DIVISAO}%`} rotulo={nome} aoAjustar={() => mudarPonto(i, { percentual: comUmPasso(p.percentual, -1) })} />
              <View style={{ width: escalar(84, fatorTexto), flexGrow: editando ? 1 : 0 }}>
                <CampoNumerico rotulo={nome} rotuloAcessivel={`${nome}, em %`} rotuloOculto inteiro centralizado sufixo="%" sufixoNaCaixa mascara={soInteiro} altura={ALTURA_DO_PASSO}
                  valor={p.percentual ?? null} aoMudar={(v) => mudarPonto(i, { percentual: v })} erro={(editando ? null : erroDoNome) ?? erroDoValor ?? erros.divisao} erroSemTexto />
              </View>
              <BotaoDePasso estreito sentido={1} passo={PASSO_DA_DIVISAO} textoDoPassoNaTela={`${PASSO_DA_DIVISAO}%`} rotulo={nome} aoAjustar={() => mudarPonto(i, { percentual: comUmPasso(p.percentual, 1) })} />
            </View>
          </View>
          <ErroDoCampo mensagem={editando ? erroDoValor : erroDoNome ?? erroDoValor} />
          {editando ? <View style={estilos.edicao}>
            <Botao ref={(no) => { botoes.current[`${i}:-1`] = no; }} rotulo="Subir" rotuloAcessivel={`Subir ${nome}`} tipo="secundario" tamanho="pequeno" Icone={ArrowUp} desabilitado={i === 0} aoTocar={() => mover(i, -1)} />
            <Botao ref={(no) => { botoes.current[`${i}:1`] = no; }} rotulo="Descer" rotuloAcessivel={`Descer ${nome}`} tipo="secundario" tamanho="pequeno" Icone={ArrowDown} desabilitado={i === divisao.length - 1} aoTocar={() => mover(i, 1)} />
            {podeRemover ? <View style={estilos.remover}><Botao rotulo="Remover" rotuloAcessivel={`Remover ponto ${nome}`} tipo="perigoTexto" tamanho="pequeno" Icone={Trash2} aoTocar={() => remover(i)} /></View> : null}
          </View> : null}
        </View>;
      })}
      <SomaDosPontos soma={somaDaDivisao(divisao)} quantos={divisao.length} erro={erros.divisao} />
      <View style={estilos.botoes}>
        <Botao ref={(no) => { botoes.current.adicionar = no; }} rotulo="Adicionar ponto" tipo="acao" tamanho="pequeno" Icone={Plus} desabilitado={cheia} motivo={`São no máximo ${MAXIMO_DE_PONTOS} pontos.`} aoTocar={adicionar} />
        <Botao rotulo={editando ? 'Fechar a edição' : 'Editar pontos'} tipo="fantasma" tamanho="pequeno" Icone={editando ? Check : Pencil} aoTocar={() => setEditando(!editando)} />
      </View>
      {editando && !podeRemover ? <Texto variante="pequeno">{`São no mínimo ${MINIMO_DE_PONTOS} pontos: para remover um, adicione outro antes.`}</Texto> : null}
    </View>
    {temDesenho(divisao) ? <View style={estilos.desenho}>
      <TresPontos pesos={divisao.map((p) => p.percentual ?? 0)} textos={divisao.map((p) => String(p.percentual ?? 0))} nomes={divisao.map((p) => p.nome)}
        rotulo={`Onde vai o peso: ${textoDoPerfil({ divisao }) ?? 'nada preenchido'}`} />
    </View> : null}
  </View>;
}

/** Os pontos da máquina (desligado por padrão) e, com eles, o recado. */
function CamposDoPerfil({ perfil, aoMudar }: { perfil: PerfilPrescrito | null; aoMudar: (p: PerfilPrescrito) => void }) {
  const erros = errosDoPerfil(perfil);
  const divisao = perfil?.divisao;
  const fora = useContext(ForaDaBiblioteca);
  const mudar = (parcial: Partial<PerfilPrescrito>) => aoMudar({ ...perfil, ...parcial });
  return <>
    <InterruptorComMotivo rotulo="Máquina com pontos de anilha" ajuda={fora ? undefined : 'O aluno lança o peso de cada ponto.'} valor={!!divisao} aoMudar={(sim) => mudar({ divisao: sim ? divisaoVazia() : null })} />
    {divisao && fora ? <Alerta tom="atencao" texto="Este exercício não está na biblioteca: o aluno vê o pedido só em texto e não lança o peso de cada ponto.">
      {fora.aoSalvar ? <View style={estilos.acao}><Botao rotulo="Adicionar à biblioteca" tipo="secundario" Icone={BookPlus} aoTocar={fora.aoSalvar} /></View> : null}
    </Alerta> : null}
    {divisao ? <PontosDaMaquina divisao={divisao} erros={erros} aoMudar={(d) => mudar({ divisao: d })} /> : null}
    {divisao || perfil?.recado ? <View style={estilos.recado}>
      <Campo rotulo="Recado sobre o ajuste (opcional)" valor={perfil?.recado ?? ''} aoMudar={(t) => mudar({ recado: t.replace(/\s*\n\s*/g, ' ') })} maxLength={RECADO_MAXIMO}
        placeholder="Ex.: comece com o braço em pé" erro={erros.recado} />
    </View> : null}
  </>;
}

/**
 * O pedido do exercício, que vale para todas as séries. Pedido diferente se faz na série (`LinhaDoPerfilDaSerie`); o painel só
 * avisa quantas têm o seu. No Simples não há série aberta: isso é do Avançado.
 */
export function PerfilDoExercicio({ exercicio: e, noSimples = false, semTitulo = false, aoMudar }: {
  exercicio: ExercicioPlano;
  /** Dentro da seção recolhível do Avançado, que já traz o título e o ⓘ. */
  semTitulo?: boolean;
  noSimples?: boolean;
  aoMudar: (e: ExercicioPlano) => void;
}) {
  const [explicando, setExplicando] = useState(false);
  const idDoTitulo = useId();
  const perfil = e.perfilDeResistencia ?? null;
  const proprias = e.series.filter((s) => s.perfilDeResistencia).length;
  const onde = noSimples ? 'abra o exercício no Avançado' : 'abra a série';
  return <View {...(semTitulo ? null : { role: 'group' as const, 'aria-labelledby': idDoTitulo })} style={estilos.bloco} testID="perfil-de-resistencia">
    {semTitulo ? null : <View style={estilos.titulo}>
      <Texto nativeID={idDoTitulo} variante="secao" nivel={4}>Perfil de resistência</Texto>
      <BotaoDeInfo rotulo="Sobre o perfil de resistência" aberto={explicando} aoAlternar={() => setExplicando(!explicando)} />
    </View>}
    {explicando ? <Explicacao texto={O_QUE_E_O_PERFIL} /> : null}
    <CamposDoPerfil perfil={perfil} aoMudar={(p) => aoMudar(comPerfil(e, p))} />
    {proprias ? <Texto variante="pequeno">{`${proprias === 1 ? '1 série tem pedido próprio' : `${proprias} séries têm pedido próprio`}: o daqui não vale ${proprias === 1 ? 'nela' : 'nelas'}. Para mudar, ${onde}.`}</Texto>
      : perfil ? <Texto variante="pequeno">{`Vale para todas as séries. Para mudar só numa, ${onde}.`}</Texto> : null}
  </View>;
}

/**
 * A linha "Perfil de resistência" da série aberta: o que vale para ela em texto e, discreto, o "Mudar só nesta" (o pedido
 * próprio vale no lugar do do exercício, o objeto inteiro). Num bloco de séries iguais, pergunta qual e separa a escolhida
 * (`aoSoNuma`). Com pedido próprio, muda todas as séries do bloco aberto.
 */
export function LinhaDoPerfilDaSerie({ series, doExercicio, aoMudar, aoSoNuma }: {
  series: readonly Serie[];
  doExercicio?: PerfilPrescrito | null;
  aoMudar: (p: PerfilPrescrito | null) => void;
  aoSoNuma: (uid: string) => void;
}) {
  const proprio = series[0].perfilDeResistencia ?? null;
  // Aberto à parte do dado: desligar os pontos (nada pedido) não fecha a linha no meio da edição.
  const [aberto, setAberto] = useState(!!proprio);
  const [escolhendo, setEscolhendo] = useState(false);
  const emBloco = series.length > 1;
  const herdado = linhaDoPerfil(doExercicio);
  const doTreino = herdado ? `Vale o do exercício: ${herdado}` : 'Não usa.';
  if (!aberto && !proprio) return <LinhaDoFormulario nome="Perfil de resistência">
    <Texto style={estilos.nome}>{doTreino}</Texto>
    {emBloco && escolhendo ? <View role="group" aria-label="Mudar só em qual série do bloco" style={estilos.botoes}>
      {series.map((s, i) => <Botao key={s.uid} rotulo={`${i + 1}ª`} rotuloAcessivel={`Mudar só a ${i + 1}ª série do bloco`} tipo="secundario" tamanho="pequeno" aoTocar={() => { if (herdado) setAberto(true); aoSoNuma(s.uid); }} />)}
    </View> : <Botao rotulo={emBloco ? 'Mudar só numa delas' : 'Mudar só nesta'} tipo="fantasma" tamanho="pequeno"
      aoTocar={() => { if (emBloco) return setEscolhendo(true); setAberto(true); if (herdado) aoMudar(doExercicio ?? null); }} />}
  </LinhaDoFormulario>;
  return <LinhaDoFormulario nome="Perfil de resistência">
    <View style={estilos.daSerie}>
      <CamposDoPerfil perfil={proprio} aoMudar={aoMudar} />
      {proprio || !herdado ? null : <Texto variante="pequeno">{doTreino}</Texto>}
      <View style={estilos.acao}>
        <Botao rotulo={herdado ? 'Voltar ao do exercício' : 'Tirar desta série'} tipo="secundario" tamanho="pequeno" aoTocar={() => { setAberto(false); setEscolhendo(false); aoMudar(null); }} />
      </View>
    </View>
  </LinhaDoFormulario>;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.25), marginBottom: -espaco(1) },
  // Com espaço, o desenho fica à direita; sem ele, quebra para CIMA dos pontos (`wrap-reverse`).
  maquina: { flexDirection: 'row', flexWrap: 'wrap-reverse', alignItems: 'center', columnGap: espaco(4), rowGap: espaco(1.5) },
  // A sobra vai primeiro para os pontos: os três atalhos com ícone cabem numa linha ao lado do desenho em 1280.
  pontos: { flexGrow: 9, flexShrink: 1, flexBasis: 320, minWidth: 0, maxWidth: 440, gap: espaco(1.5) },
  // Sem o desenho ao lado, os pontos vão até a borda do recado.
  semDesenho: { maxWidth: LARGURA_TEXTO_CORRIDO },
  desenho: { flexGrow: 1, flexBasis: 220, alignItems: 'center' },
  atalhos: { gap: espaco(1) },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  ponto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  quem: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // Sem largura para o nome de 20 letras ao lado do peso (celular), o peso desce inteiro para a linha de baixo e a ocupa toda.
  quemEditando: { flexGrow: 1000, flexBasis: 200 },
  peso: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  pesoEditando: { flexGrow: 1 },
  nome: { flex: 1, minWidth: 0 },
  nomeELegenda: { gap: espaco(0.25) },
  forte: { fontFamily: fontes.semi },
  doPonto: { gap: espaco(0.5) },
  blocoDaSoma: { gap: espaco(0.5) },
  soma: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5) },
  recado: { width: '100%', maxWidth: LARGURA_TEXTO_CORRIDO },
  acao: { flexDirection: 'row' },
  edicao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.5), marginBottom: espaco(1) },
  remover: { marginLeft: 'auto' },
  daSerie: { flex: 1, minWidth: 0, gap: espaco(1.5) },
});
