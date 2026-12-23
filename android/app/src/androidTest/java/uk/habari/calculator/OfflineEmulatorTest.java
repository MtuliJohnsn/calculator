package uk.habari.calculator;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.Button;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.FileOutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class OfflineEmulatorTest {
    private final Instrumentation inst = InstrumentationRegistry.getInstrumentation();
    private final Context context = inst.getTargetContext();
    private Activity activity;
    private WebView web;

    private Activity launch() {
        Intent i = new Intent(context, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Activity a = inst.startActivitySync(i);
        inst.waitForIdleSync();
        inst.runOnMainSync(() -> web=find(a.getWindow().getDecorView(), WebView.class, null));
        assertNotNull("Native WebView exists", web);
        return a;
    }

    private <T extends View> T find(View v, Class<T> type, String label) {
        if (type.isInstance(v) && (label == null ||
                (v instanceof Button && label.contentEquals(((Button)v).getText())))) return type.cast(v);
        if(v instanceof ViewGroup) {
            ViewGroup g=(ViewGroup)v;
            for(int i=0;i<g.getChildCount();i++) {
                T match=find(g.getChildAt(i),type,label);
                if(match!=null)return match;
            }
        }
        return null;
    }

    private Object js(String code) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> response=new AtomicReference<>();
        inst.runOnMainSync(()->web.evaluateJavascript(code,v->{response.set(v);done.countDown();}));
        assertTrue("JavaScript callback timed out",done.await(10,TimeUnit.SECONDS));
        if(response.get()==null)return JSONObject.NULL;
        return new JSONTokener(response.get()).nextValue();
    }

    private void waitJs(String expression, String label) throws Exception {
        long deadline=SystemClock.elapsedRealtime()+20000;
        Object last=null;
        do {
            last=js(expression);
            if(Boolean.TRUE.equals(last))return;
            SystemClock.sleep(200);
        } while(SystemClock.elapsedRealtime()<deadline);
        AtomicReference<String> history=new AtomicReference<>();
        inst.runOnMainSync(()->{
            android.webkit.WebBackForwardList items=web.copyBackForwardList();
            StringBuilder details=new StringBuilder("current="+items.getCurrentIndex()+" ");
            for(int i=0;i<items.getSize();i++)details.append(i).append(":").append(items.getItemAtIndex(i).getUrl()).append(" ");
            history.set(details.toString());
        });
        fail("Timed out: "+label+"; last result="+last+"; actual URL="+js("location.href")+"; history="+history.get());
    }

    private void nativeButton(String label) {
        inst.runOnMainSync(()->{
            Button b=find(activity.getWindow().getDecorView(),Button.class,label);
            assertNotNull("Native button "+label,b);
            assertTrue(b.performClick());
        });
    }

    private void homeReady() throws Exception {
        waitJs("location.pathname==='/index.html' && document.readyState==='complete' && document.querySelectorAll('.tool-card').length===34 && !!document.querySelector('.theme-toggle')","Home ready");
    }

    private void openCalculator(String href) throws Exception {
        String path=JSONObject.quote("/"+href);
        // Load only links present in the packaged directory.
        js("location.href="+JSONObject.quote(href));
        waitJs("location.pathname==="+path+" && document.readyState==='complete' && !!document.querySelector('.page-favorite') && !!document.querySelector('.result-actions')",href);
    }

    private void clickByText(String text) throws Exception {
        String script="(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.textContent.trim()==="+JSONObject.quote(text)+");if(!b)return false;b.click();return true})()";
        assertEquals("button: "+text,true,js(script));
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

    private void screenshot(String name) throws Exception {
        // DOM readiness alone does not mean the WebView compositor has drawn the new page.
        CountDownLatch rendered = new CountDownLatch(1);
        inst.runOnMainSync(() -> web.postVisualStateCallback(SystemClock.uptimeMillis(), new WebView.VisualStateCallback() {
            @Override public void onComplete(long requestId) { rendered.countDown(); }
        }));
        assertTrue("WebView rendered before screenshot", rendered.await(10,TimeUnit.SECONDS));
        inst.waitForIdleSync();
        SystemClock.sleep(1800);
        Bitmap bmp=inst.getUiAutomation().takeScreenshot();
        assertNotNull("Emulator screenshot",bmp);
        try(FileOutputStream out=context.openFileOutput(name,Context.MODE_PRIVATE)){
            assertTrue(bmp.compress(Bitmap.CompressFormat.PNG,100,out));
        } finally { bmp.recycle(); }
    }

    @Test public void realWebViewOfflineAndNativeActions() throws Exception {
        assertEquals("Airplane mode must be enabled",1,Settings.Global.getInt(context.getContentResolver(),Settings.Global.AIRPLANE_MODE_ON,0));
        assertEquals("App must not request internet",PackageManager.PERMISSION_DENIED,context.checkSelfPermission("android.permission.INTERNET"));
        activity=launch();
        try {
            homeReady();
            screenshot("emulator-home.png");
            JSONArray links=new JSONArray((String)js("JSON.stringify(Array.from(document.querySelectorAll('.tool-card'),a=>a.getAttribute('href')))"));
            assertEquals(34,links.length());
            for(int i=0;i<links.length();i++){
                String href=links.getString(i);
                openCalculator(href);
                assertEquals(true,js("!!document.querySelector('form[data-calculator]')"));
                clickByText("Calculate");
                waitJs("['#result','#error'].some(s=>{const e=document.querySelector(s);return e&&!e.hidden&&getComputedStyle(e).display!=='none'})",href+" calculation");
                android.util.Log.i("HABARI_TEST","PASS calculator "+href);
            }

            openCalculator("fuel-cost-calculator.html");
            clickByText("Calculate");
            js("document.querySelector('#result').scrollIntoView({block:'center'})");
            SystemClock.sleep(350);
            screenshot("emulator-fuel.png");
            openCalculator("salary-calculator.html");
            js("document.getElementById('rate').value='25';document.getElementById('hours').value='40';document.getElementById('weeks').value='52'");
            clickByText("Calculate");
            waitJs("!document.querySelector('#result').hidden && document.querySelector('[data-key=annual]').textContent.includes('52,000')","Salary calculation $52,000");
            js("document.querySelector('#result').scrollIntoView({block:'center'})");
            SystemClock.sleep(350);
            screenshot("emulator-salary.png");
            clickByText("Copy results");
            AtomicReference<String> clipboard=new AtomicReference<>();
            inst.runOnMainSync(()->{
                ClipboardManager cm=(ClipboardManager)context.getSystemService(Context.CLIPBOARD_SERVICE);
                if(cm.hasPrimaryClip())clipboard.set(cm.getPrimaryClip().getItemAt(0).coerceToText(context).toString());
            });
            assertNotNull("Native clipboard",clipboard.get());
            assertTrue(clipboard.get().contains("52,000"));

            // Intercept the outgoing Android intents, without actually sharing data or writing files.
            Instrumentation.ActivityMonitor share=inst.addMonitor(new IntentFilter(Intent.ACTION_CHOOSER),null,true);
            try {
                clickByText("Share results");
                waitJs("document.body.innerText.includes('Share menu opened.')","Share action");
                inst.waitForIdleSync();
                assertTrue("Native share chooser dispatched",share.getHits()>0);
            } finally { inst.removeMonitor(share); }
            IntentFilter filter=new IntentFilter(Intent.ACTION_CREATE_DOCUMENT);
            filter.addCategory(Intent.CATEGORY_OPENABLE);
            filter.addDataType("image/png");
            Instrumentation.ActivityMonitor export=inst.addMonitor(filter,new Instrumentation.ActivityResult(Activity.RESULT_CANCELED,null),true);
            try {
                clickByText("Download image");
                waitJs("document.body.innerText.includes('Choose where to save your result.')","PNG export action");
                inst.waitForIdleSync();
                assertTrue("Native export document intent dispatched",export.getHits()>0);
            } finally { inst.removeMonitor(export); }

            clickByText("Save result");
            js("document.querySelector('.page-favorite').click()");
            nativeButton("Favorites");
            waitJs("location.pathname==='/favorites.html' && document.querySelectorAll('#favorite-list a').length===1","Native Favorites tab");
            // Android clipboard preview can remain visible for several seconds after copying.
            SystemClock.sleep(7000);
            screenshot("emulator-favorites.png");
            tapWeb("#favorite-list a");
            waitJs("location.pathname==='/salary-calculator.html' && !!document.querySelector('.page-favorite')","Favorite calculator link");
            nativeButton("Back");
            waitJs("location.pathname==='/favorites.html'","Native back button");
            nativeButton("Home");
            homeReady();
            assertEquals(true,js("document.body.innerText.includes('Saved calculations')"));
            js("document.querySelector('#tool-search').value='mortgage';document.querySelector('#tool-search').dispatchEvent(new Event('input',{bubbles:true}))");
            waitJs("Array.from(document.querySelectorAll('.tool-card')).filter(x=>x.getClientRects().length).length>0 && Array.from(document.querySelectorAll('.tool-card')).filter(x=>x.getClientRects().length).length<34","Search narrows directory");
            js("document.querySelector('.theme-toggle').click()");
            String theme=(String)js("document.documentElement.dataset.theme");
            js("document.querySelector('#tool-search').value='';document.querySelector('#tool-search').dispatchEvent(new Event('input',{bubbles:true}))");
            waitJs("Array.from(document.querySelectorAll('.tool-card')).filter(x=>x.getClientRects().length).length===34","Search cleared before theme screenshot");
            screenshot("emulator-theme.png");
            assertTrue("dark".equals(theme)||"light".equals(theme));
            nativeButton("Favorites");
            waitJs("location.pathname==='/favorites.html' && document.querySelectorAll('#favorite-list a').length===1","Favorite before relaunch");
            inst.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            homeReady();

            inst.runOnMainSync(activity::finish);
            inst.waitForIdleSync();
            activity=launch();
            homeReady();
            assertEquals("Theme persisted across activity restart",theme,js("document.documentElement.dataset.theme"));
            assertEquals(true,js("document.body.innerText.includes('Saved calculations')"));
            nativeButton("Favorites");
            waitJs("location.pathname==='/favorites.html' && document.querySelectorAll('#favorite-list a').length===1","Favorite persisted across restart");
            js("document.querySelector('#favorite-list button').click()");
            waitJs("document.querySelector('#favorite-list').textContent.includes('No favorites')","Remove favorite");
            android.util.Log.i("HABARI_TEST","PASS 34 calculator screens; offline, clipboard, share/export intents, native navigation/back, search, history, theme and favorites persistence");
        } finally {
            if(activity!=null)inst.runOnMainSync(activity::finish);
        }
    }
}
