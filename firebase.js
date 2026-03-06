// firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAYJnM_7nWvUtSiuuTemay6bVu6GfZUSSc",
  authDomain: "boostifyx-e9cca.firebaseapp.com",
  projectId: "boostifyx-e9cca",
  storageBucket: "boostifyx-e9cca.firebasestorage.app",
  messagingSenderId: "867275306883",
  appId: "1:867275306883:web:c2c27758be2cffeadde8b6",
  measurementId: "G-PFL9EVS8BM"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);