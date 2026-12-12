# Local Chromium E2E; ALL Supabase requests intercepted with fictitious fixtures.
# Run: npm run build; npm run preview -- --host 127.0.0.1 --port 4791
# Then: python3 scripts/e2e-continuity.py (requires Python playwright and /usr/bin/chromium).
# No accounts or real data are created. Screenshots are written to /tmp/foc-features-*.png.
import json, time, base64
from playwright.sync_api import sync_playwright
uid='11111111-1111-1111-1111-111111111111'
reviews=[]
plan={'id':'pl-test','student_id':'st-test','trainer_id':'tr-test','title':'Ficha QA','active':True,'starts_at':'2026-12-01','workout_days':[{'id':'d-test','code':'A','name':'Peito','workout_exercises':[{'id':'w-test','exercise_id':'ex-crucifixo-cabo','sets':1,'reps':'10','load_kg':20,'rest_seconds':60,'sort_order':0}]}]}
checkins=[{'id':'c-test','student_id':'st-test','workout_day_id':'d-test','workout_exercise_id':'w-test','exercise_id':'ex-crucifixo-cabo','performed_date':'2026-12-01','completed':True,'actual_load_kg':20,'actual_reps':'10','rpe':7,'student_note':'Feedback fictício','duration_seconds':1200,'created_at':'2026-12-01T12:00:00Z'}]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for role in ['personal','aluno']:
  ctx=browser.new_context(viewport={'width':390,'height':844})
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
   elif '/exercises' in url: body=[{'id':'ex-crucifixo-cabo','name_pt':'Crucifixo no Cabo (Crossover)','muscle_group':'Peito','equipment':'Cabo','media_type':'gif','media_url':'/exercises/0CXGHya.gif','exercisedb_id':'0CXGHya','is_custom_upload':False}]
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
  if role=='personal':
   page.goto('http://127.0.0.1:4791/app/personal/treinos?aluno=st-test')
   page.get_by_role('button',name='Adicionar treino alternativo').click()
   page.get_by_role('button',name='Salvar ficha do aluno').click()
   page.get_by_text('Ficha salva com sucesso',exact=True).wait_for()
   assert plan['workout_days'][1]['alternative_for_code']=='A'
   page.screenshot(path='/tmp/foc-features-builder.png')
   page.goto('http://127.0.0.1:4791/app/personal')
   page.get_by_role('button',name='Feedbacks dos treinos',exact=False).click()
   page.get_by_role('button',name='Responder',exact=True).click()
   page.get_by_label('Resposta ao aluno').fill('Resposta fictícia para QA')
   page.get_by_role('button',name='Responder e resolver').click()
   page.get_by_role('button',name='Ver resolvidos').click()
   page.get_by_role('button',name='Reabrir').wait_for()
   assert reviews[0]['resolved'] and reviews[0]['reply']=='Resposta fictícia para QA'
   page.screenshot(path='/tmp/foc-features-home.png',full_page=True)
   page.goto('http://127.0.0.1:4791/app/personal/alunos/st-test?aba=evolucao')
   page.get_by_role('region',name='Frequência mensal').wait_for()
   page.get_by_role('region',name='Evolução de cargas').wait_for()
   page.screenshot(path='/tmp/foc-features-progress.png',full_page=True)
   page.set_viewport_size({'width':1440,'height':1000})
   page.screenshot(path='/tmp/foc-features-progress-desktop.png',full_page=True)
  else:
   page.goto('http://127.0.0.1:4791/app/aluno')
   page.get_by_text('Resposta fictícia para QA',exact=True).wait_for()
   page.get_by_role('button',name='Usar treino alternativo').click()
   page.get_by_role('button',name='Voltar ao treino A').wait_for()
   page.get_by_role('button',name='Começar',exact=True).click()
   video=page.locator('video').first;video.wait_for();video.scroll_into_view_if_needed()
   page.wait_for_function("document.querySelector('video').readyState>=2")
   page.get_by_role('button',name='Marcar feita',exact=False).click()
   page.wait_for_timeout(500)
   assert checkins[-1]['workout_day_id']=='d-alternative'
   page.screenshot(path='/tmp/foc-features-student.png',full_page=True)
   page.goto('http://127.0.0.1:4791/app/aluno/evolucao')
   page.get_by_role('region',name='Frequência mensal').wait_for()
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
  assert not errors,errors
  print(role,'OK alternative, feedback, frequency, chart, zero JS errors',flush=True)
  ctx.close()
 browser.close()
