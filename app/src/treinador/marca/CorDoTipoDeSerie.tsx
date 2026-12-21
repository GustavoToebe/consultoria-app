import { RotateCcw } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { PapelDaSerie, Tema } from '../../api/tipos';
import { barraDoTipo } from '../../aluno/PartesDaSerie';
import { avaliarCorDoTipo, corDeIdentificacaoDoTipo, normalizarHex, PALETA_DE_TIPOS } from '../../dominio/coresDeSerie';
import { corDoTipoDeSerie } from '../../dominio/corDaSerie';
import { mesmaCor } from '../../dominio/corDaTag';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { coresDeIdentificacao, espaco, fontes, PALETAS, RAIO, textoSobre } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { BotaoCorPersonalizada } from '../../ui/BotaoCorPersonalizada';
import { MensagemDeErro } from '../../ui/Campo';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { GradeDeAmostras, OpcaoDeAmostra } from './GradeDeAmostras';

const BOLINHA = 32;
const FORMATO = 'Use uma cor no formato #RRGGBB.';

/**
 * O motivo da recusa nas palavras desta tela: a trava é a da marca (`avaliarCorDoTipo`, 4,5:1 com texto branco), mas aqui a cor
 * não fica embaixo de texto de botão; o que ela recusa é a cor clara demais.
 */
function motivoDaRecusa(hex: string, tema: Tema): string | null {
  const n = normalizarHex(hex);
  if (!n) return FORMATO;
  return avaliarCorDoTipo(n, tema).bloqueia ? 'Cor muito clara: escolha um tom mais escuro.' : null;
}
/** Os dois temas da prévia: o HEX é um só e o app deriva o tom legível de cada um (`derivarCorDoTipo`). */
const TEMAS_DA_PREVIA = [{ rotulo: 'Claro', ...PALETAS.CLARO }, { rotulo: 'Escuro', ...PALETAS.ESCURO }] as const;

interface Props {
  codigo: string;
  papel: PapelDaSerie;
  nome: string;
  /** `TipoDeSerie.cor`: `#RRGGBB` do treinador ou nulo (a cor padrão do papel). */
  cor: string | null | undefined;
  aoMudar: (cor: string | null) => void;
}

/**
 * A cor do tipo (21/12, `docs/planos/cores-e-acessibilidade-21-12.md`): as cores prontas (as da marca) e a "Personalizada",
 * com a trava de contraste da marca (`avaliarCorDoTipo`): a cor recusada não entra no tipo e o motivo fica embaixo da grade.
 * "Voltar à cor padrão" limpa a cor (volta a do papel). A prévia mostra o selo e a faixa no claro e no escuro.
 */
