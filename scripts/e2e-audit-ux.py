# Local Chromium E2E; ALL Supabase requests intercepted with fictitious fixtures.
# Run: npm run build; npm run preview -- --host 127.0.0.1 --port 4791
# Then: python3 scripts/e2e-catalog-search.py (requires Python playwright and /usr/bin/chromium).
# No accounts or real data are created. Screenshots are written to /tmp/foc-search-*.png.
import json, time, base64, re, os
from pathlib import Path
raw=Path('src/data/exercisesCatalog.ts').read_text()
catalog=[]
for block in raw.split('    id: ')[1:]:
 def field(name):
  m=re.search(r"    "+name+r": '([^']*)'", '    id: '+block)
  return m.group(1) if m else ''
 catalog.append({'id':field('id'),'name_pt':field('namePt'),'name_en':field('nameEn'),'muscle_group':field('muscleGroup'),'equipment':field('equipment'),'is_custom_upload':False})
from playwright.sync_api import sync_playwright
uid='11111111-1111-1111-1111-111111111111'
BASE=os.environ.get('FOC_AUDIT_URL', 'http://127.0.0.1:4791')
reviews=[]
plan={'id':'pl-test','student_id':'st-test','trainer_id':'tr-test','title':'Ficha QA','active':True,'starts_at':'2026-12-01','workout_days':[{'id':'d-test','code':'A','name':'Peito','workout_exercises':[{'id':'w-test','exercise_id':'ex-crucifixo-cabo','sets':1,'reps':'10','load_kg':20,'rest_seconds':60,'sort_order':0}]}]}
checkins=[{'id':'c-test','student_id':'st-test','workout_day_id':'d-test','workout_exercise_id':'w-test','exercise_id':'ex-crucifixo-cabo','performed_date':'2026-12-01','completed':True,'actual_load_kg':20,'actual_reps':'10','rpe':7,'student_note':'Feedback fictício','duration_seconds':1200,'created_at':'2026-12-01T12:00:00Z'}]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in [375, 1440]:
  role='personal'
  plan['workout_days'][0]['workout_exercises']=plan['workout_days'][0]['workout_exercises'][:1]
  ctx=browser.new_context(viewport={'width':width,'height':900}, service_workers='block', has_touch=True)
  user={'id':uid,'email':'qa@example.invalid','role':'authenticated','aud':'authenticated','user_metadata':{'role':role},'app_metadata':{}}
  b64=lambda x:base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
  token=b64({'alg':'HS256'})+'.'+b64({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.sig'
  session={'access_token':token,'refresh_token':'test','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer','user':user}
  profile={'id':uid,'email':user['email'],'role':role,'full_name':'Conta de verificação','birth_date':'1990-01-01','sex':'M','trainer_onboarding_completed':True}
  profile['cpf_registered']=True
  student={'id':'st-test','trainer_id':'tr-test','user_id':'qa-client','full_name':'Aluno de verificação','status':'ativo','invite_status':'ativo','lgpd_health_consent':True,'onboarding_completed':True,'birth_date':'1990-01-01','sex':'M'}
  own={**student,'id':'own','user_id':uid,'full_name':'Própria ficha QA','lgpd_health_consent':False}
  student.update({'phone':'11999990000','email':'client@example.invalid','plan_name':'','goal':'','next_assessment_due':None,'frequency_per_week':None})
  own.update({'phone':'','email':'qa@example.invalid','plan_name':'','goal':'','frequency_per_week':None})
  student_rows=[own,student]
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
    if role=='personal' and 'user_id=eq.' in url: body=None if single else []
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
   elif '/rpc/has_my_cpf' in url: body=True
   elif '/rpc/get_my_subscription_status' in url: body={'status':'cortesia','has_access':True}
   elif '/rpc/' in url: body=None
   route.fulfill(status=200,content_type='application/json',body=json.dumps(body))
  ctx.route('**/*supabase.co/**',handle)
  ctx.add_init_script('localStorage.setItem("sb-sfeqenjhqnktidqnacvg-auth-token", '+json.dumps(json.dumps(session))+');')
  page=ctx.new_page(); errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))
  page.goto(BASE+'/app/personal')
  page.get_by_role('heading',name='Painel do Personal',exact=True).wait_for()
  assert page.get_by_role('link',name='Montar treino',exact=True).is_visible()
  assert page.get_by_role('region',name='Alunos e retenção').inner_text().startswith('Ativos\n1')
  assert page.get_by_text('Consentimento LGPD pendente',exact=False).count()==0
  if width==1440:
   side=page.get_by_role('navigation',name='Navegação principal',exact=True)
   for name in ['Pagamentos','Evolução','Consultorias','Exercícios','Avaliações']:
    assert side.get_by_role('link',name=name,exact=True).is_visible()
   assert side.locator('[aria-current=page]').count()==1
  page.get_by_role('link',name='Montar treino',exact=True).click()
  page.get_by_label('Aluno',exact=True).select_option('st-test')
  search=page.get_by_label('Buscar exercício no catálogo'); search.fill('supino inclinado')
  page.get_by_role('button',name='Adicionar Supino Inclinado com Halteres',exact=True).click()
  rows=page.locator('[data-workout-item]')
  assert rows.count()==2 and 'Supino Inclinado' in rows.nth(1).inner_text()
  with page.expect_event('dialog') as dialog_info:
   page.evaluate('history.back()')
  dialog_info.value.dismiss()
  page.wait_for_url('**/app/personal/treinos?aluno=st-test')
  assert rows.count()==2
  # Unsaved link navigation cancels, then save removes the warning.
  page.once('dialog',lambda dialog: dialog.dismiss())
  page.get_by_role('navigation',name='Navegação inferior' if width<768 else 'Navegação principal',exact=True).get_by_role('link',name='Alunos',exact=True).click()
  assert '/treinos' in page.url
  page.get_by_role('button',name='Salvar ficha',exact=True).click()
  page.get_by_text('Ficha salva com sucesso',exact=True).wait_for()
  assert plan['workout_days'][0]['workout_exercises'][1]['exercise_id']=='ex-supino-inclinado-halter'
  page.get_by_role('navigation',name='Navegação inferior' if width<768 else 'Navegação principal',exact=True).get_by_role('link',name='Alunos',exact=True).click()
  try: page.get_by_role('heading',name='Alunos',exact=True).wait_for(timeout=5000)
  except Exception:
   print(page.url, page.locator('body').inner_text()[-6000:], errors, flush=True); raise
  assert page.get_by_text('Ficha salva com sucesso',exact=True).count()==0
  page.goto(BASE+'/app/personal/treinos?aluno=own')
  search=page.get_by_label('Buscar exercício no catálogo'); search.wait_for()
  assert page.get_by_role('button',name='Salvar ficha',exact=True).is_disabled()
  search.fill('elevacao')
  page.get_by_role('button',name='Adicionar Elevação Lateral',exact=False).first.wait_for()
  page.goto(BASE+'/app/personal/pagamentos')
  page.get_by_role('heading',name='Configuração do Pix').wait_for()
  assert page.get_by_label('Chave Pix',exact=True).is_visible()
  # Only own record: explicit billing exclusion and Pix still available.
  student_rows=[own]
  page.reload()
  page.get_by_text('Nenhum aluno para cobrar',exact=True).wait_for()
  assert page.get_by_text('Sua própria ficha não recebe cobranças',exact=False).is_visible()
  assert page.get_by_label('Chave Pix',exact=True).is_visible()
  student_rows=[own,student]
  page.goto(BASE+'/app/personal/evolucao')
  select=page.get_by_label('Selecionar aluno'); select.wait_for()
  assert select.input_value()=='st-test'
  page.get_by_role('region',name='Frequência mensal').wait_for()
  select.select_option('own')
  page.get_by_role('region',name='Frequência mensal').get_by_text('0 dias',exact=True).wait_for()
  page.goto(BASE+'/app/personal/alunos?novo=1')
  page.get_by_text('Detalhes (opcional)',exact=False).click()
  for field in ['st-goal','st-plan','st-freq','st-birth','st-next']:
   if page.locator('#'+field).count(): assert page.locator('#'+field).input_value()==''
  page.goto(BASE+'/app/personal/exercicios')
  page.get_by_label('Buscar exercício',exact=True).fill('supino inclinado')
  page.get_by_role('button',name='Abrir Supino Inclinado com Halteres',exact=True).click()
  modal=page.get_by_role('dialog'); modal.wait_for()
  page.wait_for_function("(() => {const r=document.querySelector('[role=dialog]').getBoundingClientRect(); return r.y>=0 && r.bottom<=innerHeight+1})()")
  box=modal.bounding_box(); assert box['y']>=0 and box['y']+box['height']<=901
  pause=modal.get_by_role('button',name='Pausar vídeo',exact=True); pause.click()
  assert modal.get_by_role('button',name='Reproduzir vídeo',exact=True).is_visible()
  assert page.locator('video').evaluate('v => v.paused')
  page.screenshot(path=f'/tmp/foc-audit-video-{width}.png')
  modal.get_by_role('button',name='Fechar',exact=True).click()
  page.goto(BASE+'/app/personal/alunos/st-test?aba=evolucao')
  page.get_by_role('tab',name=re.compile('^Evolução')).wait_for()
  assert page.get_by_role('tab',name=re.compile('^Evolução')).get_attribute('aria-selected')=='true'
  assert page.get_by_role('tablist',name='Seções da ficha').locator('[aria-selected=true]').count()==1
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.screenshot(path=f'/tmp/foc-audit-ficha-{width}.png')
  # Screenshot of the real app, with simulated data only, for the public landing.
  page.goto(BASE+'/app/personal/treinos?aluno=st-test')
  search=page.get_by_label('Buscar exercício no catálogo'); search.fill('supino')
  page.get_by_role('button',name='Adicionar Supino Inclinado com Halteres',exact=True).wait_for()
  if width==1440:
   page.set_viewport_size({'width':900,'height':1100})
   page.evaluate("localStorage.removeItem('foc_catalog_preferences:"+uid+"')")
   page.reload()
   page.get_by_label('Buscar exercício no catálogo').fill('supino')
   page.get_by_text('2 exercícios encontrados',exact=True).wait_for()
   section=page.get_by_role('region',name='Catálogo de exercícios',exact=True)
   section.screenshot(path='/tmp/foc-product-builder.png',style='body > div.fixed { visibility: hidden; }')
   page.set_viewport_size({'width':width,'height':900})
  page.screenshot(path=f'/tmp/foc-audit-builder-{width}.png')
  page.route('**/version.json', lambda route: route.fulfill(status=200,content_type='application/json',body='{'+'"build":"future-qa-version"'+'}'))
  page.reload()
  page.get_by_role('button',name='Atualizar agora',exact=True).wait_for()
  page.goto(BASE+'/')
  page.wait_for_function("document.querySelector('img[src=\"/product/workout-builder.webp\"]')?.naturalWidth > 0")
  assert len(set(' '.join(link.inner_text().split()) for link in page.locator('a[href=\"/assinar\"]').all()))==1
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.screenshot(path=f'/tmp/foc-audit-landing-{width}.png')
  assert not errors,errors
  print('PASS audit home, builder identity/save/guard, Pix, evolution, blank student, video modal, detail',width,flush=True)
  ctx.close()
 browser.close()
