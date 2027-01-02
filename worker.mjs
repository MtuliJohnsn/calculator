const tracking = /^(utm_.*|fbclid|gclid|dclid|msclkid|ttclid|igshid|gbraid|wbraid)$/i;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" || request.method === "HEAD") {
      let changed = false;
      for (const key of [...url.searchParams.keys()]) {
        if (tracking.test(key)) { url.searchParams.delete(key); changed = true; }
      }
      const canonical = {"/index.html":"/","/discount-calculator.htm":"/discount-calculator.html"};
      if (Object.hasOwn(canonical,url.pathname)) {
        url.pathname = canonical[url.pathname];
        return Response.redirect(url.href, 301);
      }
      if (changed) return Response.redirect(url.href, 302);
    }
    if (url.pathname === "/") {
      url.pathname = "/index.html";
      return secure(await env.ASSETS.fetch(new Request(url, request)));
    }
    // Always revalidate worker scripts so existing browsers can retire old ads.
    const assetResponse = await env.ASSETS.fetch(request);
    if (url.pathname === "/service-worker.js" || ["/sw%20(2).js", "/sw%20%282%29.js"].includes(url.pathname)) {
      const headers = new Headers(assetResponse.headers);
      headers.set("Cache-Control", "no-store");
      return secure(new Response(assetResponse.body,{status:assetResponse.status,statusText:assetResponse.statusText,headers}));
    }
    return secure(assetResponse);
  }
};

function secure(response) {
 const headers = new Headers(response.headers);
 headers.set("X-Content-Type-Options","nosniff");
 headers.set("Referrer-Policy","strict-origin-when-cross-origin");
 headers.set("X-Frame-Options","SAMEORIGIN");
 headers.set("Permissions-Policy","camera=(), microphone=(), geolocation=()");
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
