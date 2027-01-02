"""Static checks: HTML pages, local assets & anchors, labels, SEO, sitemap and catalog."""
import unittest
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
from xml.etree import ElementTree
ROOT=Path(__file__).resolve().parents[1]
BASE='https://calculator.habari.uk/'
class Page(HTMLParser):
    def __init__(self,p):
        super().__init__()
        self.links=[]; self.ids=[]; self.labels=[]; self.inputs=[]; self.forms=[]; self.title=0; self.h1=0; self.canonical=[]; self.descriptions=[]; self.cards=[]; self.og=[]; self.icons=[]; self.adsense=[]; self.scripts=[]; self.inline_scripts=[]; self._inline_script=None
        self.feed(p.read_text())
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:self.ids.append(a['id'])
        if tag=='label':self.labels.append(a.get('for'))
        if tag in ('input','select'):self.inputs.append(a.get('id'))
        if tag=='form' and 'data-calculator' in a:self.forms.append(a['data-calculator'])
        if tag=='title':self.title+=1
        if tag=='h1':self.h1+=1
        if tag=='link' and a.get('rel')=='canonical':self.canonical.append(a['href'])
        elif tag in ('a','link','script'):
            link=a.get('href') or a.get('src')
            if link:self.links.append(link)
        if tag=='link' and a.get('rel') in ('icon','apple-touch-icon'):
            self.icons.append((a.get('rel'),a.get('href'),a.get('type'),a.get('sizes')))
        if tag=='meta' and a.get('name')=='google-adsense-account':self.adsense.append(a.get('content'))
        if tag=='script':
            if a.get('src'):self.scripts.append(a['src'])
            else:self._inline_script=[]
        if tag=='meta' and a.get('name')=='description':self.descriptions.append(a['content'])
        if tag=='meta' and a.get('property')=='og:url':self.og.append(a['content'])
        if tag=='a' and 'tool-card' in a.get('class','').split():self.cards.append(a['href'])
    def handle_data(self,data):
        if self._inline_script is not None:self._inline_script.append(data)
    def handle_endtag(self,tag):
        if tag=='script' and self._inline_script is not None:
            self.inline_scripts.append(''.join(self._inline_script).strip())
            self._inline_script=None
