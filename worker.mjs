const tracking = /^(utm_.*|fbclid|gclid|dclid|msclkid|ttclid|igshid|gbraid|wbraid)$/i;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/contact") return contact(request, env);
    if (request.method === "GET" || request.method === "HEAD") {
      let changed = false;
      for (const key of [...url.searchParams.keys()]) {
        if (tracking.test(key)) { url.searchParams.delete(key); changed = true; }
      }
      if (changed) return Response.redirect(url.href, 302);
    }
    if (url.pathname === "/") {
      url.pathname = "/index.html";
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  }
};

async function contact(request, env) {
  const reply = (status, message) => Response.json({success: status === 200, message}, {status, headers: {"Cache-Control":"no-store"}});
  if (request.method !== "POST") return reply(405, "Method not allowed.");
  if (request.headers.get("Origin") !== new URL(request.url).origin) return reply(403, "Invalid origin.");
  if (!env.WEB3FORMS_ACCESS_KEY) return reply(503, "Contact service is temporarily unavailable. Email support@habari.uk.");
  if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) return reply(415, "Invalid content type.");
  let data;
  try {
    const reader = request.body.getReader();
    let size = 0; const decoder = new TextDecoder(); let raw = "";
    while (true) { const {done,value} = await reader.read(); if(done) break; size += value.byteLength; if(size > 24000){await reader.cancel();return reply(413,"Message too large.");} raw += decoder.decode(value,{stream:true}); }
    data = JSON.parse(raw + decoder.decode());
  } catch { return reply(400,"Invalid message."); }
  if (!data || typeof data !== "object") return reply(400,"Invalid message.");
  const {name,email,subject,message,botcheck} = data;
  if (botcheck || ![[name,1,100],[email,3,254],[subject,1,150],[message,10,3000]].every(([v,min,max])=>typeof v==="string" && v.trim().length>=min && v.trim().length<=max) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return reply(400,"Please check your message fields.");
  try {
    const response = await fetch("https://api.web3forms.com/submit",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},signal:AbortSignal.timeout(15000),body:JSON.stringify({access_key:env.WEB3FORMS_ACCESS_KEY,name:name.trim(),email:email.trim(),subject:subject.trim(),message:message.trim(),from_name:"HABARI Calculators",botcheck:""})});
    const result = await response.json();
    if(response.ok && result.success === true) return reply(200,"Thank you! Your message has been sent.");
  } catch {}
  return reply(502,"Unable to send your message. Please try again or email support@habari.uk.");
}
