import { PALETAS as CORES_DA_MARCA } from '../../dominio/paletas';
import { contraste, marcaParaPeca, PALETAS, textoSobre } from '../../tema/tokens';
import { coresDaOpcao, pecaDoFormulario } from '../../ui/corDoFormulario';
import { superficiePintada } from '../../ui/superficiePintada';

jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({}) }));

// Painel da consultoria (`LayoutDaInscricao`): o texto corrido fica em `texto` sobre a tinta de 14% da marca; a peça da
// marca (passo atual, cartão do plano escolhido) passa 3:1 e o número/✓ por cima dela, 4,5:1. Nas nove paletas × doze marcas.
describe('painel e peças da marca na inscrição pública', () => {
  for (const [codigo, { cores, variante }] of Object.entries(PALETAS)) {
    it.each(CORES_DA_MARCA.map((m) => [m.nome, m.cor]))(`${codigo}: %s`, (_nome, marca) => {
      const p = superficiePintada(marca, cores.superficie, variante, cores);
      expect(contraste(cores.texto, p.forte)).toBeGreaterThanOrEqual(4.5);
      const peca = marcaParaPeca(marca, [cores.superficie, cores.sobre]);
      expect(contraste(peca, cores.superficie)).toBeGreaterThanOrEqual(3);
      expect(contraste(peca, cores.sobre)).toBeGreaterThanOrEqual(3);
      expect(contraste(textoSobre(peca), peca)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

// 23/12: o escolhido, o foco, a barra de etapas e o botão na cor da marca, também com cor personalizada fora das doze.
describe('opção escolhida no formulário de inscrição', () => {
  const marcas = [...CORES_DA_MARCA.map((m) => [m.nome, m.cor]), ['amarelo claro', '#FFF59D'], ['quase preto', '#0A0A0A'], ['branco', '#FFFFFF']];
  for (const [codigo, { cores }] of Object.entries(PALETAS)) {
    it.each(marcas)(`${codigo}: %s`, (_nome, marca) => {
      const peca = pecaDoFormulario(marca, cores)!;
      const c = coresDaOpcao(cores, peca, { marcada: true });
      expect(contraste(c.texto, c.fundo)).toBeGreaterThanOrEqual(4.5);
      for (const fundo of [cores.superficie, cores.campo]) expect(contraste(peca, fundo)).toBeGreaterThanOrEqual(3);
    });
    it(`${codigo}: sem cor definida fica a seleção neutra, e a não escolhida tem o texto normal`, () => {
      for (const semCor of [null, undefined, '', 'azul']) expect(pecaDoFormulario(semCor, cores)).toBeNull();
      expect(coresDaOpcao(cores, null, { marcada: true })).toEqual({ fundo: cores.sobre, borda: cores.bordaCampo, texto: cores.texto });
      expect(coresDaOpcao(cores, '#C62828', { marcada: false }).texto).toBe(cores.texto);
      expect(coresDaOpcao(cores, '#C62828', { marcada: false, erro: true }).borda).toBe(cores.perigo);
    });
  }
});
