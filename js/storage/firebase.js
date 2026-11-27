const firebaseConfig = {
    apiKey: 'AIzaSyCW3DyswiJYIeqs9bld4NkkX35knhI55nA',
    authDomain: 'bd-impostor-surgeron.firebaseapp.com',
    projectId: 'bd-impostor-surgeron',
    storageBucket: 'bd-impostor-surgeron.firebasestorage.app',
    messagingSenderId: '1020302604136',
    appId: '1:1020302604136:web:73517d27c630e0e69008dd',
    measurementId: 'G-0V9XLZMHTC',
};

let dbInstance = null;

function ensureInitialized() {
    if (dbInstance) {
        return dbInstance;
    }

    const firebaseSdk = globalThis.firebase;
    if (!firebaseSdk) {
        return null;
    }

    try {
        if (!firebaseSdk.apps.length) {
            firebaseSdk.initializeApp(firebaseConfig);
        }
        dbInstance = firebaseSdk.firestore();
        return dbInstance;
    } catch (error) {
        console.error('Error al inicializar Firebase:', error);
        return null;
    }
}

export function isFirebaseReady() {
    return Boolean(ensureInitialized());
}

export function getDb() {
    return ensureInitialized();
}

export function getFieldValue() {
    return globalThis.firebase?.firestore?.FieldValue ?? null;
}
