const STORAGE_KEY = 'kalkini_food_state_v4';

export const defaultState = {
  areaId: 'custom-gps',
  gps: null,
  category: 'all',
  search: '',
  cart: [],
  activeOrderId: null,
  customer: { name: '', phone: '', address: '', note: '', payment: 'COD' }
};

export function loadSavedState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      ...defaultState,
      ...saved,
      customer: { ...defaultState.customer, ...(saved.customer || {}) }
    };
  } catch {
    return { ...defaultState, customer: { ...defaultState.customer } };
  }
}

export function persistState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export const toBn = (n) => String(n ?? 0).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
