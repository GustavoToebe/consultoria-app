import { Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Cardio, MedidaDeCardio, ModoDeCardio, ProtocoloDeCardio } from '../../api/tipos';
import { SECAO_CARDIO_E_HIIT } from '../../ajuda/conteudo';
import { lerQuantidade, opcoesDeQuantidade } from '../../dominio/camposDaSerie';
import {
  alterarIntervalado, avisoDoIntervaladoAntigo, avisoDoIntervaladoDesligado, avisoForaDaFaixa, comEsforco, definicaoDoProtocolo, esforcoDoBloco, lerDuracao, lerTempo, modoDoBloco,
  mostraMedida, OPCOES_DA_RECUPERACAO, opcoesDeDuracao, opcoesDeEsforco, opcoesDeTempo, padraoDoProtocolo, previaDoBloco, PROTOCOLOS, protocoloDoBloco, resumoDoBloco, ritmoTexto,
  MAIOR_TEXTO_DOS_TEMPOS, tempoCurto, textoDoAquecimento, trocarModoDoBloco, type CampoDeTempo, type EsforcoDoBloco,
} from '../../dominio/cardio';
import { colunasDe, tresColunasOuUma } from '../../dominio/grade';
import { escalar } from '../../dominio/preferencias';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { depoisDoToque } from '../../ui/depoisDoToque';
import { DesenhoDoTreino } from '../../ui/DesenhoDoTreino';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Grade } from '../../ui/Grade';
import { LinkTexto } from '../../ui/LinkTexto';
import { Texto } from '../../ui/Texto';
import { BotaoDeInfo } from './BotaoDeAbrir';
import { AvisoDoCampo, ErroDoCampo } from './CamposBasicos';
import { Faixa, ParaOAluno, type Nivel } from './EditorDoGrupoDeSeries';

const MODOS: { valor: ModoDeCardio; rotulo: string }[] = [{ valor: 'CONTINUO', rotulo: 'Contínuo' }, { valor: 'INTERVALADO', rotulo: 'Intervalado' }];
/** Chave `cardioIntervaladoHabilitado` desligada (D16): só o contínuo, que sai com as chaves de sempre. */
const SO_CONTINUO = MODOS.slice(0, 1);
const AJUDA_DO_SO_CONTINUO = 'O intervalado ainda não foi liberado: por enquanto, só contínuo.';
const PROTOCOLOS_DO_SELECT = PROTOCOLOS.map((p) => ({ valor: p.codigo, rotulo: p.rotulo, detalhe: p.definicao }));
const SEM_RECUPERACAO = 'Escolha a recuperação para definir o tipo.';
const AJUDA_DO_TEMPO = 'Use 30 s, 1:30 ou 2 min, até 60 min.';
/** Os campos que esta tela mostra; erro de outro campo (dado antigo) vai numa linha no fim, para nunca sumir. */
const CAMPOS_NA_TELA = new Set(['duracaoMin', 'distanciaKm', 'ritmo', 'zona', 'esforcoMaximo', 'protocolo', 'aquecimentoSeg', 'desaquecimentoSeg',
  'intervalos.trabalhoSeg', 'intervalos.descansoSeg', 'intervalos.voltas']);
/**
 * Tempos e intervalos: selects "Digite ou escolha", como o descanso da série; o protocolo, até 320 px. A largura mínima do campo
 * vem do maior texto que ele mostra (`MAIOR_TEXTO_DOS_TEMPOS`, hoje "Sem desaquecimento") e do que o select gasta em volta
 * dele (`EscolhaSuspensa`: padding, borda, espaço e a seta); sobra um pouco por letra, para as mais largas (m, q, ã).
 */
const LARGURA_DO_PROTOCOLO = 320;
const LARGURA_POR_LETRA = 9.3; // fonte semibold de 15 px, ~0,62 em
const CHROME_DO_SELECT = espaco(1.5) * 2 + 2 + espaco(1) + 18;
const VAO_DOS_CAMPOS = espaco(2);
/** Duração, distância e ritmo: a menor coluna em que "Escolha ou digite" e "Ritmo (opcional)" cabem numa linha. */
const LARGURA_DA_MEDIDA = 176;
const larguraMinimaDoTempo = (fatorTexto: number) => Math.ceil(MAIOR_TEXTO_DOS_TEMPOS.length * LARGURA_POR_LETRA * fatorTexto) + CHROME_DO_SELECT;

