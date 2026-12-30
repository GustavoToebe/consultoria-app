import { useId, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { FotoDaLinha } from '../../../api/tipos';
import { limitesJuntas, moverJuntas } from '../../../dominio/alinhamento';
import { ajustePadrao, ehPadrao, girarAjuste, limitarAjuste, PASSO_DO_ZOOM, type Enquadramento, type Sentido } from '../../../dominio/enquadramento';
import { rotuloDaData } from '../../../dominio/comparacaoDeFotos';
import { dataParaTela } from '../../../dominio/formatos';
import { ARQUIVO_DO_RESULTADO, METADE_DO_RESULTADO } from '../../../dominio/paginaDaConsultoria';
import { ControlesDoEnquadramento, SetasDeMover } from '../../../fotos/ControlesDoEnquadramento';
import { GuiasDoEnquadramento, QuadroAjustavel, useGuiasDoGesto, type EstadoDaFoto, type Movimento } from '../../../fotos/QuadroAjustavel';
import { CAMADA_DA_FOTO, espaco, RAIO } from '../../../tema/tokens';
import { Escolha } from '../../../ui/Escolha';
import { Texto } from '../../../ui/Texto';

const INSTRUCOES = 'Setas movem, mais e menos aproximam, colchetes giram, zero restaura.';
const LARGURA_MAXIMA = 560;
/** Botões de mover: 5% do quadro por toque, como na folha "Criar imagem". */
const PASSO_DO_BOTAO = 0.05;

/**
 * As duas metades como sairão no arquivo, com a foto sempre cobrindo o quadro. Tocar numa delas a escolhe; os controles embaixo valem
 * para a escolhida. Durante o gesto o ajuste vive no quadro; o estado de quem chama só recebe o resultado.
 */
export function EnquadrarPar({ fotos, ajustes, estados, baixar, aoAjustar, aoCarregar }: {
  /** O antes e o depois. */
  fotos: [FotoDaLinha, FotoDaLinha];
  ajustes: Readonly<Record<string, Enquadramento>>;
  estados: Readonly<Record<string, EstadoDaFoto>>;
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  aoAjustar: (novos: Record<string, Enquadramento>) => void;
  aoCarregar: (fotoId: string, estado: EstadoDaFoto) => void;
}) {
  const instrucoesId = useId();
  const [disponivel, setDisponivel] = useState(0);
  const [lado, setLado] = useState<0 | 1>(0);
  const guias = useGuiasDoGesto();
  const quadros = useRef<Record<string, ((e: Enquadramento) => void) | null>>({});
  const vivos = useRef<Record<string, Enquadramento>>({});

  const largura = Math.min(disponivel, LARGURA_MAXIMA);
  const escala = largura / ARQUIVO_DO_RESULTADO.largura;
  const altura = ARQUIVO_DO_RESULTADO.altura * escala;
  const tamanhoDe = (id: string) => { const e = estados[id]; return e && e !== 'erro' ? e : null; };
  const geometria = (id: string) => { const foto = tamanhoDe(id); return foto ? { foto, quadro: METADE_DO_RESULTADO, cobrir: true } : null; };
  const efetivo = (id: string) => { const g = geometria(id); const a = ajustes[id] ?? ajustePadrao(); return g ? limitarAjuste(a, g) : a; };

  const mover = (id: string, m: Movimento) => {
    const foto = tamanhoDe(id);
    if (!foto) return;
    const [novo] = moverJuntas(METADE_DO_RESULTADO, [{ foto, ajuste: vivos.current[id] ?? efetivo(id) }], m);
    vivos.current[id] = novo;
    quadros.current[id]?.(novo);
  };
  const soltar = () => {
    const novos = vivos.current;
    vivos.current = {};
    if (Object.keys(novos).length) aoAjustar(novos);
  };
  const passo = (id: string, m: Movimento) => { mover(id, m); soltar(); guias.pulsar(); };
  const girar = (id: string, sentido: Sentido) => {
    const g = geometria(id);
    if (!g) return;
    const atual = vivos.current[id] ?? efetivo(id);
    vivos.current = {};
    aoAjustar({ [id]: girarAjuste(atual, g, sentido) });
  };
  const restaurar = (id: string) => { vivos.current = {}; aoAjustar({ [id]: ajustePadrao() }); };

  const daVez = fotos[lado];
  const id = daVez.fotoId;
  const ajuste = efetivo(id);
  const tamanho = tamanhoDe(id);
  const motivo = estados[id] === 'erro' ? 'A foto não carregou. Toque em “Tentar de novo” nela.' : tamanho ? undefined : 'A foto ainda está carregando.';
  const limites = tamanho ? limitesJuntas(METADE_DO_RESULTADO, [{ foto: tamanho, ajuste }]) : { minimo: 1, maximo: 3 };
  const zoomPara = (zoom: number) => passo(id, { fator: zoom / ajuste.zoom });

  return (
    <View style={estilos.tudo} onLayout={(e) => setDisponivel(Math.floor(e.nativeEvent.layout.width))}>
      {largura > 0 ? (
        <View testID="previa-do-resultado" style={[estilos.previa, { width: largura, height: altura }]}>
          {fotos.map((f, i) => (
            <QuadroAjustavel key={f.fotoId} chave={`pagina:${f.fotoId}`} descricao={`${i === 0 ? 'Antes' : 'Depois'}, ${dataParaTela(f.data)}`}
              rotuloDaData={rotuloDaData(fotos, f.data)} carregar={() => baixar(f)}
              estilo={{ left: i === 0 ? 0 : (METADE_DO_RESULTADO.largura + ARQUIVO_DO_RESULTADO.vao) * escala, top: 0, width: METADE_DO_RESULTADO.largura * escala, height: altura }}
              quadro={METADE_DO_RESULTADO} outrosQuadros={[]} ajuste={ajustes[f.fotoId] ?? ajustePadrao()} escolhida={i === lado} marcarEscolhida
              arrastoLivre={i === lado} instrucoesId={instrucoesId} aoAjustar={() => undefined} aoCarregar={(estado) => aoCarregar(f.fotoId, estado)}
              aoEscolher={() => setLado(i as 0 | 1)} aoAtivar={guias.aoAtivar}
              comparacao={{
                pronta: !!tamanhoDe(f.fotoId),
                registrar: (aplicar) => { quadros.current[f.fotoId] = aplicar; },
                mover: (m) => mover(f.fotoId, m), soltar, passo: (m) => passo(f.fotoId, m),
                girar: (s) => girar(f.fotoId, s), restaurar: () => restaurar(f.fotoId),
              }} />
          ))}
          {guias.visiveis ? <GuiasDoEnquadramento /> : null}
        </View>
      ) : null}
      {Platform.OS === 'web' ? <View nativeID={instrucoesId} style={estilos.soParaLeitor}><Texto variante="pequeno">{INSTRUCOES}</Texto></View> : null}
      <Escolha rotulo="Foto que você está ajustando" valor={lado} opcoes={[{ valor: 0, rotulo: 'Antes' }, { valor: 1, rotulo: 'Depois' }]} aoMudar={setLado} />
      <ControlesDoEnquadramento zoom={ajuste.zoom} minimo={limites.minimo} maximo={limites.maximo} padrao={ehPadrao(ajuste)} motivo={motivo}
        motivoDoMinimo="A foto já ocupa o quadro inteiro." aoZoom={zoomPara} aoPasso={(d) => zoomPara(ajuste.zoom + d * PASSO_DO_ZOOM)}
        aoGirar={(s) => girar(id, s)} aoRestaurar={() => restaurar(id)} aoMexer={guias.aoAtivar} />
      {motivo ? null : (
        <SetasDeMover aoMover={(x, y) => passo(id, { dx: x * PASSO_DO_BOTAO * METADE_DO_RESULTADO.largura, dy: y * PASSO_DO_BOTAO * METADE_DO_RESULTADO.altura })} />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tudo: { gap: espaco(1.5) },
  previa: { alignSelf: 'center', borderRadius: RAIO, overflow: 'hidden', backgroundColor: CAMADA_DA_FOTO.fundo },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden' },
});
