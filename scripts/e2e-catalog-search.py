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
  student={'id':'st-test','trainer_id':'tr-test','user_id':uid,'full_name':'Aluno de verificação','status':'ativo','invite_status':'ativo','lgpd_health_consent':True,'onboarding_completed':True,'birth_date':'1990-01-01','sex':'M'}
  def handle(route):
   global plan,reviews,checkins
   url=route.request.url; single='vnd.pgrst.object' in route.request.headers.get('accept','')
   body=[]
   if '/auth/v1/token' in url: body=session
   elif '/auth/v1/user' in url: body=user
   elif '/profile_sensitive' in url: body={'user_id':uid} if single else [{'user_id':uid}]
   elif '/profiles' in url: body=profile if single else [profile]
   elif '/exercises' in url: body=catalog
   elif '/workout_plans' in url: body=[plan]
   elif '/students' in url:
    body=(student if single else [student])
    if role=='personal' and 'user_id=eq.' in url: body=None if single else []
   elif '/workout_feedback_reviews' in url: body=reviews
   elif '/workout_checkins' in url:
    body=checkins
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
  page.goto(os.environ.get('FOC_AUDIT_URL', 'http://127.0.0.1:4791')+'/app/personal/treinos?aluno=st-test')
  search=page.get_by_label('Buscar exercício no catálogo')
  search.fill('supino')
  page.get_by_text('2 exercícios encontrados',exact=True).wait_for()
  preview=page.get_by_role('button',name='Prévia de Supino Reto com Barra',exact=True)
  preview.click()
  page.wait_for_function("document.querySelector('video')?.readyState >= 2 && document.querySelector('video')?.currentTime > 0")
  assert page.locator('video').count()==1
  page.get_by_role('dialog').get_by_role('button',name='Fechar',exact=True).click()
  page.get_by_role('button',name='Adicionar Supino Reto com Barra',exact=True).click()
  assert search.input_value()=='supino'
  page.get_by_role('button',name='Adicionar Supino Inclinado com Halteres',exact=True).click()
  page.get_by_role('button',name='Favoritar Supino Reto com Barra',exact=True).click()
  search.evaluate("e => window.scrollBy(0, e.getBoundingClientRect().top - 100)")
  counter=page.get_by_role('link',name='Treino A · 3 exercícios')
  counter_box=counter.bounding_box()
  assert counter_box and 0 <= counter_box['y'] < 850, counter_box
  page.screenshot(path=f'/tmp/foc-search-{width}.png')
  page.get_by_role('button',name='Subir Supino Inclinado com Halteres',exact=True).click()
  rows=page.locator('[data-workout-item]')
  assert 'Supino Inclinado' in rows.nth(1).inner_text()
  if width==1440:
   page.get_by_role('button',name='Arrastar Supino Inclinado com Halteres',exact=True).drag_to(rows.nth(2))
   assert 'Supino Inclinado' in rows.nth(2).inner_text()
  else:
   # Real Chromium touch events exercise pointer capture and the mobile drop hit test.
   handle=page.get_by_role('button',name='Arrastar Supino Inclinado com Halteres',exact=True)
   handle.evaluate("e => window.scrollBy(0, e.getBoundingClientRect().top - 120)")
   origin=handle.bounding_box(); target=rows.nth(2).bounding_box()
   cdp=ctx.new_cdp_session(page)
   x=origin['x']+20; y=origin['y']+20
   endx=target['x']+35; endy=target['y']+35
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
   for step in range(1,11):
    cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+(endx-x)*step/10,'y':y+(endy-y)*step/10}]})
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
   assert 'Supino Inclinado' in rows.nth(2).inner_text()
  page.get_by_role('button',name='Salvar ficha',exact=True).click()
  page.get_by_text('Ficha salva com sucesso',exact=True).wait_for()
  saved=plan['workout_days'][0]['workout_exercises']
  assert saved[-1]['exercise_id']=='ex-supino-inclinado-halter'
  for position, item in enumerate(saved): item['sort_order']=position
  assert saved[0]['id']=='w-test' and saved[0]['load_kg']==20
  assert len({e['id'] for e in saved})==len(saved)
  search.fill('impossivel')
  page.get_by_text('Nenhum exercício com essa combinação').wait_for()
  page.get_by_role('button',name='Rosca',exact=True).click()
  page.get_by_role('button',name='Adicionar Rosca Direta com Barra W',exact=True).wait_for()
  page.get_by_role('button',name='Limpar busca e filtros').click()
  page.get_by_role('group',name='Grupo muscular',exact=True).get_by_role('button',name='Peito',exact=True).click()
  page.get_by_role('group',name='Equipamento',exact=True).get_by_role('button',name='Halteres',exact=True).click()
  page.get_by_text('1 exercício encontrado',exact=True).wait_for()
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
  page.reload()
  page.get_by_role('region',name='Favoritos',exact=True).wait_for()
  page.emulate_media(reduced_motion='reduce')
  assert page.locator('.foc-enter').first.evaluate("e => parseFloat(getComputedStyle(e).animationDuration)") <= 0.00001
  assert not errors,errors
  print('PASS search, video, add, favorites, filters, reorder, save; viewport',width,flush=True)
  ctx.close()
 browser.close()
