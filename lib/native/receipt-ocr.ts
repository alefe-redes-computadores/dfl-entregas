import { Capacitor, registerPlugin } from '@capacitor/core';
import { RECEIPT_TEXT_LIMIT } from '@/lib/operation/purchase-receipt';
const OCR=registerPlugin<{readPhoto():Promise<{text?:string;cancelled?:boolean}>}>('DflReceiptOcr');
export function hasReceiptOcr(){return Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('DflReceiptOcr');}
export async function readReceiptPhoto():Promise<string|null>{
  if(!hasReceiptOcr())throw Error('Leitura de foto indisponível neste aparelho.');
  const result=await OCR.readPhoto();
  if(result.cancelled)return null;
  if(typeof result.text!=='string'||!result.text.trim())throw Error('Nenhum texto reconhecido. Confira a nitidez da foto.');
  if(result.text.length>RECEIPT_TEXT_LIMIT)throw Error('Cupom muito longo. Recorte a imagem e tente novamente.');
  return result.text;
}
