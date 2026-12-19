# Prints of the guided workout wizard; ALL Supabase requests intercepted with fictitious fixtures
# (Personal Teste / Ana Souza). No accounts or real data are created or read.
# Run: npm run build && npm run preview -- --host 127.0.0.1 --port 4791
# Then: python3 scripts/e2e-wizard-prints.py [out_dir]
import json, time, base64, re, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else 'prints-guiado'); OUT.mkdir(exist_ok=True)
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
def existing_plan():
    return {'id': 'pl-ana', 'student_id': 'st-ana', 'trainer_id': uid, 'title': 'Hipertrofia — ciclo 1', 'objective': 'Ganho de massa', 'active': True,
            'starts_at': '2026-12-15', 'workout_days': [
                {'id': 'd-a', 'code': 'A', 'name': 'Peito e costas', 'weekday_hint': 'Segunda e quinta', 'workout_exercises': [
                    wex(0, 'ex-supino-reto-barra', 4, '8-10', 40, 90),
                    wex(1, 'ex-remada-curvada-barra', 4, '10-12', 35, 75),
                    wex(2, 'ex-elevacao-lateral', 3, '12-15', 8, 60)]},
                {'id': 'd-b', 'code': 'B', 'name': 'Pernas', 'weekday_hint': 'Terça e sexta', 'workout_exercises': [
                    wex(3, 'ex-agachamento-livre', 4, '8-10', 50, 120)]}]}

b64 = lambda x: base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
user = {'id': uid, 'email': 'personal.teste@example.invalid', 'role': 'authenticated', 'aud': 'authenticated', 'user_metadata': {'role': 'personal'}, 'app_metadata': {}}
token = b64({'alg': 'HS256'}) + '.' + b64({'sub': uid, 'exp': int(time.time()) + 3600, 'role': 'authenticated'}) + '.sig'
session = {'access_token': token, 'refresh_token': 'test', 'expires_at': int(time.time()) + 3600, 'expires_in': 3600, 'token_type': 'bearer', 'user': user}
profile = {'id': uid, 'email': user['email'], 'role': 'personal', 'full_name': 'Personal Teste', 'trainer_onboarding_completed': True, 'cpf_registered': True}
student = {'id': 'st-ana', 'trainer_id': uid, 'user_id': None, 'full_name': 'Ana Souza', 'email': 'ana.souza@example.invalid', 'status': 'ativo',
           'invite_status': 'ativo', 'lgpd_health_consent': True, 'onboarding_completed': True, 'birth_date': None, 'sex': None}

def session_for(width, height, plans):
    state = {'plans': plans}
    ctx = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block', has_touch=True, is_mobile=True, device_scale_factor=2)
    def handle(route):
        url = route.request.url; single = 'vnd.pgrst.object' in route.request.headers.get('accept', '')
        body = []
        if '/auth/v1/token' in url: body = session
        elif '/auth/v1/user' in url: body = user
        elif '/profile_sensitive' in url: body = {'user_id': uid} if single else [{'user_id': uid}]
        elif '/profiles' in url: body = profile if single else [profile]
        elif '/exercises' in url: body = catalog
        elif '/workout_plans' in url: body = state['plans']
        elif '/students' in url:
            body = student if single else [student]
            if 'user_id=eq.' in url: body = None if single else []
        elif '/rpc/save_workout_plan' in url:
            saved = json.loads(route.request.post_data)['p_plan']; state['saved'] = saved; body = 'pl-ana'
            # materializa a ficha salva para o recarregamento (listWorkoutPlans) encontrar 'pl-ana'
            state['plans'] = [{'id': 'pl-ana', 'student_id': saved['student_id'], 'trainer_id': uid, 'title': saved['title'],
                'objective': saved.get('objective'), 'active': True, 'starts_at': saved.get('starts_at'), 'workout_days': [
                    {'id': d['id'], 'code': d['code'], 'name': d['name'], 'weekday_hint': d.get('weekday_hint'),
                     'alternative_for_code': d.get('alternative_for_code'), 'workout_exercises': [
                        dict(e, sort_order=i, notes=e.get('notes') or '') for i, e in enumerate(d['exercises'])]}
                    for d in saved['days']]}]
        elif '/rpc/has_my_cpf' in url: body = True
        elif '/rpc/get_my_subscription_status' in url: body = {'status': 'cortesia', 'has_access': True}
        elif '/rpc/' in url: body = None
        route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
    ctx.route('**/*supabase.co/**', handle)
    ctx.add_init_script('localStorage.setItem("sb-sfeqenjhqnktidqnacvg-auth-token", ' + json.dumps(json.dumps(session)) + ');')
    page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    return ctx, page, errors, state

