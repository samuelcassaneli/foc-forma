# All backend calls are intercepted; production runs fetch public assets only.
# FOC_MENU_URL=https://focforma.focsmart.com.br python3 scripts/e2e-more-menu.py
import base64, json, os, re, time
from playwright.sync_api import sync_playwright
BASE = os.environ.get('FOC_MENU_URL', 'http://127.0.0.1:4791')
uid = '11111111-1111-1111-1111-111111111111'
with sync_playwright() as p:
 browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
 for testing in [True, False]:
  for width, height in [(320,568), (375,667), (667,375), (1440,900)]:
   ctx = browser.new_context(viewport={'width':width,'height':height}, service_workers='block', has_touch=width<768)
   user = {'id':uid,'email':'qa@example.invalid','role':'authenticated','aud':'authenticated','user_metadata':{},'app_metadata':{}}
   b64 = lambda x: base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
   token = b64({'alg':'HS256'})+'.'+b64({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.sig'
   session = {'access_token':token,'refresh_token':'test','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer','user':user}
   profile = {'id':uid,'email':user['email'],'role':'admin' if testing else 'personal','full_name':'Conta QA fictícia','trainer_onboarding_completed':True,'cpf_registered':True}
   target = {'id':'tr-test','role':'personal','fullName':'Personal de verificação com nome longo','email':'personal@example.invalid','trainerOnboardingCompleted':True,'cpfRegistered':True}
   def handle(route):
    url = route.request.url
    single = 'vnd.pgrst.object' in route.request.headers.get('accept','')
    body = []
    if '/auth/v1/user' in url: body = user
    elif '/auth/v1/token' in url: body = session
    elif '/profiles' in url: body = profile if single else [profile]
    elif '/profile_sensitive' in url: body = {'user_id':uid} if single else [{'user_id':uid}]
    elif '/students' in url: body = None if single else []
    elif '/rpc/has_my_cpf' in url: body = True
    elif '/rpc/get_my_subscription_status' in url: body = {'status':'cortesia','has_access':True}
    elif '/rpc/' in url: body = None
    route.fulfill(status=200,content_type='application/json',body=json.dumps(body))
   ctx.route('**/*', lambda route: route.continue_() if route.request.method == 'GET' and (route.request.url.startswith(BASE + '/') or route.request.url.startswith(('https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'))) else route.abort())
   ctx.route('**/*supabase.co/**',handle)
   init = 'localStorage.setItem("sb-sfeqenjhqnktidqnacvg-auth-token", '+json.dumps(json.dumps(session))+');'
   if testing: init += 'sessionStorage.setItem("foc_view_as", '+json.dumps(json.dumps(target))+');'
   ctx.add_init_script(init)
   page=ctx.new_page(); errors=[]
   page.on('pageerror',lambda e: errors.append(str(e)))
   page.goto(BASE+'/app/personal')
   try:
    page.get_by_role('heading',name='Painel do Personal',exact=True).wait_for(timeout=15000)
   except Exception:
    print(page.url, page.locator('body').inner_text(), errors, flush=True)
    raise
   page.get_by_role('button',name='Mais',exact=True).click()
   menu=page.get_by_role('navigation',name='Menu completo' if width<768 else 'Navegação principal',exact=True)
   menu.wait_for();page.wait_for_timeout(240)
   page.screenshot(path=f'/tmp/foc-menu-{width}-{testing}.png')
   if width < 768:
    scroll = page.get_by_label('Seções do menu',exact=True)
    assert scroll.evaluate('e => e.scrollHeight > e.clientHeight'), 'scroll region missing'
    box = scroll.bounding_box()
    cdp = ctx.new_cdp_session(page)
    x = box['x'] + box['width']/2
    y = box['y'] + box['height'] - 20
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    for step in range(1,9):
     cdp.send('Input.dispatchTouchEvent', {'type':'touchMove','touchPoints':[{'x':x,'y':y-step*12}]})
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
    page.wait_for_function("document.querySelector('[aria-label=\"Seções do menu\"]').scrollTop > 0")
   # Every link must be reachable, unobscured and >=44px in both dimensions.
   for link in menu.get_by_role('link').all():
    link.scroll_into_view_if_needed()
    box=link.bounding_box()
    assert box['height']>=44 and box['width']>=44, (link.inner_text(),box)
    assert link.evaluate('e => {const r=e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}'), 'Obscured: '+link.inner_text()
   page.screenshot(path=f'/tmp/foc-menu-bottom-{width}-{testing}.png')
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
   logout=page.get_by_role('button',name='Sair da conta',exact=True)
   back=page.get_by_role('button',name='Voltar ao admin',exact=True)
   assert logout.count()==(0 if testing else 1), 'duplicate/incorrect logout'
   if testing:
    assert back.count()==1
    back.click()
    page.get_by_role('heading',name=re.compile('Painel do Dono')).wait_for()
    assert page.evaluate('sessionStorage.getItem("foc_view_as")') is None
   else:
    menu.get_by_role('link',name='Evolução',exact=True).click()
    page.wait_for_url('**/app/personal/evolucao')
    if width<768:
     assert page.get_by_role('navigation',name='Menu completo',exact=True).count()==0
     page.get_by_role('button',name='Mais',exact=True).click()
    page.get_by_role('button',name='Sair da conta',exact=True).click()
    page.wait_for_url('**/app/entrar')
   assert not errors, errors
   print('PASS menu',width,height,'viewAs',testing,flush=True)
   ctx.close()
 browser.close()
