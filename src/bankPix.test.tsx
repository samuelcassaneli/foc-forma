import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BankPixSettings } from './components/BankPixSettings';
import { PaymentPixPanel } from './components/PaymentPixPanel';
import { ToastProvider } from './components/ToastProvider';
import { bankPixService } from './services/bankPixService';
import { buildPixPayload } from './domain/pix';
import { loadPixImage } from './lib/bankPixImage';
vi.mock('./services/bankPixService',()=>({bankPixService:{get:vi.fn(),save:vi.fn(),imageUrl:vi.fn()}}));
vi.mock('./lib/bankPixImage',()=>({loadPixImage:vi.fn(),decodePixImage:vi.fn()}));
const payload=buildPixPayload({key:'bank@example.com',receiver:'BANCO QA',amountCents:5000});
beforeEach(()=>{
  vi.mocked(bankPixService.get).mockResolvedValue({mode:'system',image_path:null,payload:null});
  vi.mocked(bankPixService.imageUrl).mockResolvedValue('https://example.invalid/qr.png');
  vi.mocked(bankPixService.save).mockResolvedValue({mode:'system',image_path:null,payload:null});
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('bloqueia salvar imagem não decodificável e permite descartar tentativa',async()=>{
  vi.mocked(loadPixImage).mockRejectedValue(new Error('Imagem inválida'));
  render(<ToastProvider><BankPixSettings trainerId="trainer" onSaved={()=>{}} /></ToastProvider>);
  const input=await screen.findByLabelText('Imagem do QR Pix do banco');
  fireEvent.change(input,{target:{files:[new File(['bad'],'bad.png',{type:'image/png'})]}});
  await screen.findByText('Imagem inválida');
  expect(screen.getByRole('button',{name:'Salvar QR escolhido'})).toBeDisabled();
  expect(bankPixService.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Descartar tentativa'}));
  expect(screen.getByRole('button',{name:'Salvar QR escolhido'})).toBeEnabled();
});
it('mantém QR atual e mostra erro ao falhar a gravação',async()=>{
  vi.mocked(bankPixService.get).mockResolvedValue({mode:'bank',image_path:'trainer/qr.png',payload});
  vi.mocked(bankPixService.save).mockRejectedValue(new Error('Falha ao gravar'));
  render(<ToastProvider><BankPixSettings trainerId="trainer" onSaved={()=>{}} /></ToastProvider>);
  fireEvent.click(await screen.findByRole('radio',{name:/QR do sistema/}));
  fireEvent.click(screen.getByRole('button',{name:'Salvar QR escolhido'}));
  await screen.findByText('Falha ao gravar');
  expect(screen.getByAltText('Prévia do QR Pix recortado')).toBeVisible();
});
it('mostra imagem original armazenada, chave extraída, alternativa e alerta de valor diferente',async()=>{
  render(<ToastProvider><PaymentPixPanel payment={{id:'p',trainerId:'t',studentId:'s',referenceMonth:'2026-12',description:'QA',amountCents:35099,dueDate:'2026-12-20',status:'pendente',createdAt:'',pixKey:'alternative@example.com',bankQrMode:'bank',bankQrPath:'t/qr.png',bankQrPayload:payload}} /></ToastProvider>);
  await waitFor(()=>expect(screen.getByAltText('QR Code Pix do banco')).toHaveAttribute('src','https://example.invalid/qr.png'));
  expect(screen.getByLabelText('Pix copia e cola')).toHaveValue(payload);
  expect(screen.getByLabelText('Chave Pix do QR do banco')).toHaveValue('bank@example.com');
  expect(screen.getByText(/Chave alternativa do personal/)).toHaveTextContent('alternative@example.com');
  expect(screen.getByText(/diferente da mensalidade/)).toBeVisible();
});
it('rejeita payload armazenado corrompido e não pede URL assinada',()=>{
  render(<ToastProvider><PaymentPixPanel payment={{id:'p',trainerId:'t',studentId:'s',referenceMonth:'2026-12',description:'QA',amountCents:35099,dueDate:'2026-12-20',status:'pendente',createdAt:'',bankQrMode:'bank',bankQrPath:'t/qr.png',bankQrPayload:'bad'}} /></ToastProvider>);
  expect(screen.queryByLabelText('Pix copia e cola')).toBeNull();
  expect(bankPixService.imageUrl).not.toHaveBeenCalled();
});
