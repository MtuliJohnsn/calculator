package uk.habari.calculator;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.webkit.WebView;
import android.widget.Button;
import android.view.accessibility.AccessibilityNodeInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.json.JSONArray;
import org.json.JSONTokener;
import org.junit.*;
import org.junit.runner.RunWith;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class ReleaseReadinessTest {
    private final Instrumentation inst=InstrumentationRegistry.getInstrumentation();
    private final Context context=inst.getTargetContext();
    private Activity activity;
    private WebView web;

    @Before public void setUp() throws Exception {
        assertEquals("Use a disposable offline emulator",1,Settings.Global.getInt(context.getContentResolver(),Settings.Global.AIRPLANE_MODE_ON,0));
        assertEquals(PackageManager.PERMISSION_DENIED,context.checkSelfPermission("android.permission.INTERNET"));
        launch();
    }
    private void launch() throws Exception {
        Intent i=new Intent(context,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        activity=inst.startActivitySync(i);
        inst.waitForIdleSync();
        inst.runOnMainSync(()->web=find(activity.getWindow().getDecorView(),WebView.class,null));
        assertNotNull(web);
        // The directory page intentionally does not import calculators.js.
        waitFor("location.pathname==='/index.html' && document.readyState==='complete' && document.querySelectorAll('.tool-card').length===34 && !!document.querySelector('.theme-toggle')");
    }
    @After public void tearDown() { finishActivity(); }
    private void finishActivity() { if(activity!=null){inst.runOnMainSync(activity::finish);inst.waitForIdleSync();activity=null;} }
    private <T extends View> T find(View v,Class<T> type,String label){
        if(type.isInstance(v)&&(label==null||(v instanceof Button&&label.contentEquals(((Button)v).getText()))))return type.cast(v);
        if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v; for(int i=0;i<g.getChildCount();i++){T a=find(g.getChildAt(i),type,label);if(a!=null)return a;}}
        return null;
    }
    private Object js(String expression) throws Exception {
        CountDownLatch done=new CountDownLatch(1);
        AtomicReference<String> out=new AtomicReference<>();
        inst.runOnMainSync(()->web.evaluateJavascript(expression,s->{out.set(s);done.countDown();}));
        assertTrue("WebView JavaScript callback timed out",done.await(10,TimeUnit.SECONDS));
        assertNotNull(out.get());
        return new JSONTokener(out.get()).nextValue();
    }
    private void waitFor(String condition) throws Exception {
        long deadline=SystemClock.elapsedRealtime()+20000;
        do { if(Boolean.TRUE.equals(js(condition)))return;SystemClock.sleep(150); }while(SystemClock.elapsedRealtime()<deadline);
        fail("Timed out: "+condition+"; page state "+js("JSON.stringify({url:location.href,ready:document.readyState,engine:typeof HabariCalculators,cardCount:document.querySelectorAll('.tool-card').length})"));
    }
    private void nativeButton(String label) {
        inst.runOnMainSync(()->{Button b=find(activity.getWindow().getDecorView(),Button.class,label);assertNotNull(label,b);assertTrue(b.performClick());});
    }
    private void open(String path) throws Exception {
        js("location.href="+JSONObject.quote(path));
        waitFor("location.pathname==="+JSONObject.quote("/"+path)+" && document.readyState==='complete' && !!document.querySelector('.page-favorite') && typeof HabariCalculators==='object'");
    }
    private void setField(String id,String value) throws Exception {
        assertEquals(true,js("(()=>{let e=document.getElementById("+JSONObject.quote(id)+");if(!e)return false;e.value="+JSONObject.quote(value)+";e.dispatchEvent(new Event('input',{bubbles:true}));return true})()"));
    }
    private void tapWeb(String selector) throws Exception {
        String q=JSONObject.quote(selector);
        js("document.querySelector("+q+").scrollIntoView({block:'center',inline:'center'})");
        SystemClock.sleep(400);
        JSONArray rect=new JSONArray((String)js("(()=>{let r=document.querySelector("+q+").getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2,innerWidth])})()"));
        int[] xy=new int[2];
        AtomicReference<Integer> width=new AtomicReference<>();
        inst.runOnMainSync(()->{web.getLocationOnScreen(xy);width.set(web.getWidth());});
        double factor=width.get()/rect.getDouble(2);
        float x=(float)(xy[0]+rect.getDouble(0)*factor),y=(float)(xy[1]+rect.getDouble(1)*factor);
        long t=SystemClock.uptimeMillis();
        MotionEvent down=MotionEvent.obtain(t,t,MotionEvent.ACTION_DOWN,x,y,0);
        MotionEvent up=MotionEvent.obtain(t,t+80,MotionEvent.ACTION_UP,x,y,0);
        try { inst.sendPointerSync(down);inst.sendPointerSync(up); } finally {down.recycle();up.recycle();}
    }

    private void calculate() throws Exception { js("document.querySelector('.btn-calc').click()"); }
    private void checkCase(String json) throws Exception {
        // Use a real calculator document that imports the packaged engine;
        // the homepage is a directory and intentionally does not import it.
        open("loan-calculator.html");
        // Test the actual engine loaded by the Android WebView. DOM tests below are separate.
        String script="(()=>{const c="+json+";let out;try{out=HabariCalculators[c.calculator](c.input)}catch(e){return c.error?'PASS':'Unexpected error: '+e.message}"+
          "if(c.error)return 'Expected rejection; got '+JSON.stringify(out);"+
          "if(c.convertedAmount!==undefined && Number(String(out.converted).replace(/[^0-9.-]/g,''))!==c.convertedAmount)return 'Currency mismatch: '+JSON.stringify(out);"+
          "for(const k of Object.keys(c.expected||{})){let v=c.expected[k];if(typeof v==='number'?(!Number.isFinite(out[k])||Math.abs(out[k]-v)>=1e-7):out[k]!==v)return k+': expected '+v+', actual '+out[k];}return 'PASS'})()";
        assertEquals("Fixture: "+json,"PASS",js(script));
    }

    @Test public void formValidationAndRecovery() throws Exception {
        // Exercise DOM entry, invalid input hiding an old result, and recovery.
        open("loan-calculator.html");
        js("localStorage.setItem('habari.currency','USD')");
        setField("principal","1200");setField("rate","0");setField("years","1");calculate();
        waitFor("!document.querySelector('#result').hidden && document.querySelector('[data-key=monthly]').textContent.includes('100.00')");
        setField("principal","");calculate();
        waitFor("document.querySelector('#result').hidden && !document.querySelector('form').checkValidity()");
        setField("principal","-1");calculate();
        waitFor("document.querySelector('#result').hidden && !document.querySelector('form').checkValidity()");
        setField("principal","2400");calculate();
        waitFor("!document.querySelector('#result').hidden && document.querySelector('[data-key=monthly]').textContent.includes('200.00')");
    }
    @Test public void breakEvenFormExactDecimals() throws Exception {
        open("break-even-calculator.html");
        setField("fixed","130");setField("variable","1");setField("price","1.13");calculate();
        waitFor("!document.querySelector('#result').hidden");
        assertEquals("1,000",js("document.querySelector('[data-key=units]').textContent.trim()"));
    }
    @Test public void multipleFavoritesAndActivityRelaunch() throws Exception {
        // Requires a disposable emulator; saves and restores the original favorites key.
        Object old=js("localStorage.getItem('habari.favorites')");
        try {
            js("localStorage.removeItem('habari.favorites')");
            open("salary-calculator.html");js("document.querySelector('.page-favorite').click()");
            open("loan-calculator.html");js("document.querySelector('.page-favorite').click()");
            nativeButton("Favorites");
            waitFor("document.querySelectorAll('#favorite-list a').length===2");
            assertEquals(true,js("new Set(Array.from(document.querySelectorAll('#favorite-list a'),a=>a.pathname)).size===2"));
            finishActivity();launch();nativeButton("Favorites");
            waitFor("document.querySelectorAll('#favorite-list a').length===2");
            js("document.querySelector('#favorite-list button').click()");
            waitFor("document.querySelectorAll('#favorite-list a').length===1");
            tapWeb("#favorite-list a");
            waitFor("!!document.querySelector('.page-favorite')");
            nativeButton("Back");waitFor("location.pathname==='/favorites.html'");
            nativeButton("Home");waitFor("location.pathname==='/index.html'");
        } finally {
            if(activity!=null)js(old==JSONObject.NULL?"localStorage.removeItem('habari.favorites')":"localStorage.setItem('habari.favorites',"+JSONObject.quote(String.valueOf(old))+")");
        }
    }
    @Test public void categoryNavigationAndSystemBack() throws Exception {
        nativeButton("Categories");
        long deadline=SystemClock.elapsedRealtime()+10000;
        boolean clicked=false;
        while(!clicked&&SystemClock.elapsedRealtime()<deadline){
            AccessibilityNodeInfo root=inst.getUiAutomation().getRootInActiveWindow();
            if(root!=null)for(AccessibilityNodeInfo item:root.findAccessibilityNodeInfosByText("Business")){
                if("Business".contentEquals(item.getText()==null?"":item.getText())){
                    AccessibilityNodeInfo node=item;
                    for(int n=0;n<4&&node!=null;n++,node=node.getParent()){
                        if(node.isClickable()&&node.performAction(AccessibilityNodeInfo.ACTION_CLICK)){clicked=true;break;}
                    }
                    if(clicked)break;
                }
            }
            if(!clicked)SystemClock.sleep(150);
        }
        assertTrue("Business category selectable",clicked);
        waitFor("location.hash==='#business'");
        inst.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        waitFor("location.pathname==='/index.html' && location.hash===''");
    }
    @Test public void manualCurrencyFormOffline() throws Exception {
        open("currency-converter.html");
        assertEquals(166,js("document.getElementById('from').options.length"));
        assertEquals(166,js("document.getElementById('to').options.length"));
        setField("from","USD");setField("to","UGX");setField("amount","100");setField("rate","3700");setField("fee","0");calculate();
        waitFor("!document.querySelector('#result').hidden");
        assertEquals(true,js("document.querySelector('[data-key=converted]').textContent.includes('370,000')"));
    }
    // Generated per-fixture JUnit methods (a failure never hides later results).
    @Test public void fixture_salary_standard() throws Exception { checkCase("{\"name\":\"salary_standard\",\"calculator\":\"salary\",\"input\":{\"rate\":25,\"hours\":40,\"weeks\":52},\"expected\":{\"annual\":52000}}"); }
    @Test public void fixture_loan_zero_rate() throws Exception { checkCase("{\"name\":\"loan_zero_rate\",\"calculator\":\"loan\",\"input\":{\"principal\":1200,\"rate\":0,\"years\":1},\"expected\":{\"monthly\":100,\"total\":1200}}"); }
    @Test public void fixture_loan_invalid_term() throws Exception { checkCase("{\"name\":\"loan_invalid_term\",\"calculator\":\"loan\",\"input\":{\"principal\":100,\"rate\":0,\"years\":0},\"error\":true}"); }
    @Test public void fixture_tip_zero_people() throws Exception { checkCase("{\"name\":\"tip_zero_people\",\"calculator\":\"tip\",\"input\":{\"bill\":10,\"tip\":10,\"people\":0},\"error\":true}"); }
    @Test public void fixture_tip_large_bill() throws Exception { checkCase("{\"name\":\"tip_large_bill\",\"calculator\":\"tip\",\"input\":{\"bill\":1000000000000,\"tip\":0,\"people\":1},\"expected\":{\"total\":1000000000000,\"tip\":0}}"); }
    @Test public void fixture_loan_out_of_range() throws Exception { checkCase("{\"name\":\"loan_out_of_range\",\"calculator\":\"loan\",\"input\":{\"principal\":1000000000001,\"rate\":0,\"years\":1},\"error\":true}"); }
    @Test public void fixture_credit_non_amortizing() throws Exception { checkCase("{\"name\":\"credit_non_amortizing\",\"calculator\":\"credit\",\"input\":{\"balance\":1200,\"apr\":12,\"payment\":12},\"error\":true}"); }
    @Test public void fixture_age_leap_month() throws Exception { checkCase("{\"name\":\"age_leap_month\",\"calculator\":\"age\",\"input\":{\"birth\":\"2024-02-29\",\"target\":\"2025-02-28\"},\"expected\":{\"years\":1,\"months\":0,\"days\":0}}"); }
    @Test public void fixture_age_invalid_date() throws Exception { checkCase("{\"name\":\"age_invalid_date\",\"calculator\":\"age\",\"input\":{\"birth\":\"2025-02-29\",\"target\":\"2026-03-01\"},\"error\":true}"); }
    @Test public void fixture_manual_currency_offline() throws Exception { checkCase("{\"name\":\"manual_currency_offline\",\"calculator\":\"currency\",\"input\":{\"amount\":100,\"rate\":2500,\"from\":\"USD\",\"to\":\"TZS\",\"fee\":0},\"convertedAmount\":250000}"); }
    @Test public void fixture_break_even_exact() throws Exception { checkCase("{\"name\":\"break_even_exact\",\"calculator\":\"breakeven\",\"input\":{\"fixed\":130,\"variable\":1,\"price\":1.13},\"expected\":{\"units\":1000,\"revenue\":1130,\"contribution\":0.13}}"); }
    @Test public void fixture_savings_exact() throws Exception { checkCase("{\"name\":\"savings_exact\",\"calculator\":\"savings\",\"input\":{\"target\":220.24,\"saved\":100,\"contribution\":10.02},\"expected\":{\"months\":12}}"); }
    @Test public void fixture_emergency_exact() throws Exception { checkCase("{\"name\":\"emergency_exact\",\"calculator\":\"emergency\",\"input\":{\"expenses\":1000.02,\"months\":6,\"saved\":4799.4,\"contribution\":100.06},\"expected\":{\"months\":12}}"); }
    @Test public void fixture_tip_half_cent() throws Exception { checkCase("{\"name\":\"tip_half_cent\",\"calculator\":\"tip\",\"input\":{\"bill\":10.35,\"tip\":10,\"people\":3},\"expected\":{\"tip\":1.04,\"total\":11.39,\"share\":3.79,\"extra\":2}}"); }
    @Test public void fixture_discount_half_cent() throws Exception { checkCase("{\"name\":\"discount_half_cent\",\"calculator\":\"discount\",\"input\":{\"price\":10.05,\"discount\":10,\"tax\":0},\"expected\":{\"saved\":1.01,\"total\":9.04}}"); }
    @Test public void fixture_rent_buy_tie() throws Exception { checkCase("{\"name\":\"rent_buy_tie\",\"calculator\":\"rentBuy\",\"input\":{\"rent\":100.01,\"rinc\":0,\"yrs\":10,\"mort\":100.01,\"maint\":0},\"expected\":{\"lower\":\"Equal cash outflow\",\"difference\":0}}"); }
    @Test public void fixture_final_grade_round_up() throws Exception { checkCase("{\"name\":\"final_grade_round_up\",\"calculator\":\"finalGrade\",\"input\":{\"curr\":90,\"want\":95.002,\"wt\":50},\"expected\":{\"required\":100.01}}"); }
    @Test public void fixture_paycheck_excess_deductions() throws Exception { checkCase("{\"name\":\"paycheck_excess_deductions\",\"calculator\":\"paycheck\",\"input\":{\"gross\":1000,\"preTax\":100,\"taxRate\":20,\"postTax\":720.01,\"periods\":\"26\"},\"error\":true}"); }
    @Test public void fixture_fees_reconcile() throws Exception { checkCase("{\"name\":\"fees_reconcile\",\"calculator\":\"fees\",\"input\":{\"amt\":10.35,\"pct\":10,\"fix\":0},\"expected\":{\"fee\":1.04,\"net\":9.31}}"); }
    @Test public void fixture_credit_1200_month_boundary() throws Exception { checkCase("{\"name\":\"credit_1200_month_boundary\",\"calculator\":\"credit\",\"input\":{\"balance\":2412,\"apr\":0,\"payment\":2.01},\"expected\":{\"months\":1200,\"interest\":0,\"total\":2412}}"); }
    @Test public void fixture_debt_budget_exact() throws Exception { checkCase("{\"name\":\"debt_budget_exact\",\"calculator\":\"debtPlan\",\"input\":{\"budget\":300.08,\"balance1\":1000,\"apr1\":0,\"min1\":100,\"balance2\":1000,\"apr2\":0,\"min2\":200.08,\"balance3\":0,\"apr3\":0,\"min3\":0,\"strategy\":\"avalanche\"},\"expected\":{\"months\":7}}"); }
    @Test public void fixture_currency_uganda_manual() throws Exception { checkCase("{\"name\":\"currency_uganda_manual\",\"calculator\":\"currency\",\"input\":{\"amount\":100,\"from\":\"USD\",\"to\":\"UGX\",\"rate\":3700,\"fee\":0},\"convertedAmount\":370000}"); }
}
