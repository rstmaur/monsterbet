# Production-mode Meta Pixel network check using Meta's real pixel library.
# Site files are served locally as https://monsterbet.ai. Meta library scripts
# are downloaded (or read from META_SCRIPT_DIR), but every tracking event is
# intercepted, so no event is sent to Meta or Google.
# Run: python3 scripts/test-meta-network.py
import os, mimetypes, json
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
PID='2068535187154357'
checks=0

def ok(condition,message):
 global checks
 if not condition:
  raise AssertionError(message)
 checks+=1
 print('ok',message,flush=True)

cache={}

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),headless=True,args=['--no-sandbox'])

 def open_page(route,consent=None):
  # Meta's BotBlocking plugin drops events from the default HeadlessChrome
  # user agent. Use a normal browser user agent to test visitor behaviour.
  major=browser.version.split('.')[0]
  ctx=browser.new_context(service_workers='block',viewport={'width':1280,'height':800},
   user_agent=f'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/{major}.0.0.0 Safari/537.36')
  ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false});")
  if consent:
   ctx.add_init_script("if(!localStorage.getItem('mb_consent'))localStorage.setItem('mb_consent',JSON.stringify({choice:"+json.dumps(consent)+",timestamp:new Date().toISOString()}));")
  st={'meta':[],'events':[],'google':[],'configs':[],'errors':[]}
  def route_request(r):
   u=urlparse(r.request.url)
   host=u.hostname or ''
   if host=='monsterbet.ai':
    rel=u.path.lstrip('/')
    if not rel or rel.endswith('/'):rel+='index.html'
    f=(ROOT/rel).resolve()
    if ROOT in f.parents and f.is_file():
     return r.fulfill(status=200,body=f.read_bytes(),content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
    return r.fulfill(status=404,body='missing')
   if host=='connect.facebook.net':
    st['meta'].append(r.request.url)
    key=u.path
    try:
     if key not in cache:
      directory=os.environ.get('META_SCRIPT_DIR')
      if directory and key=='/en_US/fbevents.js':
       cache[key]=(Path(directory)/'fbevents.js').read_bytes()
      elif directory and key=='/signals/config/'+PID:
       cache[key]=(Path(directory)/'config.js').read_bytes()
      else:
       response=r.fetch()
       if response.status!=200:
        st['errors'].append(f'Meta script {key}: HTTP {response.status}')
        return r.abort()
       cache[key]=response.body()
     if key=='/signals/config/'+PID:st['configs'].append(key)
     return r.fulfill(status=200,body=cache[key],content_type='application/javascript')
    except Exception as e:
     st['errors'].append(f'Meta script {key}: {e}')
     return r.abort()
   if host=='facebook.com' or host.endswith('.facebook.com') or host=='instagram.com' or host.endswith('.instagram.com'):
    st['meta'].append(r.request.url)
    if u.path.rstrip('/')=='/tr':
     q=parse_qs(u.query)
     try:
      if r.request.post_data:
       q.update(parse_qs(r.request.post_data))
     except Exception:
      pass
     st['events'].append(q)
    return r.fulfill(status=200,body=b'',content_type='image/gif')
   if any(x in host for x in ('googletagmanager.com','google-analytics.com','doubleclick.net')):
    st['google'].append(r.request.url)
   return r.abort()
  ctx.route('**/*',route_request)
  page=ctx.new_page()
  page.on('pageerror',lambda e:st['errors'].append(str(e)))
  response=page.goto('https://monsterbet.ai'+route,wait_until='load')
  ok(response.status==200,route+': page loads')
  page.wait_for_timeout(300)
  return ctx,page,st

 def pageviews(st):
  return [e for e in st['events'] if e.get('id')==[PID] and e.get('ev')==['PageView']]

 def wait_pageview(page,st,n):
  for _ in range(100):
   if len(pageviews(st))>=n:break
   page.wait_for_timeout(100)
  page.wait_for_timeout(500)

 for route in ['/','/b/','/confidentialite/','/privacy/']:
  ctx,page,st=open_page(route)
  ok(not st['meta'] and not st['google'],route+': no Meta or Google tracking before consent')
  ok(page.evaluate("typeof window.fbq")=='undefined',route+': fbq absent before consent')
  ok(page.locator('noscript img[src*="facebook.com/tr"]').count()==0,route+': no unconditional noscript pixel')
  page.click('#mb-consent [data-consent="granted"]')
  wait_pageview(page,st,1)
  views=pageviews(st)
  ok(bool(st['configs']),route+': pixel configuration loaded')
  ok(len(views)==1,route+': accepting sends one facebook.com/tr request with id='+PID+'&ev=PageView' + ('' if len(views)==1 else ': received '+str([{'id':e.get('id'),'ev':e.get('ev')} for e in st['events']])))
  ok(bool(views[0].get('eid')) and views[0]['eid'][0].startswith('mb_pageview_'),route+': PageView includes shared event ID')
  state=page.evaluate("() => ({callMethod:!!(window.fbq&&window.fbq.callMethod),queue:window.fbq?window.fbq.queue.length:null,locked:window.fbq&&window.fbq.instance?window.fbq.instance.locks.isConsentLocked():null})")
  ok(state=={'callMethod':True,'queue':0,'locked':False},route+': Meta library processed the queue without a consent lock')
  first=views[0]['eid'][0]
  page.reload(wait_until='load')
  wait_pageview(page,st,2)
  views=pageviews(st)
  ok(len(views)==2 and views[1]['eid'][0]!=first,route+': reload with stored consent sends one new PageView')
  ok(page.locator('#mb-consent').count()==0,route+': stored consent keeps banner closed')

  page.click('footer .mbc-preferences')
  with page.expect_navigation(wait_until='load'):
   page.click('#mb-consent [data-consent="denied"]')
  st['meta'].clear();st['events'].clear();st['google'].clear()
  page.wait_for_timeout(700)
  page.reload(wait_until='load')
  page.wait_for_timeout(700)
  ok(not st['meta'] and not st['google'] and not st['events'],route+': withdrawing consent stops Meta and Google tracking')
  ok(not st['errors'],route+': no errors '+str(st['errors']))
  ctx.close()

 ctx,page,st=open_page('/',consent=None)
 page.click('#mb-consent [data-consent="denied"]')
 page.reload(wait_until='load')
 page.wait_for_timeout(800)
 ok(not st['meta'] and not st['google'] and not st['events'],'refused visitor: no tracking on visit or reload')
 ctx.close()
 browser.close()

print('passed',checks)
