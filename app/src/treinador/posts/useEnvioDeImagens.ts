import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import {
  escolherArquivosDeFoto, escolherFotos, FotoRecusada, prepararArquivosDeFoto, type FotoPronta, type FotosEscolhidas, type LimitesDaReducao,
} from '../../aluno/atualizacao/fotos/prepararFoto';
import { nomesDosArquivos } from '../../dominio/seletorDeArquivos';
import type { ErroDoEnvio } from '../../ui/AreaDeEnvio';
import { textoDoErro } from '../../ui/erros';
import { descartarPrints } from './postsParaLer';

/**
 * Escolher e soltar imagens nos posts (`ui/EnvioDeImagens`): prepara até `vagas` e devolve em `erros` cada uma que não entrou, com o
 * nome. Na web, clicar e soltar são o mesmo caminho: o seletor da galeria derruba as boas junto com o formato errado.
 */
export function useEnvioDeImagens({ vagas, limites, motivoDaSobra, aoReceber }: {
  vagas: number;
  limites: LimitesDaReducao;
  /** O que dizer das que passaram do limite: "O post tem até 10 imagens." */
  motivoDaSobra: string;
  aoReceber: (fotos: FotoPronta[]) => void;
}) {
  const [preparando, setPreparando] = useState(false);
  const [erros, setErros] = useState<readonly ErroDoEnvio[]>([]);
  const aberta = useRef(true);
  useEffect(() => { aberta.current = true; return () => { aberta.current = false; }; }, []);

  const recusar = (e: unknown) => setErros([{ motivo: e instanceof FotoRecusada ? e.message : textoDoErro(e) }]);
  const receber = async (buscar: () => Promise<FotosEscolhidas>, sobra: readonly File[] = []) => {
    setErros([]);
    setPreparando(true);
    try {
      const { fotos, recusadas = [] } = await buscar();
      if (!aberta.current) { descartarPrints(fotos); return; }
      aoReceber(fotos);
      setErros([...recusadas, ...(sobra.length ? [{ nome: nomesDosArquivos(sobra.map((a) => a.name)), motivo: motivoDaSobra }] : [])]);
    } catch (e) {
      recusar(e);
    } finally {
      setPreparando(false);
    }
  };
  const aoSoltar = (arquivos: File[]) => void receber(() => prepararArquivosDeFoto(arquivos.slice(0, vagas), limites), arquivos.slice(vagas));
  const aoEscolher = () => {
    if (Platform.OS !== 'web') { void receber(() => escolherFotos('galeria', vagas, limites)); return; }
    setErros([]);
    escolherArquivosDeFoto().then((arquivos) => { if (arquivos.length) aoSoltar(arquivos); }, recusar);
  };
  return { preparando, erros, aoEscolher, aoSoltar };
}
