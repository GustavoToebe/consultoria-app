import { Check, Pencil } from 'lucide-react-native';
import { useId, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Configuracao, ExercicioPlano, PerfilPrescrito, PontoDaDivisao, Serie } from '../../api/tipos';
import { nomeDoTipo } from '../../dominio/metodologia';
import {
  ALAVANCA_MAXIMA, alcanceDoPerfil, comPerfil, comPerfilNasSeries, comUmPasso, divisaoPronta, divisaoVazia, errosDoPerfil, LEGENDA_DA_REGIAO, linhaDoPerfil,
  NOME_DO_PONTO_MAXIMO, PASSO_DA_DIVISAO, PERFIS_PRONTOS, RECADO_MAXIMO, regiaoDaPosicao, semPerfilDoExercicio, somaDaDivisao, temDesenho, textoDoPerfil,
} from '../../dominio/perfilDeResistencia';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { BotaoDePasso } from '../../ui/AjusteDeCarga';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { Escolha } from '../../ui/Escolha';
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
const USO = [{ valor: 'NAO', rotulo: 'Não usar' }, { valor: 'SIM', rotulo: 'Usar' }];
const ALTURA_DO_PASSO = 52;

/** Só o inteiro digitado: "33,5" vira 33 e o sinal cai. */
const soInteiro = (t: string) => t.replace(/[,.].*$/, '').replace(/\D/g, '').slice(0, 3);

