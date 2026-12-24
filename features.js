/* Privacy-first, optional local preferences and result sharing. */
(() => {
  "use strict";
  const PREFIX="habari.";
  const get=(key,fallback)=>{try{const val=JSON.parse(localStorage.getItem(PREFIX+key));return val??fallback;}catch{return fallback;}};
  const set=(key,value)=>{try{localStorage.setItem(PREFIX+key,JSON.stringify(value));return true;}catch{return false;}};
  const rawGet=(key,fallback)=>{try{return localStorage.getItem(PREFIX+key)||fallback;}catch{return fallback;}};
  const rawSet=(key,value)=>{try{localStorage.setItem(PREFIX+key,value);return true;}catch{return false;}};
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const button=(cls,text,action)=>{const b=el("button",cls,text);b.type="button";if(action)b.addEventListener("click",action);return b;};
  const canonical=document.querySelector('link[rel="canonical"]');
  const path=canonical?new URL(canonical.href).pathname:location.pathname;
  const validPath=p=>typeof p==="string"&&/^\/[a-z0-9-]+\.html$/.test(p);
  const pageTitle=document.querySelector("h1")?.textContent||"Habari Calculators";
  const favorites=()=>{const list=get("favorites",[]);return Array.isArray(list)?list.filter(x=>x&&validPath(x.path)&&typeof x.title==="string"):[];};
  const history=()=>{const list=get("history",[]);return Array.isArray(list)?list.filter(x=>x&&validPath(x.path)&&typeof x.title==="string"&&Array.isArray(x.lines)&&typeof x.date==="string"):[];};
  const recent=()=>{const list=get("recent",[]);return Array.isArray(list)?list.filter(x=>x&&validPath(x.path)&&typeof x.title==="string"):[];};
  const form=document.querySelector("form[data-calculator]");
  let isDark=rawGet("theme",matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")==="dark";
  const applyTheme=()=>{document.documentElement.dataset.theme=isDark?"dark":"light";};
  applyTheme();
  const nav=document.querySelector(".nav-wrap");
  const headerActions=el("div","header-actions");
  const theme=button("theme-toggle",isDark?"☀ Light":"☾ Dark",()=>{
    isDark=!isDark;rawSet("theme",isDark?"dark":"light");
    applyTheme();theme.textContent=isDark?"☀ Light":"☾ Dark";theme.setAttribute("aria-pressed",String(isDark));
  });
  theme.setAttribute("aria-pressed",String(isDark));theme.setAttribute("aria-label","Toggle dark mode");
  const contact=nav?.querySelector(".header-contact");
  if(contact)headerActions.append(contact);
  headerActions.append(theme);
  nav?.append(headerActions);

  let installEvent=null;
  const install=button("secondary-action install-button","Install app",async()=>{
    if(installEvent){
      await installEvent.prompt();
      installEvent=null;
      installHelp.textContent="You can also install from your browser menu.";
    }else installHelp.textContent="Use your browser’s Install app or Add to Home Screen option. On iPhone, open Safari’s Share menu and choose Add to Home Screen.";
    installHelp.hidden=false;
  });
  const installHelp=el("p","install-help");installHelp.hidden=true;installHelp.setAttribute("role","status");
  if(!matchMedia("(display-mode: standalone)").matches&&!navigator.standalone){
    const footer=document.querySelector("footer");
    const box=el("div","install-box");box.append(install,installHelp);footer?.prepend(box);
  }
  addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvent=e;});
  addEventListener("appinstalled",()=>{install.hidden=true;installHelp.hidden=true;});
  if("serviceWorker" in navigator)navigator.serviceWorker.register("/service-worker.js").catch(()=>{});

  const status=el("p","local-status");status.hidden=true;status.setAttribute("role","status");
  const notify=msg=>{status.textContent=msg;status.hidden=false;};
  const personal=document.getElementById("personal-tools");
  const favoriteButtons=[];
  function refreshFavoriteButtons(){
    const list=favorites();favoriteButtons.forEach(({b,path,title})=>{
      const active=list.some(x=>x.path===path);b.textContent=active?"★":"☆";b.setAttribute("aria-pressed",String(active));
      b.setAttribute("aria-label",(active?"Remove from favorites: ":"Add to favorites: ")+title);
      b.title=(active?"Remove from favorites":"Add to favorites")+" — "+title;
    });
  }
  function favoriteButton(p,title){
    const b=button("favorite-button","☆",()=>{
      const list=favorites(), next=list.some(x=>x.path===p)?list.filter(x=>x.path!==p):[...list,{path:p,title}];
      if(!set("favorites",next))notify("Favorites could not be saved on this device.");
      refreshFavoriteButtons();renderPersonal();
    });
    favoriteButtons.push({b,path:p,title});return b;
  }
  document.querySelectorAll(".tool-card").forEach(card=>{
    const wrapper=el("div","tool-tile");
    card.before(wrapper);wrapper.append(card,favoriteButton(new URL(card.href).pathname,card.querySelector("h3").textContent));
  });
  if(form && validPath(path)){
    set("recent",[{path,title:pageTitle},...recent().filter(x=>x.path!==path)].slice(0,8));
    const favorite=favoriteButton(path,pageTitle);favorite.classList.add("page-favorite");
    document.querySelector(".page-heading")?.append(favorite,status);
  }else if(personal)personal.before(status);

  function listLinks(items,title){
    const section=el("section","personal-section"),heading=el("h2","",title),list=el("div","local-links");
    items.forEach(x=>{const a=el("a","local-link",x.title);a.href=x.path;list.append(a);});
    section.append(heading,list);return section;
  }
  function historySection(items,onlyCurrent){
    const section=el("section","saved-calculations");
    const head=el("div","local-section-heading");head.append(el("h2","","Saved calculations"));
    if(items.length)head.append(button("small-button","Clear saved calculations",()=>{
      if(!confirm("Delete "+(onlyCurrent?"saved calculations for this calculator":"all saved calculations")+" from this device?"))return;
      if(set("history",onlyCurrent?history().filter(x=>x.path!==path):[])){renderPersonal();renderPageHistory();}
      else notify("Unable to update saved calculations.");
    }));
    section.append(head);
    if(!items.length){section.append(el("p","",onlyCurrent?"Choose Save result to keep a calculation on this device.":"No saved calculations yet."));return section;}
    const list=el("div","history-list");
    items.forEach(x=>{
      const item=el("details","history-item"),summary=el("summary","",x.title+" · "+new Date(x.date).toLocaleString());
      const lines=el("ul","");
      x.lines.forEach(line=>lines.append(el("li","",String(line))));
      const actions=el("div","history-actions"),open=el("a","secondary-action","Open calculator");open.href=x.path;
      const remove=button("small-button","Delete saved result",()=>{if(set("history",history().filter(y=>y.id!==x.id))){renderPersonal();renderPageHistory();}else notify("Unable to delete this result.");});
      actions.append(open,remove);item.append(summary,lines,actions);list.append(item);
    });
    section.append(list);
    if(items.length>=2){
      const compare=el("div","comparison"),heading=el("h3","","Compare two saved results"),fields=el("div","comparison-selects");
      const selected=[];
      for(let i=0;i<2;i++){
        const f=el("div","field"),label=el("label","",i===0?"First result":"Second result"),select=el("select","");
        select.id=(onlyCurrent?"page":"home")+"-compare-"+i;label.htmlFor=select.id;
        items.forEach((x,j)=>{const opt=el("option","",x.title+" · "+new Date(x.date).toLocaleString());opt.value=String(j);select.append(opt);});
        select.selectedIndex=i;selected.push(select);f.append(label,select);fields.append(f);
      }
      const output=el("div","comparison-results");
      const show=()=>{output.replaceChildren();selected.forEach((select,i)=>{const item=items[Number(select.value)],col=el("div","comparison-result");col.append(el("strong","",i===0?"First result":"Second result"),el("p","",item.title));item.lines.forEach(line=>col.append(el("p","",String(line))));output.append(col);});};
      selected.forEach(s=>s.addEventListener("change",show));show();compare.append(heading,fields,output);section.append(compare);
    }
    return section;
  }
  function renderPersonal(){
    if(!personal)return;
    personal.replaceChildren();
    const fav=favorites(), rec=recent(), saved=history();
    personal.hidden=!fav.length&&!rec.length&&!saved.length;
    if(fav.length)personal.append(listLinks(fav,"Your favorites"));
    if(rec.length){
      const section=listLinks(rec,"Recently used");
      section.append(button("small-button","Clear recent links",()=>{set("recent",[]);renderPersonal();}));
      personal.append(section);
    }
    if(saved.length)personal.append(historySection(saved,false));
  }
  const localHistory=el("div","page-history");
  function renderPageHistory(){
    if(form){localHistory.replaceChildren(historySection(history().filter(x=>x.path===path),true));}
  }
  refreshFavoriteButtons();renderPersonal();

  if(!form)return;
  const result=document.getElementById("result"),panel=result?.parentElement;
  if(!result||!panel)return;
  // Amounts are denominated in the selected currency, never silently converted.
  const currencies=["USD","EUR","GBP","CAD","AUD","INR","KES","TZS","NGN","ZAR","CHF","CNY","AED","MXN","BRL"];
  if(result.querySelector('[data-format="money"],[data-format="unit"]')){
    const field=el("div","currency-setting"),label=el("label","","Currency"),select=el("select","");
    select.id="display-currency";label.htmlFor=select.id;
    currencies.forEach(code=>{const opt=el("option","",code);opt.value=code;select.append(opt);});
    select.value=currencies.includes(rawGet("currency","USD"))?rawGet("currency","USD"):"USD";
    const moneyLabels=[...form.querySelectorAll("label")].filter(l=>l.textContent.includes("$")).map(l=>({l,text:l.textContent}));
    const updateLabels=()=>moneyLabels.forEach(({l,text})=>{l.textContent=text.replace(/\$/g,select.value==="USD"?"$":select.value);});
    updateLabels();
    select.addEventListener("change",()=>{if(!rawSet("currency",select.value)){notify("Currency preference could not be saved; using USD.");select.value="USD";}updateLabels();document.dispatchEvent(new Event("habari:display-change"));});
    field.append(label,select,el("small","","Entered amounts use this currency; no automatic exchange conversion."));
    form.before(field);
  }
  const units=form.querySelector("#units");
  if(units){
    const labels=()=>{const metric=units.value==="metric",currency=rawGet("currency","USD"),symbol=currency==="USD"?"$":currency;
      const changes={dist:metric?"Total trip or shift distance (km)":"Total trip or shift distance (miles)",mpg:metric?"Fuel consumption (L/100 km)":"Vehicle efficiency (miles per US gallon)",price:"Fuel price ("+symbol+(metric?" per liter)":" per US gallon)")};
      Object.entries(changes).forEach(([id,label])=>form.querySelector('label[for="'+id+'"]').textContent=label);
      const names={gallons:metric?"Fuel needed (liters)":"Fuel needed (US gallons)",costPerMile:metric?"Fuel cost per km":"Fuel cost per mile",netPerMile:metric?"Net earnings per km":"Net earnings per mile"};
      Object.entries(names).forEach(([key,label])=>result.querySelector('[data-key="'+key+'"]').previousElementSibling.textContent=label);
    };
    let previous=units.value;
    const scale=(id,fn)=>{const input=form.querySelector("#"+id),value=input.valueAsNumber;if(Number.isFinite(value)&&value>0)input.value=String(Math.round(fn(value)*1e8)/1e8);};
    units.addEventListener("change",()=>{if(previous!==units.value){
      const metric=units.value==="metric";
      scale("dist",x=>metric?x*1.609344:x/1.609344);
      scale("mpg",x=>235.214583/x);
      scale("price",x=>metric?x/3.785411784:x*3.785411784);
      previous=units.value;
    }labels();});
    form.addEventListener("reset",()=>setTimeout(()=>{previous=units.value;labels();},0));
    document.addEventListener("habari:display-change",labels);
    labels();
  }

  panel.after(localHistory);renderPageHistory();
  const actions=el("div","result-actions"), actionStatus=el("p","action-status");actionStatus.hidden=true;actionStatus.setAttribute("role","status");
  const report=msg=>{actionStatus.textContent=msg;actionStatus.hidden=false;};
  const rows=()=>{
    const lines=[...result.querySelectorAll("dl > div:not([hidden])")].map(r=>r.querySelector("dt").textContent+": "+r.querySelector("dd").textContent);
    const tipNote=result.querySelector("[data-tip-note]");
    if(tipNote&&tipNote.textContent)lines.push(tipNote.textContent);
    return lines;
  };
  const shareText=()=>[pageTitle,...rows(),"Estimate only.",canonical.href].join("\n");
  const share=button("secondary-action","Share results",async()=>{
    if(result.hidden)return;
    try{
      if(navigator.share){await navigator.share({title:pageTitle,text:[pageTitle,...rows(),"Estimate only."].join("\n"),url:canonical.href});report("Share menu opened.");}
      else {await navigator.clipboard.writeText(shareText());report("Results and link copied. Paste into your preferred app.");}
    }catch(e){if(e.name!=="AbortError")report("Sharing unavailable. Use Copy results instead.");}
  });
  const platforms=el("details","share-platforms"),platformSummary=el("summary","","Share on social media");platforms.append(platformSummary);
  const links=el("div","share-links");
  [["WhatsApp",()=> "https://wa.me/?text="+encodeURIComponent(shareText())],["X",()=> "https://twitter.com/intent/tweet?text="+encodeURIComponent([pageTitle,...rows(),"Estimate only."].join("\n"))+"&url="+encodeURIComponent(canonical.href)],["Facebook",()=> "https://www.facebook.com/sharer/sharer.php?u="+encodeURIComponent(canonical.href)]].forEach(([name,url])=>{
    const a=el("a","secondary-action",name);a.target="_blank";a.rel="noopener noreferrer";a.href=url();
    a.addEventListener("click",e=>{if(result.hidden){e.preventDefault();return;}a.href=url();});
    links.append(a);
  });
  platforms.append(links,el("small","","WhatsApp and X receive the displayed result when selected; Facebook shares only the calculator link."));
  const download=button("secondary-action","Download image",()=>{
    if(result.hidden)return;
    const canvas=document.createElement("canvas"), ctx=canvas.getContext("2d");
    if(!ctx){report("Image export unavailable on this browser.");return;}
    const width=1080,pad=72,max=width-pad*2;
    function wrap(text,font){ctx.font=font;const out=[];let line="";for(const word of text.split(/\s+/)){const next=line?line+" "+word:word;if(ctx.measureText(next).width>max&&line){out.push(line);line=word;}else line=next;}if(line)out.push(line);return out;}
    const titleLines=wrap(pageTitle,"bold 50px system-ui"), lines=rows().flatMap(x=>wrap(x,"36px system-ui"));
    canvas.width=width;canvas.height=300+titleLines.length*64+lines.length*56+140;
    ctx.fillStyle="#103b34";ctx.fillRect(0,0,width,canvas.height);ctx.fillStyle="#91f2ce";ctx.font="bold 34px system-ui";ctx.fillText("HABARI CALCULATORS",pad,80);
    ctx.fillStyle="#fff";ctx.font="bold 50px system-ui";let y=160;for(const line of titleLines){ctx.fillText(line,pad,y);y+=64;}
    y+=35;ctx.strokeStyle="#6ea395";ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(width-pad,y);ctx.stroke();y+=68;ctx.font="36px system-ui";for(const line of lines){ctx.fillText(line,pad,y);y+=56;}
    ctx.fillStyle="#bce4d8";ctx.font="30px system-ui";ctx.fillText("Estimate only • calculator.habari.uk",pad,canvas.height-65);
    canvas.toBlob(blob=>{if(!blob){report("Could not generate image.");return;}const url=URL.createObjectURL(blob),a=el("a","");a.href=url;a.download=path.split("/").pop().replace(/\.html$/,"")+"-result.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);report("Result image generated.");},"image/png");
  });
  const save=button("secondary-action","Save result",()=>{
    if(result.hidden)return;
    const items=history(),id=Date.now()+"-"+Math.random().toString(36).slice(2,9);
    const entry={id,path,title:pageTitle,date:new Date().toISOString(),lines:rows()};
    if(set("history",[entry,...items].slice(0,100))){report("Saved on this device. The most recent 100 saved results are retained.");renderPageHistory();}
    else report("Could not save results. Your browser may block local storage.");
  });
  actions.append(share,download,save,platforms,actionStatus);
  const footerCopy=panel.querySelector(".copy-status");
  if(footerCopy)footerCopy.after(actions);else panel.append(actions);
  const updateActions=()=>{actions.hidden=result.hidden;if(result.hidden)actionStatus.hidden=true;};
  new MutationObserver(updateActions).observe(result,{attributes:true,attributeFilter:["hidden"]});updateActions();
})();