/**
 * O bloco de cardio aberto (docs/planos/cardio-e-hiit.md, P2): o segmento Contínuo · Intervalado e os campos do modo. O
 * contínuo tem duração, distância e ritmo (as medidas que a biblioteca marcou, `mostraMedida`) e a zona. O intervalado tem
 * o protocolo (com o ⓘ e o "Saiba mais" da Ajuda), os tempos "Digite ou escolha" (`segundosDoTexto`), os intervalos, o tipo da
 * recuperação e o esforço (zona ou máximo), com o resumo `resumoDoBloco` e o aviso de fora da faixa, que não bloqueia. Os
 * erros são os de `erroDoBloco`, no campo, os mesmos que o servidor devolve; no bloco novo, só os dos campos de que a pessoa saiu
 * sem preencher (`aoDeixar`, `errosAMostrar`). No rodapé, "Para o aluno" (`previaDoBloco`) com o desenho do treino.
 * Com `intervaladoLiberado` falso (D16) o segmento só tem o contínuo e o intervalado que já existe fica só para leitura,
 * com o aviso (`avisoDoIntervaladoDesligado`): "Contínuo" e "Excluir bloco" continuam valendo.
 */
export function BlocoDeCardio({ cardio: c, numero, erros, medidas, nivel, intervaladoLiberado, aoMudar, aoDeixar, aoRemover, aoFechar }: {
  cardio: Cardio; numero: number; erros: Problemas; medidas: readonly MedidaDeCardio[] | null | undefined; nivel: Nivel | null;
  intervaladoLiberado: boolean; aoMudar: (c: Cardio) => void; aoDeixar: (campo: string) => void; aoRemover: () => void; aoFechar: () => void;
}) {
  const modo = modoDoBloco(c);
  const travado = avisoDoIntervaladoDesligado(c, intervaladoLiberado);
  const resumo = resumoDoBloco(c);
  const outros = Object.entries(erros).filter(([campo]) => !CAMPOS_NA_TELA.has(campo)).map(([, m]) => m);
  return <View style={estilos.corpo}>
    <View style={estilos.modo}>
      <Escolha descricao={`Modo do bloco ${numero}`} opcoes={intervaladoLiberado ? MODOS : SO_CONTINUO} valor={modo} aoMudar={(m) => aoMudar(trocarModoDoBloco(c, m))} />
      {intervaladoLiberado ? null : <Texto variante="pequeno" cor="suave">{AJUDA_DO_SO_CONTINUO}</Texto>}
    </View>
    {travado ? <Alerta tom="atencao" texto={travado} /> : null}
    {modo === 'CONTINUO'
      ? <Continuo c={c} erros={erros} medidas={medidas} aoMudar={aoMudar} aoDeixar={aoDeixar} />
      : travado
        ? (resumo ? <Texto numerico>{resumo}</Texto> : null)
        : <Intervalado c={c} erros={erros} aoMudar={aoMudar} aoDeixar={aoDeixar} />}
    {outros.map((m) => <ErroDoCampo key={m} mensagem={m} />)}

    <Faixa>
      <View style={estilos.rodape}>
        <ParaOAluno nivel={nivel} cor={null} texto={previaDoBloco(c)} descanso={null} extra={textoDoAquecimento(c)} desenho={<DesenhoDoTreino cardio={c} />} />
        <LinhaDeAcoes alinhar="fim" style={estilos.acoesDoRodape}>
          <Botao tipo="perigoTexto" rotulo="Excluir bloco" rotuloAcessivel={`Excluir bloco ${numero}`} Icone={Trash2} aoTocar={aoRemover} />
          <Botao tipo="secundario" rotulo="Fechar edição" rotuloAcessivel={`Fechar edição do bloco ${numero}`} Icone={X} aoTocar={aoFechar} />
        </LinhaDeAcoes>
      </View>
    </Faixa>
  </View>;
}

