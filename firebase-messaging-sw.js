importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

importScripts('./firebase-settings.js');
firebase.initializeApp(self.SPORTAPP_FIREBASE_CONFIG);

const messaging = firebase.messaging();

// FCM displays notification payloads automatically in the background.
// Only data messages need a manual notification.
messaging.onBackgroundMessage(payload => {
  if (payload.notification) return;
  const data = payload.data || {};
  if (!data.title && !data.body) return;
  return self.registration.showNotification(data.title || 'SportApp', {
    body: data.body || '',
    icon: new URL('./images/preview.png', self.location.href).href,
    silent: false
  });
});
