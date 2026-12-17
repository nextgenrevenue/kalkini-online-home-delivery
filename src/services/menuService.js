import { db } from '../config/firebase.js';
import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';

export const DEFAULT_ADDONS = [
  { id: 'borhani', name: 'স্পেশাল বোরহানি', price: 30, available: true },
  { id: 'kabab', name: 'জালি কাবাব (১ পিস)', price: 20, available: true },
  { id: 'salad', name: 'স্পেশাল সালাদ ও চাটনি', price: 15, available: true }
];

export const ADDONS = DEFAULT_ADDONS;

export const DEFAULT_DELIVERY_CONFIG = {
  originName: 'ভুরঘাটা বাজার, কালকিনি',
  originLat: 23.0715,
  originLng: 90.2455,
  perKmRate: 10,
  minCharge: 20,
  maxKm: 8.05,
  freeDeliveryThreshold: 500,
  shopOpen: true,
  etaText: '৩০-৪৫ মি.',
  addons: DEFAULT_ADDONS,
  bannerImages: []
};

export const KALKINI_AREAS = [
  { id: 'custom-gps', label: 'আমার বর্তমান GPS লোকেশন', km: null },
  { id: 'bhurghata', label: 'ভুরঘাটা বাজার ও বাসস্ট্যান্ড', km: 0.8 },
  { id: 'gopalpur', label: 'গোপালপুর বাজার', km: 2.5 },
  { id: 'kalkini-sadar', label: 'কালকিনি থানা ও পৌরসভা', km: 4.5 },
  { id: 'ramjanpur', label: 'উত্তর রমজানপুর', km: 5.5 },
  { id: 'sahebrampur', label: 'সাহেবরামপুর বাজার', km: 6.8 }
];

export const CATEGORIES = [
  { id: 'all', name: '🔥 সব খাবার' },
  { id: 'biryani', name: '🍛 বিরিয়ানি ও পোলাও' },
  { id: 'fastfood', name: '🍔 ফাস্ট ফুড' },
  { id: 'snacks', name: '🍗 স্ন্যাকস ও কাবাব' },
  { id: 'drinks', name: '🥤 ড্রিংকস ও ডেজার্ট' }
];

const MENU_COL = 'menu_items';
const SETTINGS_DOC = doc(db, 'settings', 'delivery_config');

export function getActiveAddons(config = DEFAULT_DELIVERY_CONFIG) {
  const list = Array.isArray(config?.addons) && config.addons.length > 0
    ? config.addons
    : DEFAULT_ADDONS;
  return list
    .filter((a) => a && a.available !== false && String(a.name || '').trim())
    .map((a, idx) => ({
      id: a.id || `addon-${idx + 1}`,
      name: String(a.name).trim(),
      price: Number(a.price) || 0,
      available: a.available !== false
    }));
}

export function watchMenu(onUpdate) {
  return onSnapshot(
    collection(db, MENU_COL),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onUpdate(list);
    },
    (err) => {
      console.error('Menu watch error:', err.message);
      onUpdate([]);
    }
  );
}

export function watchDeliveryConfig(onUpdate) {
  return onSnapshot(
    SETTINGS_DOC,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const addons = Array.isArray(data.addons) && data.addons.length > 0
          ? data.addons
          : DEFAULT_ADDONS;
        onUpdate({ ...DEFAULT_DELIVERY_CONFIG, ...data, addons });
      } else {
        onUpdate({ ...DEFAULT_DELIVERY_CONFIG, addons: [...DEFAULT_ADDONS] });
      }
    },
    (err) => {
      console.error('Delivery config watch error:', err.message);
      onUpdate({ ...DEFAULT_DELIVERY_CONFIG, addons: [...DEFAULT_ADDONS] });
    }
  );
}

export async function saveDeliveryConfig(data) {
  await setDoc(SETTINGS_DOC, { ...data, updatedAt: serverTimestamp() }, { merge: true });
}

export async function createMenuItem(item) {
  await addDoc(collection(db, MENU_COL), {
    ...item,
    available: item.available !== false,
    createdAt: serverTimestamp(),
    createdAtMs: Date.now()
  });
}

export async function updateMenuItem(id, patch) {
  await updateDoc(doc(db, MENU_COL, id), {
    ...patch,
    updatedAt: serverTimestamp()
  });
}

export async function removeMenuItem(id) {
  await deleteDoc(doc(db, MENU_COL, id));
}

export function compressImageFile(file, maxSize = 360, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('সঠিক ছবি ফাইল দিন'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/webp', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}
