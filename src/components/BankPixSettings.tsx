import { useEffect, useRef, useState } from 'react';
import { bankPixService, type BankPixSettings as Settings } from '../services/bankPixService';
import { decodePixImage, loadPixImage, type BankPixImage } from '../lib/bankPixImage';
import { parseBankPix } from '../domain/bankPix';
import { Button, Card } from './ui';
import { useToast } from './ToastProvider';

export function BankPixSettings({trainerId,onSaved}:{trainerId:string;onSaved:()=>void}) {
  const toast=useToast();
  const [saved,setSaved]=useState<Settings>();
  const [mode,setMode]=useState<'system'|'bank'>('system');
  const [source,setSource]=useState<HTMLImageElement>();
  const [sourcePreview,setSourcePreview]=useState('');
  const [candidate,setCandidate]=useState<BankPixImage>();
  const [preview,setPreview]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [invalid,setInvalid]=useState(false);
  const [remove,setRemove]=useState(false);
  const [manual,setManual]=useState(false);
  const [box,setBox]=useState({left:0,top:0,right:100,bottom:100});
  const sequence=useRef(0);
  useEffect(()=>{let active=true;bankPixService.get(trainerId).then(async value=>{
    if (!active) return;setSaved(value);setMode(value.mode);
    if(value.image_path) {try {const url=await bankPixService.imageUrl(value.image_path);if(active)setPreview(url);}catch{if(active)setError('Não foi possível carregar a prévia. A configuração salva foi mantida.');}}
  }).catch(e=>{if(active)setError(e.message);});return()=>{active=false;sequence.current++;};},[trainerId]);
  const scan=async(image:HTMLImageElement,manualCrop=false)=>{
    const id=++sequence.current;setBusy(true);setCandidate(undefined);setInvalid(true);setError('');
    try {
      const result=await decodePixImage(image,manualCrop?{x:image.width*box.left/100,y:image.height*box.top/100,width:image.width*(box.right-box.left)/100,height:image.height*(box.bottom-box.top)/100}:undefined);
      if(id!==sequence.current)return;
      setCandidate(result);setInvalid(false);setRemove(false);setMode('bank');setManual(false);
    }catch(e){if(id===sequence.current){setError((e as Error).message);setManual(true);}}
    finally{if(id===sequence.current)setBusy(false);}
  };
  const details= candidate || (!remove && saved?.payload ? (()=>{try{return parseBankPix(saved.payload);}catch{return undefined;}})():undefined);
  return <Card className="space-y-4 p-5">
    <h2 className="font-display text-lg font-bold">QR Code que o aluno vê</h2>
    <p className="text-sm text-ink-secondary">O QR do sistema inclui o valor da mensalidade. O QR do banco mantém os dados originais e pode pedir que o aluno digite o valor.</p>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {!saved ? <Button type="button" onClick={()=>{setError('');bankPixService.get(trainerId).then(v=>{setSaved(v);setMode(v.mode);}).catch(e=>setError(e.message));}}>Carregar configuração do QR</Button> : <>
    <fieldset disabled={busy} className="space-y-2">
      <legend className="sr-only">Tipo de QR Code</legend>
      <label className="flex min-h-11 items-center gap-2"><input type="radio" name="qr-mode" checked={mode==='system'} onChange={()=>setMode('system')} /> QR do sistema — com valor da mensalidade</label>
      <label className="flex min-h-11 items-center gap-2"><input type="radio" name="qr-mode" checked={mode==='bank'} onChange={()=>setMode('bank')} /> QR do banco — imagem enviada</label>
      <label className="block space-y-2 text-sm">Imagem do QR Pix do banco
        <input type="file" accept="image/png,image/jpeg,image/webp" className="block w-full min-w-0 text-sm" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value='';if(!file)return;
          setBusy(true);setInvalid(true);setCandidate(undefined);setSource(undefined);setSourcePreview('');setError('');
          try {const img=await loadPixImage(file);setSource(img); const c=document.createElement('canvas');const s=Math.min(1,1000/img.width);c.width=img.width*s;c.height=img.height*s;c.getContext('2d')!.drawImage(img,0,0,c.width,c.height);setSourcePreview(c.toDataURL());setBox({left:0,top:0,right:100,bottom:100});await scan(img);}
          catch(err){setError((err as Error).message);setBusy(false);}
        }} />
      </label>
    </fieldset>
    <p className="text-xs text-ink-secondary">PNG, JPG ou WebP, até 8 MB. Somente o QR recortado é enviado; o print completo fica no seu aparelho.</p>
    {source && <Button type="button" disabled={busy} onClick={()=>setManual(!manual)}>Ajustar recorte</Button>}
    {source && manual && <div className="space-y-3">
      <p className="text-sm">Ajuste as quatro bordas para selecionar o QR inteiro. Depois toque em Ler seleção.</p>
      <div className="relative mx-auto max-w-sm"><img src={sourcePreview} alt="Imagem original para selecionar o QR" className="w-full" /><div className="pointer-events-none absolute border-2 border-cyan-600" style={{left:box.left+'%',top:box.top+'%',right:(100-box.right)+'%',bottom:(100-box.bottom)+'%'}} /></div>
      {(['left','top','right','bottom'] as const).map((side,i)=><label key={side} className="block text-sm">{['Borda esquerda','Borda superior','Borda direita','Borda inferior'][i]}<input className="block min-h-11 w-full" type="range" min={0} max={100} value={box[side]} onChange={e=>{setBox({...box,[side]:Number(e.target.value)});setInvalid(true);setCandidate(undefined);}} /></label>)}
      <Button type="button" disabled={busy || box.right<=box.left || box.bottom<=box.top} onClick={()=>scan(source,true)}>Ler seleção</Button>
    </div>}
    {!remove && (candidate?.preview || preview) && <img src={candidate?.preview || preview} alt="Prévia do QR Pix recortado" className="mx-auto w-60 max-w-full" />}
    {details && <div className="space-y-1 text-sm break-words"><p>{details.key?`Chave extraída do QR: ${details.key}`:'QR dinâmico: a chave não está incluída na imagem. Cadastre uma chave alternativa acima para permitir pagamento manual.'}</p><p>{details.amountCents?`Valor no QR do banco: ${(details.amountCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}. Ele não acompanha mudanças na mensalidade.`:details.kind==='dynamic'?'O valor é definido pelo banco. A cobrança pode expirar.':'QR sem valor: o aluno deverá digitar o valor da mensalidade.'}</p></div>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={busy || invalid || (mode==='bank' && (!details || remove))} variant="primary" onClick={async()=>{
        setBusy(true);setError('');try {const value=await bankPixService.save(trainerId,mode,candidate,remove);setSaved(value);setPreview(value.image_path?(candidate?.preview || preview):'');setCandidate(undefined);setSource(undefined);setSourcePreview('');toast.success('QR salvo');onSaved();}catch(e){setError((e as Error).message);}finally{setBusy(false);}
      }}>{busy?'Processando...':'Salvar QR escolhido'}</Button>
      {invalid && <Button type="button" disabled={busy} onClick={()=>{sequence.current++;setCandidate(undefined);setSource(undefined);setSourcePreview('');setInvalid(false);setRemove(false);setMode(saved.mode);setError('');}}>Descartar tentativa</Button>}
      {(source || saved.image_path) && <Button type="button" disabled={busy} onClick={()=>{sequence.current++;setCandidate(undefined);setSource(undefined);setSourcePreview('');setRemove(true);setInvalid(false);setMode('system');setError('');}}>Remover imagem e usar QR do sistema</Button>}
    </div>
    </>}
  </Card>;
}
