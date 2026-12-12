import { requireSupabaseClient } from '../lib/supabase';
import { parseBankPix } from '../domain/bankPix';
import type { BankPixImage } from '../lib/bankPixImage';
export interface BankPixSettings { mode: 'system' | 'bank'; image_path: string | null; payload: string | null }
export const bankPixService = {
  async get(trainerId: string): Promise<BankPixSettings> {
    const {data,error}=await requireSupabaseClient().from('trainer_bank_pix').select('mode,image_path,payload').eq('trainer_id',trainerId).maybeSingle();
    if (error) throw new Error('Não foi possível carregar o QR do banco. Tente novamente.');
    return data || {mode:'system',image_path:null,payload:null};
  },
  async imageUrl(path: string): Promise<string> {
    const {data,error}=await requireSupabaseClient().storage.from('bank-pix').createSignedUrl(path,300);
    if (error || !data) throw new Error('Não foi possível carregar a imagem do QR.');
    return data.signedUrl;
  },
  async save(trainerId: string, mode: 'system'|'bank', image?: BankPixImage, remove=false): Promise<BankPixSettings> {
    const client=requireSupabaseClient(), bucket=client.storage.from('bank-pix');
    const old=await this.get(trainerId);
    let path=remove?null:old.image_path, payload=remove?null:old.payload;
    if (image) {
      parseBankPix(image.payload);
      if (image.blob.type!=='image/png' || image.blob.size>2*1024*1024) throw new Error('O recorte deve ser PNG de até 2 MB.');
      path=`${trainerId}/${crypto.randomUUID()}.png`; payload=image.payload;
    }
    if (mode==='bank' && (!path || !payload)) throw new Error('Envie um QR Pix válido antes de selecionar o QR do banco.');
    if (payload) parseBankPix(payload);
    if (image) {
      const {error}=await bucket.upload(path!,image.blob,{contentType:'image/png',upsert:false});
      if (error) throw new Error('Não foi possível enviar o QR. Tente novamente.');
    }
    const {error}=await client.from('trainer_bank_pix').upsert({trainer_id:trainerId,mode,image_path:path,payload});
    if (error) {
      if (image && path) await bucket.remove([path]);
      throw new Error('Não foi possível salvar o QR. A configuração anterior foi mantida.');
    }
    if (old.image_path && old.image_path!==path) await bucket.remove([old.image_path]);
    return {mode,image_path:path,payload};
  },
};
