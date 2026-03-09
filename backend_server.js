admin.initializeApp({
    credential: admin.credential.cert(require('./serviceAccountKey.json')),
    storageBucket: "O_SEU_BUCKET_AQUI.appspot.com"
});
