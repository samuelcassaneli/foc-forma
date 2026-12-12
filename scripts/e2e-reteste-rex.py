# Reteste Rex: Chromium desktop/mobile; ALL Supabase requests intercepted with fictitious fixtures.
# Run: npm run build; npm run preview -- --host 127.0.0.1 --port 4791
# Then: python3 scripts/e2e-review-all.py (Python Playwright + /usr/bin/chromium).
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
  student={'id':'st-test','trainer_id':'tr-test','user_id':uid if role=='aluno' else 'qa-client','full_name':'Aluno de verificação','status':'ativo','invite_status':'ativo','lgpd_health_consent':True,'onboarding_completed':True,'birth_date':'1990-01-01','sex':'M'}
  own={**student,'id':'own','user_id':uid,'full_name':'Própria ficha QA','lgpd_health_consent':False}
  student.update({'phone':'11999990000','email':'client@example.invalid','plan_name':'','goal':'','next_assessment_due':None,'frequency_per_week':None})
  own.update({'phone':'','email':'qa@example.invalid','plan_name':'','goal':'','frequency_per_week':None})
  student_rows=[student] if role=='aluno' else [own,student]
  def handle(route):
   global plan,reviews,checkins
   url=route.request.url; single='vnd.pgrst.object' in route.request.headers.get('accept','')
   body=[]
   if '/auth/v1/token' in url: body=session
   elif '/auth/v1/user' in url: body=user
   elif '/profile_sensitive' in url: body={'user_id':uid} if single else [{'user_id':uid}]
   elif '/profiles' in url: body=profile if single else [profile]
   elif '/exercises' in url: body=catalog
   elif '/workout_plans' in url: body=[] if 'student_id=eq.own' in url else [plan]
   elif '/students' in url:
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
  mode=os.environ.get('FOC_FULLSCREEN_MODE', 'native')
  if mode=='unsupported': ctx.add_init_script('Element.prototype.requestFullscreen = undefined')
  if mode=='rejected': ctx.add_init_script("Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('Fullscreen blocked for QA'))")
  page=ctx.new_page(); errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))

  paths = {
   'personal':['','/treinos?aluno=st-test','/exercicios','/evolucao','/pagamentos'],
   'aluno':['','/avaliacoes','/evolucao','/pagamentos','/comunidade','/em-casa','/consultorias','/privacidade','/senha'],
   'admin':['','/senha'],
   'public':['/','/assinar','/app/entrar','/app/cadastro','/app/redefinir-senha','/app/personais','/app/p/qa-valido','/app/p/qa-inexistente','/app/convite/qa-invalido']
  }[role]
  for suffix in paths:
   path=suffix if role=='public' else '/app/'+role+suffix
   page.goto(BASE+path,wait_until='domcontentloaded');page.wait_for_timeout(800)
   page.locator('h1').first.wait_for()
   if path=='/app/redefinir-senha': page.get_by_role('link',name='Pedir novo link',exact=True).wait_for(timeout=20000)
   overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth')
   unnamed=page.locator('button').evaluate_all("els=>els.filter(e=>e.getClientRects().length&&!e.textContent.trim()&&!e.getAttribute('aria-label')&&!e.getAttribute('title')).length")
   name=re.sub('[^a-zA-Z0-9]+','-',path).strip('-') or 'landing'
   page.screenshot(path=str(out/f'{width}-{name}.png'),full_page=True)
   report.append({'role':role,'width':width,'path':path,'overflow':overflow,'unnamedButtons':unnamed,'errors':errors.copy(),'heading':page.locator('h1').all_text_contents()})
   if overflow: print('OVERFLOW',width,path,flush=True)
   if errors: print('JS ERROR',width,path,errors,flush=True)
   # Inspect every tab on the admin and student detail screens.
   if (role=='admin' and suffix=='') or (role=='personal' and suffix=='/alunos/st-test'):
    for i in range(page.get_by_role('tab').count()):
     page.get_by_role('tab').nth(i).click();page.wait_for_timeout(200)
     page.screenshot(path=str(out/f'{width}-{name}-tab-{i}.png'),full_page=True)
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,i)
   if role=='personal' and suffix=='/pagamentos':
    active=page.locator('a[aria-current=page]')
    assert active.count()>0
    assert all('/pagamentos' in href for href in active.evaluate_all('(els)=>els.map(e=>e.getAttribute("href"))'))
   if role=='personal' and suffix=='/treinos?aluno=st-test':
    assert page.get_by_text(re.compile(r'\b1 exercícios\b')).count()==0
    page.get_by_role('button',name='Ver animação',exact=True).first.click()
    page.get_by_role('dialog').wait_for()
    page.get_by_role('dialog').get_by_role('button',name='Fechar',exact=True).click()
    page.wait_for_function("!document.getElementById('root').inert")
   if role=='personal' and suffix in ['/treinos?aluno=st-test','/exercicios']:
    builder='/treinos' in suffix
    query=page.get_by_label('Buscar exercício no catálogo' if builder else 'Buscar exercício',exact=True)
    query.fill('supino inclinado')
    thumb=page.get_by_role('button',name=('Prévia de ' if builder else 'Abrir ')+'Supino Inclinado com Halteres',exact=True)
    thumb.scroll_into_view_if_needed();y=page.evaluate('scrollY');thumb.click()
    modal=page.get_by_role('dialog');modal.wait_for()
    if mode=='native': page.wait_for_function("document.fullscreenElement === document.querySelector('[role=dialog]')")
    else: assert page.evaluate('document.fullscreenElement === null')
    page.wait_for_function("getComputedStyle(document.querySelector('[role=dialog]')).transform === 'none'")
    for _ in range(10):
     page.keyboard.press('Tab')
     assert modal.evaluate('el=>el.contains(document.activeElement) && document.activeElement.getClientRects().length>0')
    box=modal.bounding_box();assert box['width']==width and box['height']==900,box
    video=modal.locator('video');video.wait_for()
    page.wait_for_function("document.querySelector('[role=dialog] video')?.readyState>=2")
    bounds=video.bounding_box()
    assert bounds['x']>=0 and bounds['y']>=0 and bounds['x']+bounds['width']<=width and bounds['y']+bounds['height']<=900,bounds
    assert video.evaluate('v=>getComputedStyle(v).objectFit')=='contain'
    for button in modal.get_by_role('button').all():
     if button.is_visible():
      b=button.bounding_box()
      assert b['y']>=0 and b['y']+b['height']<=900,b
    assert modal.evaluate('el=>el.contains(document.elementFromPoint(10,450))')
    modal.get_by_role('button',name='Pausar vídeo',exact=True).click()
    assert video.evaluate('v=>v.paused')
    modal.get_by_role('button',name='Reproduzir vídeo',exact=True).click()
    page.wait_for_function("!document.querySelector('[role=dialog] video').paused")
    page.screenshot(path=str(out/f'{width}-{name}-fullscreen.png'))
    if width<768:
     modal.get_by_role('button',name='Passo a passo e orientações',exact=True).click()
     modal.get_by_role('heading',name='Passo a passo',exact=True).wait_for()
     modal.get_by_role('button',name='Voltar ao vídeo',exact=True).click()
    modal.get_by_role('button',name='Lento',exact=True).click()
    assert video.evaluate('v=>v.playbackRate')==0.5
    modal.get_by_role('button',name='Normal',exact=True).click()
    assert video.evaluate('v=>v.playbackRate')==1
    modal.get_by_role('button',name='Ver cadência',exact=True).click()
    assert modal.get_by_role('button',name='Ocultar cadência',exact=True).get_attribute('aria-pressed')=='true'
    modal.get_by_role('button',name='Ocultar cadência',exact=True).click()
    native=modal.get_by_role('button',name='Mostrar barras do navegador',exact=True)
    if native.count():
     native.click();page.wait_for_function('!document.fullscreenElement')
     modal.get_by_role('button',name='Ocultar barras do navegador',exact=True).click()
     page.wait_for_function("document.fullscreenElement === document.querySelector('[role=dialog]')")
    modal.get_by_role('button',name='Fechar',exact=True).click()
    page.wait_for_function("!document.getElementById('root').inert")
    assert thumb.evaluate('e=>document.activeElement===e')
    assert query.input_value()=='supino inclinado'
    assert abs(page.evaluate('scrollY')-y)<3,(y,page.evaluate('scrollY'))
    assert page.evaluate('document.fullscreenElement === null')
    thumb.click()
    if mode=='native': page.wait_for_function("document.fullscreenElement === document.querySelector('[role=dialog]')")
    page.keyboard.press('Escape')
    page.wait_for_function("!document.querySelector('[role=dialog]')")
   if role=='aluno' and suffix=='':
    page.get_by_role('button',name='Começar',exact=True).click()
    page.get_by_role('button',name='Marcar feita',exact=False).first.click()
    page.get_by_role('button',name='Concluir treino',exact=True).click()
    page.get_by_text('Treino concluído',exact=False).first.wait_for()
    page.screenshot(path=str(out/f'{width}-aluno-treino-concluido.png'),full_page=True)
   print('CHECK',role,width,path,flush=True)
  if role=='personal':
   for own_kind in ['linked','legacy']:
    own['user_id']=uid if own_kind=='linked' else None
    student_rows=[own]
    page.goto(BASE+'/app/personal')
    page.get_by_text('Cadastre seu primeiro aluno',exact=True).wait_for()
    assert page.get_by_role('region',name='Alunos e retenção').count()==0
    assert page.get_by_text('Consentimento LGPD pendente',exact=False).count()==0
    assert page.get_by_text('1 ainda não treinou',exact=False).count()==0
    page.screenshot(path=str(out/f'{width}-home-only-self-{own_kind}.png'),full_page=True)
   student_rows=[own,student]
   page.goto(BASE+'/app/personal/treinos?aluno=st-test')
   page.get_by_label('Buscar exercício no catálogo').wait_for()
   if width<768: page.get_by_role('button',name='Mais',exact=True).click()
   page.locator('a[href="/app/personal/pagamentos"]:visible').first.click()
   page.wait_for_url('**/app/personal/pagamentos')
   assert page.locator('a[aria-current=page]').count()>0
   assert page.locator('a[href="/app/personal/treinos"][aria-current=page]').count()==0
  (out/f'build-{width}.json').write_text(json.dumps(page.evaluate("async()=>({scripts:[...document.scripts].map(s=>s.src).filter(Boolean),version:await fetch('/version.json',{cache:'no-store'}).then(r=>r.json())})"),indent=2))
  ctx.close()
 (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
 browser.close()
 assert all(not r['overflow'] and not r['errors'] and not r['unnamedButtons'] for r in report), 'See report.json'
 print('PASS',len(report),'route/viewport combinations',flush=True)
