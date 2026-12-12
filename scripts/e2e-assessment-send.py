# Envio de avaliação: Chromium desktop/mobile; ALL Supabase requests intercepted with fictitious fixtures.
# Run: npm run build; npm run preview -- --host 127.0.0.1 --port 4791
# Then: python3 scripts/e2e-assessment-send.py (Python Playwright + /usr/bin/chromium).
# FOC_REVIEW_URL can point to production; APIs remain mocked. FOC_REVIEW_OUT sets evidence directory.
# FOC_REVIEW_ROLES optionally limits roles: personal,aluno,admin,public.
# No accounts or real data are created. Default evidence: /tmp/foc-review/.
import json, time, base64, re, os
from pathlib import Path
raw=Path('src/data/exercisesCatalog.ts').read_text()
catalog=[]
for block in raw.split('    id: ')[1:]:
 def field(name):
  m=re.search(r"    "+name+r": '([^']*)'", '    id: '+block)
  return m.group(1) if m else ''
 catalog.append({'id':field('id'),'name_pt':field('namePt'),'name_en':field('nameEn'),'muscle_group':field('muscleGroup'),'equipment':field('equipment'),'is_custom_upload':False,'steps_pt':['Execute o movimento de forma controlada.'],'common_mistakes_pt':['Evite compensações na postura.']})
