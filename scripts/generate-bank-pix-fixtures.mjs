// Entirely fictitious, local QR fixtures; no banking/network calls.
import QRCode from 'qrcode';
import { PNG } from 'pngjs';
import fs from 'node:fs';
const dir=process.argv[2] || '/tmp/foc-bank-fixtures';fs.mkdirSync(dir,{recursive:true});
const tlv=(id,v)=>id+String(v.length).padStart(2,'0')+v;
function crc(s) {let c=65535;for(const byte of Buffer.from(s)){c^=byte<<8;for(let b=0;b<8;b++)c=((c<<1)^((c&32768)?0x1021:0))&65535;}return c.toString(16).toUpperCase().padStart(4,'0');}
function payload(amount,dynamic=false){const p='000201'+(dynamic?'010212':'')+tlv('26',tlv('00','br.gov.bcb.pix')+tlv(dynamic?'25':'01',dynamic?'pix.example.com/test':'bank@example.com'))+'520400005303986'+(amount?tlv('54',amount):'')+'5802BR'+tlv('59','TESTE QA')+'6006CIDADE62070503***6304';return p+crc(p);}
const fixtures={noAmount:payload(),amount:payload('350.99'),different:payload('50.00'),dynamic:payload(null,true),invalid:'https://example.com/not-pix'};
for (const [name,data] of Object.entries(fixtures)) {
 const png=await QRCode.toBuffer(data,{width:420,margin:0,errorCorrectionLevel:'M'});
 fs.writeFileSync(`${dir}/${name}.png`,png);
 if(name==='noAmount') {
  const qr=PNG.sync.read(png), out=new PNG({width:800,height:1200});out.data.fill(242);
  for(let i=3;i<out.data.length;i+=4)out.data[i]=255;
  for(let y=0;y<420;y++)for(let x=0;x<420;x++)qr.data.copy(out.data,((y+380)*800+x+190)*4,(y*420+x)*4,(y*420+x+1)*4);
  for(let y=60;y<90;y++)for(let x=70;x<730;x++){let i=(y*800+x)*4;out.data[i]=out.data[i+1]=out.data[i+2]=60;}
  fs.writeFileSync(`${dir}/framed.png`,PNG.sync.write(out));
 }
}
const small=PNG.sync.read(await QRCode.toBuffer(fixtures.noAmount,{width:126,margin:0}));
const large=new PNG({width:4000,height:6000});large.data.fill(255);
for(let y=0;y<small.height;y++)for(let x=0;x<small.width;x++)small.data.copy(large.data,((y+2900)*4000+x+1900)*4,(y*small.width+x)*4,(y*small.width+x+1)*4);
fs.writeFileSync(`${dir}/manual.png`,PNG.sync.write(large));
fs.writeFileSync(`${dir}/payloads.json`,JSON.stringify(fixtures,null,2));
console.log('Generated 7 fictitious QR images in '+dir);
