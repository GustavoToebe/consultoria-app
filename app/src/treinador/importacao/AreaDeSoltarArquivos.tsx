import { FileText, FileUp, Images } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { DICA_DO_LOTE, FORMATOS_E_LIMITES, FORMATOS_E_LIMITES_COM_IMAGEM } from '../../dominio/importacaoAssistida';
import { MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';

const WEB = Platform.OS === 'web';

/**
 * Área grande de enviar (26/11): ícone, "Arraste os arquivos aqui", "Escolher arquivos" (principal) e "Colar texto", e os
 * formatos e limites dentro dela. Na web aceita soltar vários arquivos; arrastar por cima destaca na cor de ação. No
 * celular não há arrastar: só os botões (WCAG 2.5.7: arrastar sempre tem o botão como alternativa).
 * `umSo` (22/12, "Trazer pronto" dos editores): um arquivo por vez, sem "Colar texto" (lá é a outra aba). A área não é um
 * botão (os botões ficam dentro dela) e não lê arquivo nem fala com a API: só chama de volta.
 */
export function AreaDeSoltarArquivos({ aoEscolher, aoSoltar, aoColar, colando = false, enviando, ocupado, espera, comImagem = false, aviso, bloqueada = false, umSo, aoGaleria }: {
  aoEscolher: () => void;
  /** Só no celular e com a leitura por imagem: abre a galeria, com várias de uma vez. */
  aoGaleria?: () => void;
  /** Só na web: os arquivos soltos sobre a área. */
  aoSoltar: (arquivos: File[]) => void;
  aoColar?: () => void;
  /** O campo do texto colado está aberto (o botão vira "Fechar o texto"). */
  colando?: boolean;
  /** Os arquivos estão subindo: o "Escolher arquivos" mostra o carregando. */
  enviando: boolean;
  /** Alguma ação em andamento: soltar não faz nada. */
  ocupado: boolean;
  /** O motivo do `ocupado`, quando não é o envio (a biblioteca carregando). */
  espera?: string | null;
  /** Leitura por imagem ligada (4.2): JPG e PNG entram na lista de formatos e a frase do PDF escaneado sai. */
  comImagem?: boolean;
  /** Logo abaixo dos botões (o aviso de privacidade da leitura por imagem, 10/12). */
  aviso?: ReactNode;
  /** Teste grátis: os dois botões desabilitados e soltar não faz nada (quem usa mostra o aviso com o motivo). */
  bloqueada?: boolean;
  /** Um arquivo por vez: a linha dos formatos e do limite dele. */
  umSo?: string;
}) {
  const { cores } = useTema();
  const area = useRef<View>(null);
  const [sobreAArea, setSobreAArea] = useState(false);
  const soltarRef = useRef(aoSoltar);
  const travada = ocupado || bloqueada;
  const ocupadoRef = useRef(travada);
  useEffect(() => { soltarRef.current = aoSoltar; ocupadoRef.current = travada; });

  // O react-native-web não repassa os eventos de arrastar: vão direto no elemento, com limpeza (como na `AreaDeFoto`).
  // O contador evita o pisca do `dragleave` ao passar sobre os botões de dentro.
  useEffect(() => {
    const no = area.current as unknown as HTMLElement | null;
    if (!WEB || !no?.addEventListener) return undefined;
    let dentro = 0;
    const temArquivo = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const entrou = (e: DragEvent) => { if (!temArquivo(e)) return; e.preventDefault(); dentro += 1; setSobreAArea(true); };
    const passando = (e: DragEvent) => { if (!temArquivo(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = ocupadoRef.current ? 'none' : 'copy'; };
    const saiu = () => { dentro = Math.max(0, dentro - 1); if (dentro === 0) setSobreAArea(false); };
    const soltou = (e: DragEvent) => {
      e.preventDefault();
      dentro = 0;
      setSobreAArea(false);
      const arquivos = Array.from(e.dataTransfer?.files ?? []);
      if (arquivos.length && !ocupadoRef.current) soltarRef.current(arquivos);
    };
    no.addEventListener('dragenter', entrou);
    no.addEventListener('dragover', passando);
    no.addEventListener('dragleave', saiu);
    no.addEventListener('drop', soltou);
    return () => {
      no.removeEventListener('dragenter', entrou);
      no.removeEventListener('dragover', passando);
      no.removeEventListener('dragleave', saiu);
      no.removeEventListener('drop', soltou);
    };
  }, []);

  const destacada = sobreAArea && !travada;
  return (
    <View ref={area} collapsable={false} testID="area-de-soltar"
      style={[estilos.area, { borderColor: destacada ? cores.acao : cores.bordaCampo, backgroundColor: destacada ? cores.acaoSuave : cores.superficie2 }]}>
      <FileUp size={28} color={destacada ? cores.acao : cores.textoSuave} strokeWidth={1.75} aria-hidden />
      <Texto variante="bloco" cor={destacada ? cores.acao : cores.texto} style={estilos.centro} aria-live="polite">
        {WEB ? (destacada ? 'Solte para enviar' : umSo ? 'Arraste o arquivo aqui' : 'Arraste os arquivos aqui') : umSo ? 'Escolha o arquivo do aparelho' : 'Escolha os arquivos do aparelho'}
      </Texto>
      <LinhaDeAcoes style={estilos.botoes}>
        <Botao rotulo={umSo ? 'Escolher arquivo' : 'Escolher arquivos'} tipo="primario" Icone={FileUp} carregando={enviando}
          desabilitado={bloqueada || (ocupado && !enviando)} motivo={bloqueada ? MENSAGEM_FORA_DO_TESTE : espera ?? 'Aguarde a ação em andamento terminar.'} aoTocar={aoEscolher} />
        {aoGaleria ? (
          <Botao rotulo="Escolher da galeria" tipo="secundario" Icone={Images} desabilitado={bloqueada || ocupado}
            motivo={bloqueada ? MENSAGEM_FORA_DO_TESTE : 'Aguarde a ação em andamento terminar.'} aoTocar={aoGaleria} />
        ) : null}
        {aoColar ? <Botao rotulo={colando ? 'Fechar o texto' : 'Colar texto'} tipo="secundario" Icone={FileText}
          desabilitado={bloqueada} motivo={bloqueada ? MENSAGEM_FORA_DO_TESTE : undefined} aoTocar={aoColar} /> : null}
      </LinhaDeAcoes>
      {aviso}
      <Texto variante="pequeno" numerico style={estilos.centro}>{umSo ?? (comImagem ? FORMATOS_E_LIMITES_COM_IMAGEM : FORMATOS_E_LIMITES)}</Texto>
      {umSo ? null : comImagem ? <Texto variante="pequeno" style={estilos.centro}>{DICA_DO_LOTE}</Texto> : <Texto variante="pequeno" style={estilos.centro}>PDF escaneado, sem texto selecionável, é sinalizado na leitura.</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  area: {
    minHeight: 180, borderWidth: 2, borderStyle: 'dashed', borderRadius: RAIO,
    alignItems: 'center', justifyContent: 'center', gap: espaco(1.5), padding: espaco(3),
  },
  centro: { textAlign: 'center' },
  // Empilhados no celular, os dois botões ficam no eixo da área, como o texto.
  botoes: { justifyContent: 'center' },
});
