"""Serves the installer with a strict content security policy, and installs onto a simulated ESP32-S3 in Chrome.
It does not simulate the upload of the esptool program to the chip, so it does not replace a test on a board.
Needs Playwright and Google Chrome. Example: python tools/test-installer.py --build build --site site"""
import argparse, functools, hashlib, http.server, sys, threading
from playwright.sync_api import sync_playwright
a = argparse.ArgumentParser()
a.add_argument('--build', required=True); a.add_argument('--site', required=True); a.add_argument('--pictures', help='folder for screen pictures')
a = a.parse_args(); SITE, B, failed = a.site, a.build.rstrip('/') + '/', []
CSP="default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(s): s.send_header('Content-Security-Policy',CSP); super().end_headers()
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8123),functools.partial(H,directory=SITE)); threading.Thread(target=srv.serve_forever,daemon=True).start()
MOCK=r'''
(()=>{const flash=new Uint8Array(0x100000).fill(0x55);const log=[];window.__m={flash,log,erased:false};
let ctl,buf=[],cur=null,stub=false,open=false;
const send=a=>{const o=[0xC0];for(const b of a){if(b==0xC0)o.push(0xDB,0xDC);else if(b==0xDB)o.push(0xDB,0xDD);else o.push(b)}o.push(0xC0);try{ctl.enqueue(new Uint8Array(o))}catch(e){log.push('enq '+e)}};
const le=v=>[v&255,v>>>8&255,v>>>16&255,v>>>24&255];const rd=(d,i)=>(d[i]|d[i+1]<<8|d[i+2]<<16|d[i+3]<<24)>>>0;
const reply=(op,val=0,data=[])=>{const st=stub?[0,0]:[0,0,0,0];const body=[...data,...st];send([1,op,body.length&255,body.length>>8,...le(val),...body])};
let defl=[];
async function handle(p){const op=p[1],d=p.slice(8);
 if(op!=0x0a&&op!=0x11&&op!=0x07&&op!=0x09)log.push(op.toString(16));
 if(op==0x08){for(let i=0;i<8;i++)reply(op);return}
 if(op==0x0a){const a=rd(d,0);let v=0;if(a==0x40001000)v=9;return reply(op,v)}
 if(op==0x14){return reply(op,0,[0,0,0,0,0,0,0,0,0,0,0,0,9,0,0,0,0,0,0,0])}
 if(op==0x06){reply(op);stub=true;send([0x4f,0x48,0x41,0x49]);return}
 if(op==0x10){cur={size:rd(d,0),at:rd(d,12)};defl=[];return reply(op)}
 if(op==0x11){const n=rd(d,0);defl.push(new Uint8Array(d.slice(16,16+n)));return reply(op)}
 if(op==0x12||(op==0x13&&cur)){const at=cur.at;const s=new Blob(defl).stream().pipeThrough(new DecompressionStream('deflate'));const r=s.getReader();let w=at;try{for(;;){const x=await r.read();if(x.done)break;flash.set(x.value,w);w+=x.value.length}}catch(e){log.push('inflate '+e)}log.push('wrote '+at.toString(16)+' '+(w-at));cur=null;if(op==0x12)return reply(op)}
 if(op==0x13){const at=rd(d,0),n=rd(d,4);
   const h=window.__md5?await window.__md5(Array.from(flash.slice(at,at+n))):'';const bytes=[];for(let i=0;i<32;i+=2)bytes.push(parseInt(h.substr(i,2),16));return reply(op,0,bytes)}
 if(op==0xd0){flash.fill(0xff);window.__m.erased=true;return reply(op)}
 return reply(op)}
let q=Promise.resolve();
const feed=c=>{for(const b of c){if(b==0xC0){if(buf.length){const o=[];for(let i=0;i<buf.length;i++){if(buf[i]==0xDB){i++;o.push(buf[i]==0xDC?0xC0:0xDB)}else o.push(buf[i])}buf=[];if(o[0]==0)q=q.then(()=>handle(o)).catch(e=>log.push('ERR '+e))}}else buf.push(b)}};
class P extends EventTarget{getInfo(){return{usbVendorId:0x303a,usbProductId:0x1001}}
 async open(){if(open)throw new Error('already open');open=true;stub=false;this._r()}
 _r(){const s=this;this.readable=new ReadableStream({start(c){ctl=c},cancel(){s._r()}});this.writable=new WritableStream({write(c){feed(c)}})}
 async close(){open=false;this.readable=null;this.writable=null}
 async setSignals(){} async getSignals(){return{}}}
const port=new P();const kind=window.__case||'write';window.__m.asked=0;
// A port with our firmware: it answers PING, and goes away after BOOTLOADER.
class App extends EventTarget{constructor(){super();this.connected=true}getInfo(){return{usbVendorId:0x303a,usbProductId:0x1001}}
 async open(){if(!this.connected)throw new DOMException('Failed to open serial port.','NetworkError');if(kind=='busy')throw new DOMException('Failed to open serial port.','NetworkError');
  const s=this;let c=null,cur=null;Object.defineProperty(this,'readable',{configurable:true,get(){if(!cur)cur=new ReadableStream({start(x){c=x},cancel(){cur=null}});return cur}});let l='';
  this.writable=new WritableStream({write(b){for(const ch of new TextDecoder().decode(b)){if(ch!='\n'){l+=ch;continue}const e=x=>c.enqueue(new TextEncoder().encode(x+'\r\n'));if(l=='PING'&&kind!='lost'){e('OK INFO');e('PONG 0.4.1')}if(l=='BOOTLOADER'&&kind!='refuse'){e('OK BOOTLOADER');setTimeout(()=>s.go(c),100)}l=''}}});
  if(kind=='lost')setTimeout(()=>s.go(c),200)}
 go(c){this.connected=false;try{c.error(new DOMException('The device has been lost.','NetworkError'))}catch(e){}this.dispatchEvent(new Event('disconnect'))}
 async close(){delete this.readable;this.writable=null} async setSignals(){} async getSignals(){return{}}}
const app=new App();
class Ser extends EventTarget{async requestPort(){window.__m.asked++;if(kind=='none')await new Promise(r=>setTimeout(r,600));if(kind=='none'||kind=='nolist')throw new DOMException('No port selected','NotFoundError');if(kind=='write'||kind=='hang')return port;return app.connected?app:port}
 async getPorts(){return kind=='known'&&!app.connected?[app,port]:[app]}}
Object.defineProperty(navigator,'serial',{value:new Ser()});})()
'''
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',args=['--no-sandbox'])
    for erase in (False,True):
        ctx=b.new_context(viewport={'width':900,'height':1000}); pg=ctx.new_page(); ext=[];con=[]
        pg.on('request',lambda r:ext.append(r.url) if '127.0.0.1' not in r.url and not r.url.startswith(('data:','blob:')) else None)
        pg.on('console',lambda m:con.append(m.text)); pg.on('pageerror',lambda e:con.append('PAGEERR '+str(e)))
        pg.expose_function('__md5',lambda a:hashlib.md5(bytes(a)).hexdigest()); pg.add_init_script(MOCK)
        pg.goto('http://127.0.0.1:8123/')
        if a.pictures: pg.screenshot(path=a.pictures+'/p1.png',full_page=True)
        pg.get_by_role('button',name='Connect').click()
        pg.get_by_text('Install Host Info Stick').last.wait_for(timeout=15000); pg.wait_for_timeout(500)
        if a.pictures: pg.screenshot(path=a.pictures+'/p2.png')
        pg.locator('ew-list-item',has_text='Install Host Info Stick').click(); pg.wait_for_timeout(700)
        if erase: pg.locator('ew-checkbox').click()
        if a.pictures: pg.screenshot(path=a.pictures+'/p3.png')
        pg.locator('ew-text-button',has_text='Next').click(); pg.wait_for_timeout(500)
        pg.locator('ew-text-button',has_text='Install').last.click()
        try: pg.locator('ewt-page-message[label="Installation complete!"]').wait_for(timeout=60000)
        except Exception as e: print('NOT COMPLETE',str(e)[:200]); failed.append('complete')
        pg.wait_for_timeout(400)
        if a.pictures: pg.screenshot(path=a.pictures+'/p4.png')
        got=bytes(pg.evaluate('Array.from(window.__m.flash)'))
        fill=0xff if erase else 0x55
        ok=all(got[a:a+len(d)]==d for a,f in ((0,'hostinfostick.ino.bootloader.bin'),(0x8000,'hostinfostick.ino.partitions.bin'),(0xe000,'boot_app0.bin'),(0x10000,'hostinfostick.ino.bin')) for d in [open(B+f,'rb').read()])
        print('erase',erase,'| parts equal',ok,'| settings untouched',set(got[0x9000:0xe000])=={fill},'| erased',pg.evaluate('window.__m.erased'),'| external',ext)
        refused=[c for c in con if 'Content Security Policy' in c or 'PAGEERR' in c]
        print('  refused by the policy or page errors:',refused)
        if not ok or ext or refused or set(got[0x9000:0xe000])!={fill} or pg.evaluate('window.__m.erased')!=erase: failed.append(f'erase={erase}')
        ctx.close()
    # What the page does with a board in a different state
    def case(kind, want_text, want_menu, clicks=1, hang=False):
        ctx=b.new_context(viewport={'width':900,'height':1100}); pg=ctx.new_page(); err=[]
        pg.on('pageerror',lambda e:err.append(str(e))); pg.on('console',lambda m:err.append(m.text) if 'Content Security Policy' in m.text else None)
        pg.add_init_script(f"window.__case='{kind}'"); pg.add_init_script(MOCK)
        if hang: pg.add_init_script("const f=window.fetch;window.fetch=(u,o)=>String(u).includes('manifest')?new Promise(()=>{}):f(u,o)")   # the request never ends
        pg.goto('http://127.0.0.1:8123/')
        for k in range(clicks):
            pg.get_by_role('button',name='Connect').click(); pg.wait_for_timeout(500)
            pg.locator('#connect:enabled').wait_for(timeout=30000)
        menu=False
        if want_menu:
            try: pg.locator('ew-list-item',has_text='Install Host Info Stick').wait_for(timeout=10000); menu=True
            except Exception: pass
        else:
            pg.wait_for_timeout(16500 if hang else 500); menu=pg.locator('ewt-install-dialog').count()>0
        text=pg.locator('#status').inner_text(); ok=menu==want_menu and want_text in text and not err
        if a.pictures: pg.screenshot(path=f'{a.pictures}/case-{kind}.png',full_page=True)
        print(f'case {kind}: {"ok" if ok else "FAILED"} | menu {menu} | asked {pg.evaluate("window.__m.asked")} | {text!r} {err}')
        if not ok: failed.append(kind)
        ctx.close()
    case('known','',True)                                          # Host Info Stick in operation, write mode port already permitted
    case('app','now in write mode',False)                          # the same, but Chrome must ask for the new port
    case('app','',True,clicks=2)
    case('lost','left write mode',False)
    case('refuse','did not go into write mode',False)
    case('busy','did not open',False)
    case('nolist','did not show a list',False)
    case('none','No port selected',False)
    case('hang','does not answer',False,hang=True)
    b.close()
print('FAILED '+str(failed) if failed else 'PASSED'); sys.exit(bool(failed))