PAGES={p.name:Page(p) for p in sorted(ROOT.glob('*.htm*'))}
class SiteTest(unittest.TestCase):
    def test_all_internal_links_and_anchors_resolve(self):
        for name,p in PAGES.items():
            for link in p.links:
                with self.subTest(page=name,link=link):
                    u=urlsplit(link)
                    if (u.scheme or u.netloc) and u.netloc != urlsplit(BASE).netloc:continue
                    target=unquote(u.path).lstrip('/') or ('index.html' if u.netloc or u.path=='/' else name)
                    self.assertTrue((ROOT/target).is_file(),target)
                    if u.fragment:self.assertIn(unquote(u.fragment),PAGES[target].ids)
    def test_internal_links_prefer_canonical_urls(self):
        for name,p in PAGES.items():
            for link in p.links:
                u=urlsplit(link)
                if (u.scheme or u.netloc) and u.netloc != urlsplit(BASE).netloc:continue
                with self.subTest(page=name,link=link):
                    self.assertNotIn(u.path.lstrip('/'), ['index.html','discount-calculator.htm'])
    def test_accessible_inputs_unique_ids_and_headings(self):
        for name,p in PAGES.items():
            with self.subTest(page=name):
                self.assertEqual(len(p.ids),len(set(p.ids)))
                for inp in p.inputs:self.assertIn(inp,p.labels)
                self.assertEqual(p.h1,1)
                self.assertEqual(p.title,1)
    def test_canonical_and_description(self):
        descriptions=[]
        for name,p in PAGES.items():
            slug='' if name=='index.html' else 'discount-calculator.html' if name=='discount-calculator.htm' else name
            self.assertEqual(p.canonical,[BASE+slug])
            self.assertEqual(p.og,p.canonical)
            self.assertEqual(len(p.descriptions),1)
            if name!='discount-calculator.htm':descriptions.extend(p.descriptions)
        self.assertEqual(len(descriptions),len(set(descriptions)))
    def test_sitemap_unique_and_matches_canonicals(self):
        root=ElementTree.parse(ROOT/'sitemap.xml').getroot()
        ns='{http://www.sitemaps.org/schemas/sitemap/0.9}'
        self.assertEqual(root.tag,ns+'urlset')
        urls=[e.text for e in root.findall(ns+'url/'+ns+'loc')]
        self.assertEqual(len(urls),len(set(urls)))
        self.assertEqual(set(urls),{p.canonical[0] for p in PAGES.values()})
        self.assertIn('Sitemap: '+BASE+'sitemap.xml',(ROOT/'robots.txt').read_text())
    def test_catalog_matches_all_calculators(self):
        pages={name for name,p in PAGES.items() if p.forms and name!='discount-calculator.htm'}
        self.assertEqual(len(pages),34)
        self.assertTrue({'age-calculator.html','auto-loan-calculator.html','bmi-calculator.html','break-even-calculator.html','cd-interest-calculator.html','compound-interest.html','credit-card-payoff.html','discount-calculator.html','dti-ratio-calculator.html','electricity-cost-calculator.html','emergency-fund.html','final-grade-calculator.html','freelance-rate.html','fuel-cost-calculator.html','inflation-calculator.html','loan-calculator.html','mortgage-calculator.html','percentage-calculator.html','profit-margin.html','rent-vs-buy-calculator.html','roi-calculator.html','salary-calculator.html','sales-commission-calculator.html','savings-goal-calculator.html','stripe-paypal-fee-calculator.html','tdee-calorie-calculator.html','tip-calculator.html','unit-price-calculator.html'}.issubset(pages))
        self.assertEqual(sorted(PAGES['index.html'].cards),sorted(pages))
        self.assertEqual(PAGES['discount-calculator.htm'].forms,['discount'])
    def test_shared_favicon(self):
        import struct
        icons=[
            ('icon','/favicon.ico','image/x-icon','16x16 32x32 48x48'),
            ('icon','/favicon.png','image/png','96x96'),
            ('icon','/favicon.svg','image/svg+xml','any'),
            ('apple-touch-icon','/apple-touch-icon.png',None,'180x180')
        ]
        rules=(ROOT/'.assetsignore').read_text().splitlines()
        for _,path,_,_ in icons:
            self.assertTrue((ROOT/path.lstrip('/')).is_file())
            self.assertIn('!'+path,rules)
        for name,p in PAGES.items():
            self.assertEqual(p.icons,icons,name)
        for path,size in [('favicon.png',96),('apple-touch-icon.png',180)]:
            data=(ROOT/path).read_bytes()
            self.assertEqual(data[:8],b'\x89PNG\r\n\x1a\n')
            self.assertEqual(struct.unpack('>II',data[16:24]),(size,size))
        ico=(ROOT/'favicon.ico').read_bytes()
        self.assertEqual(struct.unpack('<HHH',ico[:6]),(0,1,3))
        self.assertEqual({tuple(ico[i:i+2]) for i in range(6,54,16)},{(16,16),(32,32),(48,48)})
    def test_adsense_verification_only(self):
        self.assertEqual((ROOT/'ads.txt').read_text().strip(),
                         'google.com, pub-4699206995933389, DIRECT, f08c47fec0942fa0')
        self.assertIn('!/ads.txt',(ROOT/'.assetsignore').read_text().splitlines())
        for name,p in PAGES.items():
            self.assertEqual(p.adsense,['ca-pub-4699206995933389'],name)
            self.assertFalse(any('googlesyndication' in src or 'doubleclick' in src for src in p.scripts),name)
            self.assertNotIn('adsbygoogle',(ROOT/name).read_text().lower(),name)
    def test_navigation_and_result_feedback(self):
        for name,p in PAGES.items():
            html=(ROOT/name).read_text()
            header=html.split('<header>',1)[1].split('</header>',1)[0]
            footer=html.split('<footer>',1)[1].split('</footer>',1)[0]
            self.assertNotIn('https://habari.uk',header,name)
            self.assertNotIn('href="https://habari.uk"',footer,name)
            self.assertNotRegex(html,r"""https?://(?:www\.)?habari\.uk(?:[/?#"']|$)""",name)
            self.assertNotIn('>All calculators</a>',html,name)
            if p.forms:
                self.assertIn('class="result-placeholder"',html,name)
                self.assertIn('class="card calculator-input"',html,name)
    def test_google_only_without_ad_scripts_or_push_ads(self):
        import re
        forbidden = re.compile(r'monetag|propellerads|nap5k\.com|3nbf4\.com|quge5\.com|12549691|12549608|onclicka|popads\.net|adsterra|data-zone|dataset\.zone',re.I)
        for name,page in PAGES.items():
            self.assertEqual(page.inline_scripts,[],name)
            self.assertFalse(any(urlsplit(src).scheme or urlsplit(src).netloc for src in page.scripts),name)
        for path in [*ROOT.glob('*.htm*'),*ROOT.glob('*.js'),ROOT/'worker.mjs']:
            source=path.read_text()
            self.assertNotRegex(source,forbidden,str(path))
            if path.suffix=='.js':
                self.assertNotRegex(source,r'\bimportScripts\s*\(',str(path))
        privacy=(ROOT/'privacy.html').read_text()
        self.assertIn('Google AdSense is the only advertising provider configured',privacy)
        self.assertIn('https://policies.google.com/technologies/ads',privacy)
        self.assertIn('https://adssettings.google.com',privacy)
        self.assertIn('!/sw (2).js',(ROOT/'.assetsignore').read_text().splitlines())
        self.assertIn('self.registration.unregister()',(ROOT/'sw (2).js').read_text())
        self.assertIn('subscription.unsubscribe()',(ROOT/'service-worker.js').read_text())
        self.assertIn('20270102-google-only-v4',(ROOT/'service-worker.js').read_text())
    def test_pwa_assets_and_guides(self):
        import json
        manifest=json.loads((ROOT/'manifest.webmanifest').read_text())
        self.assertEqual(manifest['start_url'],'/')
        self.assertEqual(manifest['scope'],'/')
        self.assertEqual(manifest['display'],'standalone')
        for icon in manifest['icons']:
            self.assertTrue((ROOT/icon['src'].lstrip('/')).is_file())
        for name,p in PAGES.items():
            source=(ROOT/name).read_text()
            self.assertIn('/manifest.webmanifest',source)
            self.assertIn('features.js?v=',source)
            if p.forms:
                self.assertIn('class="card guide"',source)
                self.assertIn('class="related"',source)
        cache=(ROOT/'service-worker.js').read_text()
        for name,p in PAGES.items():
            if p.forms and name!='discount-calculator.htm':
                self.assertIn('/'+name,cache)
        for asset in ['features.js','service-worker.js','manifest.webmanifest']:
            self.assertIn('!/'+asset,(ROOT/'.assetsignore').read_text())
    def test_worker_static_assets_configuration(self):
        import json
        config=json.loads((ROOT/'wrangler.jsonc').read_text())
        self.assertEqual(config['name'],'habari-calculators')
        self.assertEqual(config['routes'],[{'pattern':'calculator.habari.uk','custom_domain':True}])
        self.assertEqual(config['assets'],{'directory':'.','html_handling':'none','not_found_handling':'none','binding':'ASSETS','run_worker_first':True})
        self.assertEqual(config['main'],'worker.mjs')
        self.assertIsInstance(config.get('previews'),dict)
        self.assertTrue((ROOT/config['main']).is_file())
        rules=(ROOT/'.assetsignore').read_text().splitlines()
        self.assertEqual(rules[0],'/*')
        for rule in ['!/*.html','!/*.htm','!/style.css','!/app.js','!/calculators.js','!/robots.txt','!/sitemap.xml']:
            self.assertIn(rule,rules)
        for name in PAGES:
            self.assertNotRegex((ROOT/name).read_text(),r'(?i)http-equiv\s*=\s*["\']?refresh')
if __name__=='__main__':unittest.main()
