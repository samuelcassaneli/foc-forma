import { beforeEach, expect, it, vi } from 'vitest';
import { bankPixService } from './bankPixService';
import { buildPixPayload } from '../domain/pix';
const mocks=vi.hoisted(()=>({get:vi.fn(),upsert:vi.fn(),upload:vi.fn(),remove:vi.fn()}));
vi.mock('../lib/supabase',()=>({requireSupabaseClient:()=>({
  from:()=>({select:()=>({eq:()=>({maybeSingle:mocks.get})}),upsert:mocks.upsert}),
  storage:{from:()=>({upload:mocks.upload,remove:mocks.remove})},
})}));
const payload=buildPixPayload({key:'bank@example.com',receiver:'QA',amountCents:100});
const candidate={payload,key:'bank@example.com',kind:'static' as const,receiver:'QA',blob:new Blob(['png'],{type:'image/png'}),preview:'data:image/png;base64,test'};
beforeEach(()=>{
 vi.resetAllMocks();mocks.get.mockResolvedValue({data:{mode:'bank',image_path:'trainer/old.png',payload},error:null});
 mocks.upsert.mockResolvedValue({error:null});mocks.upload.mockResolvedValue({error:null});mocks.remove.mockResolvedValue({error:null});
});
it('preserva registro anterior e limpa só o novo upload quando a gravação falha',async()=>{
 mocks.upsert.mockResolvedValue({error:{message:'offline'}});
 await expect(bankPixService.save('trainer','bank',candidate)).rejects.toThrow('configuração anterior');
 const newPath=mocks.upload.mock.calls[0][0];
 expect(newPath).toMatch(/^trainer\/[0-9a-f-]+\.png$/);
 expect(mocks.remove).toHaveBeenCalledWith([newPath]);
 expect(mocks.remove).not.toHaveBeenCalledWith(['trainer/old.png']);
});
it('não altera configuração quando o upload falha',async()=>{
 mocks.upload.mockResolvedValue({error:{message:'offline'}});
 await expect(bankPixService.save('trainer','bank',candidate)).rejects.toThrow('enviar o QR');
 expect(mocks.upsert).not.toHaveBeenCalled();expect(mocks.remove).not.toHaveBeenCalled();
});
it('valida payload antes de enviar qualquer imagem',async()=>{
 await expect(bankPixService.save('trainer','bank',{...candidate,payload:'invalid'})).rejects.toThrow();
 expect(mocks.upload).not.toHaveBeenCalled();expect(mocks.upsert).not.toHaveBeenCalled();
});
it('remove imagem apenas depois de salvar retorno ao QR do sistema',async()=>{
 await bankPixService.save('trainer','system',undefined,true);
 expect(mocks.upsert).toHaveBeenCalledWith({trainer_id:'trainer',mode:'system',image_path:null,payload:null});
 expect(mocks.remove).toHaveBeenCalledWith(['trainer/old.png']);
 expect(mocks.upsert.mock.invocationCallOrder[0]).toBeLessThan(mocks.remove.mock.invocationCallOrder[0]);
});
it('não permite ativar banco sem imagem e payload válidos',async()=>{
 mocks.get.mockResolvedValue({data:null,error:null});
 await expect(bankPixService.save('trainer','bank')).rejects.toThrow('Envie um QR Pix válido');
 expect(mocks.upsert).not.toHaveBeenCalled();
});
