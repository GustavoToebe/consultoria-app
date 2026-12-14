import type { ReactNode } from 'react';

import type { Pintor } from './aplicarAjuste';
import { COR_DA_TARJA } from './paginaDoPintor';

/**
 * Web: pinta as tarjas num `<canvas>` da própria página (em memória, nada passa pela rede) e devolve o JPEG como `data:`,
 * que o `prepararFoto` reencoda como qualquer foto. O canvas não grava EXIF.
 */
const pintar: Pintor = async (jpegBase64, retangulos) => {
  const imagem = new Image();
  imagem.src = `data:image/jpeg;base64,${jpegBase64}`;
  await imagem.decode();
  const canvas = document.createElement('canvas');
  canvas.width = imagem.naturalWidth;
  canvas.height = imagem.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível cobrir a foto. Tente de novo.');
  ctx.drawImage(imagem, 0, 0);
  ctx.fillStyle = COR_DA_TARJA;
  for (const r of retangulos) ctx.fillRect(r.x, r.y, r.largura, r.altura);
  const uri = canvas.toDataURL('image/jpeg', 0.95);
  canvas.width = 1;
  canvas.height = 1;
  return { uri, descartar: async () => undefined };
};

export function usePintorDeTarjas(): { pintar: Pintor; elemento: ReactNode } {
  return { pintar, elemento: null };
}
