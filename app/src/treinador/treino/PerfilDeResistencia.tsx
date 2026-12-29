import { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, ExercicioPlano, PerfilPrescrito, Serie } from '../../api/tipos';
import { nomeDoTipo } from '../../dominio/metodologia';
import {
  ALAVANCA_MAXIMA, alcanceDoPerfil, comPerfil, comPerfilNasSeries, comUmPasso, divisaoVazia, errosDoPerfil, linhaDoPerfil,
  PASSO_DA_DIVISAO, RECADO_MAXIMO, semPerfilDoExercicio, somaDaDivisao,
} from '../../dominio/perfilDeResistencia';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { BotaoDePasso } from '../../ui/AjusteDeCarga';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';
import { BotaoDeInfo, Explicacao } from './BotaoDeAbrir';
import { ErroDoCampo } from './CamposBasicos';
import { LinhaDoFormulario } from './LinhaDoFormulario';

/**
 * Perfil de resistência no editor do treinador (`docs/planos/perfil-de-resistencia.md`): os campos do exercício
 * (`PerfilDoExercicio`, no Avançado e na folha do Simples) e a linha da série aberta (`LinhaDoPerfilDaSerie`). As regras
 * moram em `dominio/perfilDeResistencia`; aqui nada é calculado, preenchido nem recomendado.
 */

/** Sai quando a tela do aluno mostrar o pedido (`AlunoAppService.PERFIL_NO_ALUNO`, passo 5 do plano). */
const ONDE_O_PEDIDO_APARECE = 'Por enquanto o pedido sai só no PDF do treino que você gera. Na tela do aluno ele ainda não aparece.';
const O_QUE_E = 'Dividir o peso: quanto do peso vai em cada ponto do movimento. Alongado é o músculo esticado; encurtado, o músculo contraído. Posição da alavanca: onde deixar o ajuste do aparelho. Use um, outro ou os dois.';

const USO = [{ valor: 'NAO', rotulo: 'Não usar' }, { valor: 'SIM', rotulo: 'Usar' }];
const ALTURA_DO_PASSO = 52;

/** Só o inteiro digitado: "33,5" vira 33 e o sinal cai. */
const soInteiro = (t: string) => t.replace(/[,.].*$/, '').replace(/\D/g, '').slice(0, 3);

/** "Dividir o peso", "Posição da alavanca" (independentes, "Não usar" por padrão) e, com um deles, o recado. */
function CamposDoPerfil({ perfil, aoMudar }: { perfil: PerfilPrescrito | null; aoMudar: (p: PerfilPrescrito) => void }) {
  const { fatorTexto } = useTema();
  const erros = errosDoPerfil(perfil);
  const divisao = perfil?.divisao;
  const mudar = (parcial: Partial<PerfilPrescrito>) => aoMudar({ ...perfil, ...parcial });
  const mudarPonto = (i: number, percentual: number | null) => mudar({ divisao: divisao?.map((p, j) => (j === i ? { ...p, percentual } : p)) });
  return <>
    <View style={estilos.linha}>
      <View style={estilos.metade}>
        <Escolha rotulo="Dividir o peso" opcoes={USO} valor={divisao ? 'SIM' : 'NAO'} aoMudar={(v) => mudar({ divisao: v === 'SIM' ? divisaoVazia() : null })} />
        {divisao ? <View style={estilos.pontos}>
          {divisao.map((p, i) => {
            const erroDoNome = erros[`divisao[${i}].nome`];
            const erroDoValor = erros[`divisao[${i}].percentual`];
            const nome = p.nome.trim() || `Ponto ${i + 1}`;
            return <View key={i}>
              <View style={estilos.ponto}>
                <Texto style={estilos.nome}>{nome}</Texto>
                <BotaoDePasso estreito sentido={-1} passo={PASSO_DA_DIVISAO} textoDoPassoNaTela={`${PASSO_DA_DIVISAO}%`} rotulo={nome} aoAjustar={() => mudarPonto(i, comUmPasso(p.percentual, -1))} />
                <View style={{ width: escalar(84, fatorTexto) }}>
                  <CampoNumerico rotulo={nome} rotuloAcessivel={`${nome}, em %`} rotuloOculto inteiro centralizado sufixo="%" sufixoNaCaixa mascara={soInteiro} altura={ALTURA_DO_PASSO}
                    valor={p.percentual ?? null} aoMudar={(v) => mudarPonto(i, v)} erro={erroDoNome ?? erroDoValor ?? erros.divisao} erroSemTexto />
                </View>
                <BotaoDePasso estreito sentido={1} passo={PASSO_DA_DIVISAO} textoDoPassoNaTela={`${PASSO_DA_DIVISAO}%`} rotulo={nome} aoAjustar={() => mudarPonto(i, comUmPasso(p.percentual, 1))} />
              </View>
              <ErroDoCampo mensagem={erroDoNome ?? erroDoValor} />
            </View>;
          })}
          {erros.divisao ? <ErroDoCampo mensagem={erros.divisao} /> : <Texto variante="pequeno" numerico>{`Soma: ${somaDaDivisao(divisao)}%. Ponto vazio ou em 0% não aparece no pedido.`}</Texto>}
        </View> : null}
      </View>
      <View style={estilos.metade}>
        <Escolha rotulo="Posição da alavanca" opcoes={USO} valor={perfil?.alavanca != null ? 'SIM' : 'NAO'} aoMudar={(v) => mudar({ alavanca: v === 'SIM' ? '' : null })} />
        {perfil?.alavanca != null ? <View style={estilos.alavanca}>
          <Campo rotulo="Posição" rotuloAcessivel="Posição da alavanca pedida" valor={perfil.alavanca} aoMudar={(alavanca) => mudar({ alavanca })} maxLength={ALAVANCA_MAXIMA}
            erro={erros.alavanca} ajuda="Número ou nome curto." />
        </View> : null}
      </View>
    </View>
    {divisao || perfil?.alavanca != null || perfil?.recado ? <View style={estilos.recado}>
      <Campo rotulo="Recado sobre o ajuste (opcional)" valor={perfil?.recado ?? ''} aoMudar={(t) => mudar({ recado: t.replace(/\s*\n\s*/g, ' ') })} maxLength={RECADO_MAXIMO}
        placeholder="Ex.: o suporte de cima é o alongado" erro={erros.recado} />
    </View> : null}
  </>;
}

