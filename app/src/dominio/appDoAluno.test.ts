import { linhaDoApp, mensagemDeMigracao } from './appDoAluno';

const AGORA = new Date('2026-12-28T15:00:00Z');

describe('linha "App" da ficha', () => {
  it('diz só o que a API afirmou', () => {
    expect(linhaDoApp(undefined, AGORA)).toBeNull();
    expect(linhaDoApp({ situacao: 'ATUALIZADO' }, AGORA)).toEqual({ texto: 'Atualizado', migrar: false });
    expect(linhaDoApp({ situacao: 'ANDROID_ANTIGO' }, AGORA)).toEqual({ texto: 'Android antigo, sem versão', migrar: true });
  });

  it('usa o dia de Brasília na data da versão antiga (01:00 UTC ainda é o dia anterior)', () => {
    expect(linhaDoApp({ situacao: 'DESATUALIZADO', desde: '2026-12-13T01:00:00Z' }, AGORA)).toEqual({ texto: 'Desatualizado desde 12/12', migrar: true });
  });

  it('manda para o navegador sem APK e para o APK por cima com ele, sem dizer que o app parou', () => {
    const navegador = mensagemDeMigracao('Ana Fictícia');
    expect(navegador).toContain('Olá, Ana!');
    expect(navegador).toContain('overtraining.app no Chrome');
    expect(navegador).toContain('com internet');
    expect(navegador).not.toContain('não funciona');
    const apk = mensagemDeMigracao('Ana Fictícia', 'https://exemplo.test/app.apk');
    expect(apk).toContain('https://exemplo.test/app.apk e instale por cima');
    expect(apk).toContain('Não desinstale');
  });
});
