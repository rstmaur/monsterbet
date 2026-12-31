# Run with Python Playwright. All site, analytics and subscription requests are intercepted.
import os
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse, parse_qs
from pathlib import Path
import mimetypes, json, re, time

ROOT=Path(__file__).resolve().parents[1]
FB='IwAR' + 'x'*180
Q='?utm_source=facebook&utm_medium=paid_social&utm_campaign=mb_nfl_playoffs&utm_content=nfl_c1&utm_term=usca_21plus_nfl&utm_id=120255104222940020&ad_id=120255207494160020&fbclid='+FB
checks=0
def ok(c,msg):
 global checks
 if not c: raise AssertionError(msg)
 checks+=1
 print('ok',msg,flush=True)

with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),headless=True,args=['--no-sandbox'])
 def new(route='/b/',query=Q,saved=False,mode='success',pixel=True,callback=True,consent='granted'):
   ctx=b.new_context(viewport={'width':390,'height':664},service_workers='block')
   st={'requests':[],'log':[],'mode':mode,'posts':[],'errors':[],'whop':[],'pixel':0}
   def record(source,entry):
     entry['t']=time.time()
     st['log'].append(entry)
   ctx.expose_binding('captureEvent',record)
   ctx.add_init_script("""(() => {
     let req = 0;
     function send(x){ try { window.captureEvent(x); } catch(e){} }
     const origPush=Array.prototype.push;
     window.dataLayer=window.dataLayer||[];
     window.dataLayer.push=function(){
       for(const a of arguments){
         const v=Array.from(a);
         if(v[0]==='consent'){
           send({src:'ga-consent',name:v[1],params:v[2]||{}});
         }
         if(v[0]==='config'){
           send({src:'ga-config',name:'page_view',params:v[2]||{}});
         }
         if(v[0]==='event'){
           const p=v[2]||{};
           send({src:'ga',name:v[1],params:p});
           if(window.__callback && typeof p.event_callback==='function') setTimeout(p.event_callback,40);
         }
       }
       return origPush.apply(this,arguments);
     };
   })();""".replace("window.__callback","true" if callback else "false"))
   if consent:
     ctx.add_init_script("if(location.hostname==='monsterbet.ai'&&!localStorage.getItem('mb_consent'))localStorage.setItem('mb_consent',JSON.stringify({choice:"+json.dumps(consent)+",timestamp:new Date().toISOString()}));")
   ctx.on('request',lambda q:st['requests'].append(q.url))
   if saved:
     ctx.add_init_script("if(location.hostname==='monsterbet.ai')localStorage.setItem('mb_guide_email','buyer+private@example.com');")
   def route_req(r):
     u=urlparse(r.request.url)
     if u.hostname=='monsterbet.ai':
       rel=u.path.lstrip('/')
       if not rel or rel.endswith('/'): rel+='index.html'
       f=ROOT/rel
       if not f.is_file(): return r.fulfill(status=404,body='missing')
       data=f.read_bytes()
       if rel=='js/funnel-tracking.js' and not pixel:
         data=data.replace(b"var META_PIXEL_ID = '2068535187154357';",b"var META_PIXEL_ID = '';")
       return r.fulfill(status=200,body=data,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
     if u.hostname=='www.googletagmanager.com':
       return r.fulfill(status=200,content_type='application/javascript',
         body="document.cookie='_ga=GA1.1.test; Path=/; Secure';")
     if u.hostname=='connect.facebook.net':
       st['pixel']+=1
       return r.fulfill(status=200,content_type='application/javascript',body="""
       (function(){
         function log(a){var v=Array.from(a);window.captureEvent({src:'meta',name:v[0]==='track'?v[1]:v[0],params:v[2]||{},pixelId:v[0]==='init'?v[1]:null,id:v[3]&&v[3].eventID,href:location.href});}
         document.cookie='_fbp=fb.1.test; Path=/; Secure';
         (window.fbq.queue||[]).forEach(log);
         window.fbq.callMethod=function(){log(arguments)};
       })();""")
     if u.hostname=='api.goechoxen.com':
       h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}
       if r.request.method=='OPTIONS':return r.fulfill(status=204,headers=h)
       st['posts'].append(json.loads(r.request.post_data or '{}'))
       m=st['mode']
       if m=='timeout':return
       if m=='network':return r.abort()
       return r.fulfill(status=500 if m=='error' else 200,content_type='application/json',headers=h,body=json.dumps({'ok':m not in ('error','false')}))
     if u.hostname in ('whop.com','www.whop.com'):
       st['whop'].append(r.request.url)
       st['log'].append({'src':'nav','name':'whop','href':r.request.url,'t':time.time()})
       return r.fulfill(status=200,content_type='text/html',body='<title>Mock Whop</title>')
     return r.abort()
   ctx.route('**/*',route_req)
   page=ctx.new_page()
   page.on('pageerror',lambda e:st['errors'].append(str(e)))
   page.goto('https://monsterbet.ai'+route+query,wait_until='load')
   page.wait_for_timeout(100)
   return ctx,page,st

 def names(st,src='ga'):
   return [e['name'] for e in st['log'] if e['src']==src and e['name'] not in ('init','set')]
 def ev(st,name,src='ga'):
   return [e for e in st['log'] if e['src']==src and e['name']==name]
 def click(page):
   a=page.locator('a[data-cta-location="hero"][data-plan-id]')
   if a.count()==0:a=page.locator('a[href*="whop.com/checkout/"]').first
   a.first.click()
 def fill(page):
   page.fill('#mbpc-email','buyer+private@example.com')
   page.fill('#mbpc-firstname','PrivateFirstName')
   page.check('#mbpc-consent')
   page.click('#mb-precheckout .mbpc-submit')
 def waitwhop(page,st):
   for _ in range(100):
     if st['whop']:break
     page.wait_for_timeout(60)
   page.wait_for_timeout(80)
 def checkurl(url,label):
   q=parse_qs(urlparse(url).query)
   expected=parse_qs(Q.lstrip('?'))
   bad=[k for k,v in expected.items() if q.get(k)!=v]
   ok(not bad and q.get('a')==['xentraffic'],label+' carries all UTMs, ad_id, full fbclid and a=xentraffic '+str(bad))
 def finish(ctx,st,label):
   tracking=[e for e in st['log'] if e['src']!='nav']
   raw=json.dumps(tracking)
   ok('buyer+private' not in raw and 'PrivateFirstName' not in raw,label+': no email or name in analytics')
   ok(not st['errors'],label+': no page errors '+str(st['errors']))
   ctx.close()

 allpages=['/','/b/','/verify-an-edge/','/edge-calculator/','/thank-you/']
 for route in allpages:
   ctx,page,st=new(route,query=('?email=buyer%2Bprivate%40example.com' if route=='/thank-you/' else Q))
   pv=ev(st,'PageView','meta')
   ok(len(pv)==1 and bool(pv[0]['id']),route+': one Meta PageView with event ID')
   init=ev(st,'init','meta')
   ok(len(init)==1 and init[0]['pixelId']=='2068535187154357',route+": fbq('init','2068535187154357')")
   if route=='/thank-you/':ok('email=' not in pv[0]['href'],'thank-you URL cleaned before Meta PageView')
   finish(ctx,st,route)

 ctx,page,st=new(pixel=False)
 ok(st['pixel']==0 and page.evaluate('typeof window.fbq')=='undefined','unconfigured Pixel ID loads no Meta script')
 finish(ctx,st,'disabled pixel')

 # Open, validate, close
 ctx,page,st=new()
 click(page);page.wait_for_timeout(100)
 ok(page.locator('#mb-precheckout').is_visible(),'modal opens')
 ok(names(st)==['precheckout_modal_view'],'opening modal sends only precheckout_modal_view')
 page.click('#mb-precheckout .mbpc-submit')
 page.keyboard.press('Escape');page.wait_for_timeout(100)
 ok(names(st)==['precheckout_modal_view','form_error','precheckout_close'],'validation error and close: no checkout event')
 ok(not st['whop'],'closing modal does not navigate')
 finish(ctx,st,'close')

 expected={
 'success':['precheckout_modal_view','generate_lead','whop_cta_click','begin_checkout'],
 'error':['precheckout_modal_view','form_error','whop_cta_click','begin_checkout'],
 'false':['precheckout_modal_view','form_error','whop_cta_click','begin_checkout'],
 'network':['precheckout_modal_view','form_error','whop_cta_click','begin_checkout'],
 'timeout':['precheckout_modal_view','form_error','whop_cta_click','begin_checkout'],
 }
 for mode in expected:
   ctx,page,st=new(mode=mode)
   click(page);fill(page);waitwhop(page,st)
   ok(names(st)==expected[mode],mode+' order: '+str(names(st)))
   checkurl(st['whop'][0],mode)
   bc=ev(st,'begin_checkout')[0]['params']
   meta=ev(st,'InitiateCheckout','meta')
   ok(bc['checkout_path']=='submit' and bc['currency']=='USD' and bc['value']==27 and
      bc['items'][0]['plan_id']=='plan_zRyg7Gq4PH7X6' and bc['cta_location']=='hero' and
      bc['ad_id']=='120255207494160020' and bc['landing_variant']=='variant_b' and
      bc['transport_type']=='beacon',mode+': begin_checkout parameters')
   ok(len(meta)==1 and meta[0]['id']==bc['event_id'],mode+': shared InitiateCheckout event ID')
   if mode=='success':
     lead=ev(st,'generate_lead')[0]['params']; ml=ev(st,'Lead','meta')
     ok(lead['lead_source']=='precheckout' and lead['form_id']=='cyberimpact_144' and lead['form_location']=='hero'
        and lead['plan_id']=='plan_zRyg7Gq4PH7X6' and lead['ad_id']=='120255207494160020'
        and lead['landing_variant']=='variant_b' and len(ml)==1 and ml[0]['id']==lead['event_id'],
        'confirmed group 144 lead parameters and shared Lead event ID')
   else:
     ok(not ev(st,'Lead','meta'),mode+': no Meta Lead')
   order=[e['name'] for e in st['log']]
   ok(order.index('begin_checkout')<order.index('whop'),mode+': checkout tracked before Whop request')
   finish(ctx,st,mode)

 for route in allpages[:4]:
   for kind in ['skip','direct']:
     ctx,page,st=new(route,saved=(kind=='direct'))
     click(page)
     if kind=='skip':page.click('.mbpc-skip')
     waitwhop(page,st)
     exp=(['precheckout_modal_view','precheckout_skip'] if kind=='skip' else [])+['whop_cta_click','begin_checkout']
     ok(names(st)==exp,route+' '+kind+' order: '+str(names(st)))
     checkurl(st['whop'][0],route+' '+kind)
     ok(ev(st,'begin_checkout')[0]['params']['checkout_path']==kind,route+' '+kind+': checkout_path')
     finish(ctx,st,route+' '+kind)

 for kind in ['skip','direct','submit']:
   for cb in [True,False]:
     ctx,page,st=new(saved=(kind=='direct'),callback=cb)
     page.evaluate("document.querySelectorAll('a[href*=\"whop.com/checkout/\"]').forEach(a=>a.removeAttribute('target'))")
     click(page)
     if kind=='skip':page.click('.mbpc-skip')
     if kind=='submit':fill(page)
     waitwhop(page,st)
     bc=ev(st,'begin_checkout')
     nav=ev(st,'whop','nav')
     ok(len(bc)==1 and len(nav)==1 and nav[0]['t']>=bc[0]['t'],f'same-tab {kind}, callback={cb}: one checkout before navigation')
     checkurl(st['whop'][0],f'same-tab {kind}')
     finish(ctx,st,f'same-tab {kind}')

 # persistence, cookies, macros
 ctx,page,st=new()
 cookies={c['name']:c['value'] for c in ctx.cookies()}
 from urllib.parse import unquote
 fbc=unquote(cookies.get('_fbc',''))
 ok(bool(re.fullmatch(r'fb\.1\.\d+\.'+re.escape(FB),fbc)),'_fbc cookie has Meta format')
 page.reload(wait_until='load')
 ok(unquote({c['name']:c['value'] for c in ctx.cookies()}.get('_fbc',''))==fbc,'_fbc keeps original timestamp on reload')
 page.goto('https://monsterbet.ai/verify-an-edge/',wait_until='load')
 checkurl(page.locator('a[href*="whop.com/checkout/"]').first.get_attribute('href'),'internal page')
 page.fill('#guideFirstName','PrivateFirstName')
 page.fill('#guideEmail','buyer+private@example.com')
 page.check('#guideConsent')
 page.locator('#guideForm button[type=submit]').click()
 page.wait_for_timeout(300)
 leads=ev(st,'generate_lead')
 ok(len(leads)==1,'guide form sends one generate_lead')
 lp=leads[0]['params']
 ok(lp['lead_source']=='guide_pdf' and lp['form_id']=='cyberimpact_143' and lp['ad_id']=='120255207494160020'
    and lp['landing_variant']=='tool_verify_an_edge','guide group 143 includes ad_id and landing_variant')
 ok(ev(st,'Lead','meta')[0]['id']==lp['event_id'],'guide Lead shares event ID')
 finish(ctx,st,'persistence and guide')

 for route in allpages[:4]:
   ctx,page,st=new(route,query='?utm_source=facebook&utm_medium=paid_social&utm_campaign=%7B%7Bcampaign.name%7D%7D&utm_id=%7B%7Bcampaign.id%7D%7D&ad_id=%7B%7Bad.id%7D%7D&fbclid=%7B%7Bfbclid%7D%7D')
   links=page.eval_on_selector_all('a[href*="whop.com/checkout/"]','as=>as.map(a=>a.href)')
   stored=page.evaluate("JSON.stringify(sessionStorage)+JSON.stringify(localStorage)")
   ok(all('{{' not in x and '%7B' not in x.upper() for x in links) and '{{' not in stored,route+': unresolved macros removed from links and storage')
   click(page);page.click('.mbpc-skip');waitwhop(page,st)
   url=st['whop'][0]
   ok('{{' not in url and '%7B' not in url.upper() and 'utm_source=facebook' in url,route+': checkout navigation strips macros and keeps valid params')
   finish(ctx,st,route+' macros')

 ctx,page,st=new()
 page.evaluate("sessionStorage.setItem('mb_campaign',JSON.stringify({utm_source:'facebook',ad_id:'{{ad.id}}'}))")
 page.goto('https://monsterbet.ai/edge-calculator/',wait_until='load')
 href=page.locator('a[href*="whop.com/checkout/"]').first.get_attribute('href')
 ok('ad_id=' not in href,'previously stored unresolved macro is removed')
 finish(ctx,st,'stored macro')

 ctx,page,st=new()
 page.evaluate("document.documentElement.style.scrollBehavior='auto'")
 for frac in [0.1,0.3,0.5,0.7,1,0.2,1]:
   page.evaluate("(f)=>window.scrollTo({top:f*document.documentElement.scrollHeight,behavior:'instant'})",frac)
   page.wait_for_timeout(100)
 depths=[e['params']['percent_scrolled'] for e in ev(st,'scroll_depth')]
 ok(depths==[25,50,75,90],'scroll depth once each: '+str(depths))
 finish(ctx,st,'scroll')

 # ---- Consent banner ----
 def tracking_requests(st):
   return [u for u in st['requests'] if any(d in (urlparse(u).hostname or '') for d in
      ('googletagmanager.com','connect.facebook.net','google-analytics.com','facebook.com','doubleclick.net'))]
 def tracking_cookies(ctx):
   return [c['name'] for c in ctx.cookies() if c['name'].startswith(('_ga','_fbc','_fbp'))]
 def storage(page):
   return page.evaluate("JSON.stringify({local:Object.assign({},localStorage),session:Object.assign({},sessionStorage)})")
 def no_tracking(ctx,page,st,label):
   ok(not tracking_requests(st),label+': no Google or Meta tracking requests '+str(tracking_requests(st)))
   ok(not tracking_cookies(ctx),label+': no _ga/_fbc/_fbp cookies')
   ok(FB not in storage(page),label+': fbclid not persisted')
   ok(not [e for e in st['log'] if e['src'] in ('ga','meta','ga-config')],label+': no analytics events')

 for route in allpages:
   ctx,page,st=new(route,consent=None)
   banner=page.locator('#mb-consent')
   ok(banner.is_visible(),route+': consent banner visible on first visit')
   no_tracking(ctx,page,st,route+' before consent')
   styles=page.eval_on_selector_all('#mb-consent button',"els=>els.map(e=>{const c=getComputedStyle(e);return {text:e.textContent,bg:c.backgroundColor,color:c.color,border:c.border,w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)}})")
   ok([x['text'] for x in styles]==['Refuser','Accepter'] and
      all(styles[0][k]==styles[1][k] for k in ('bg','color','border','w','h')),route+': equal Accept and Refuse buttons')
   box=banner.bounding_box()
   ok(box['x']>=0 and box['x']+box['width']<=390 and box['y']+box['height']<=664,route+': banner fits mobile viewport')
   if route!='/thank-you/':
     links=page.eval_on_selector_all('a[href*="whop.com/checkout/"]','as=>as.map(a=>a.href)')
     ok(all('fbclid=' not in x for x in links),route+': fbclid withheld from Whop before consent')
     page.evaluate("""() => {const a=Array.from(document.querySelectorAll('a[href*="whop.com/checkout/"]')).find(a=>a.getClientRects().length&&getComputedStyle(a).visibility!=='hidden'&&!a.closest('.sticky-cta'));a.scrollIntoView({block:'center',behavior:'instant'});}""")
     page.wait_for_timeout(100)
     reachable=page.evaluate("""() => Array.from(document.querySelectorAll('a[href*="whop.com/checkout/"]')).some(a=>{if(!a.getClientRects().length)return false;const r=a.getBoundingClientRect();const e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!e&&(e===a||a.contains(e));})""")
     ok(reachable,route+': a Whop CTA remains reachable while banner is open')
   if route=='/b/' and os.environ.get('SCREENSHOT_DIR'):
     page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
     page.wait_for_timeout(100)
     page.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'],'consent-mobile.png'))
     page.set_viewport_size({'width':1280,'height':800})
     page.wait_for_timeout(100)
     page.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'],'consent-desktop.png'))
     page.set_viewport_size({'width':390,'height':664})
   page.click('#mb-consent [data-consent="granted"]')
   page.wait_for_timeout(200)
   stored=page.evaluate("JSON.parse(localStorage.getItem('mb_consent'))")
   ok(stored['choice']=='granted' and bool(stored['timestamp']),route+': acceptance stored with timestamp')
   ok(not banner.count(),route+': banner closes after acceptance')
   ok(any('googletagmanager.com' in u for u in st['requests']) and any('connect.facebook.net' in u for u in st['requests']),route+': accepting loads GA4 and Meta Pixel')
   ok(len(ev(st,'page_view','ga-config'))==1 and len(ev(st,'PageView','meta'))==1,route+': one GA4 and Meta page view after acceptance')
   cm=[(e['name'],e['params']) for e in st['log'] if e['src']=='ga-consent']
   keys=['ad_storage','analytics_storage','ad_user_data','ad_personalization']
   ok(len(cm)==2 and cm[0][0]=='default' and all(cm[0][1].get(k)=='denied' for k in keys)
      and cm[1][0]=='update' and all(cm[1][1].get(k)=='granted' for k in keys),route+': Consent Mode v2 defaults denied, then granted')
   seq=[(e['src'],e['name']) for e in st['log']]
   ok(seq.index(('ga-consent','default'))<seq.index(('ga-config','page_view')),route+': consent defaults precede GA4 configuration')
   if route=='/thank-you/':
     ok(len(ev(st,'whop_thank_you_view'))==1,'thank-you: initial event sent after acceptance')
   if route=='/b/':
     page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
     page.wait_for_timeout(80)
     page.evaluate("window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})")
     page.wait_for_timeout(150)
     ok([e['params']['percent_scrolled'] for e in ev(st,'scroll_depth')]==[25,50,75,90],'consent accepted: scroll events work')
     page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
     page.wait_for_timeout(100)
     click(page);fill(page);waitwhop(page,st)
     ok(len(ev(st,'generate_lead'))==1 and len(ev(st,'whop_cta_click'))==1 and len(ev(st,'begin_checkout'))==1,'consent accepted: lead and checkout events work')
     checkurl(st['whop'][0],'accepted after first visit')
   st['log'].clear();st['requests'].clear()
   page.goto('https://monsterbet.ai'+route+Q,wait_until='load');page.wait_for_timeout(100)
   ok(page.locator('#mb-consent').count()==0 and len(ev(st,'PageView','meta'))==1,route+': accepted choice remembered on later visit')

   page.locator('footer .mbc-preferences').click()
   ok(page.locator('#mb-consent').is_visible(),route+': footer reopens cookie preferences')
   with page.expect_navigation(wait_until='load'):
     page.click('#mb-consent [data-consent="denied"]')
   page.wait_for_timeout(100)
   ok(page.evaluate("JSON.parse(localStorage.getItem('mb_consent')).choice")=='denied',route+': withdrawal stored')
   ok(not tracking_cookies(ctx) and FB not in storage(page),route+': withdrawal removes tracking cookies and fbclid')
   finish(ctx,st,route+' consent')

 for route in allpages:
   ctx,page,st=new(route,consent=None)
   page.click('#mb-consent [data-consent="denied"]')
   no_tracking(ctx,page,st,route+' refused')
   stored=page.evaluate("JSON.parse(localStorage.getItem('mb_consent'))")
   ok(stored['choice']=='denied' and bool(stored['timestamp']),route+': refusal stored with timestamp')
   page.reload(wait_until='load');page.wait_for_timeout(100)
   ok(page.locator('#mb-consent').count()==0,route+': refusal remembered on reload')
   no_tracking(ctx,page,st,route+' refused reload')
   if route!='/thank-you/':
     click(page)
     ok(page.locator('#mb-precheckout').is_visible(),route+': refused visitor can open checkout modal')
     fill(page);waitwhop(page,st)
     ok(len(st['whop'])==1,route+': refused visitor reaches Whop')
     q=parse_qs(urlparse(st['whop'][0]).query)
     ok(q.get('a')==['xentraffic'] and q.get('utm_source')==['facebook'] and 'fbclid' not in q,route+': refused checkout keeps affiliate and current UTMs, without fbclid')
     no_tracking(ctx,page,st,route+' refused checkout')
   else:
     page.locator('footer .mbc-preferences').click()
     page.click('#mb-consent [data-consent="granted"]')
     page.wait_for_timeout(150)
     ok(any('googletagmanager.com' in u for u in st['requests']) and len(ev(st,'PageView','meta'))==1,route+': refused visitor can later accept')
   finish(ctx,st,route+' refusal')

 ctx,page,st=new('/verify-an-edge/',consent=None)
 page.click('#mb-consent [data-consent="denied"]')
 page.click('footer .mbc-preferences')
 page.click('#mb-consent [data-consent="granted"]')
 page.fill('#guideFirstName','PrivateFirstName')
 page.fill('#guideEmail','buyer+private@example.com')
 page.check('#guideConsent')
 page.locator('#guideForm button[type=submit]').click()
 page.wait_for_timeout(250)
 ok(len(ev(st,'generate_lead'))==1 and len(ev(st,'Lead','meta'))==1,'changed refusal to acceptance: guide lead works')
 finish(ctx,st,'guide consent change')

 # ---- Privacy policy pages ----
 import xml.etree.ElementTree as ET
 sitemap=(ROOT/'sitemap.xml').read_text()
 locations=[e.text for e in ET.fromstring(sitemap).iter() if e.tag.endswith('}loc')]
 policies=['/confidentialite/','/privacy/']
 for policy in policies:
   ok('https://monsterbet.ai'+policy in locations,policy+': listed in sitemap')

 for route in allpages+policies:
   for location in ('#mb-consent','footer'):
     ctx,page,st=new(route,consent=None)
     target='/confidentialite/' if route=='/confidentialite/' else '/privacy/'
     label='Politique de confidentialité' if target=='/confidentialite/' else 'Privacy Policy'
     selector=location+(' .mbc-banner-privacy' if location=='#mb-consent' else ' .mbc-privacy')
     link=page.locator(selector).first
     ok(link.is_visible() and link.get_attribute('href')==target and link.inner_text()==label,route+': '+location+' policy link matches page language')
     if location=='footer':
       ok(page.locator('footer p').filter(has=page.locator('.mbc-preferences')).locator('.mbc-privacy').count()>=1,route+': footer policy link is next to cookie preferences')
     with page.expect_navigation(wait_until='load') as nav:
       link.click()
     response=nav.value
     ok(response.status==200 and urlparse(page.url).path==target,route+': '+location+' policy link opens '+target)
     page.wait_for_timeout(100)
     no_tracking(ctx,page,st,route+' -> '+location+' policy')
     finish(ctx,st,route+' -> '+location+' policy')

 for policy in policies:
   ctx,page,st=new(policy,consent=None)
   ok(page.locator('html').get_attribute('lang')==('fr' if policy==policies[0] else 'en'),policy+': correct language')
   ok(page.locator('.draft-banner').count()==0 and 'Draft for legal review' not in page.content(),policy+': no draft banner')
   ok(not re.search('|'.join(['À CONF'+'IRMER','TO CONF'+'IRM']),page.content()),policy+': no remaining placeholders')
   ok(page.locator('#mb-consent').is_visible(),policy+': consent banner visible')
   no_tracking(ctx,page,st,policy+' before consent')
   ok(not any(k in storage(page) for k in ('mb_campaign','mb_fbclid','_fbc','_fbp')),policy+': no tracking storage before consent')
   ok(page.evaluate("document.documentElement.scrollWidth<=window.innerWidth"),policy+': no horizontal overflow on mobile')
   body=page.locator('article.policy').inner_text()
   ok(all(x in body for x in ('G-5VBBKZWLYL','2068535187154357','CyberImpact','_fbc','_fbp','mb_consent','mb_guide_email','GitHub Pages','Google Fonts','Whop','21+')),policy+': inventory and age limit disclosed')
   if os.environ.get('SCREENSHOT_DIR'):
     page.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'],'policy-'+policy.strip('/')+'-mobile.png'))
     page.set_viewport_size({'width':1280,'height':900})
     page.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'],'policy-'+policy.strip('/')+'-desktop.png'))
     page.set_viewport_size({'width':390,'height':664})
   other='/privacy/' if policy==policies[0] else '/confidentialite/'
   with page.expect_navigation(wait_until='load') as nav:
     page.locator('header a[hreflang]').click()
   ok(nav.value.status==200 and urlparse(page.url).path==other,policy+': language switch opens other policy')
   page.wait_for_timeout(100)
   no_tracking(ctx,page,st,policy+' language switch')
   page.goto('https://monsterbet.ai'+policy+Q,wait_until='load')
   page.click('#mb-consent [data-consent="granted"]')
   page.wait_for_timeout(200)
   ok(any('googletagmanager.com' in u for u in st['requests']) and any('connect.facebook.net' in u for u in st['requests']),policy+': accepting loads GA4 and Meta Pixel')
   ok(len(ev(st,'page_view','ga-config'))==1 and len(ev(st,'PageView','meta'))==1,policy+': one GA4 and Meta page view after acceptance')
   page.locator('[data-cookie-preferences]').click()
   ok(page.locator('#mb-consent').is_visible(),policy+': in-page cookie preferences opens banner')
   with page.expect_navigation(wait_until='load'):
     page.click('#mb-consent [data-consent="denied"]')
   page.wait_for_timeout(150)
   ok(page.evaluate("JSON.parse(localStorage.getItem('mb_consent')).choice")=='denied' and not tracking_cookies(ctx),policy+': withdrawal removes tracking cookies')
   st['requests'].clear();st['log'].clear()
   page.reload(wait_until='load');page.wait_for_timeout(100)
   no_tracking(ctx,page,st,policy+' after withdrawal')
   finish(ctx,st,policy+' accept and withdraw')

   ctx,page,st=new(policy,consent=None)
   page.click('#mb-consent [data-consent="denied"]')
   page.reload(wait_until='load');page.wait_for_timeout(100)
   ok(page.locator('#mb-consent').count()==0,policy+': refusal remembered on reload')
   no_tracking(ctx,page,st,policy+' refused reload')
   finish(ctx,st,policy+' refusal')

 print('passed',checks)
 b.close()
