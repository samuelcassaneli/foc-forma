# Real Chromium + local QR images; ALL backend calls mocked, including Storage.
import json,time,base64,os,io
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image
from playwright.sync_api import sync_playwright
BASE=os.environ.get('FOC_PIX_URL','http://127.0.0.1:4791')
OUT=Path(os.environ.get('FOC_PIX_OUT','/tmp/foc-bank-pix'));OUT.mkdir(parents=True,exist_ok=True)
FIX=Path('/tmp/foc-bank-fixtures');payloads=json.loads((FIX/'payloads.json').read_text())
uid='11111111-1111-1111-1111-111111111111'
report=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in [375,1440]:
  settings={'mode':'system','image_path':None,'payload':None};uploads={};writes=[];fail_upload=False;fail_save=False
  for role in ['personal','aluno']:
   ctx=browser.new_context(viewport={'width':width,'height':900},service_workers='block',permissions=['clipboard-read','clipboard-write'])
   user={'id':uid,'email':'qa@example.invalid','role':'authenticated','aud':'authenticated','user_metadata':{'role':role},'app_metadata':{}}
   b64=lambda x:base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
   token=b64({'alg':'HS256'})+'.'+b64({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.sig'
   session={'access_token':token,'refresh_token':'test','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer','user':user}
   profile={'id':uid,'email':user['email'],'role':role,'full_name':'Conta QA','trainer_onboarding_completed':True,'cpf_registered':True,'birth_date':'1990-01-01','sex':'M','pix_key':'alternative@example.com','pix_receiver_name':'TESTE QA'}
   student={'id':'st-test','trainer_id':'tr-test','user_id':uid,'full_name':'Aluno QA','status':'ativo','invite_status':'ativo','lgpd_health_consent':True,'onboarding_completed':True,'birth_date':'1990-01-01','sex':'M'}
   def handle(route):
    url=route.request.url;method=route.request.method;single='vnd.pgrst.object' in route.request.headers.get('accept','');body=[]
    if '/storage/v1/object/sign/' in url:
     if method=='POST':body={'signedURL':'/object/sign/bank-pix/mock.png?token=fake'}
     else:
      route.fulfill(status=200,content_type='image/png',body=next(iter(uploads.values()),(FIX/'noAmount.png').read_bytes()));return
    elif '/storage/v1/object/bank-pix/' in url and method=='POST':
     if fail_upload:route.fulfill(status=500,content_type='application/json',body='{"message":"Mock upload failure"}');return
     # Supabase sends Blob as multipart form; extract the PNG part.
     raw=route.request.post_data_buffer;start=raw.index(b'\x89PNG');end=raw.index(b'IEND',start)+8;image=raw[start:end]
     im=Image.open(io.BytesIO(image));assert im.width<600 and im.height<600,(im.width,im.height)
     assert im.getpixel((0,0))[:3]==(255,255,255)
     path=url.split('/object/bank-pix/')[1];uploads[path]=image;body={'Key':'bank-pix/'+path}
    elif '/storage/v1/object/bank-pix' in url and method=='DELETE':body=[]
    elif '/trainer_bank_pix' in url:
     if method=='POST':
      if fail_save:route.fulfill(status=500,content_type='application/json',body='{"message":"Mock save failure"}');return
      settings.update(json.loads(route.request.post_data));writes.append(dict(settings));body=settings
     else:body=settings if single else [settings]
    elif '/auth/v1/token' in url:body=session
    elif '/auth/v1/user' in url:body=user
    elif '/profile_sensitive' in url:body={'user_id':uid} if single else [{'user_id':uid}]
    elif '/profiles' in url:body=profile if single else [profile]
    elif '/student_payments' in url:body=[] if role=='personal' else [{'id':'pay-test','student_id':'st-test','trainer_id':'tr-test','description':'Mensalidade QA','amount_cents':35099,'due_date':'2026-12-20','reference_month':'2026-12','status':'pendente'}]
    elif '/rpc/list_payment_pix_details' in url:body=[{'payment_id':'pay-test','pix_key':'alternative@example.com','receiver_name':'TESTE QA','receiver_city':'CIDADE','bank_qr_mode':settings['mode'],'bank_qr_path':settings['image_path'],'bank_qr_payload':settings['payload']}]
    elif '/students' in url:body=(student if single else [student]) if role=='aluno' else (None if single else [])
    elif '/rpc/has_my_cpf' in url:body=True
    elif '/rpc/get_my_subscription_status' in url:body={'status':'cortesia','has_access':True}
    elif '/rpc/' in url:body=None
    route.fulfill(status=200,content_type='application/json',body=json.dumps(body))
   def route_all(route):
    host=urlparse(route.request.url).hostname
    if host and host.endswith('.supabase.co'):handle(route)
    elif host==urlparse(BASE).hostname:route.continue_()
    else:route.abort()
   ctx.route('**/*',route_all)
   ctx.add_init_script('localStorage.setItem("sb-sfeqenjhqnktidqnacvg-auth-token", '+json.dumps(json.dumps(session))+');')
   page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(BASE+f'/app/{role}/pagamentos')
   if role=='personal':
    upload=page.get_by_label('Imagem do QR Pix do banco');upload.wait_for()
    upload.set_input_files(str(FIX/'invalid.png'))
    page.get_by_role('alert').filter(has_text='QR Code Pix válido').wait_for()
    assert page.get_by_role('button',name='Salvar QR escolhido',exact=True).is_disabled();assert not writes and not uploads
    upload.set_input_files(str(FIX/'manual.png'))
    page.get_by_role('alert').filter(has_text='Não foi possível ler o QR Pix').wait_for()
    for label,value in [('Borda esquerda','40'),('Borda superior','40'),('Borda direita','60'),('Borda inferior','60')]:page.get_by_label(label).fill(value)
    page.get_by_role('button',name='Ler seleção',exact=True).click()
    page.get_by_text('Chave extraída do QR: bank@example.com',exact=True).wait_for()
    upload.set_input_files(str(FIX/'framed.png'))
    page.get_by_text('Chave extraída do QR: bank@example.com',exact=True).wait_for()
    page.get_by_role('button',name='Ajustar recorte',exact=True).click()
    for label,value in [('Borda esquerda','15'),('Borda superior','25'),('Borda direita','85'),('Borda inferior','75')]:page.get_by_label(label).fill(value)
    assert page.get_by_role('button',name='Salvar QR escolhido',exact=True).is_disabled()
    page.get_by_role('button',name='Ler seleção',exact=True).click()
    page.get_by_text('Chave extraída do QR: bank@example.com',exact=True).wait_for()
    fail_upload=True;page.get_by_role('button',name='Salvar QR escolhido',exact=True).click()
    page.get_by_text('Não foi possível enviar o QR. Tente novamente.',exact=True).wait_for();assert settings['mode']=='system'
    fail_upload=False;fail_save=True;page.get_by_role('button',name='Salvar QR escolhido',exact=True).click()
    page.get_by_text('Não foi possível salvar o QR. A configuração anterior foi mantida.',exact=True).wait_for();assert settings['mode']=='system'
    fail_save=False;page.get_by_role('button',name='Salvar QR escolhido',exact=True).click()
    page.get_by_text('QR salvo',exact=True).wait_for();assert settings['payload']==payloads['noAmount']
    page.reload();page.get_by_text('Chave extraída do QR: bank@example.com',exact=True).wait_for();assert page.get_by_role('radio',name='QR do banco — imagem enviada',exact=True).is_checked()
    page.evaluate('scrollTo(0,0)');page.screenshot(path=str(OUT/f'personal-{width}.png'),full_page=True)
    page.get_by_role('radio',name='QR do sistema — com valor da mensalidade',exact=True).check()
    page.get_by_role('button',name='Salvar QR escolhido',exact=True).click();page.get_by_text('QR salvo',exact=True).wait_for();assert settings['mode']=='system' and settings['payload']==payloads['noAmount']
    page.reload();page.get_by_role('radio',name='QR do banco — imagem enviada',exact=True).check();page.get_by_role('button',name='Salvar QR escolhido',exact=True).click();page.get_by_text('QR salvo',exact=True).wait_for()
   else:
    page.get_by_alt_text('QR Code Pix do banco',exact=True).wait_for()
    page.get_by_text('QR do banco sem valor. Digite o valor da mensalidade no aplicativo do banco.',exact=True).wait_for()
    assert page.get_by_label('Pix copia e cola',exact=True).input_value()==payloads['noAmount']
    for button,value in [('Copiar chave do QR do banco','bank@example.com'),('Copiar chave alternativa','alternative@example.com'),('Copiar código Pix',payloads['noAmount'])]:
     page.get_by_role('button',name=button,exact=True).click();assert page.evaluate('navigator.clipboard.readText()')==value
    page.wait_for_timeout(5500);page.evaluate('scrollTo(0,0)');page.screenshot(path=str(OUT/f'aluno-{width}.png'),full_page=True)
    for fixture in ['amount','different','dynamic']:
     settings['payload']=payloads[fixture];uploads.clear();uploads['fixture']= (FIX/f'{fixture}.png').read_bytes();page.reload();page.get_by_label('Pix copia e cola',exact=True).wait_for()
     assert page.get_by_label('Pix copia e cola',exact=True).input_value()==payloads[fixture]
     if fixture=='different':page.get_by_text('QR do banco com valor',exact=False).filter(has_text='diferente da mensalidade').wait_for()
     if fixture=='dynamic':page.get_by_text('O QR dinâmico não contém uma chave',exact=False).wait_for();assert page.get_by_label('Chave Pix do QR do banco',exact=True).count()==0
    settings['mode']='system';page.reload();page.get_by_alt_text('QR Code Pix da mensalidade',exact=True).wait_for();assert '5406350.99' in page.get_by_label('Pix copia e cola',exact=True).input_value()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),'overflow'
   assert not errors,errors
   report.append({'role':role,'width':width,'passed':True,'build':page.evaluate("async()=>({script:document.querySelector('script[type=module]').src,version:await fetch('/version.json').then(r=>r.json())})")});print('PASS',role,width,flush=True)
   ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps(report,indent=2))
