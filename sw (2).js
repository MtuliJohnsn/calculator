// Retirement stub for the old advertising service worker. No network imports.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  try {
    const subscription=await self.registration.pushManager?.getSubscription();
    if(subscription)await subscription.unsubscribe();
  }catch{/* Still retire this legacy registration. */}
  await self.registration.unregister();
})()));
