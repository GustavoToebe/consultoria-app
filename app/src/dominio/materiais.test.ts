import type { Material } from '../api/posts';
import { filtrosComItem, materiaisDoFiltro, nomeDoMaterial, resumoDoMaterial, textoDoArquivo } from './materiais';

const video: Material = {
  id: 'v', titulo: 'O treino do dia', tipo: 'VIDEO', legenda: null, ate: null, temCapa: true,
  arquivos: [
    { id: 'v1', formato: 'STORIES', tipoDeConteudo: 'video/mp4', tamanho: 3_355_443 },
    { id: 'v2', formato: 'FEED', tipoDeConteudo: 'video/mp4', tamanho: 900 },
  ],
};
const logo: Material = { ...video, id: 'l', tipo: 'LOGO', ate: '2027-01-05', arquivos: [{ id: 'l1', formato: 'CLARO', tipoDeConteudo: 'image/png', tamanho: 1 }] };

it('mostra só os filtros com item, com Datas para o que tem data de fim', () => {
  expect(filtrosComItem([video, logo]).map((f) => f.rotulo)).toEqual(['Tudo', 'Vídeos', 'Logos', 'Datas']);
  expect(filtrosComItem([video]).map((f) => f.rotulo)).toEqual(['Tudo', 'Vídeos']);
  expect(filtrosComItem([])).toEqual([]);
  expect(filtrosComItem([video], ['LOGO']).map((f) => f.rotulo)).toEqual(['Tudo', 'Vídeos', 'Logos']);
  expect(materiaisDoFiltro([video, logo], 'DATAS')).toEqual([logo]);
  expect(materiaisDoFiltro([video, logo], 'VIDEO')).toEqual([video]);
  expect(materiaisDoFiltro([video, logo], 'TUDO')).toEqual([video, logo]);
});

it('descreve o material e o arquivo', () => {
  expect(resumoDoMaterial(video)).toBe('Vídeo · Stories e Feed');
  expect(resumoDoMaterial(logo)).toBe('Logo · Claro');
  expect(textoDoArquivo(video.arquivos[0])).toBe('MP4, 3,2 MB');
  expect(textoDoArquivo(video.arquivos[1])).toBe('MP4, 0,1 MB');
});

it('nomeia o arquivo como a API: sem acento nem símbolo', () => {
  expect(nomeDoMaterial('Ação de Verão!', video.arquivos[0])).toBe('acao-de-verao-stories.mp4');
  expect(nomeDoMaterial('🔥', logo.arquivos[0])).toBe('material-claro.png');
});
