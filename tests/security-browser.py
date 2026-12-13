"""Локальная проверка двух сеансов приложения на эмуляторах Auth и Firestore."""
from auth_flow import (make_context, staff, PASS, BASE, launch, doc, getdoc)
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
import uuid

class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path != '/':
            return super().do_GET()
        body=Path('index.html').read_text().replace(
            "connect-src 'self'", "connect-src 'self' http://127.0.0.1:8080 http://127.0.0.1:9099").encode()
        self.send_response(200)
        self.send_header('Content-Type','text/html')
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 8123), Handler)
Thread(target=server.serve_forever, daemon=True).start()
errors=[]
def until(p, expr, arg=None):
    for _ in range(90):
        if p.evaluate(expr, arg): return
        p.wait_for_timeout(140)
    raise AssertionError((expr,errors[:3],p.locator('body').inner_text()[:100]))
def visit(browser, legacy=False):
    email=uuid.uuid4().hex+'@example.com'
    uid=staff(email)
    if legacy:
        doc('accountOnboarding/'+uid, dict(stage='done',rulesVersion=1,acceptedAt=datetime.now(timezone.utc)))
        doc('users/'+uid, dict(displayName="Тест & спорт",email=email,totalXp=55))
    c=make_context(browser, dark=legacy)
    # Внешний REST-счётчик пользователей не должен получать тестовый токен.
    c.route('https://firestore.googleapis.com/**',lambda r:r.fulfill(
        json=[{'result':{'aggregateFields':{'total':{'integerValue':'2'}}}}]))
    p=c.new_page()
    p.set_default_timeout(12000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    def messages(m):
        if m.type in ('error','warning') and 'Failed to load resource' not in m.text and 'net::ERR_FAILED' not in m.text:
            if m.type == 'error': print('Browser error:',m.text[:80],flush=True)
            if m.type=='error' or 'Content Security Policy' in m.text or 'permission-denied' in m.text: errors.append(m.text[:110])
    p.on('console',messages)
    p.goto(BASE,wait_until='domcontentloaded')
    assert p.evaluate("firebase.app().options.projectId")=='demo-sportapp'
    p.evaluate("async ([e,p])=>{await firebase.auth().signInWithEmailAndPassword(e,p)}",[email,PASS])
    until(p,'isDataLoaded && firebase.auth().currentUser?.emailVerified')
    until(p,"document.getElementById('profileAppVersion').textContent === CHANGELOG.VERSIONS[0].version")
    assert p.evaluate("CHANGELOG.VERSIONS.length")==9
    assert p.evaluate("localQRCode('https://example.com').startsWith('data:image/png')")
    until(p,"""async () => {
        const d=await firebase.firestore().collection('users').doc(firebase.auth().currentUser.uid).get();
        return d.exists && !d.get('email') && d.get('premium')===false;
    }""")
    if not legacy:
        p.locator('#firstRun .rule-checkbox').first.wait_for()
        p.locator('#firstRun .rule-checkbox').evaluate_all("els=>els.forEach(e=>e.click())")
        p.locator('#rulesAcceptBtn').click()
        until(p,"!document.getElementById('firstRun').open")
    return p,uid

try:
    with sync_playwright() as pw:
        browser=launch(pw)
        a,alice=visit(browser)
        b,bob=visit(browser,True)
        print('PASS profile creation, legacy migration, changelog, QR',flush=True)
        assert a.evaluate("async id=>(await sendFriendRequest(id)).success",bob)
        until(b,"""async ()=>(await firebase.firestore().collection('friendRequests')
            .where('to','==',firebase.auth().currentUser.uid).get({source:'server'})).size > 0""")
        request=b.evaluate("""async ()=>(await firebase.firestore().collection('friendRequests')
            .where('to','==',firebase.auth().currentUser.uid).get()).docs[0].id""")
        assert b.evaluate("async ([id,sender])=>(await acceptFriendRequest(id,sender)).success",[request,alice])
        for page,other in [(a,bob),(b,alice)]:
            until(page,"""async id => {
                const d=await firebase.firestore().collection('users').doc(firebase.auth().currentUser.uid).get();
                return d.get('friends')?.includes(id) && !!d.get('firstTasks')?.[4];
            }""",arg=other)
        print('PASS two authenticated sessions, friend acceptance and both tasks',flush=True)
        a.evaluate("""async () => {
            const user=firebase.auth().currentUser;
            const db=firebase.firestore();
            await submitLimitedRequest('supportMessages',{userId:user.uid,userName:'Тест',userEmail:user.email,
                userContact:'—',subject:'bug',message:'Тест обращения',status:'new',createdAt:firebase.firestore.FieldValue.serverTimestamp()});
            await submitLimitedRequest('posts',{userId:user.uid,contentType:'workout',userName:'Тест & спорт',
                workoutTitle:'Зарядка <утро>',imageData:localQRCode('https://example.com'),stats:{},
                createdAt:firebase.firestore.FieldValue.serverTimestamp(),likes:[],downloads:0});
            await loadFeed();
        }""")
        a.wait_for_function("document.querySelector('#feedContainer')?.textContent.includes('Зарядка <утро>')")
        a.evaluate("""async () => {
            const workout={title:'Руки <тест>',_id:"a'b",exercises:[{name:'Пресс',sets:2,reps:'10'}]};
            saveMyWorkouts([workout]);
            renderMyWorkouts();
        }""")
        a.wait_for_function("document.querySelector('#myWorkoutsList')?.textContent.includes('Руки <тест>')")
        a.wait_for_function("""async ()=>(await firebase.firestore().collection('accountOnboarding')
            .doc(firebase.auth().currentUser.uid).get()).get('customWorkouts')?.length===1""")
        assert 'customWorkouts' not in getdoc('users/'+alice)['fields']
        print('PASS support, feed, private workout and text rendering',flush=True)
        assert not errors,errors[:4]
        browser.close()
finally:
    server.shutdown()
