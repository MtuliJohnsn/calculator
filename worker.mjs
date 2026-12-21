const tracking = /^(utm_.*|fbclid|gclid|dclid|msclkid|ttclid|igshid|gbraid|wbraid)$/i;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
