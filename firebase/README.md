# Super Betti — Firebase Firestore & Storage Setup

1. Create a Firebase project in the Firebase Console and enable **Cloud Firestore** and **Firebase Storage**.
2. Deploy security rules from this folder:
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add <YOUR_PROJECT_ID>
   npx firebase-tools deploy --only firestore:rules,storage
   ```
3. To enable backend sync in `arena/`:
   - Download a Firebase Service Account JSON key (keep it private, never commit to GitHub).
   - Set environment variables before `npm start`:
     ```powershell
     $env:FIREBASE_PROJECT_ID="<YOUR_PROJECT_ID>"
     $env:FIREBASE_STORAGE_BUCKET="<YOUR_PROJECT_ID>.firebasestorage.app"
     $env:FIREBASE_SERVICE_ACCOUNT_PATH="C:\path\to\service-account.json"
     ```
4. Check sync status anytime at `GET http://localhost:3080/api/firebase/status`.