/**
 * O pedido do exercício. "Vale para" não guarda nada: todas as séries = o campo do exercício; só algumas = o mesmo pedido
 * nas séries marcadas (`alcanceDoPerfil`). No Simples não há escolha de séries: pedido por série é do Avançado.
 */
export function PerfilDoExercicio({ exercicio: e, config, noSimples = false, aoMudar }: {
  exercicio: ExercicioPlano;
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
  return <View role="group" aria-labelledby={idDoTitulo} style={estilos.bloco} testID="perfil-de-resistencia">
    <View style={estilos.titulo}>
      <Texto nativeID={idDoTitulo} variante="secao" nivel={4}>Perfil de resistência</Texto>
      <BotaoDeInfo rotulo="Sobre o perfil de resistência" aberto={explicando} aoAlternar={() => setExplicando(!explicando)} />
    </View>
    {explicando ? <Explicacao texto={O_QUE_E} /> : null}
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
      {perfil ? <Texto variante="pequeno">{ONDE_O_PEDIDO_APARECE}</Texto> : null}
    </>}
  </View>;
}

/**
 * A linha "Perfil de resistência" da série aberta: o que vale para ela em texto e, a pedido, os campos do pedido próprio,
 * que vale no lugar do do exercício (o objeto inteiro). Muda todas as séries do grupo aberto.
 */
export function LinhaDoPerfilDaSerie({ series, doExercicio, aoMudar }: { series: readonly Serie[]; doExercicio?: PerfilPrescrito | null; aoMudar: (p: PerfilPrescrito | null) => void }) {
  const proprio = series[0].perfilDeResistencia ?? null;
  // Aberto à parte do dado: passar por "Não usar" nos dois campos (nada pedido) não fecha a linha no meio da edição.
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
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2), alignItems: 'flex-start' },
  metade: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: espaco(1) },
  // Em lista, como uma conta: os pontos um embaixo do outro e a soma no fim, na mesma largura no celular e no PC.
  pontos: { gap: espaco(1), maxWidth: 340 },
  ponto: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  nome: { flex: 1, minWidth: 0 },
  alavanca: { maxWidth: 240 },
  recado: { width: '100%', maxWidth: LARGURA_TEXTO_CORRIDO },
  acao: { flexDirection: 'row' },
  daSerie: { flex: 1, minWidth: 0, gap: espaco(1.5) },
});
