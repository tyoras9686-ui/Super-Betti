import { initializeApp } from 'firebase/app'
import { getAnalytics, isSupported } from 'firebase/analytics'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

export const firebaseConfig = {
  apiKey: 'AIzaSyC7jarotMbYcEhKjrEz7zLGR3lZi_7t_0A',
  authDomain: 'super-betti.firebaseapp.com',
  projectId: 'super-betti',
  storageBucket: 'super-betti.firebasestorage.app',
  messagingSenderId: '389557485850',
  appId: '1:389557485850:web:bcc1587e136b76c5f5eca3',
  measurementId: 'G-PZN9ND6339',
}

export const firebaseApp = initializeApp(firebaseConfig)
export const firestoreDb = getFirestore(firebaseApp)
export const firebaseStorage = getStorage(firebaseApp)

isSupported()
  .then((ok) => {
    if (ok) getAnalytics(firebaseApp)
  })
  .catch(() => {})
