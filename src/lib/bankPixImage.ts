import { parseBankPix, type BankPix } from '../domain/bankPix';
export type Crop = { x: number; y: number; width: number; height: number };
export type BankPixImage = BankPix & { blob: Blob; preview: string };
export async function loadPixImage(file: File): Promise<HTMLImageElement> {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>8*1024*1024) throw new Error('Envie PNG, JPG ou WebP de até 8 MB.');
  const url=URL.createObjectURL(file);
  try {
    const image=new Image(); image.src=url; await image.decode();
    if (image.width*image.height>24000000) throw new Error('Imagem muito grande. Envie uma imagem com até 24 megapixels.');
    return image;
  } finally { URL.revokeObjectURL(url); }
}
export async function decodePixImage(image: HTMLImageElement, crop?: Crop): Promise<BankPixImage> {
  const { default: jsQR } = await import('jsqr');
  const area=crop || {x:0,y:0,width:image.width,height:image.height};
  if (![area.x,area.y,area.width,area.height].every(Number.isFinite) || area.width<20 || area.height<20) throw new Error('Selecione toda a região do QR Code.');
  const scale=Math.min(1,1800/Math.max(area.width,area.height));
  const canvas=document.createElement('canvas'); canvas.width=Math.round(area.width*scale); canvas.height=Math.round(area.height*scale);
  const ctx=canvas.getContext('2d', {willReadFrequently:true})!;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,area.x,area.y,area.width,area.height,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const code=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'});
  if (!code) throw new Error('Não foi possível ler o QR Pix. Ajuste a seleção ao redor do QR inteiro ou envie uma imagem mais nítida.');
  const parsed=parseBankPix(code.data);
  const points=[code.location.topLeftCorner,code.location.topRightCorner,code.location.bottomLeftCorner,code.location.bottomRightCorner];
  const left=Math.max(0,Math.floor(Math.min(...points.map(p=>p.x)))-2), top=Math.max(0,Math.floor(Math.min(...points.map(p=>p.y)))-2);
  const right=Math.min(canvas.width,Math.ceil(Math.max(...points.map(p=>p.x)))+2), bottom=Math.min(canvas.height,Math.ceil(Math.max(...points.map(p=>p.y)))+2);
  // Five modules of fresh white padding, even when the original image has no margin.
  const margin=Math.ceil(Math.max(right-left,bottom-top)/(17+4*code.version)*5);
  const out=document.createElement('canvas'); out.width=right-left+margin*2;out.height=bottom-top+margin*2;
  const target=out.getContext('2d', {willReadFrequently:true})!; target.fillStyle='#fff';target.fillRect(0,0,out.width,out.height);
  target.drawImage(canvas,left,top,right-left,bottom-top,margin,margin,right-left,bottom-top);
  const check=target.getImageData(0,0,out.width,out.height);
  if (jsQR(check.data,out.width,out.height,{inversionAttempts:'attemptBoth'})?.data!==code.data) throw new Error('O recorte não ficou legível. Ajuste a seleção ou envie outra imagem.');
  return new Promise((resolve,reject)=>out.toBlob(blob=>blob?resolve({...parsed,blob,preview:out.toDataURL('image/png')}):reject(new Error('Não foi possível preparar a imagem.')),'image/png'));
}
