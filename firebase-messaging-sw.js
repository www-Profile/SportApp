importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// Вставь свой firebaseConfig из firebase-config.js
firebase.initializeApp({
  apiKey: "AIzaSyD6uUMfXa3MA6wa3RoatzYFex4M6QAo4Iw",
  authDomain: "sportapp-f3e54.firebaseapp.com",
  projectId: "sportapp-f3e54",
  storageBucket: "sportapp-f3e54.firebasestorage.app",
  messagingSenderId: "745194278905",
  appId: "1:745194278905:web:bce2b1780b25d6c2613728"
});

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