def check_screen(page, name):
    """Main action visible without scrolling; nothing wider than the viewport."""
    vh = page.evaluate('innerHeight'); vw = page.evaluate('innerWidth')
    footer = page.locator('[aria-label="Montar treino"] footer')
    box = footer.bounding_box()
    assert box and box['y'] >= 0 and box['y'] + box['height'] <= vh + 0.5, f'{name}: rodapé fora da tela {box} vh={vh}'
    for b in footer.locator('button').all():
        bb = b.bounding_box(); assert bb and bb['y'] + bb['height'] <= vh + 0.5 and bb['x'] + bb['width'] <= vw + 0.5, f'{name}: botão cortado {bb}'
    header = page.locator('[aria-label="Montar treino"] header').bounding_box()
    assert header and header['y'] >= -0.5, f'{name}: cabeçalho fora'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{name}: overflow horizontal'
    summary = page.locator('[aria-label="Resumo do treino"]')
    if summary.count():
        sb = summary.bounding_box(); assert sb and sb['y'] >= 0 and sb['y'] + sb['height'] < box['y'], f'{name}: resumo escondido {sb}'

def wait_images(page):
    page.wait_for_timeout(400)
    page.wait_for_function("[...document.images].filter(i => i.getBoundingClientRect().top < innerHeight).every(i => i.complete)", timeout=15000)
    page.wait_for_timeout(250)

def shot(page, name, suffix):
    wait_images(page); check_screen(page, name)
    page.screenshot(path=str(OUT / f'{name}{suffix}.png'))
    print('ok', name + suffix)

def pick(page, query, name):
    page.get_by_label('Buscar exercício', exact=True).fill(query)
    page.get_by_role('button', name=f'Escolher {name}', exact=True).click()

def flow_new(width, height, suffix):
    ctx, page, errors, state = session_for(width, height, [])
    page.goto(BASE + '/app/personal/treinos')
    page.get_by_role('heading', name='Para qual aluno é o treino?').wait_for()
    page.get_by_role('button', name=re.compile('Ana Souza')).click()
    shot(page, '01-passo-aluno', suffix)
    page.get_by_role('button', name='Continuar').click()
    page.get_by_text('Passo 2 de 3').wait_for()
    # two exercises already in, so the summary shows chips
    pick(page, 'supino reto', 'Supino Reto com Barra')
    page.get_by_role('button', name='Adicionar e continuar').click()
    pick(page, 'remada curvada', 'Remada Curvada com Barra')
    page.get_by_role('button', name='Adicionar e continuar').click()
    page.get_by_label('Buscar exercício', exact=True).fill('')
    page.get_by_role('heading', name='Escolha o exercício 3').wait_for()
    shot(page, '02-adicionar-exercicio', suffix)
    pick(page, 'agachamento livre', 'Agachamento Livre com Barra')
    ctxname = 'Agachamento Livre com Barra'
    page.get_by_role('button', name=f'Aumentar séries de {ctxname}').click()
    page.get_by_label('Repetições', exact=True).fill('8-10')
    page.get_by_label('Carga (kg)', exact=True).fill('42,5')
    page.get_by_label('Intervalo (s)', exact=True).click()
    for _ in range(4): page.get_by_role('button', name=f'Aumentar intervalo (s) de {ctxname}').click()
    shot(page, '03-ajustar-series-carga-intervalo', suffix)
    page.get_by_role('button', name='Concluir exercícios').click()
    page.get_by_text('Passo 3 de 3').wait_for()
    shot(page, '04-revisao', suffix)
    page.get_by_role('button', name='Salvar ficha do aluno').click()
    page.get_by_role('button', name='Concluir', exact=True).wait_for()
    saved = state['saved']['days'][0]['exercises']
    assert [e['exercise_id'] for e in saved] == ['ex-supino-reto-barra', 'ex-remada-curvada-barra', 'ex-agachamento-livre'], saved
    assert (saved[2]['sets'], saved[2]['reps'], saved[2]['load_kg'], saved[2]['rest_seconds']) == (4, '8-10', 42.5, 120), saved[2]
    shot(page, '04b-revisao-salva', suffix)
    assert not errors, errors
    ctx.close()

def flow_edit(width, height, suffix):
    ctx, page, errors, state = session_for(width, height, [existing_plan()])
    page.goto(BASE + '/app/personal/treinos?aluno=st-ana')
    page.get_by_text('Passo 3 de 3').wait_for()
    shot(page, '05-edicao-ficha-existente', suffix)
    page.get_by_role('button', name='Editar Supino Reto com Barra').click()
    page.get_by_role('heading', name='Editar exercício 1').wait_for()
    page.get_by_role('button', name='Aumentar carga (kg) de Supino Reto com Barra').click()
    shot(page, '06-edicao-exercicio', suffix)
    assert not errors, errors
    ctx.close()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    flow_new(390, 844, '')
    flow_edit(390, 844, '')
    flow_new(360, 740, '-360x740')
    flow_edit(360, 740, '-360x740')
    browser.close()
print('PASS prints-guiado')
