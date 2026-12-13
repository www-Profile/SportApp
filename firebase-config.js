firebase.initializeApp(self.SPORTAPP_FIREBASE_CONFIG);
firebase.firestore().enablePersistence({ synchronizeTabs: false }).catch(error => {
    console.warn('Офлайн-кеш Firestore недоступен', error.code);
});
