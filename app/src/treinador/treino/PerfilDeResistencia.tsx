import { Check, Pencil } from 'lucide-react-native';
import { useId, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ExercicioPlano, PerfilPrescrito, PontoDaDivisao, Serie } from '../../api/tipos';
import {
  ALAVANCA_MAXIMA, comPerfil, comUmPasso, divisaoPronta, divisaoVazia, errosDoPerfil, faltaNaDivisao, LEGENDA_DA_REGIAO, linhaDoPerfil,
  NOME_DO_PONTO_MAXIMO, PASSO_DA_DIVISAO, PERFIS_PRONTOS, RECADO_MAXIMO, regiaoDaPosicao, somaDaDivisao, temDesenho, textoDoPerfil,
} from '../../dominio/perfilDeResistencia';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { BotaoDePasso } from '../../ui/AjusteDeCarga';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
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

export const O_QUE_E_O_PERFIL = 'Em máquina com três pontos de anilha, diga quanto do peso vai em cada um: em cima pesa mais no começo do movimento, no meio pesa mais no meio e embaixo pesa mais no final. O aluno lança o peso de cada ponto e o app soma. A posição da alavanca é para máquina com esse ajuste. Use um, outro ou os dois.';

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

/** Os pontos da máquina: os atalhos, uma linha por ponto, a soma e o desenho (à direita com espaço, senão em cima). */
function PontosDaMaquina({ divisao, erros, aoMudar }: { divisao: PontoDaDivisao[]; erros: Record<string, string>; aoMudar: (d: PontoDaDivisao[]) => void }) {
  const { fatorTexto } = useTema();
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const mudarPonto = (i: number, parcial: Partial<PontoDaDivisao>) => aoMudar(divisao.map((p, j) => (j === i ? { ...p, ...parcial } : p)));
  // Abre sozinho quando a pendência é num nome.
  const [renomeando, setRenomeando] = useState(() => divisao.some((_, i) => erros[`divisao[${i}].nome`]));
  return <View style={estilos.maquina}>
    <View style={estilos.pontos}>
      <View role="group" aria-label="Começar por um perfil" style={estilos.atalhos}>
        <Texto variante="suave">Começar por um perfil</Texto>
        <View style={estilos.botoes}>
          {PERFIS_PRONTOS.map((p) => (
            <Botao key={p.regiao} rotulo={p.nome} rotuloAcessivel={`${p.nome}: ${textoDoPerfil({ divisao: divisaoPronta(p.regiao, divisao) })}`} tipo="secundario" tamanho="pequeno"
              // No celular os três cabem numa linha só sem o ícone.
              Icone={largo ? CURVA_DA_RESISTENCIA[p.regiao] : undefined} aoTocar={() => aoMudar(divisaoPronta(p.regiao, divisao))} />
          ))}
        </View>
      </View>
      {divisao.map((p, i) => {
        const erroDoNome = erros[`divisao[${i}].nome`];
        const erroDoValor = erros[`divisao[${i}].percentual`];
        const nome = p.nome.trim() || `Ponto ${i + 1}`;
        const regiao = regiaoDaPosicao(i, divisao.length);
        return <View key={i} style={estilos.doPonto}>
          <View style={estilos.ponto}>
            {regiao ? <CurvaDaResistencia regiao={regiao} /> : null}
            <View style={estilos.nome}>
              <Texto style={estilos.forte}>{nome}</Texto>
              {regiao ? <Texto variante="pequeno">{LEGENDA_DA_REGIAO[regiao]}</Texto> : null}
            </View>
            <BotaoDePasso estreito sentido={-1} passo={PASSO_DA_DIVISAO} textoDoPassoNaTela={`${PASSO_DA_DIVISAO}%`} rotulo={nome} aoAjustar={() => mudarPonto(i, { percentual: comUmPasso(p.percentual, -1) })} />
            <View style={{ width: escalar(84, fatorTexto) }}>
              <CampoNumerico rotulo={nome} rotuloAcessivel={`${nome}, em %`} rotuloOculto inteiro centralizado sufixo="%" sufixoNaCaixa mascara={soInteiro} altura={ALTURA_DO_PASSO}
                valor={p.percentual ?? null} aoMudar={(v) => mudarPonto(i, { percentual: v })} erro={erroDoNome ?? erroDoValor ?? erros.divisao} erroSemTexto />
            </View>
            <BotaoDePasso estreito sentido={1} passo={PASSO_DA_DIVISAO} textoDoPassoNaTela={`${PASSO_DA_DIVISAO}%`} rotulo={nome} aoAjustar={() => mudarPonto(i, { percentual: comUmPasso(p.percentual, 1) })} />
          </View>
          <ErroDoCampo mensagem={renomeando ? erroDoValor : erroDoNome ?? erroDoValor} />
          {renomeando ? (
            <Campo rotulo={`Nome do ponto ${divisao.length === POSICOES.length ? POSICOES[i] : i + 1}`} valor={p.nome} aoMudar={(t) => mudarPonto(i, { nome: t })}
              maxLength={NOME_DO_PONTO_MAXIMO} erro={erroDoNome} />
          ) : null}
        </View>;
      })}
      <SomaDosPontos soma={somaDaDivisao(divisao)} quantos={divisao.length} erro={erros.divisao} />
      <View style={estilos.acao}>
        <Botao rotulo={renomeando ? 'Fechar os nomes' : 'Renomear pontos'} tipo="fantasma" tamanho="pequeno" Icone={Pencil} aoTocar={() => setRenomeando(!renomeando)} />
      </View>
    </View>
    {temDesenho(divisao) ? <View style={estilos.desenho}>
      <TresPontos pesos={divisao.map((p) => p.percentual ?? 0)} textos={divisao.map((p) => String(p.percentual ?? 0))} nomes={divisao.map((p) => p.nome)}
        rotulo={`Onde vai o peso: ${textoDoPerfil({ divisao }) ?? 'nada preenchido'}`} />
    </View> : null}
  </View>;
}