function Continuo({ c, erros, medidas, aoMudar, aoDeixar }: {
  c: Cardio; erros: Problemas; medidas: readonly MedidaDeCardio[] | null | undefined; aoMudar: (c: Cardio) => void; aoDeixar: (campo: string) => void;
}) {
  const { fatorTexto } = useTema();
  const mudar = (parte: Partial<Cardio>) => aoMudar({ ...c, ...parte });
  // Basta um dos dois: sair de qualquer um deles com ambos vazios mostra o erro, que mora na duração.
  const deixar = () => { if (c.duracaoMin == null && c.distanciaKm == null) aoDeixar('duracaoMin'); };
  return <>
    <Faixa titulo="Volume">
      <Grade gap={VAO_DOS_CAMPOS} colunas={tresColunasOuUma(escalar(LARGURA_DA_MEDIDA, fatorTexto), VAO_DOS_CAMPOS)} alinhar="inicio">
        <EscolhaSuspensa<number | null> rotulo="Duração" valor={c.duracaoMin ?? null} opcoes={opcoesDeDuracao(c.duracaoMin)} semEscolha="Escolha ou digite"
          rotuloDaBusca="Escolha ou digite" textoVazio="Digite um número inteiro de 1 a 600 minutos."
          digitado={{ maxLength: 7, opcao: (t) => { const n = lerDuracao(t); return n ? { valor: n, rotulo: `${n} min` } : null; } }}
          aoMudar={(duracaoMin) => mudar({ duracaoMin })} aoSair={deixar} erro={erros.duracaoMin} />
        {mostraMedida('DISTANCIA', medidas, c)
          ? <CampoNumerico rotuloDentro rotulo="Distância" sufixo="km" valor={c.distanciaKm ?? null} aoMudar={(distanciaKm) => mudar({ distanciaKm })}
            aoSair={() => depoisDoToque(deixar)} erro={erros.distanciaKm} />
          : null}
        {/* O ritmo é texto (D11): "6" ou "5:30" ganham " min/km" ao sair do campo; o que já veio escrito fica. */}
        {mostraMedida('RITMO', medidas, c)
          ? <Campo rotuloDentro rotulo="Ritmo (opcional)" valor={c.ritmo ?? ''} maxLength={40} placeholder="Ex.: 5:30"
            aoMudar={(t) => mudar({ ritmo: t.trim() ? t : null })}
            onBlur={() => { const r = ritmoTexto(c.ritmo); if (r !== (c.ritmo ?? null)) mudar({ ritmo: r }); }} erro={erros.ritmo} />
          : null}
      </Grade>
    </Faixa>
    <Faixa titulo="Esforço">
      <Esforco c={c} modo="CONTINUO" erros={erros} aoMudar={mudar} />
    </Faixa>
  </>;
}

