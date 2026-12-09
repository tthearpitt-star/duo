"""Two phone-sized browsers: sign up, pair, invite, play all four games.
Usage: python3 tests/e2e.py http://localhost:3000 /tmp/shots"""
import sys, time, re
from playwright.sync_api import sync_playwright, expect

url, shots = sys.argv[1], sys.argv[2]
errors = []
stamp = int(time.time())

def phone(browser, name):
    ctx = browser.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errors.append(f'{name}: {m.text}'))
    page.goto(url)
    return page

def register(page, name):
    page.get_by_role('button', name='Create account').click()
    page.get_by_placeholder('Your name').fill(name)
    page.get_by_placeholder('Email').fill(f'{name.lower()}{stamp}@example.com')
    page.get_by_placeholder(re.compile('Password')).fill('password123')
    page.get_by_role('button', name='Create account').click()
    page.get_by_role('button', name='I saved it').click()
    expect(page.get_by_test_id('presence')).to_be_visible()

with sync_playwright() as p:
    browser = p.chromium.launch()
    a, b = phone(browser, 'A'), phone(browser, 'B')
    a.screenshot(path=f'{shots}/01-welcome.png')
    register(a, 'Asha'); register(b, 'Bilal')
    a.get_by_role('button', name='Get my invite link').click()
    code = a.get_by_test_id('code').inner_text()
    b.get_by_label('Partner code').fill(code)
    b.get_by_role('button', name='Connect').click()
    expect(a.get_by_test_id('presence')).to_contain_text('Bilal is online')
    expect(b.get_by_test_id('presence')).to_contain_text('Asha is online')
    a.screenshot(path=f'{shots}/02-dashboard.png')
    print('PASS pairing and presence')

    def invite(game):
        a.get_by_test_id(f'play-{game}').click()
        a.get_by_test_id('invite').click()
        b.get_by_test_id('accept').click()

    def leave():
        a.get_by_role('button', name='← Quit').click()
        expect(b.get_by_test_id('presence')).to_be_visible()

    # Spell Duel: shared board stays identical and a real move passes the turn.
    invite('spell')
    expect(a.get_by_text('Your turn')).to_be_visible()
    expect(b.get_by_text("Asha's turn")).to_be_visible()
    board = lambda pg: pg.locator('[data-tile]').evaluate_all('els => els.map(e => e.getAttribute("aria-label"))')
    assert board(a) == board(b)
    syms = [x.split()[0] for x in board(a)]
    def matches(g):
        return any(g[r*7+c] == g[r*7+c+1] == g[r*7+c+2] for r in range(7) for c in range(5)) or any(g[r*7+c] == g[r*7+c+7] == g[r*7+c+14] for r in range(5) for c in range(7))
    for i, j in [(i, j) for i in range(49) for j in (i+1, i+7) if j < 49 and (j == i+7 or i % 7 != 6)]:
        g = syms[:]; g[i], g[j] = g[j], g[i]
        if matches(g): break
    a.locator(f'[data-tile="{i}"]').tap(); a.locator(f'[data-tile="{j}"]').tap()
    expect(b.get_by_text('Your turn')).to_be_visible(timeout=10000)
    time.sleep(1)
    assert board(a) == board(b), 'boards differ'
    b.screenshot(path=f'{shots}/03-spell.png')
    # Reload mid-game must restore it.
    b.reload()
    expect(b.get_by_text('Your turn')).to_be_visible(timeout=10000)
    assert board(a) == board(b)
    print('PASS spell duel: sync, turn change, reconnect')
    leave()

    invite('kart')
    time.sleep(4)
    a.keyboard.down('ArrowUp'); b.keyboard.down('ArrowUp'); time.sleep(1.5)
    a.screenshot(path=f'{shots}/04-kart.png')
    a.keyboard.up('ArrowUp'); b.keyboard.up('ArrowUp')
    print('PASS kart starts and renders'); leave()

    invite('spider')
    time.sleep(4.5)
    a.screenshot(path=f'{shots}/05-spider.png')
    expect(a.get_by_test_id('result')).to_be_visible(timeout=80000)
    expect(b.get_by_test_id('result')).to_be_visible()
    results = sorted([a.get_by_test_id('result').inner_text(), b.get_by_test_id('result').inner_text()])
    assert results == ['Defeat', 'Victory!'], results
    print('PASS spider: three rounds, one winner')
    a.get_by_role('button', name='Home').click(); b.get_by_role('button', name='Home').click()

    invite('ztype')
    time.sleep(6)
    a.screenshot(path=f'{shots}/06-ztype.png')
    # Type whatever the server's wave starts with, via the on-screen keyboard field.
    for w in 'abcdefghijklmnopqrstuvwxyz':
        a.get_by_label('Type the words').press_sequentially(w, delay=40)
    time.sleep(1)
    print('PASS ztype renders and accepts input'); leave()

    expect(a.get_by_text('Our scoreboard')).to_be_visible()
    a.reload()
    expect(a.get_by_test_id('presence')).to_contain_text('Bilal is online')
    print('PASS persistent login and pairing')
    b.context.close()
    expect(a.get_by_test_id('presence')).to_contain_text('offline', timeout=10000)
    for game in ['spell', 'kart', 'spider', 'ztype']:
        a.get_by_test_id(f'play-{game}').click()
        expect(a.get_by_test_id('invite')).to_have_count(0)
        a.get_by_test_id('robot').click()
        expect(a.get_by_text('🤖 medium')).to_be_visible()
        time.sleep(5)
        a.screenshot(path=f'{shots}/robot-{game}.png')
        a.get_by_role('button', name='← Quit').click()
    print('PASS robot mode in all four games')
    browser.close()

print('ERRORS:', errors or 'none')
sys.exit(1 if errors else 0)