from playwright.sync_api import sync_playwright
uid='11111111-1111-1111-1111-111111111111'
BASE=os.environ.get('FOC_REVIEW_URL', 'http://127.0.0.1:4791')
reviews=[]
assessments=[{'id':'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','student_id':'st-test','trainer_id':uid,'assessed_at':'2026-12-12','created_at':'2026-12-12T12:00:00Z','protocol':'pollock_3','weight_kg':70,'height_cm':175,'circ_waist_cm':80,'circ_hip_cm':100,'sf_chest_mm':12,'sf_abdomen_mm':20,'sf_thigh_mm':22,'bmi':22.86,'body_fat_percent':20,'fat_mass_kg':14,'lean_mass_kg':56,'waist_hip_ratio':0.8,'recommendations':'Manter acompanhamento e progressão gradual.','assessment_photos':[]}]
mail_calls=[]; writes=[]
plan={'id':'pl-test','student_id':'st-test','trainer_id':'tr-test','title':'Ficha QA','active':True,'starts_at':'2026-12-01','workout_days':[{'id':'d-test','code':'A','name':'Peito','workout_exercises':[{'id':'w-test','exercise_id':'ex-crucifixo-cabo','sets':1,'reps':'10','load_kg':20,'rest_seconds':60,'sort_order':0}]}]}
checkins=[{'id':'c-test','student_id':'st-test','workout_day_id':'d-test','workout_exercise_id':'w-test','exercise_id':'ex-crucifixo-cabo','performed_date':'2026-12-01','completed':True,'actual_load_kg':20,'actual_reps':'10','rpe':7,'student_note':'Feedback fictício','duration_seconds':1200,'created_at':'2026-12-01T12:00:00Z'}]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 report=[]
 out=Path(os.environ.get('FOC_REVIEW_OUT','/tmp/foc-review'));out.mkdir(parents=True,exist_ok=True)
 for role,width in [(r,w) for r in os.environ.get('FOC_REVIEW_ROLES','personal').split(',') for w in [375,1440]]:
  checkins=checkins[:1]
  ctx=browser.new_context(timezone_id='America/Sao_Paulo', viewport={'width':width,'height':900},service_workers='block',has_touch=width<768)
  user={'id':uid,'email':'qa@example.invalid','role':'authenticated','aud':'authenticated','user_metadata':{'role':role},'app_metadata':{}}
  b64=lambda x:base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
  token=b64({'alg':'HS256'})+'.'+b64({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.sig'
  session={'access_token':token,'refresh_token':'test','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer','user':user}
  profile={'id':uid,'email':user['email'],'role':role,'full_name':'Conta de verificação','birth_date':'1990-01-01','sex':'M','trainer_onboarding_completed':True,'created_at':'2026-12-01T12:00:00Z'}
  profile['cpf_registered']=True
  student={'id':'st-test','trainer_id':'tr-test','user_id':None,'full_name':'Aluno de verificação','status':'ativo','invite_status':'ativo','lgpd_health_consent':True,'onboarding_completed':True,'birth_date':'1990-01-01','sex':'M'}
  own={**student,'id':'own','user_id':uid,'full_name':'Própria ficha QA','lgpd_health_consent':False}
  student.update({'phone':'11999990000','email':None,'plan_name':'','goal':'','next_assessment_due':None,'frequency_per_week':None})
  own.update({'phone':'','email':'qa@example.invalid','plan_name':'','goal':'','frequency_per_week':None})
  student_rows=[student] if role=='aluno' else [own,student]
  def handle(route):
   global plan,reviews,checkins
   url=route.request.url; single='vnd.pgrst.object' in route.request.headers.get('accept','')
   body=[]
   if '/functions/v1/send-assessment-email' in url:
    payload=json.loads(route.request.post_data);mail_calls.append(payload)
    assert set(payload)=={'assessmentId','pdfBase64'}
    assert base64.b64decode(payload['pdfBase64']).startswith(b'%PDF-')
    body={'sent':True,'id':'mock'}
   elif '/assessments' in url: body=assessments
   elif '/auth/v1/token' in url: body=session
   elif '/auth/v1/user' in url: body=user
   elif '/profile_sensitive' in url: body={'user_id':uid} if single else [{'user_id':uid}]
   elif '/profiles' in url: body=profile if single else [profile]
   elif '/exercises' in url: body=catalog
   elif '/workout_plans' in url: body=[] if 'student_id=eq.own' in url else [plan]
   elif '/students' in url:
    if route.request.method=='PATCH':
     patch=json.loads(route.request.post_data);writes.append(patch);student.update(patch)
    body=(student if single else student_rows)
    if role!='aluno' and 'user_id=eq.' in url: body=None if single else []
   elif '/workout_feedback_reviews' in url: body=reviews
   elif '/workout_checkins' in url:
    body=[] if 'student_id=eq.own' in url else checkins
    if route.request.method in ['POST','PATCH']:
     item=json.loads(route.request.post_data);item.update({'id':'saved-checkin','created_at':'2026-12-12T12:00:00Z'});checkins.append(item);body=item
   elif '/rpc/review_workout_feedback' in url:
    value=json.loads(route.request.post_data);reviews=[{'student_id':value['p_student_id'],'performed_date':value['p_date'],'read_signature':value['p_signature'],'reply':value['p_reply'],'resolved':value['p_resolved'],'updated_at':'2026-12-12T12:00:00Z'}];body=None
   elif '/rpc/save_workout_plan' in url:
    value=json.loads(route.request.post_data)['p_plan'];plan.update({k:v for k,v in value.items() if k!='days'});plan['id']='pl-test';plan['workout_days']=[]
    for i,day in enumerate(value['days']):
     day['id']='d-test' if i==0 else 'd-alternative';day['workout_exercises']=day.pop('exercises');plan['workout_days'].append(day)
    body='pl-test'
   elif '/rpc/get_public_trainer_profile' in url:
    slug=json.loads(route.request.post_data)['p_slug']
    body={'id':'tr-test','full_name':'Personal QA fictício','public_slug':'qa-valido','bio':'Acompanhamento de treino para todos os níveis.','specialties':['Hipertrofia','Condicionamento'],'city':'São Paulo','service_mode':'hibrido'} if slug=='qa-valido' else None
   elif '/rpc/has_my_cpf' in url: body=True
   elif '/rpc/get_my_subscription_status' in url: body={'status':'cortesia','has_access':True}
   elif '/rpc/' in url: body=None
   route.fulfill(status=200,content_type='application/json',body=json.dumps(body))
  ctx.route('**/*', lambda route: route.continue_() if route.request.method == 'GET' and (route.request.url.startswith(BASE + '/') or route.request.url.startswith(('https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'))) else route.abort())
  ctx.route('**/*supabase.co/**',handle)
  if role!='public': ctx.add_init_script('localStorage.setItem("sb-sfeqenjhqnktidqnacvg-auth-token", '+json.dumps(json.dumps(session))+');')
  ctx.add_init_script('window.open=(url)=>{window.openedWhatsApp=url; return null;};')
  page=ctx.new_page(); errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))

  page.goto(BASE+'/app/personal/avaliacoes?aluno=st-test',wait_until='networkidle')
  page.get_by_role('button',name='Enviar por e-mail',exact=True).first.click()
  page.get_by_label('Qual o e-mail do aluno?').fill('qa@example.invalid')
  page.get_by_role('button',name='Confirmar envio',exact=True).click()
  page.get_by_text('Avaliação enviada por e-mail',exact=True).wait_for()
  assert writes[-1]['email']=='qa@example.invalid'
  page.wait_for_timeout(250)
  page.screenshot(path=str(out/f'{width}-assessment-email.png'),full_page=True)
  page.emulate_media(reduced_motion='reduce')
  page.get_by_role('button',name='Enviar por e-mail',exact=True).first.click()
  assert page.get_by_label('E-mail do aluno').input_value()=='qa@example.invalid'
  page.get_by_role('button',name='Cancelar',exact=True).click()
  page.wait_for_timeout(250)
  # Simulate supported native share; inspect the actual generated File bytes.
  page.evaluate("""() => {navigator.canShare=()=>true; navigator.share=async ({files})=>{ const file=files[0]; window.sharedPdf={type:file.type,name:file.name,header:(await file.text()).slice(0,5),size:file.size}; }; }""")
  page.get_by_role('button',name='Enviar pelo WhatsApp',exact=True).first.click()
  page.wait_for_function('window.sharedPdf?.header === "%PDF-"')
  shared=page.evaluate('window.sharedPdf'); assert shared['type']=='application/pdf' and shared['size']>1000
  # Cancel must not trigger download/fallback.
  page.evaluate("() => { navigator.share=async()=>{throw new DOMException('cancelled','AbortError')}; }")
  page.get_by_role('button',name='Enviar pelo WhatsApp',exact=True).first.click()
  page.wait_for_timeout(200)
  assert page.get_by_text('PDF baixado.',exact=False).count()==0
  page.evaluate('() => { navigator.canShare=()=>false; }')
  with page.expect_download() as download:
   page.get_by_role('button',name='Enviar pelo WhatsApp',exact=True).first.click()
  path=download.value.path(); assert Path(path).read_bytes().startswith(b'%PDF-')
  page.get_by_text('PDF baixado.',exact=False).wait_for()
  assert 'wa.me/5511999990000' in page.evaluate('window.openedWhatsApp')
  while page.get_by_role('button',name='Fechar aviso').count():
   page.get_by_role('button',name='Fechar aviso').first.click()
   page.wait_for_timeout(200)
  page.wait_for_timeout(250)
  page.screenshot(path=str(out/f'{width}-assessment-whatsapp.png'),full_page=True)
  page.goto(BASE+'/app/personal/alunos/st-test',wait_until='networkidle')
  page.get_by_role('tab',name='Avaliação',exact=False).click()
  page.get_by_role('button',name='Enviar por e-mail',exact=True).first.wait_for()
  page.get_by_role('button',name='Exportar Relatório PDF',exact=True).first.wait_for()
  overflow=page.evaluate('document.documentElement.scrollWidth > innerWidth')
  assert not overflow and not errors, (overflow,errors)
  version=page.evaluate("fetch('/version.json').then(r=>r.json())")
  report.append({'width':width,'email':True,'share':shared,'fallback':True,'studentTab':True,'errors':errors,'overflow':overflow,'version':version})
  print('PASS assessment',width,flush=True)
  ctx.close()
 browser.close()
 (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