function Intervalado({ c, erros, aoMudar, aoDeixar }: { c: Cardio; erros: Problemas; aoMudar: (c: Cardio) => void; aoDeixar: (campo: string) => void }) {
  const { fatorTexto } = useTema();
  const [info, setInfo] = useState(false);
  const protocolo = protocoloDoBloco(c);
  const definicao = definicaoDoProtocolo(protocolo);
  const mudar = (parte: Parameters<typeof alterarIntervalado>[1]) => aoMudar(alterarIntervalado(c, parte));
  const i = c.intervalos;
  const colunas = colunasDe(larguraMinimaDoTempo(fatorTexto), VAO_DOS_CAMPOS, 3);
  const antigo = avisoDoIntervaladoAntigo(c);
  const faixa = avisoForaDaFaixa(c);
  const resumo = resumoDoBloco(c);
  const temRecuperacao = !!i?.descansoSeg || c.recuperacaoTipo != null;
  const tempo = (campo: CampoDeTempo, rotulo: string, valor: number | null | undefined, erro: string | undefined, aoEscolher: (v: number | null) => void, aoSair?: () => void) =>
    <View>
      {/* `linhasDoValor` 2: janela tão estreita que nem o mínimo cabe, o valor quebra em duas linhas em vez de cortar. */}
      <EscolhaSuspensa<number | null> rotulo={rotulo} valor={valor ?? null} opcoes={opcoesDeTempo(campo, valor)} linhasDoValor={2}
        rotuloDaBusca="Digite ou escolha" textoVazio={AJUDA_DO_TEMPO}
        digitado={{ maxLength: 12, opcao: (t) => { const s = lerTempo(campo, t); return s != null ? { valor: s, rotulo: tempoCurto(s) } : null; } }}
        aoMudar={aoEscolher} aoSair={aoSair} erro={erro} />
    </View>;
  return <>
    <Faixa titulo="Protocolo">
      {antigo ? <Alerta tom="atencao" texto={antigo} /> : null}
      <View style={estilos.protocoloEDefinicao}>
        <View style={[estilos.selectEInfo, { maxWidth: escalar(LARGURA_DO_PROTOCOLO, fatorTexto) + espaco(0.5) + ALVO_TOQUE }]}>
          <View style={estilos.protocolo}>
            <EscolhaSuspensa<ProtocoloDeCardio> rotulo="Protocolo" valor={protocolo} opcoes={PROTOCOLOS_DO_SELECT} semBusca
              // O protocolo preenche os valores típicos dele (D7); "Personalizado" guarda o que já está escrito.
              aoMudar={(p) => { if (p !== protocolo || c.modo == null) aoMudar(padraoDoProtocolo(p, c)); }} />
          </View>
          <BotaoDeInfo rotulo={`O que é ${definicao.rotulo}?`} aberto={info} aoAlternar={() => setInfo(!info)} />
        </View>
        <Texto variante="suave" style={estilos.definicao}>{definicao.definicao}</Texto>
      </View>
      {/* A definição já está à vista: o ⓘ leva ao resto, na Ajuda. */}
      {info ? <LinkTexto href={`/treinador/ajuda?secao=${SECAO_CARDIO_E_HIIT}`} texto="Saiba mais sobre os protocolos" /> : null}
      <ErroDoCampo mensagem={erros.protocolo} />
    </Faixa>
    <Faixa titulo="Tempos e intervalos">
      <Grade gap={VAO_DOS_CAMPOS} colunas={colunas} alinhar="inicio">
        {tempo('aquecimento', 'Aquecimento', c.aquecimentoSeg, erros.aquecimentoSeg, (aquecimentoSeg) => mudar({ aquecimentoSeg }))}
        {tempo('estimulo', 'Tiro', i?.trabalhoSeg, erros['intervalos.trabalhoSeg'], (trabalhoSeg) => mudar({ intervalos: { trabalhoSeg } }),
          () => { if (i?.trabalhoSeg == null) aoDeixar('intervalos.trabalhoSeg'); })}
        {tempo('recuperacao', 'Recuperação', i?.descansoSeg, erros['intervalos.descansoSeg'], (descansoSeg) => mudar({ intervalos: { descansoSeg } }))}
        <View>
          <EscolhaSuspensa<number | null> rotulo="Intervalos" valor={i?.voltas ?? null} linhasDoValor={2} opcoes={opcoesDeQuantidade(i?.voltas ?? 0, 100)}
            rotuloDaBusca="Digite ou escolha" textoVazio="Digite um número de 1 a 100."
            digitado={{ maxLength: 3, opcao: (t) => { const n = lerQuantidade(t, 100); return n ? { valor: n, rotulo: String(n) } : null; } }}
            aoMudar={(voltas) => mudar({ intervalos: { voltas } })} erro={erros['intervalos.voltas']}
            aoSair={() => { if (i?.voltas == null) aoDeixar('intervalos.voltas'); }} />
        </View>
        <View>
          <EscolhaSuspensa rotulo="Tipo da recuperação (opcional)" titulo="Tipo da recuperação" valor={c.recuperacaoTipo ?? null} opcoes={OPCOES_DA_RECUPERACAO} semBusca linhasDoValor={2}
            desabilitado={!temRecuperacao} motivo={SEM_RECUPERACAO} aoMudar={(recuperacaoTipo) => mudar({ recuperacaoTipo })} />
          {temRecuperacao ? null : <Texto variante="pequeno" style={estilos.motivo}>{SEM_RECUPERACAO}</Texto>}
        </View>
        {tempo('desaquecimento', 'Desaquecimento', c.desaquecimentoSeg, erros.desaquecimentoSeg, (desaquecimentoSeg) => mudar({ desaquecimentoSeg }))}
      </Grade>
      {resumo ? <Texto numerico accessibilityLiveRegion="polite">{resumo}</Texto> : null}
      <AvisoDoCampo mensagem={faixa} />
    </Faixa>
    <Faixa titulo="Esforço">
      <Esforco c={c} modo="INTERVALADO" erros={erros} aoMudar={(parte) => mudar(parte)} />
    </Faixa>
  </>;
}

/** Zona de 1 a 5 ou, no intervalado, "Máximo (all-out)": uma escolha só, porque os dois juntos são recusados (D5). */
function Esforco({ c, modo, erros, aoMudar }: { c: Cardio; modo: ModoDeCardio; erros: Problemas; aoMudar: (parte: Pick<Cardio, 'zona' | 'esforcoMaximo'>) => void }) {
  return <Escolha<EsforcoDoBloco> descricao={modo === 'INTERVALADO' ? 'Esforço do tiro' : 'Zona de esforço'} opcoes={opcoesDeEsforco(modo)}
    valor={esforcoDoBloco(c)} limpavel chips aoMudar={(v) => aoMudar(comEsforco(v))} erro={erros.esforcoMaximo ?? erros.zona} />;
}

const estilos = StyleSheet.create({
  // O mesmo recuo da série aberta (`EditorDoGrupoDeSeries`), para os campos começarem embaixo do "Bloco N".
  corpo: { gap: espaco(2.5), paddingHorizontal: espaco(1.5), paddingTop: espaco(0.25), paddingBottom: espaco(2) },
  modo: { gap: espaco(0.75) },
  // A definição ao lado do select; sem espaço, embaixo dele.
  protocoloEDefinicao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  selectEInfo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), flexGrow: 1, flexShrink: 1, flexBasis: 280 },
  definicao: { flexGrow: 1, flexShrink: 1, flexBasis: 220 },
  protocolo: { flex: 1, minWidth: 0 },
  motivo: { marginTop: espaco(0.5) },
  acoesDoRodape: { marginLeft: 'auto' },
  rodape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
});
