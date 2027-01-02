import { Copy, Download, Share2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { linkDoMaterial, type Material } from '../../api/posts';
import { dataParaTela } from '../../dominio/formatos';
import { NOME_DO_FORMATO, resumoDoMaterial, textoDoArquivo } from '../../dominio/materiais';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { baixarMaterial } from './baixarMaterial';

const WEB = Platform.OS === 'web';

/** A capa ao lado do que se escolhe e da legenda pronta. Também é o corpo da `FolhaDoVideo`. */
export function CorpoDoMaterial({ capa, legenda, children }: { capa: ReactNode; legenda: string | null; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.corpo}>
      {capa}
      <View style={estilos.detalhes}>
        <View style={estilos.grupo}>{children}</View>
        {legenda ? (
          <View style={estilos.grupo}>
            <Texto variante="rotulo" cor={cores.texto}>Legenda pronta</Texto>
            <View style={[estilos.legenda, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
              <Texto selectable>{legenda}</Texto>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function BotaoCopiarLegenda({ legenda }: { legenda: string }) {
  const { avisar } = useAviso();
  const copiar = () => copiarOuFalhar(legenda).then(
    () => avisar('Legenda copiada.', 'sucesso'),
    () => avisar('Não foi possível copiar. Selecione o texto e copie.', 'perigo'),
  );
  return <Botao rotulo="Copiar legenda" tipo="secundario" Icone={Copy} aoTocar={() => void copiar()} />;
}

/** Escolhe o formato, copia a legenda e baixa (web) ou compartilha (celular). O endereço do arquivo só é pedido no toque. */
export function FolhaDoMaterial({ material, capa, aoFechar, aoSumir }: {
  material: Material; capa: ReactNode; aoFechar: () => void;
  /** A equipe tirou o material do ar: a lista da tela está velha. */
  aoSumir: () => void;
}) {
  const { avisar } = useAviso();
  const [arquivoId, setArquivoId] = useState(material.arquivos[0]?.id);
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const arquivo = material.arquivos.find((a) => a.id === arquivoId);

  const baixar = async () => {
    if (!arquivo) return;
    setBaixando(true);
    setErro(null);
    try {
      const { url } = await linkDoMaterial(material.id, arquivo.id);
      // O erro do aparelho pode trazer o endereço assinado: a tela mostra só a frase daqui.
      await baixarMaterial(url, material.titulo, arquivo).catch(() => { throw new Error(); });
      if (WEB) avisar('Download iniciado.', 'sucesso');
    } catch (e) {
      if (e instanceof ErroApi && e.status === 404) { setErro('Este material saiu do ar. Feche e escolha outro.'); aoSumir(); }
      else setErro(e instanceof ErroApi ? textoDoErro(e) : 'Não foi possível baixar o arquivo. Tente de novo.');
    } finally {
      setBaixando(false);
    }
  };
  const verbo = WEB ? 'Baixar' : 'Compartilhar';
  const oQue = arquivo?.tipoDeConteudo === 'video/mp4' ? 'vídeo' : 'imagem';

  return (
    <Folha visivel titulo={material.titulo} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={aoFechar}
      statusDoRodape={erro ? <Alerta tom="perigo" texto={erro} /> : undefined}
      rodape={(
        <>
          {material.legenda ? <BotaoCopiarLegenda legenda={material.legenda} /> : null}
          <Botao rotulo={`${verbo} ${oQue}`} Icone={WEB ? Download : Share2} carregando={baixando} aoTocar={() => void baixar()} />
        </>
      )}>
      <CorpoDoMaterial capa={capa} legenda={material.legenda}>
        {material.arquivos.length > 1 ? (
          <Escolha rotulo="Formato" valor={arquivoId} aoMudar={(id) => { setArquivoId(id); setErro(null); }}
            opcoes={material.arquivos.map((a) => ({ valor: a.id, rotulo: NOME_DO_FORMATO[a.formato] }))} />
        ) : <Texto variante="bloco">{resumoDoMaterial(material)}</Texto>}
        {arquivo ? <Texto variante="suave">{textoDoArquivo(arquivo)}</Texto> : null}
        {material.ate ? <Texto variante="suave">{`Disponível até ${dataParaTela(material.ate)}.`}</Texto> : null}
      </CorpoDoMaterial>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  // A capa ao lado dos detalhes quando os dois cabem; no celular ela fica em cima, centrada.
  corpo: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espaco(3) },
  detalhes: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0, gap: espaco(3) },
  grupo: { gap: espaco(1) },
  legenda: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5) },
});
