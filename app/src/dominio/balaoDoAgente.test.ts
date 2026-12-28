import { encostar, lerPreferenciasDoBalao, lugarDaConversa, lugarDoBalaoDaTela, PREFERENCIAS_DO_BALAO } from './balaoDoAgente';

/** Ao lado de um menu de 240 px, numa janela de 1280 × 900. */
const AREA = { x: 240, y: 0, w: 1040, h: 900 };
const NO_CANTO = { lado: 'direita', base: 24 } as const;
const pe = (p: { y: number }) => p.y + 56;

it('lê o que foi guardado e ignora o estragado', () => {
  expect(lerPreferenciasDoBalao(null)).toEqual(PREFERENCIAS_DO_BALAO);
  expect(lerPreferenciasDoBalao('{nada')).toEqual(PREFERENCIAS_DO_BALAO);
  expect(lerPreferenciasDoBalao('{"visivel":false,"expandida":true,"lado":"esquerda","base":300,"guiaVisto":true}')).toEqual({ visivel: false, expandida: true, lado: 'esquerda', base: 300, guiaVisto: true });
  expect(lerPreferenciasDoBalao('{"visivel":"não","lado":"cima","base":-50}')).toEqual(PREFERENCIAS_DO_BALAO);
});

it('nasce a 24 px das bordas, dentro da área', () => {
  expect(lugarDoBalaoDaTela(AREA, NO_CANTO, [])).toEqual({ x: 1200, y: 820 });
  expect(lugarDoBalaoDaTela(AREA, { ...NO_CANTO, lado: 'esquerda' }, [])).toEqual({ x: 264, y: 820 });
  // Guardado numa janela mais alta: volta para dentro desta.
  expect(lugarDoBalaoDaTela({ ...AREA, h: 300 }, { ...NO_CANTO, base: 800 }, []).y).toBe(24);
});

it('sobe acima da barra, do "↑" e do aviso empilhados, e só do que está na coluna dele', () => {
  const barra = { x: 240, y: 836, w: 1040, h: 64 };
  const seta = { x: 1220, y: 760, w: 44, h: 44 };
  const aviso = { x: 500, y: 760, w: 520, h: 60 };
  expect(pe(lugarDoBalaoDaTela(AREA, NO_CANTO, [barra]))).toBe(828);
  expect(pe(lugarDoBalaoDaTela(AREA, NO_CANTO, [seta, barra]))).toBe(752);
  expect(lugarDoBalaoDaTela(AREA, NO_CANTO, [aviso]).y).toBe(820);
  // Mais alto que a barra, ela não o move.
  expect(lugarDoBalaoDaTela(AREA, { ...NO_CANTO, base: 400 }, [barra]).y).toBe(444);
});

it('solto, encosta na lateral mais perto e guarda a altura', () => {
  expect(encostar(AREA, { x: 300, y: 400 })).toEqual({ lado: 'esquerda', base: 444 });
  expect(encostar(AREA, { x: 900, y: 890 })).toEqual({ lado: 'direita', base: 24 });
  expect(encostar(AREA, { x: 900, y: -80 }).base).toBe(820);
});

it('a conversa abre inteira na área, com o pé no balão e acima da barra', () => {
  expect(lugarDaConversa(AREA, NO_CANTO, [])).toEqual({ x: 856, y: 236, w: 400, h: 640 });
  expect(lugarDaConversa(AREA, { ...NO_CANTO, base: 700 }, [])).toEqual({ x: 856, y: 24, w: 400, h: 640 });
  const r = lugarDaConversa({ ...AREA, h: 600 }, NO_CANTO, [{ x: 240, y: 536, w: 1040, h: 64 }]);
  expect(r.y).toBe(24);
  expect(r.y + r.h).toBe(528);
});
