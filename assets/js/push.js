/* Only a participant gesture can request a push subscription. */
(function(root) {
  function client(config, env = root) {
    let endpoint, applicationServerKey;
    try {
      const url = new URL(config?.endpoint);
      const publicKey = config?.publicKey;
      if (url.protocol === 'https:' && !url.username && !url.password && !url.hash &&
          /^[A-Za-z0-9_-]{87}$/.test(publicKey)) {
        const base64 = publicKey.replace(/-/g, '+').replace(/_/g, '/') + '=';
        const key = Uint8Array.from(env.atob(base64), char => char.charCodeAt(0));
        if (key.length === 65 && key[0] === 4) {
          endpoint = url.href;
          applicationServerKey = key;
        }
      }
    } catch {}

    const enabled = Boolean(endpoint);
    const supported = () => enabled && Boolean(env.navigator?.serviceWorker && env.PushManager && env.Notification);
    let preparation, manager, existing;

    function prepare() {
      if (!supported()) return Promise.resolve();
      preparation ||= env.navigator.serviceWorker.ready.then(async registration => {
        const pushManager = registration.pushManager;
        existing = await pushManager.getSubscription();
        manager = pushManager;
      }).catch(() => { preparation = undefined; });
      return preparation;
    }

    async function request(action, subscription, code) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await env.fetch(endpoint, {
          method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, subscription: subscription.toJSON(), code })
        });
        if (response.status === 403 && action === 'subscribe') return false;
        if (!response.ok) throw Error('Push subscription request failed');
        return true;
      } finally {
        clearTimeout(timer);
      }
    }

    async function subscribe(code) {
      if (!supported()) return 'unsupported';
      if (env.Notification.permission === 'denied') return 'denied';
      if (typeof code !== 'string' || code.length < 16 || code.length > 128) return 'invalid-code';
      if (!manager) {
        prepare();
        return 'starting';
      }

      // Safari requires starting this call during the actual click or tap.
      const previous = existing;
      let subscription;
      try {
        subscription = await manager.subscribe({ userVisibleOnly: true, applicationServerKey });
      } catch (error) {
        if (error.name === 'NotAllowedError') return env.Notification.permission === 'denied' ? 'denied' : 'default';
        if (error.name === 'InvalidStateError' && previous) return 'key-changed';
        throw error;
      }
      existing = subscription;
      let accepted = false;
      try {
        accepted = await request('subscribe', subscription, code);
        return accepted ? 'subscribed' : 'invalid-code';
      } finally {
        if (!accepted && !previous && await subscription.unsubscribe().catch(() => false)) existing = null;
      }
    }

    async function unsubscribe() {
      if (!supported()) return 'unsupported';
      if (!manager) {
        prepare();
        return 'starting';
      }
      const subscription = await manager.getSubscription();
      if (!subscription) return 'unsubscribed';
      if (!await subscription.unsubscribe() && await manager.getSubscription()) throw Error('Could not unsubscribe');
      existing = null;
      try { await request('unsubscribe', subscription); } catch {}
      return 'unsubscribed';
    }

    return { enabled, supported, prepare, subscribe, unsubscribe };
  }
  if (typeof module !== 'undefined') module.exports = client;
  else root.IFM_PUSH_CLIENT = client;
})(globalThis);
