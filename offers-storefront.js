(() => {
  'use strict';
  const cfg = window.S_MART_OFFERS_CONFIG || {};
  const key = 'smart-offers-consent-v1';
  const panel = document.getElementById('offer-consent');
  const b64ToBytes = (base64) => {
    const p = '='.repeat((4 - base64.length % 4) % 4);
    return Uint8Array.from(atob((base64 + p).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  };
  async function saveSubscription(subscription) {
    const client = window.sMartSupabase;
    if (!client) throw new Error('Store connection unavailable');
    const { data: { session } } = await client.auth.getSession();
    const payload = {
      endpoint: subscription.endpoint,
      subscription: subscription.toJSON(),
      customer_id: session?.user?.id || null,
      consented_at: new Date().toISOString(),
      is_active: true
    };
    const { error } = await client.from('offer_push_subscriptions').upsert(payload, { onConflict: 'endpoint' });
    if (error) throw error;
  }
  async function accept() {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window) || !cfg.vapidPublicKey || cfg.vapidPublicKey.includes('REPLACE_')) {
        localStorage.setItem(key, 'accepted-needs-setup');
        panel.hidden = true;
        alert('Thanks! Push notifications need to be enabled by the store administrator first. You can still browse the store.');
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        localStorage.setItem(key, 'accepted-browser-blocked');
        panel.hidden = true;
        return;
      }
      const registration = await navigator.serviceWorker.register('./service-worker.js');
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(cfg.vapidPublicKey) });
      await saveSubscription(subscription);
      localStorage.setItem(key, 'accepted');
      panel.hidden = true;
    } catch (e) {
      console.error('Offer notification subscription failed', e);
      alert('Notifications could not be enabled right now. You can still use the store.');
      panel.hidden = true;
    }
  }
  function reject() { localStorage.setItem(key, 'rejected'); panel.hidden = true; }
  document.addEventListener('DOMContentLoaded', () => {
    if (!panel) return;
    if (!localStorage.getItem(key)) panel.hidden = false;
    document.getElementById('offer-accept')?.addEventListener('click', accept);
    document.getElementById('offer-reject')?.addEventListener('click', reject);
  });
})();