export function CorDoTipoDeSerie({ codigo, papel, nome, cor, aoMudar }: Props) {
  const { identificacao, preferencias } = useTema();
  const tema: Tema = useSessao().marca?.temaPadrao ?? 'CLARO';
  const linha = useRef<View>(null);
  const [recusa, setRecusa] = useState<{ hex: string; motivo: string } | null>(null);
  const escolhida = normalizarHex(cor);
  const pronta = escolhida ? PALETA_DE_TIPOS.find((p) => mesmaCor(p.cor, escolhida)) ?? null : null;
  const padrao = corDoTipoDeSerie(codigo, papel);
  // O seletor abre na cor em uso (a escolhida ou o tom padrão do papel no tema atual).
  const corAtual = escolhida ?? (padrao ? identificacao?.[padrao]?.cor : null) ?? PALETA_DE_TIPOS[0].cor;

  const escolher = (hex: string) => {
    const n = normalizarHex(hex);
    const motivo = motivoDaRecusa(hex, tema);
    if (motivo || !n) { setRecusa({ hex: n ?? hex, motivo: motivo ?? FORMATO }); return; }
    setRecusa(null);
    if (!mesmaCor(n, escolhida)) aoMudar(n);
  };

  return (
    <View style={estilos.bloco}>
      <View ref={linha}>
        <GradeDeAmostras rotulo={`Cor do tipo ${nome}`} minimo={52} maximo={PALETA_DE_TIPOS.length}
          depois={<BotaoCorPersonalizada forma="cartao" cor={corAtual} escolhida={!!escolhida && !pronta} area={linha}
            amostraDaCor={<View aria-hidden style={[estilos.bolinhaDaPersonalizada, { backgroundColor: escolhida ?? corAtual }]} />}
            aoEscolher={escolher} previa={(hex) => <PreviaDaCor hex={hex} tema={tema} codigo={codigo} papel={papel} nome={nome} />} />}>
          {PALETA_DE_TIPOS.map((p) => (
            <OpcaoDeAmostra key={p.id} nome={p.nome} selecionada={pronta?.id === p.id} largura={BOLINHA} altura={BOLINHA} raio={BOLINHA / 2}
              corDoVisto={textoSobre(p.cor)} aoEscolher={() => escolher(p.cor)}>
              <View style={[estilos.cheia, { backgroundColor: p.cor }]} />
            </OpcaoDeAmostra>
          ))}
        </GradeDeAmostras>
      </View>
      {recusa ? <MensagemDeErro erro={`${recusa.hex} não foi usada: ${recusa.motivo}`} /> : null}
      <PreviaNosTemas codigo={codigo} papel={papel} nome={nome} cor={escolhida} />
      {preferencias.modoDaltonico ? (
        <Texto variante="pequeno">Com o modo daltônico ligado, você vê os tipos na paleta distinguível; quem não usa o modo vê esta cor.</Texto>
      ) : null}
      <View style={estilos.rodape}>
        {escolhida ? (
          <Botao rotulo="Voltar à cor padrão" tipo="secundario" tamanho="pequeno" Icone={RotateCcw} aoTocar={() => { setRecusa(null); aoMudar(null); }} />
        ) : (
          <Texto variante="pequeno">{padrao ? 'Usando a cor padrão deste tipo.' : 'Sem cor padrão: escolha uma ou deixe o selo neutro.'}</Texto>
        )}
      </View>
    </View>
  );
}

/** Dentro do seletor "Personalizada": a prévia na cor em edição e o que a trava diz, antes do "Usar esta cor". */
function PreviaDaCor({ hex, tema, codigo, papel, nome }: { hex: string; tema: Tema; codigo: string; papel: PapelDaSerie; nome: string }) {
  const motivo = motivoDaRecusa(hex, tema);
  return (
    <View style={estilos.bloco}>
      <PreviaNosTemas codigo={codigo} papel={papel} nome={nome} cor={normalizarHex(hex)} />
      {motivo ? <MensagemDeErro erro={motivo} /> : null}
    </View>
  );
}

/** O selo e a faixa do tipo no tema claro e no escuro, lado a lado (empilham quando não cabem). Não é clicável. */
function PreviaNosTemas({ codigo, papel, nome, cor }: { codigo: string; papel: PapelDaSerie; nome: string; cor: string | null }) {
  const efetiva = corDoTipoDeSerie(codigo, papel, cor, {});
  return (
    <View style={estilos.temas} role="group" aria-label="Prévia da cor no tema claro e no escuro">
      {TEMAS_DA_PREVIA.map(({ rotulo, cores, variante }) => {
        const tom = corDeIdentificacaoDoTipo(efetiva, coresDeIdentificacao(cores, variante), cores, variante);
        return (
          <View key={rotulo} style={[estilos.tema, { backgroundColor: cores.fundo, borderColor: cores.borda }]}>
            <Texto variante="pequeno" cor={cores.textoSuave}>{rotulo}</Texto>
            <View style={[estilos.serie, { backgroundColor: cores.superficie, borderColor: cores.borda }, barraDoTipo(tom?.cor ?? null)]}>
              {tom ? <Selo texto={nome} categoria={tom} /> : <Texto style={estilos.semCor} cor={cores.texto}>{nome}</Texto>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  cheia: { width: '100%', height: '100%' },
  bolinhaDaPersonalizada: { width: 26, height: 26, borderRadius: 13 },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  tema: { flexGrow: 1, flexBasis: 140, minWidth: 0, borderWidth: 1, borderRadius: RAIO, padding: espaco(1), gap: espaco(0.75) },
  serie: { borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1), paddingHorizontal: espaco(1.5), alignItems: 'flex-start' },
  semCor: { fontFamily: fontes.semi, fontSize: 14 },
  rodape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
});