/** "Soma dos três pontos ✓ 100%"; fora de 100, o erro logo abaixo diz quanto está. */
function SomaDosPontos({ soma, quantos, erro }: { soma: number; quantos: number; erro?: string }) {
  const { cores } = useTema();
  return <View style={estilos.blocoDaSoma}>
    <View style={[estilos.soma, { backgroundColor: cores.superficie2, borderColor: erro ? cores.perigo : cores.divisor }]}>
      <Texto variante="suave" style={estilos.nome}>{quantos === 3 ? 'Soma dos três pontos' : 'Soma dos pontos'}</Texto>
      {erro ? null : <Check size={18} color={cores.sucesso} strokeWidth={2.5} />}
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

/** Os pontos da máquina e a "Posição da alavanca" (independentes, desligados por padrão) e, com um deles, o recado. */
function CamposDoPerfil({ perfil, aoMudar }: { perfil: PerfilPrescrito | null; aoMudar: (p: PerfilPrescrito) => void }) {
  const erros = errosDoPerfil(perfil);
  const divisao = perfil?.divisao;
  const mudar = (parcial: Partial<PerfilPrescrito>) => aoMudar({ ...perfil, ...parcial });
  return <>
    <InterruptorComMotivo rotulo="Máquina com três pontos de anilha" ajuda="O aluno lança o peso de cada ponto." valor={!!divisao} aoMudar={(sim) => mudar({ divisao: sim ? divisaoVazia() : null })} />
    {divisao ? <PontosDaMaquina divisao={divisao} erros={erros} aoMudar={(d) => mudar({ divisao: d })} /> : null}
    <View style={estilos.alavanca}>
      <Escolha rotulo="Posição da alavanca" opcoes={USO} valor={perfil?.alavanca != null ? 'SIM' : 'NAO'} aoMudar={(v) => mudar({ alavanca: v === 'SIM' ? '' : null })} />
      {perfil?.alavanca != null ? (
        <Campo rotulo="Posição" rotuloAcessivel="Posição da alavanca pedida" valor={perfil.alavanca} aoMudar={(alavanca) => mudar({ alavanca })} maxLength={ALAVANCA_MAXIMA}
          erro={erros.alavanca} ajuda="Número ou nome curto." />
      ) : null}
    </View>
    {divisao || perfil?.alavanca != null || perfil?.recado ? <View style={estilos.recado}>
      <Campo rotulo="Recado sobre o ajuste (opcional)" valor={perfil?.recado ?? ''} aoMudar={(t) => mudar({ recado: t.replace(/\s*\n\s*/g, ' ') })} maxLength={RECADO_MAXIMO}
        placeholder="Ex.: comece com o braço em pé" erro={erros.recado} />
    </View> : null}
  </>;
}

/**
 * O pedido do exercício. "Vale para" não guarda nada: todas as séries = o campo do exercício; só algumas = o mesmo pedido
 * nas séries marcadas (`alcanceDoPerfil`). No Simples não há escolha de séries: pedido por série é do Avançado.
 */
export function PerfilDoExercicio({ exercicio: e, config, noSimples = false, semTitulo = false, aoMudar }: {
  exercicio: ExercicioPlano;
  /** Dentro da seção recolhível do Avançado, que já traz o título e o ⓘ. */
  semTitulo?: boolean;
  /** Nomes dos tipos de série em "Vale para". */
  config?: Configuracao | null;
  noSimples?: boolean;
  aoMudar: (e: ExercicioPlano) => void;
}) {
  const [explicando, setExplicando] = useState(false);
  const idDoTitulo = useId();
  const { perfil, uids, diferentes, proprias } = alcanceDoPerfil(e);
  // Com pedido próprio numa série, "só algumas" espalharia o do exercício nas outras e o painel não teria mais um pedido só.
  const motivo = !e.series.length ? 'Adicione as séries para escolher algumas.' : !uids && proprias ? 'Há série com pedido próprio: mude nela.' : undefined;
  const valePara = (v: string) => aoMudar(v === 'TODAS' ? comPerfil(semPerfilDoExercicio(e), perfil)
    : comPerfilNasSeries(semPerfilDoExercicio(e), e.series.map((s) => s.uid), perfil));
  // Desmarcar a última apagaria o pedido: ela fica, e a frase embaixo diz por quê.
  const marcar = (marcadas: string[]) => { if (marcadas.length) aoMudar(comPerfilNasSeries(semPerfilDoExercicio(e), marcadas, perfil)); };
  return <View {...(semTitulo ? null : { role: 'group' as const, 'aria-labelledby': idDoTitulo })} style={estilos.bloco} testID="perfil-de-resistencia">
    {semTitulo ? null : <View style={estilos.titulo}>
      <Texto nativeID={idDoTitulo} variante="secao" nivel={4}>Perfil de resistência</Texto>
      <BotaoDeInfo rotulo="Sobre o perfil de resistência" aberto={explicando} aoAlternar={() => setExplicando(!explicando)} />
    </View>}
    {explicando ? <Explicacao texto={O_QUE_E_O_PERFIL} /> : null}
    {diferentes ? <>
      <Texto variante="suave">{`As séries têm pedidos diferentes. ${noSimples ? 'Abra o exercício no Avançado' : 'Abra cada série'} para mudar o dela.`}</Texto>
      <View style={estilos.acao}><Botao rotulo="Tirar o perfil de todas as séries" tipo="secundario" aoTocar={() => aoMudar(semPerfilDoExercicio(e))} /></View>
    </> : <>
      <CamposDoPerfil perfil={perfil} aoMudar={(p) => aoMudar(uids ? comPerfilNasSeries(e, uids, p) : comPerfil(e, p))} />
      {perfil && noSimples ? <Texto variante="pequeno">{uids ? 'Vale só para algumas séries. Para mudar quais, abra o exercício no Avançado.' : 'Vale para todas as séries. Para pedir só em algumas, abra o exercício no Avançado.'}</Texto> : null}
      {perfil && !noSimples ? <>
        <Escolha rotulo="Vale para" valor={uids ? 'ALGUMAS' : 'TODAS'} aoMudar={valePara}
          opcoes={[{ valor: 'TODAS', rotulo: 'Todas as séries' }, { valor: 'ALGUMAS', rotulo: 'Só algumas', desabilitada: !!motivo, motivo }]} />
        {uids ? <>
          <ChipsMultiplos rotulo="Séries com o pedido" rotuloVisivel={false} marcados={uids} aoMudar={marcar}
            opcoes={e.series.map((s, i) => ({ valor: s.uid, rotulo: [`${i + 1}ª`, nomeDoTipo(config, s.tipo)].filter(Boolean).join(' · ') }))} />
          {uids.length === 1 ? <Texto variante="pequeno">Pelo menos uma série fica marcada.</Texto> : null}
        </> : null}
      </> : null}
    </>}
  </View>;
}

/**
 * A linha "Perfil de resistência" da série aberta: o que vale para ela em texto e, a pedido, os campos do pedido próprio,
 * que vale no lugar do do exercício (o objeto inteiro). Muda todas as séries do grupo aberto.
 */
export function LinhaDoPerfilDaSerie({ series, doExercicio, aoMudar }: { series: readonly Serie[]; doExercicio?: PerfilPrescrito | null; aoMudar: (p: PerfilPrescrito | null) => void }) {
  const proprio = series[0].perfilDeResistencia ?? null;
  // Aberto à parte do dado: desligar os dois campos (nada pedido) não fecha a linha no meio da edição.
  const [aberto, setAberto] = useState(!!proprio);
  const herdado = linhaDoPerfil(doExercicio);
  const doTreino = herdado ? `Vale o do exercício: ${herdado}` : 'Não usa.';
  if (!aberto && !proprio) return <LinhaDoFormulario nome="Perfil de resistência">
    <Texto style={estilos.nome}>{doTreino}</Texto>
    <Botao rotulo={herdado ? 'Usar outro nesta série' : 'Usar nesta série'} tipo="secundario" tamanho="pequeno" aoTocar={() => { setAberto(true); if (herdado) aoMudar(doExercicio ?? null); }} />
  </LinhaDoFormulario>;
  return <LinhaDoFormulario nome="Perfil de resistência">
    <View style={estilos.daSerie}>
      <CamposDoPerfil perfil={proprio} aoMudar={aoMudar} />
      {proprio || !herdado ? null : <Texto variante="pequeno">{doTreino}</Texto>}
      <View style={estilos.acao}>
        <Botao rotulo={herdado ? 'Voltar ao do exercício' : 'Tirar desta série'} tipo="secundario" tamanho="pequeno" aoTocar={() => { setAberto(false); aoMudar(null); }} />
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
