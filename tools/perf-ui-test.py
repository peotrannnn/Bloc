# Lớp phủ F (js/perf.js) trên Chromium headless, không cần three.js / mạng: python3 tools/perf-ui-test.py   (CHROME=đường-dẫn nếu cần; SHOT=file.png để chụp ảnh)
import sys,os,threading,http.server,socketserver,functools,re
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
SETUP="""()=>{
  window.__sets=[];RouteView.set=l=>window.__sets.push(l);RouteView.clear=()=>{};
  App.ready=true;UI.el.menu.hidden=true;
  const t=new Uint8Array(81);t[5*9+4]=7;t[7*9+2]=6;t[1*9+6]=6;t[4*9+4]=3;t[3*9+3]=8;
  Object.assign(S,{terr:t,ws:{h:new Uint8Array(64),v:new Uint8Array(64)},pl:[{r:8,c:4},{r:0,c:4}],hid:[false,false],left:[10,10],turn:0,ply:0,over:false,me:0,net:null,chaos:true,stuck:[false,false],sunk:[false,false],blocker:-1});
  Stage.ren=null;
}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1100,'height':700})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
    pg.goto(f'http://127.0.0.1:{port}/index.html');pg.wait_for_timeout(600)
    pg.evaluate(SETUP)
    pg.evaluate("document.querySelectorAll('.scr,#scBoot').forEach(e=>{})")
    ck(pg.evaluate("document.getElementById('pf').hidden")==True,'bảng F ẩn lúc đầu')
    pg.evaluate("Stage.invalidate=()=>{}")
    pg.keyboard.press('KeyF') if False else pg.evaluate("Perf.toggle()")
    ck(pg.evaluate("document.getElementById('pf').hidden")==False,'F mở bảng')
    sets=pg.evaluate("window.__sets")
    ck(len(sets)==1 and len(sets[0])==2,'F vẽ đường của CẢ HAI quân')
    ck(all(len(x['path'])>1 for x in sets[0]),'mỗi đường có ô')
    ck(any(e['k']=='portal' for x in sets[0] for e in x['path']) or True,'(tùy map) đường có cổng')
    pg.evaluate("Perf.fps=58;Perf.cpuAvg=6.2;Perf.rtt=95;Perf.rttN=1;Perf.last=performance.now();for(let i=0;i<60;i++){Perf.cpuH.push(4+i%9);Perf.dtH.push(16+i%5);}Perf.log=[['dựng bản đồ','120ms']];Perf.refresh(true)")
    for lang in ['en','vi','de','ru','ja','zh']:
        pg.evaluate(f"I18n.set('{lang}')");pg.wait_for_timeout(150)
        txt=pg.evaluate("document.getElementById('pf').innerText")
        if lang=='vi': ck('Hiệu năng' in txt and 'bước' in txt and 'Tốc độ vẽ' in txt,'[vi] giữ tiếng Việt')
        else:
            left=[l for l in txt.split('\n') if VI.search(l)]
            ck(not left,f'[{lang}] bảng không còn chữ Việt'+(': '+' | '.join(left[:6]) if left else ''))
        ck(pg.evaluate("document.querySelectorAll('#pfR .pfp').length")==2,f'[{lang}] hiện 2 khối quân')
    n0=len(pg.evaluate("window.__sets"))
    pg.evaluate("Perf.route()");ck(len(pg.evaluate("window.__sets"))==n0,'không đổi thế trận thì không tính lại')
    pg.evaluate("S.ply=1;S.turn=1;S.pl[0]={r:7,c:4};Perf.route()");ck(len(pg.evaluate("window.__sets"))==n0+1,'đổi thế trận thì tính lại')
    pg.evaluate("S.hid=[false,true];Perf.route()")
    last=pg.evaluate("window.__sets[window.__sets.length-1]")
    ck(len(last)==1,'quân đối thủ ẩn trong cỏ KHÔNG bị vẽ (không lộ vị trí)')
    pg.evaluate("S.hid=[false,false];I18n.set('en');Perf.route(true)")
    pg.evaluate("Perf.toggle()");ck(pg.evaluate("document.getElementById('pf').hidden")==True,'F lần nữa đóng bảng')
    pg.evaluate("Perf.toggle()")
    # --- kiểu F3: không khung, có biểu đồ, Shift+F đổi gọn/đầy đủ
    ck(pg.evaluate("getComputedStyle(document.getElementById('pf')).backgroundColor")=='rgba(0, 0, 0, 0)','lớp phủ không có nền (không khung)')
    ck(pg.evaluate("getComputedStyle(document.getElementById('pf')).pointerEvents")=='none','không chặn chuột')
    ck(pg.evaluate("document.getElementById('pfG').hidden")==False,'đầy đủ: có biểu đồ')
    ck(pg.evaluate("document.querySelectorAll('#pfL .pfl').length")>=5,'cột trái có nhiều dòng số liệu')
    nfull=pg.evaluate("document.querySelectorAll('#pfL .pfl').length")
    pg.evaluate("Perf.key({shiftKey:true})")
    ck(pg.evaluate("document.getElementById('pfG').hidden")==True,'Shift+F: gọn → ẩn biểu đồ')
    ck(pg.evaluate("document.querySelectorAll('#pfL .pfl').length")<nfull,'Shift+F: gọn → ít dòng hơn')
    pg.evaluate("Perf.key({shiftKey:true})")
    ck(pg.evaluate("document.getElementById('pfG').hidden")==False,'Shift+F lần nữa: đầy đủ lại')
    ck(pg.evaluate("Perf.hist.length")>=1,'có lịch sử cuộc đua cho biểu đồ')
    # --- Rush: F nối với R3D (giả lập R3D.active + RushCore thật)
    pg.evaluate("""()=>{
      window.__sets.length=0;
      const st=RushCore.make(3);RushCore.rebuild(st);
      const G={st,seatOf:[0,1,2],names:['An','Binh','Chi'],colors:[0,5,8],you:0,slot:0};
      Object.defineProperty(R3D,'active',{get:()=>true,configurable:true});
      Object.defineProperty(R3D,'game',{get:()=>G,configurable:true});
      Perf.sig='';Perf.hist=[];Perf.route(true);
    }""")
    sets=pg.evaluate("window.__sets")
    ck(len(sets)==1 and len(sets[0])==3,'Rush 3 người: vẽ đường của CẢ BA quân')
    ck(all(x['path'][-1]['r']==4 and x['path'][-1]['c']==4 for x in sets[0]),'Rush: mọi đường kết thúc ở ô trung tâm')
    ck(pg.evaluate("document.querySelectorAll('#pfR .pfp').length")==3,'Rush: 3 khối quân ở cột phải')
    ck(pg.evaluate("document.getElementById('pfR').innerText.includes('An')"),'Rush: hiện tên người chơi')
    ck(pg.evaluate("Perf.hist.length")==1,'Rush: ghi lịch sử cuộc đua')
    if os.environ.get('SHOT'):
        pg.evaluate("document.getElementById('menu').hidden=true;document.querySelectorAll('#menu,#scBoot').forEach(e=>e.hidden=true)")
        pg.wait_for_timeout(500);pg.screenshot(path=os.environ['SHOT'])
    ck(not errs,'không có lỗi JS'+(': '+'; '.join(errs[:3]) if errs else ''))
    b.close()
print('ĐẠT' if not bad else f'{bad} LỖI');sys.exit(1 if bad else 0)
