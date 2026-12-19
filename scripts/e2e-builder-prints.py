# Local Chromium prints of the workout builder; ALL Supabase requests intercepted with fictitious fixtures
# (Personal Teste / Ana Souza). No accounts or real data are created or read.
# Run: npm run build && npm run preview -- --host 127.0.0.1 --port 4791
# Then: python3 scripts/e2e-builder-prints.py <antes|depois> [out_dir]
import json, time, base64, re, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

TAG = sys.argv[1] if len(sys.argv) > 1 else 'depois'
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else 'prints-correcao'); OUT.mkdir(exist_ok=True)
BASE = os.environ.get('FOC_AUDIT_URL', 'http://127.0.0.1:4791')
CHROME = os.environ.get('CHROME', str(Path.home() / '.cache/ms-playwright/chromium-1260/chrome-linux64/chrome'))

raw = Path('src/data/exercisesCatalog.ts').read_text()
catalog = []
for block in raw.split('    id: ')[1:]:
    def field(name):
        m = re.search(r"    " + name + r": '([^']*)'", '    id: ' + block)
        return m.group(1) if m else ''
    catalog.append({'id': field('id'), 'name_pt': field('namePt'), 'name_en': field('nameEn'),
                    'muscle_group': field('muscleGroup'), 'equipment': field('equipment'), 'is_custom_upload': False})

uid = '11111111-1111-1111-1111-111111111111'
def wex(i, ex, sets, reps, load, rest):
    return {'id': f'w-{i}', 'exercise_id': ex, 'sets': sets, 'reps': reps, 'load_kg': load, 'rest_seconds': rest, 'sort_order': i, 'notes': ''}
def fresh_plan():
    return {'id': 'pl-ana', 'student_id': 'st-ana', 'trainer_id': uid, 'title': 'Hipertrofia — ciclo 1', 'objective': 'Ganho de massa', 'active': True,
            'starts_at': '2026-12-15', 'workout_days': [{'id': 'd-a', 'code': 'A', 'name': 'Peito e costas', 'weekday_hint': 'Segunda e quinta', 'workout_exercises': [
                wex(0, 'ex-supino-reto-barra', 4, '8-10', 40, 90),
                wex(1, 'ex-remada-curvada-barra', 4, '10-12', 35, 75),
                wex(2, 'ex-elevacao-lateral', 3, '12-15', 8, 60)]}]}

b64 = lambda x: base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
user = {'id': uid, 'email': 'personal.teste@example.invalid', 'role': 'authenticated', 'aud': 'authenticated', 'user_metadata': {'role': 'personal'}, 'app_metadata': {}}
token = b64({'alg': 'HS256'}) + '.' + b64({'sub': uid, 'exp': int(time.time()) + 3600, 'role': 'authenticated'}) + '.sig'
session = {'access_token': token, 'refresh_token': 'test', 'expires_at': int(time.time()) + 3600, 'expires_in': 3600, 'token_type': 'bearer', 'user': user}
profile = {'id': uid, 'email': user['email'], 'role': 'personal', 'full_name': 'Personal Teste', 'trainer_onboarding_completed': True, 'cpf_registered': True}
student = {'id': 'st-ana', 'trainer_id': uid, 'user_id': None, 'full_name': 'Ana Souza', 'email': 'ana.souza@example.invalid', 'status': 'ativo',
           'invite_status': 'ativo', 'lgpd_health_consent': True, 'onboarding_completed': True, 'birth_date': None, 'sex': None}

def run(width, height, shots):
    state = {'plan': fresh_plan()}
    ctx = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block', has_touch=width < 800, device_scale_factor=2 if width < 800 else 1)
    def handle(route):
        url = route.request.url; single = 'vnd.pgrst.object' in route.request.headers.get('accept', '')
        body = []
        if '/auth/v1/token' in url: body = session
        elif '/auth/v1/user' in url: body = user
        elif '/profile_sensitive' in url: body = {'user_id': uid} if single else [{'user_id': uid}]
        elif '/profiles' in url: body = profile if single else [profile]
        elif '/exercises' in url: body = catalog
        elif '/workout_plans' in url: body = [state['plan']]
        elif '/students' in url:
            body = student if single else [student]
            if 'user_id=eq.' in url: body = None if single else []
        elif '/rpc/save_workout_plan' in url:
            value = json.loads(route.request.post_data)['p_plan']; state['saved'] = value; body = 'pl-ana'
        elif '/rpc/has_my_cpf' in url: body = True
        elif '/rpc/get_my_subscription_status' in url: body = {'status': 'cortesia', 'has_access': True}
        elif '/rpc/' in url: body = None
        route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
    ctx.route('**/*supabase.co/**', handle)
    ctx.add_init_script('localStorage.setItem("sb-sfeqenjhqnktidqnacvg-auth-token", ' + json.dumps(json.dumps(session)) + ');')
    page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + '/app/personal/treinos?aluno=st-ana')
    page.locator('[data-workout-item]').first.wait_for()
    page.wait_for_timeout(700)
    shots(page, state)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
    assert not errors, errors
    ctx.close()
    return state

def load_lazy(page):
    for y in range(0, page.evaluate('document.body.scrollHeight'), 500):
        page.evaluate(f'window.scrollTo(0,{y})'); page.wait_for_timeout(120)
    page.wait_for_function("[...document.images].every(i => !i.loading || i.complete)", timeout=15000)
    page.evaluate('window.scrollTo(0,0)'); page.wait_for_timeout(300)

def montagem(page, state):
    load_lazy(page)
    page.screenshot(path=str(OUT / f'{TAG}-01-montagem-desktop.png'), full_page=True)

def edicao(page, state):
    first = page.locator('[data-workout-item]').first
    load_lazy(page)
    page.evaluate("document.getElementById('workout-order').scrollIntoView({block:'start'}); window.scrollBy(0,-70)")
    page.wait_for_timeout(500)
    page.screenshot(path=str(OUT / f'{TAG}-02-montagem-celular.png'))
    first.evaluate("e => window.scrollBy(0, e.getBoundingClientRect().top - 80)"); page.wait_for_timeout(400)
    first.screenshot(path=str(OUT / f'{TAG}-03-edicao-series-carga-intervalo.png'))

def video(page, state):
    search = page.get_by_label('Buscar exercício no catálogo')
    search.fill('agachamento livre')
    page.get_by_role('button', name='Prévia de Agachamento Livre com Barra', exact=True).click()
    page.wait_for_function("document.querySelector('video')?.readyState >= 2 && document.querySelector('video')?.currentTime > 1.5", timeout=20000)
    src = page.evaluate("document.querySelector('video').currentSrc")
    print(TAG, 'video src:', src)
    page.screenshot(path=str(OUT / f'{TAG}-05-video-agachamento-livre.png'))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    run(1440, 900, montagem)
    run(390, 844, edicao)
    run(390, 844, video)
    browser.close()
print('PASS prints', TAG)
