import { deleteApp, initializeApp } from 'firebase/app'
import { createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)

// Guarda dados e marcações no disco: sem internet a conferência continua, e o que
// foi marcado sobe sozinho quando a conexão volta, mesmo depois de reiniciar.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

let doVendedor
/**
 * Conexão da página do vendedor, separada da do organizador: abrir o link no mesmo
 * navegador não troca a conta, e os dados dos compradores não ficam no disco do celular.
 */
export function conexaoDoVendedor() {
  if (!doVendedor) {
    const app = initializeApp(firebaseConfig, 'vendedor')
    doVendedor = { auth: getAuth(app), db: getFirestore(app) }
  }
  return doVendedor
}

/** Cria uma conta sem sair da do organizador: o Firebase entra na conta recém-criada. */
export async function criarConta(email, senha) {
  const app = initializeApp(firebaseConfig, `cadastro-${Date.now()}`)
  try {
    return (await createUserWithEmailAndPassword(getAuth(app), email, senha)).user.uid
  } finally {
    await deleteApp(app)
  }
}
