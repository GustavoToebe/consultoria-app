import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { Platform } from 'react-native';

import type { PerfilProfissional } from '../../../api/profissionais';
import { anexarFoto } from '../../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { apagarTemporaria } from '../../../aluno/atualizacao/fotos/fotosLocais';
import { escolherFoto, FotoRecusada, type FotoPronta, type OrigemDaFoto } from '../../../aluno/atualizacao/fotos/prepararFoto';
import { DICA_DA_FOTO_DA_VITRINE, LIMITES_FOTO_DA_VITRINE } from '../../../dominio/vitrine';
import { AreaDeFoto } from '../../../ui/AreaDeFoto';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { textoDoErro } from '../../../ui/erros';
import { ImagemProtegida } from '../../../ui/ImagemProtegida';
import { fotoDoArquivo } from '../fotoDoArquivo';

const WEB = Platform.OS === 'web';
const LADO = 160;

/** A cópia local da foto (só no celular há arquivo no cache para apagar). */
const descartar = (foto: FotoPronta) => {
  if (!WEB) void apagarTemporaria(foto.uri);
};

/** Foto ou capa do perfil: escolher, soltar, trocar e remover, gravadas na hora (fora do "Salvar perfil"). */
export function ImagemDoPerfil({ nome, chave, tem, baixar, trocar, remover, aoTrocar, aoRemover, aoOcupar, ocupado }: {
  /** "Foto" ou "Capa": os avisos e o nome acessível ("Foto do perfil salva."). */
  nome: string;
  /** Muda quando a imagem é outra. */
  chave: string;
  tem: boolean;
  baixar: () => Promise<Blob>;
  trocar: (arquivo: FormData) => Promise<PerfilProfissional>;
  remover: () => Promise<void>;
  aoTrocar: (p: PerfilProfissional) => void;
  aoRemover: () => void;
  aoOcupar: (ocupada: boolean) => void;
  ocupado: boolean;
}) {
  const { avisar } = useAviso();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const rotulo = `${nome} do perfil`;

  const gravar = async (acao: () => Promise<void>) => {
    setEnviando(true);
    aoOcupar(true);
    setErro(null);
    try { await acao(); } catch (e) { recusar(e); } finally {
      setEnviando(false);
      aoOcupar(false);
    }
  };
  const enviar = (pronta: FotoPronta) => gravar(async () => {
    try {
      const dados = new FormData();
      await anexarFoto(dados, pronta);
      aoTrocar(await trocar(dados));
      avisar(`${rotulo} salva.`, 'sucesso');
    } finally { descartar(pronta); }
  });
  const recusar = (e: unknown) => setErro(e instanceof FotoRecusada ? e.message : textoDoErro(e));
  const escolher = async (origem: OrigemDaFoto) => {
    try {
      const pronta = await escolherFoto(origem, LIMITES_FOTO_DA_VITRINE);
      if (pronta) await enviar(pronta);
    } catch (e) { recusar(e); }
  };
  const soltar = async (arquivo: File) => {
    try { await enviar(await fotoDoArquivo(arquivo)); } catch (e) { recusar(e); }
  };

  return (
    <AreaDeFoto rotulo={rotulo} dica={DICA_DA_FOTO_DA_VITRINE} lado={LADO} carregando={enviando} desabilitado={ocupado} erro={erro}
      previa={tem ? <ImagemProtegida chave={chave} carregar={baixar} descricao={rotulo} tamanho={LADO} /> : null}
      aoEscolher={() => void escolher('galeria')} aoSoltarArquivo={WEB ? (a) => void soltar(a) : undefined}
      aoRemover={() => void gravar(async () => { await remover(); aoRemover(); avisar(`${rotulo} removida.`, 'sucesso'); })}
      extras={!WEB ? <Botao rotulo="Tirar foto" tipo="secundario" Icone={Camera} aoTocar={() => void escolher('camera')} desabilitado={ocupado || enviando} /> : null} />
  );
}