/** Os pontos da máquina e a alavanca (independentes, desligados por padrão) e, com um deles, o recado. */
function CamposDoPerfil({ perfil, aoMudar }: { perfil: PerfilPrescrito | null; aoMudar: (p: PerfilPrescrito) => void }) {
  const erros = errosDoPerfil(perfil);
  const divisao = perfil?.divisao;
  const mudar = (parcial: Partial<PerfilPrescrito>) => aoMudar({ ...perfil, ...parcial });
  return <>
    <InterruptorComMotivo rotulo="Máquina com três pontos de anilha" ajuda="O aluno lança o peso de cada ponto." valor={!!divisao} aoMudar={(sim) => mudar({ divisao: sim ? divisaoVazia() : null })} />
    {divisao ? <PontosDaMaquina divisao={divisao} erros={erros} aoMudar={(d) => mudar({ divisao: d })} /> : null}
    <InterruptorComMotivo rotulo="Esta máquina tem alavanca" ajuda="Para pedir em que posição deixar." valor={perfil?.alavanca != null} aoMudar={(sim) => mudar({ alavanca: sim ? '' : null })} />
    {perfil?.alavanca != null ? <View style={estilos.alavanca}>
      <Campo rotulo="Posição" rotuloAcessivel="Posição da alavanca pedida" valor={perfil.alavanca} aoMudar={(alavanca) => mudar({ alavanca })} maxLength={ALAVANCA_MAXIMA}
        erro={erros.alavanca} ajuda="Número ou nome curto." />
    </View> : null}
    {divisao || perfil?.alavanca != null || perfil?.recado ? <View style={estilos.recado}>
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
  // Aberto à parte do dado: desligar os dois campos (nada pedido) não fecha a linha no meio da edição.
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
  desenho: { flexGrow: 1, flexBasis: 220, alignItems: 'center' },
  atalhos: { gap: espaco(1) },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  ponto: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  nome: { flex: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
  doPonto: { gap: espaco(0.5) },
  blocoDaSoma: { gap: espaco(0.5) },
  soma: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5) },
  alavanca: { maxWidth: 320, gap: espaco(1) },
  recado: { width: '100%', maxWidth: LARGURA_TEXTO_CORRIDO },
  acao: { flexDirection: 'row' },
  daSerie: { flex: 1, minWidth: 0, gap: espaco(1.5) },
});
