import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { baixarCapaDoPerfil, baixarFotoDoPerfil, type PerfilPublico } from '../../../api/profissionais';
import { ContatoDoPerfil, FotoPublicaDoProfissional, PerfilDoProfissional, useProdutosDoPerfil } from '../../../publico/profissionais/PerfilDoProfissional';
import { espaco } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { ImagemProtegida, useEnderecoDoBlob } from '../../../ui/ImagemProtegida';
import { useCarregar } from '../../../ui/useCarregar';

const LADO = 120;

/** A página com o que está no formulário agora (`previaAoVivo`). Foto e capa vêm pela rota da equipe: a pública só existe no ar. */
export function PreviaDoPerfil({ perfil }: { perfil: PerfilPublico }) {
  const { avisar } = useAviso();
  const produtos = useProdutosDoPerfil(perfil.codigoDaLoja);
  return (
    <View style={estilos.blocos}>
      <PerfilDoProfissional previa perfil={perfil} produtos={produtos}
        foto={perfil.temFoto ? (
          <ImagemProtegida chave={`previa-da-foto:${perfil.fotoAtualizadaEm}`} carregar={baixarFotoDoPerfil} descricao={`Foto de ${perfil.nome}`} tamanho={LADO} />
        ) : <FotoPublicaDoProfissional codigo="" nome={perfil.nome} temFoto={false} versao={null} style={estilos.foto} />}
        capa={perfil.temCapa ? <Capa versao={perfil.capaAtualizadaEm} /> : null} />
      <ContatoDoPerfil perfil={perfil} aoConversar={() => avisar('Na sua página, este botão abre o formulário de contato.', 'neutro')} />
    </View>
  );
}

/** Decorativa e de ponta a ponta, como na página; enquanto não chega, ou se falhar, fica a cor da consultoria. */
function Capa({ versao }: { versao: string | null }) {
  const { endereco } = useEnderecoDoBlob(useCarregar(`previa-da-capa:${versao}`, baixarCapaDoPerfil).dados);
  return endereco ? <Image source={{ uri: endereco }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null;
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(2) },
  foto: { width: LADO, height: LADO },
});
