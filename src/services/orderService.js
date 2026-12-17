import { db } from '../config/firebase.js';
import { normalizePhone } from './authService.js';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp
} from 'firebase/firestore';

const ORDERS_COL = 'food_orders';

export function generateOrderId() {
  const timePart = Date.now().toString().slice(-6);
  const randomPart = Math.floor(10 + Math.random() * 89);
  return `ORD-${timePart}${randomPart}`;
}

export async function submitOrder(payload) {
  const orderId = generateOrderId();
  const cleanPhone = normalizePhone(payload.customer?.phone || '');
  const record = {
    id: orderId,
    status: 'Order Placed',
    userId: payload.userId || null,
    customer: {
      ...payload.customer,
      phone: cleanPhone || payload.customer?.phone || ''
    },
    createdAt: serverTimestamp(),
    createdAtMs: Date.now(),
    ...payload,
    userId: payload.userId || null
  };

  await setDoc(doc(db, ORDERS_COL, orderId), record);
  return record;
}

export function watchOrder(orderId, onUpdate) {
  if (!orderId) return () => {};
  const ref = doc(db, ORDERS_COL, orderId);
  return onSnapshot(ref, (snap) => {
    if (snap.exists()) {
      onUpdate({ id: snap.id, ...snap.data() });
    }
  });
}

export async function lookupOrdersByIdOrPhone(queryInput) {
  const trimmed = String(queryInput || '').trim();
  if (!trimmed) return [];

  const upper = trimmed.toUpperCase();
  if (upper.startsWith('ORD-')) {
    const snap = await getDoc(doc(db, ORDERS_COL, upper));
    return snap.exists() ? [{ id: snap.id, ...snap.data() }] : [];
  }

  const cleanPhone = normalizePhone(trimmed);
  const resultsMap = new Map();

  if (cleanPhone) {
    const q1 = query(collection(db, ORDERS_COL), where('customer.phone', '==', cleanPhone), limit(25));
    const s1 = await getDocs(q1);
    s1.docs.forEach((d) => resultsMap.set(d.id, { id: d.id, ...d.data() }));
  }

  const q2 = query(collection(db, ORDERS_COL), where('customer.phone', '==', trimmed), limit(25));
  const s2 = await getDocs(q2);
  s2.docs.forEach((d) => resultsMap.set(d.id, { id: d.id, ...d.data() }));

  return [...resultsMap.values()].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}

export function watchUserOrders({ uid, phone }, onUpdate) {
  const cleanPhone = normalizePhone(phone || '');
  let byUid = [];
  let byPhone = [];

  const mergeAndEmit = () => {
    const map = new Map();
    [...byUid, ...byPhone].forEach((o) => map.set(o.id, o));
    const merged = [...map.values()].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    onUpdate(merged);
  };

  const unsubs = [];
  if (uid) {
    const qUid = query(collection(db, ORDERS_COL), where('userId', '==', uid), limit(50));
    unsubs.push(onSnapshot(qUid, (snap) => {
      byUid = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      mergeAndEmit();
    }));
  }

  if (cleanPhone) {
    const qPhone = query(collection(db, ORDERS_COL), where('customer.phone', '==', cleanPhone), limit(50));
    unsubs.push(onSnapshot(qPhone, (snap) => {
      byPhone = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      mergeAndEmit();
    }));
  }

  return () => unsubs.forEach((fn) => fn());
}

export function watchAllOrders(onUpdate) {
  const q = query(collection(db, ORDERS_COL), orderBy('createdAtMs', 'desc'), limit(80));
  return onSnapshot(q, (snap) => {
    const orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    onUpdate(orders);
  });
}

export async function updateOrderStatus(orderId, status) {
  await updateDoc(doc(db, ORDERS_COL, orderId), {
    status,
    updatedAt: serverTimestamp()
  });
}
