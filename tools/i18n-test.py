# Kiểm tra đa ngôn ngữ trên Chromium headless (không cần three.js / mạng): python3 tools/i18n-test.py   (CHROME=đường-dẫn nếu cần)
import sys,os,threading,http.server,socketserver,functools,re,json
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=socketserver.TCPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT));port=srv.server_address[1]
threading.Thread(target=srv.serve_forever,daemon=True).start()
VI=re.compile(r'[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]',re.I)
bad=0
def ck(ok,m):
    global bad
    print('  ok ' if ok else '  FAIL',m)
    if not ok: bad+=1
SCAN="""()=>{const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=w.nextNode()){const p=n.parentNode;if(p&&/^(SCRIPT|STYLE)$/.test(p.nodeName))continue;const t=n.nodeValue.trim();if(t)out.push(t);}
 for(const e of document.querySelectorAll('[title],[data-tip],[data-tn],[aria-label],[placeholder],[alt]'))for(const a of ['title','data-tip','data-tn','aria-label','placeholder','alt']){const v=e.getAttribute(a);if(v)out.push(v);}
 return out;}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1100,'height':700})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
    pg.goto(f'http://127.0.0.1:{port}/index.html');pg.wait_for_timeout(800)
    ck(pg.evaluate("I18n.lang")=='en','mặc định là English')
    ck(pg.evaluate("document.documentElement.lang")=='en','html lang=en')
    ck('Settings' in pg.evaluate("$('mSet').textContent"),'nút Cài đặt đã dịch sang English')
    pg.evaluate("Settings.open()")
    ck(pg.evaluate("document.querySelectorAll('#stLang option').length")==6,'ô chọn ngôn ngữ có 6 lựa chọn')
    for lang in ['en','de','ru','ja','zh','vi','en']:
        pg.select_option('#stLang',lang);pg.wait_for_timeout(100)
        if lang!='en' or pg.evaluate("localStorage.getItem('bloc.lang')"):ck(pg.evaluate("localStorage.getItem('bloc.lang')")==lang,f'[{lang}] đã lưu localStorage')
        for sc in ['scHome','scAI','scBet','scOnline','scQuick','scWait','scRush']:
            pg.evaluate("(s)=>{const e=document.getElementById(s);if(e)e.hidden=false}",sc)
        txt=pg.evaluate(SCAN)
        left=sorted({t for t in txt if VI.search(t) and t!='Tiếng Việt'})   # tên ngôn ngữ giữ nguyên
        if lang=='vi':
            ck(len(left)>20 and 'Cài đặt' in txt,'[vi] giữ nguyên tiếng Việt')
        else:
            ck(not left,f'[{lang}] không còn chữ Việt trong DOM tĩnh'+('' if not left else ': '+' | '.join(x[:50] for x in left[:12])))
    # dùng chung: dịch nội dung động (mẫu) + tên bot không dấu
    for lang,exp in [('en',"Mr. Lan Ep's turn"),('de','Mr. Lan Ep ist am Zug'),('ja','Mr. Lan Ep の番')]:
        pg.evaluate("(l)=>I18n.set(l)",lang)
        got=pg.evaluate("()=>{const d=document.createElement('div');d.id='t1';document.body.appendChild(d);d.textContent='Lượt của Mr. Lấn Ép';return d.textContent}")
        pg.wait_for_timeout(50);got=pg.evaluate("document.getElementById('t1').textContent");pg.evaluate("document.getElementById('t1').remove()")
        ck(got==exp,f'[{lang}] mẫu + tên bot: {got}')
    pg.evaluate("I18n.set('vi')")
    got=pg.evaluate("()=>{const d=document.createElement('div');d.id='t2';document.body.appendChild(d);d.textContent='Lượt của Mr. Lấn Ép';return d.textContent}")
    ck(got=='Lượt của Mr. Lấn Ép','[vi] tên bot giữ nguyên dấu')
    pg.evaluate("document.getElementById('t2').remove()")
    # chat của người chơi không bị dịch dù trùng khóa
    pg.evaluate("I18n.set('en')")
    r=pg.evaluate("()=>{const d=document.createElement('div');d.className='chm opp';d.appendChild(document.createTextNode('Hòa'));document.body.appendChild(d);return new Promise(f=>setTimeout(()=>{f(d.textContent);d.remove()},60))}")
    ck(r=='Hòa','chat người chơi không bị dịch')
    # Hướng dẫn: MỌI câu của guide-data.js (114 chuỗi, nguồn: tools/i18n-src/guide_keys.json) phải có đủ 5 ngôn ngữ, câu dài không được còn English trong de/ru/ja/zh
    GK=json.load(open(os.path.join(ROOT,'tools','i18n-src','guide_keys.json'),encoding='utf8'))
    pg.evaluate("I18n.set('en')")
    EN=pg.evaluate("(ks)=>ks.map(k=>I18n.t(k))",GK)
    for lang in ['de','ru','ja','zh']:
        pg.evaluate("(l)=>I18n.set(l)",lang)
        tr=pg.evaluate("(ks)=>ks.map(k=>I18n.t(k))",GK)
        viet=[t for t in tr if VI.search(t)]
        same=[GK[i][:30] for i,t in enumerate(tr) if t==EN[i] and len(GK[i])>40]
        ck(not viet,f'[{lang}] Hướng dẫn: không còn chữ Việt ('+str(len(viet))+')')
        ck(not same,f'[{lang}] Hướng dẫn: mọi câu dài đã dịch riêng'+('' if not same else ': '+' | '.join(same[:5])))
        # cửa sổ Hướng dẫn thật trên DOM (Classic): cũng không được còn chữ Việt
        pg.evaluate("Guide.open()");pg.wait_for_timeout(150)
        left=sorted({t for t in pg.evaluate(SCAN) if VI.search(t) and t!='Tiếng Việt'})
        ck(not left,f'[{lang}] cửa sổ Hướng dẫn không còn chữ Việt'+('' if not left else ': '+' | '.join(x[:40] for x in left[:6])))
        pg.evaluate("Guide.close()")
    pg.evaluate("I18n.set('en')")
    # nhãn do CSS (::before) vẽ không đi qua bộ dịch DOM: kiểm riêng "// mẹo" của ô ghi chú Hướng dẫn
    for lang,exp in [('en','// tip'),('de','// Tipp'),('ru','// совет'),('ja','// ヒント'),('zh','// 提示'),('vi','// mẹo')]:
        pg.evaluate("(l)=>I18n.set(l)",lang)
        got=pg.evaluate("()=>{const d=document.createElement('div');d.className='gdnote';document.body.appendChild(d);const c=getComputedStyle(d,'::before').content;d.remove();return c.replace(/^\"|\"$/g,'')}")
        ck(got==exp,f'[{lang}] nhãn ghi chú Hướng dẫn (CSS): {got}')
    pg.evaluate("I18n.set('en')")
    ck(not errs,'không có lỗi JS: '+'; '.join(errs[:3]))
    b.close()
print('LỖI' if bad else 'ĐẠT');sys.exit(1 if bad else 0)
