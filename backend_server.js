/**
 * ZELADORIA ONLINE - BACKEND DEDICADO (Node.js + Express)
 * 🛡️ Versão Corrigida: Importações incluídas no topo.
 */

// 1. IMPORTAÇÕES OBRIGATÓRIAS (Essencial para evitar o ReferenceError)
const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');
const multer = require('multer');

// 2. INICIALIZAÇÃO DO FIREBASE ADMIN
// Certifique-se de que o ficheiro serviceAccountKey.json está na mesma pasta!
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    storageBucket: "participa-itaqua.firebasestorage.app"
});

const db = admin.firestore();
const bucket = admin.storage().bucket();
const app = express();

// 3. CONFIGURAÇÕES E MIDDLEWARES
app.use(cors({ origin: '*' })); 
app.use(express.json({ limit: '2mb' })); 

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { 
        fileSize: 3 * 1024 * 1024, 
        files: 3 
    }
});

// Middleware de Autenticação
const verificarToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ erro: "Acesso negado. Token em falta." });
    }

    const token = authHeader.split('Bearer ')[1];
    try {
        const decodedToken = await admin.auth().verifyIdToken(token);
        req.user = decodedToken;
        next();
    } catch (error) {
        return res.status(401).json({ erro: "Token inválido ou expirado." });
    }
};

// 4. ROTAS DA API

// ROTA: Criar Denúncia
app.post('/api/reports', verificarToken, upload.array('images', 3), async (req, res) => {
    try {
        const { title, description, category, address, number, neighborhood, city, lat, lng } = req.body;
        const files = req.files;

        if (!title) throw new Error("Título é obrigatório.");
        
        const numLat = parseFloat(lat);
        const numLng = parseFloat(lng);
        if (isNaN(numLat) || isNaN(numLng)) throw new Error("Coordenadas inválidas.");

        const imgUrls = [];
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const fileName = `artifacts/itaqua-participativa/public/images/${req.user.uid}/${Date.now()}_${i}.jpg`;
            const fileUpload = bucket.file(fileName);
            
            await fileUpload.save(file.buffer, {
                metadata: { contentType: file.mimetype }
            });
            
            await fileUpload.makePublic();
            imgUrls.push(`https://storage.googleapis.com/${bucket.name}/${fileName}`);
        }

        const reportData = {
            userId: req.user.uid,
            userName: req.user.name || "Cidadão Anónimo",
            title: String(title).substring(0, 60),
            description: String(description).substring(0, 150),
            category: String(category),
            address: String(address),
            number: String(number),
            neighborhood: String(neighborhood),
            city: String(city),
            lat: numLat,
            lng: numLng,
            image: imgUrls[0],
            images: imgUrls,
            status: 'pendente',
            upvotes: 0,
            upvotedBy: [],
            resolvedBy: [],
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        };

        const docRef = await db.collection('artifacts/itaqua-participativa/public/data/reports').add(reportData);
        res.status(201).json({ sucesso: true, reportId: docRef.id });

    } catch (error) {
        res.status(400).json({ erro: error.message });
    }
});

// ROTA: Votar
app.post('/api/reports/:id/upvote', verificarToken, async (req, res) => {
    try {
        const reportRef = db.collection('artifacts/itaqua-participativa/public/data/reports').doc(req.params.id);
        await db.runTransaction(async (t) => {
            const doc = await t.get(reportRef);
            if (!doc.exists) throw new Error("Não encontrado.");
            t.update(reportRef, {
                upvotes: admin.firestore.FieldValue.increment(1),
                upvotedBy: admin.firestore.FieldValue.arrayUnion(req.user.uid)
            });
        });
        res.json({ sucesso: true });
    } catch (error) {
        res.status(400).json({ erro: error.message });
    }
});

// 5. ARRANCAR O SERVIDOR
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🛡️ Servidor Backend ativo na porta ${PORT}`);
});
