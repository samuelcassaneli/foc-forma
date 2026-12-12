# Chromium E2E; ALL Supabase requests intercepted with fictitious fixtures.
# FOC_PIX_URL may point to production: only public assets are fetched there.
# Run: npm run build; npm run preview -- --host 127.0.0.1 --port 4791
# Then: python3 scripts/e2e-payments-pix.py (requires Python playwright and /usr/bin/chromium).
# No accounts or real data are created. Screenshots are written to /tmp/foc-pix-*.png.
import json, time, base64, os
BASE=os.environ.get("FOC_PIX_URL", "http://127.0.0.1:4791")
from playwright.sync_api import sync_playwright
uid='11111111-1111-1111-1111-111111111111'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for role in ['personal','aluno']:
  ctx=browser.new_context(viewport={'width':375,'height':844}, service_workers='block', permissions=['clipboard-read','clipboard-write'])
  user={'id':uid,'email':'qa@example.invalid','role':'authenticated','aud':'authenticated','user_metadata':{'role':role},'app_metadata':{}}
  b64=lambda x:base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
  token=b64({'alg':'HS256'})+'.'+b64({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.sig'
  session={'access_token':token,'refresh_token':'test','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer','user':user}
  profile={'id':uid,'email':user['email'],'role':role,'full_name':'Conta de verificação','birth_date':'1990-01-01','sex':'M','trainer_onboarding_completed':True}
  profile['cpf_registered']=True
  student={'id':'st-test','trainer_id':'tr-test','user_id':uid,'full_name':'Aluno de verificação','status':'ativo','invite_status':'ativo','lgpd_health_consent':True,'onboarding_completed':True,'birth_date':'1990-01-01','sex':'M'}
  def handle(route):
   url=route.request.url; single='vnd.pgrst.object' in route.request.headers.get('accept','')
   body=[]
   if '/auth/v1/token' in url: body=session
   elif '/auth/v1/user' in url: body=user
   elif '/profile_sensitive' in url: body={'user_id':uid} if single else [{'user_id':uid}]
   elif '/profiles' in url:
    if route.request.method=='PATCH': profile.update(json.loads(route.request.post_data))
    body=profile if single else [profile]
   elif '/student_payments' in url:
    body=[] if role=='personal' else [{'id':'pay-test','student_id':'st-test','trainer_id':'tr-test','description':'Mensalidade QA','amount_cents':35099,'due_date':'2026-12-20','reference_month':'2026-12','status':'pendente','pix_key':'qa@example.com'}]
   elif '/rpc/list_payment_pix_details' in url: body=[{'payment_id':'pay-test','pix_key':'qa@example.com','receiver_name':'QA Recebedor','receiver_city':'SAO PAULO'}]
   elif '/students' in url:
    body=(student if single else [student]) if role=='aluno' else (None if single else [])
    if role=='personal' and 'user_id=eq.' in url: body=None if single else []
   elif '/rpc/has_my_cpf' in url: body=True
   elif '/rpc/get_my_subscription_status' in url: body={'status':'cortesia','has_access':True}
   elif '/rpc/' in url: body=None
   route.fulfill(status=200,content_type='application/json',body=json.dumps(body))
  ctx.route('**/*supabase.co/**',handle)
  ctx.add_init_script('localStorage.setItem("sb-sfeqenjhqnktidqnacvg-auth-token", '+json.dumps(json.dumps(session))+');')
  page=ctx.new_page(); errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))
  if role=='personal':
   page.goto(BASE+'/app/personal/pagamentos')
   page.get_by_text('Nenhum aluno cadastrado para controle financeiro',exact=True).wait_for()
   page.get_by_label('Chave Pix',exact=True).fill('qa@example.com')
   page.get_by_label('Nome do recebedor',exact=True).fill('QA Recebedor')
   page.get_by_role('button',name='Salvar Pix',exact=True).click()
   page.get_by_text('Pix salvo',exact=True).wait_for()
   assert profile['pix_key']=='qa@example.com' and profile['pix_receiver_name']=='QA Recebedor'
   page.reload()
   page.get_by_label('Chave Pix',exact=True).wait_for()
   assert page.get_by_label('Chave Pix',exact=True).input_value()=='qa@example.com'
   page.get_by_text('Recebido no mês',exact=True).wait_for()
  else:
   page.goto(BASE+'/app/aluno/pagamentos')
   page.get_by_alt_text('QR Code Pix da mensalidade').wait_for()
   code=page.get_by_label('Pix copia e cola').input_value()
   assert '5406350.99' in code and 'br.gov.bcb.pix' in code
   page.get_by_role('button',name='Copiar código Pix',exact=True).click()
   assert page.evaluate('navigator.clipboard.readText()')==code
   page.get_by_role('button',name='Copiar chave Pix',exact=True).click()
   assert page.evaluate('navigator.clipboard.readText()')=='qa@example.com'
   page.get_by_alt_text('QR Code Pix da mensalidade').screenshot(path='/tmp/foc-pix-qr.png')
  for width in [375, 844, 1440]:
   page.set_viewport_size({'width':width,'height':900})
   page.screenshot(path=f'/tmp/foc-pix-{role}-{width}.png',full_page=True)
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
  assert not errors, errors
  print('PASS',role,'Pix, 375/844/1440px; no JS errors; all backend requests mocked',flush=True)
  ctx.close()
 browser.close()
