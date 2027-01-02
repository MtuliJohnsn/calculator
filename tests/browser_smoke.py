"""Optional browser smoke test: python3 -m pip install playwright; playwright install chromium.
Set CHROMIUM_PATH to use an already installed Chromium binary.
"""
import os
import time
import json
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
try:
    with sync_playwright() as p:
        options={'headless':True}
        if os.environ.get('CHROMIUM_PATH'):options['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(**options)
        page=browser.new_page(viewport={'width':1440,'height':960}, permissions=['clipboard-read','clipboard-write'])
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        # Record unintended third-party requests before blocking them.
        page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
        fx_url='https://open.er-api.com/v6/latest/USD'
        fx_rates={'USD':1,'EUR':.9,'GBP':.8,'CAD':1.4,'AUD':1.5,'INR':83,'KES':130,'TZS':2500,'NGN':1500,'ZAR':18,'JPY':150,'CHF':.88,'CNY':7.2,'AED':3.67,'MXN':20,'BRL':5.5,'NZD':1.8,'UGX':4200,'XOF':600,'FOK':7}
        def mock_rates(route):
            now=int(time.time())
            route.fulfill(status=200,content_type='application/json',headers={'Access-Control-Allow-Origin':'*'},body=json.dumps({'result':'success','base_code':'USD','rates':fx_rates,'time_last_update_unix':now-3600,'time_next_update_unix':now+82800}))
        page.route(fx_url,mock_rates)
        unexpected_requests=[]
        page.context.on('request',lambda request: unexpected_requests.append(request.url) if request.url.startswith(('http://','https://')) and not request.url.startswith(base) and request.url!=fx_url else None)
        # Simulate an old installed app with stale HTML without executing old ad code.
        page.goto(base+'ads.txt')
        old_cache='habari-professional-20261223-accuracy-v3'
        page.evaluate("""async key => {
            const cache=await caches.open(key);
            await cache.put('/',new Response('old advertising cache'));
        }""",old_cache)
        page.goto(base)
        page.evaluate('navigator.serviceWorker.ready')
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        assert old_cache not in page.evaluate('caches.keys()')
        assert page.locator('meta[name="monetag"]').count()==0
        assert page.locator('script:not([src])').count()==0
        for asset in ['favicon.svg','favicon.png','favicon.ico','apple-touch-icon.png']:
            response=page.request.get(base+asset)
            assert response.status==200,asset
            assert response.headers['content-type'].startswith('image/'),asset
        assert page.request.get(base+'ads.txt').text().strip()=='google.com, pub-4699206995933389, DIRECT, f08c47fec0942fa0'
        assert page.locator('meta[name="google-adsense-account"]').get_attribute('content')=='ca-pub-4699206995933389'
        for asset,size in [('favicon.png',96),('apple-touch-icon.png',180)]:
            dimensions=page.evaluate("""async path => {
                const icon=new Image(); icon.src=path; await icon.decode();
                return [icon.naturalWidth,icon.naturalHeight];
            }""",base+asset)
            assert dimensions==[size,size],asset
        cards=page.locator('.tool-card')
        assert cards.count()==34
        assert page.locator('.tool-card[href="fuel-cost-calculator.html"] h3').inner_text()=='Fuel & Road Trip Cost Calculator'
        paths=[a.get_attribute('href') for a in cards.all()]
        page.locator('#tool-search').fill('mortgage')
        assert page.locator('.tool-card:visible').count()==2
        assert page.locator('.tool-card:visible[href="mortgage-calculator.html"]').count()==1
        assert page.locator('.tool-card:visible[href="rent-vs-buy-calculator.html"]').count()==1
        page.locator('#clear-search').click()
        assert page.locator('#tool-search').input_value()==''
        assert page.locator('.tool-card:visible').count()==34
        page.locator('#tool-search').fill('fuel')
        assert page.locator('.tool-card:visible').count()==1
        # Mimic a third-party capture listener swallowing the later click.
        page.evaluate("""() => window.addEventListener('click', event => {
            if (event.target.closest('#clear-search')) {
                event.preventDefault(); event.stopImmediatePropagation();
            }
        }, {capture:true, once:true})""")
        page.locator('#clear-search').click()
        assert page.locator('#tool-search').input_value()==''
        assert page.locator('#search-status').inner_text()=='34 calculators available.'
        page.locator('#tool-search').fill('doordash')
        assert page.locator('.tool-card:visible').count()==1
        page.locator('#clear-search').press('Enter')
        assert page.locator('#tool-search').input_value()==''
        assert page.locator('.tool-card:visible').count()==34
        page.locator('#tool-search').fill('paycheck')
        assert page.locator('.tool-card:visible').count()==2
        page.locator('#tool-search').press('Escape')
        assert page.locator('.tool-card:visible').count()==34
        page.locator('#tool-search').fill('no-match-1234')
        assert page.locator('.tool-card:visible').count()==0
        page.locator('.main-nav a[href="/#business"]').click()
        assert page.locator('.tool-card:visible').count()==34
        page.evaluate('window.scrollTo(0, 600)')
        page.locator('.back-to-top').wait_for(state='visible')
        page.locator('.back-to-top').click()
        page.wait_for_function('window.scrollY === 0')
        assert page.locator('header a[href="https://habari.uk"]').count()==0
        assert page.locator('footer a[href="https://habari.uk"]').count()==0
        if os.environ.get('SCREENSHOT_DIR'):
            page.screenshot(path=str(Path(os.environ['SCREENSHOT_DIR'])/'home.png'),full_page=True)
        for path in paths+['discount-calculator.htm']:
            assert page.goto(base+path).status==200,path
            page.locator('#result').wait_for(state='visible')
            assert page.locator('#result').is_visible(),path
            assert '—' not in page.locator('#result').inner_text(),path
            assert page.locator('.copy-result').is_visible(),path
            page.locator('.copy-result').click()
            page.locator('.copy-status').wait_for(state='visible')
            assert page.locator('.copy-status').inner_text()=='Results copied.',path
            copied=page.evaluate('navigator.clipboard.readText()')
            assert page.locator('h1').inner_text() in copied,path
            assert page.locator('.primary-result dd').inner_text() in copied,path
            assert page.locator('form button[type=submit]').is_visible(),path
            first=page.locator('form input').first
            initial=first.input_value()
            first.fill('')
            assert not page.locator('#result').is_visible(),path
            assert not page.locator('.copy-result').is_visible(),path
            assert page.locator('.result-placeholder').is_visible(),path
            page.locator('form button[type=submit]').click()
            assert not page.locator('#result').is_visible(),path
            first.fill(initial)
            page.locator('form button[type=submit]').click()
            assert page.locator('#result').is_visible(),path
            page.locator('form button[type=reset]').click()
            page.locator('#result').wait_for(state='visible')
        page.goto(base+'fuel-cost-calculator.html')
        assert page.locator('h1').inner_text()=='Fuel & Road Trip Cost Calculator'
        assert page.title()=='Fuel & Road Trip Cost Calculator | Habari Calculators'
        assert page.locator('.driver-fields legend').inner_text()=='Driver earnings (optional)'
        for name in ('earnings','otherCosts','workHours'):
            assert page.locator('#'+name).input_value()==''
            assert page.locator('#'+name).get_attribute('required') is None
        assert page.locator('[data-driver-result]:visible').count()==0
        assert page.locator('[data-key="cost"]').inner_text()=='$40.63'
        page.locator('#dist').fill('700')
        page.locator('form button[type=submit]').click()
        assert page.locator('[data-key="cost"]').inner_text()=='$81.25'
        assert not page.locator('[data-key="net"]').is_visible()
        for field,value in {'dist':'100','mpg':'25','price':'3.50','earnings':'120','otherCosts':'10','workHours':'5'}.items():
            page.locator('#'+field).fill(value)
        page.locator('form button[type=submit]').click()
        for key,value in {'cost':'$14.00','totalCosts':'$24.00','net':'$96.00','netPerMile':'$0.96','netPerHour':'$19.20'}.items():
            assert page.locator('[data-key="'+key+'"]').inner_text()==value,key
        page.locator('.copy-result').click()
        page.locator('.copy-status').wait_for(state='visible')
        assert 'Net earnings after entered costs: $96.00' in page.evaluate('navigator.clipboard.readText()')
        page.locator('#workHours').fill('')
        page.locator('form button[type=submit]').click()
        assert not page.locator('[data-key="netPerHour"]').is_visible()
        page.locator('form button[type=reset]').click()
        page.locator('#result').wait_for(state='visible')
        assert page.locator('#earnings').input_value()==''
        page.locator('[data-key="net"]').wait_for(state='hidden')
        assert page.locator('[data-key="cost"]').inner_text()=='$40.63'
        # International measurement and monetary display preferences.
        page.locator('#units').select_option('metric')
        page.locator('#dist').fill('100')
        page.locator('#mpg').fill('8')
        page.locator('#price').fill('1.50')
        page.locator('form button[type=submit]').click()
        assert page.locator('[data-key="cost"]').inner_text()=='$12.00'
        assert page.locator('[data-key="gallons"]').inner_text()=='8'
        assert page.locator('[data-key="gallons"]').locator('..').locator('dt').inner_text()=='Fuel needed (liters)'
        page.locator('#display-currency').select_option('EUR')
        assert '€12.00'==page.locator('[data-key="cost"]').inner_text()
        page.locator('#display-currency').select_option('USD')
        # Favorites, saved result, and actual PNG download.
        page.locator('.page-favorite').click()
        assert page.locator('.page-favorite').get_attribute('aria-pressed')=='true'
        page.get_by_role('button',name='Save result',exact=True).click()
        assert 'Saved on this device' in page.locator('.action-status').inner_text()
        assert page.locator('.page-history .history-item').count()==1
        with page.expect_download() as download_info:
            page.get_by_role('button',name='Download image',exact=True).click()
        download=download_info.value
        assert download.suggested_filename.endswith('.png')
        assert download.path().read_bytes()[:8]==b'\x89PNG\r\n\x1a\n'
        page.goto(base)
        assert page.get_by_text('Your favorites',exact=True).is_visible()
        assert page.get_by_text('Recently used',exact=True).is_visible()
        assert page.locator('.personal-tools .history-item').count()==1
        page.get_by_role('button',name='Toggle dark mode').click()
        assert page.locator('html').get_attribute('data-theme')=='dark'
        page.goto(base+'fuel-cost-calculator.html')
        assert page.locator('html').get_attribute('data-theme')=='dark'
        assert page.locator('.page-favorite').get_attribute('aria-pressed')=='true'
        page.locator('.page-history .history-item summary').click()
        page.get_by_role('button',name='Delete saved result',exact=True).click()
        assert page.locator('.page-history .history-item').count()==0
        page.get_by_role('button',name='Toggle dark mode').click()
        # All new tool defaults calculate without errors (also checked in main loop).
        page.goto(base+'paycheck-calculator.html')
        assert page.locator('[data-key="net"]').inner_text()=='$1,470.00'
        page.goto(base+'currency-converter.html')
        page.locator('#result').wait_for(state='visible')
        assert page.locator('[data-key="converted"]').inner_text()=='€90.00'
        assert 'UTC' in page.locator('#fx-as-of').inner_text()
        assert page.locator('form input').count()==1
        assert page.locator('form select').count()==2
        assert page.locator('#from option').count()==len(fx_rates)
        assert page.locator('#to option').count()==len(fx_rates)
        assert 'Ugandan' in page.locator('#to option[value="UGX"]').inner_text()
        assert '(UGX)' in page.locator('#to option[value="UGX"]').inner_text()
        page.locator('#to').select_option('UGX')
        assert float(page.locator('form').get_attribute('data-exchange-rate'))==4200
        page.locator('#from').select_option('NZD')
        assert float(page.locator('form').get_attribute('data-exchange-rate'))==4200/1.8
        page.locator('form button[type=reset]').click()
        page.locator('#result').wait_for(state='visible')
        assert page.locator('#from').input_value()=='USD'
        assert page.locator('#to').input_value()=='EUR' 
        assert page.locator('#rate, #fee, [data-key="feeAmount"]').count()==0
        page.locator('#to').select_option('TZS')
        assert float(page.locator('form').get_attribute('data-exchange-rate'))==2500
        page.locator('#fx-swap').click()
        assert float(page.locator('form').get_attribute('data-exchange-rate'))==.0004
        assert page.locator('[data-key="converted"]').inner_text()=='$0.04'
        page.locator('#to').select_option('KES')
        assert float(page.locator('form').get_attribute('data-exchange-rate'))==130/2500
        page.locator('#to').select_option('TZS')
        assert float(page.locator('form').get_attribute('data-exchange-rate'))==1
        page.locator('#amount').fill('200')
        page.locator('form button[type=submit]').click()
        assert '200.00' in page.locator('[data-key="converted"]').inner_text()
        # A fresh context with rejected API calls must not display example rates.
        failure=browser.new_page()
        failure.route(fx_url,lambda route:route.abort())
        failure.goto(base+'currency-converter.html')
        failure.get_by_text('Current exchange rates are unavailable.',exact=False).wait_for()
        assert not failure.locator('#result').is_visible()
        assert failure.locator('form button[type=submit]').is_disabled()
        failure.locator('#to').select_option('USD')
        assert failure.locator('[data-key="converted"]').inner_text()=='$100.00'
        failure.locator('#to').select_option('TZS')
        failure.get_by_text('Current exchange rates are unavailable.',exact=False).wait_for()
        failure.unroute(fx_url)
        failure.route(fx_url,mock_rates)
        failure.locator('#fx-retry').click()
        failure.locator('#result').wait_for(state='visible')
        assert float(failure.locator('form').get_attribute('data-exchange-rate'))==2500
        failure.close()
        page.goto(base+'gpa-calculator.html')
        assert page.locator('[data-key="gpa"]').inner_text()=='3.57'
        page.goto(base+'tdee-calorie-calculator.html')
        assert page.locator('[data-key="maintenance"]').inner_text()=='2,744'
        page.locator('#act').select_option('1.2')
        page.locator('form button[type=submit]').click()
        assert page.locator('[data-key="maintenance"]').inner_text()=='2,124'
        page.goto(base+'salary-calculator.html')
        page.locator('#overtimeHours').fill('5')
        page.locator('form button[type=submit]').click()
        assert page.locator('[data-key="annual"]').inner_text()=='$61,750.00'
        assert not page.locator('[data-key="netAnnual"]').is_visible()
        page.locator('#taxRate').fill('20')
        page.locator('form button[type=submit]').click()
        assert page.locator('[data-key="netAnnual"]').inner_text()=='$49,400.00'
        # Regression scenarios from the production audit.
        def calculate_fields(path, fields):
            page.goto(base+path)
            for field,value in fields.items():
                page.locator('#'+field).fill(str(value))
            page.locator('form button[type=submit]').click()
        def result_text(key):
            return page.locator('[data-key="'+key+'"]').inner_text()
        calculate_fields('break-even-calculator.html',{'fixed':130,'variable':1,'price':1.13})
        assert result_text('units')=='1,000'
        calculate_fields('savings-goal-calculator.html',{'target':220.24,'saved':100,'contribution':10.02})
        assert result_text('months')=='12 months'
        calculate_fields('emergency-fund.html',{'expenses':1000.02,'months':6,'saved':4799.4,'contribution':100.06})
        assert result_text('months')=='12 months'
        calculate_fields('tip-calculator.html',{'bill':10.35,'tip':10,'people':3})
        assert result_text('tip')=='$1.04' and result_text('total')=='$11.39'
        note=page.locator('[data-tip-note]').inner_text()
        assert '2 people pay $3.80 each' in note
        page.get_by_role('button',name='Save result',exact=True).click()
        page.locator('.page-history .history-item summary').click()
        assert note in page.locator('.page-history .history-item').inner_text()
        page.get_by_role('button',name='Delete saved result',exact=True).click()
        for discount_path in ['discount-calculator.html','discount-calculator.htm']:
            calculate_fields(discount_path,{'price':10.05,'discount':10,'tax':0})
            assert result_text('saved')=='$1.01' and result_text('total')=='$9.04'
        calculate_fields('rent-vs-buy-calculator.html',{'rent':100.01,'rinc':0,'mort':100.01,'maint':0,'yrs':10})
        assert result_text('lower')=='Equal cash outflow' and result_text('difference')=='$0.00'
        calculate_fields('bmi-calculator.html',{'feet':5,'inches':9,'weight':169.1})
        assert float(result_text('bmiDisplay'))<25 and result_text('category')=='Healthy weight range'
        calculate_fields('final-grade-calculator.html',{'curr':90,'want':95.002,'wt':50})
        assert result_text('required')=='100.01%' and 'Not achievable' in result_text('outcome')
        calculate_fields('paycheck-calculator.html',{'gross':1000,'preTax':100,'taxRate':20,'postTax':720.01})
        assert page.locator('#error').is_visible() and 'After-tax deductions' in page.locator('#error').inner_text()
        calculate_fields('stripe-paypal-fee-calculator.html',{'amt':10.35,'pct':10,'fix':0})
        assert result_text('net')=='$9.31' and result_text('fee')=='$1.04'
        calculate_fields('credit-card-payoff.html',{'balance':2412,'apr':0,'payment':2.01})
        assert result_text('months')=='1,200 months'
        calculate_fields('debt-payoff-planner.html',{'budget':300.08,'balance1':1000,'apr1':0,'min1':100,'balance2':1000,'apr2':0,'min2':200.08,'balance3':0,'apr3':0,'min3':0})
        assert result_text('months')=='7 months'
        page.goto(base+'mortgage-calculator.html')
        if os.environ.get('SCREENSHOT_DIR'):
            page.screenshot(path=str(Path(os.environ['SCREENSHOT_DIR'])/'mortgage.png'),full_page=True)
        page.locator('#down').fill('300001')
        page.locator('form button[type=submit]').click()
        assert page.locator('#error').is_visible()
        assert not page.locator('#result').is_visible()
        page.set_viewport_size({'width':375,'height':800})
        for path in ['']+paths+['about.html','contact.html','privacy.html']:
            page.goto(base+path)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
        page.goto(base+'mortgage-calculator.html')
        if os.environ.get('SCREENSHOT_DIR'):
            page.screenshot(path=str(Path(os.environ['SCREENSHOT_DIR'])/'mobile.png'),full_page=True)
        # Confirm the app service worker pre-caches an offline calculator.
        page.goto(base)
        page.evaluate('navigator.serviceWorker.ready')
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        page.context.set_offline(True)
        page.goto(base)
        assert page.locator('.tool-card').count()==34
        assert page.locator('script:not([src]), meta[name="monetag"]').count()==0
        page.goto(base+'fuel-cost-calculator.html')
        assert page.locator('[data-key="cost"]').inner_text()=='$40.63'
        page.context.set_offline(False)
        assert not errors,errors
        assert not unexpected_requests,unexpected_requests
        browser.close()
        print('Browser smoke passed: 34 calculators + legacy discount URL, search, calculate/reset/validation, copy results, keyboard search, scroll-to-top, mobile overflow, no JS errors.')
finally:
    server.shutdown()
