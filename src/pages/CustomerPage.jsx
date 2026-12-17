import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_DELIVERY_CONFIG,
  KALKINI_AREAS,
  CATEGORIES,
  getActiveAddons,
  watchMenu,
  watchDeliveryConfig
} from '../services/menuService.js';
import { loadSavedState, persistState, toBn } from '../state/store.js';
import {
  submitOrder,
  watchOrder,
  lookupOrdersByIdOrPhone,
  watchUserOrders
} from '../services/orderService.js';
import { calculateDelivery, detectCurrentPosition } from '../services/geoService.js';
import {
  handleAuthFormSubmit,
  signInWithGoogle,
  updateUserProfile,
  changeUserEmail,
  changeUserPassword,
  logoutAccount
} from '../services/authService.js';
import { sendOrderToTelegram } from '../services/telegramService.js';

export default function CustomerPage({ currentUser, userProfile, onOpenAdmin }) {
  const [appState, setAppState] = useState(() => loadSavedState());
  const [menuItems, setMenuItems] = useState([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [deliveryConfig, setDeliveryConfig] = useState({ ...DEFAULT_DELIVERY_CONFIG });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [bannerIdx, setBannerIdx] = useState(0);

  // Modals & UI state
  const [cartOpen, setCartOpen] = useState(false);
  const [modalItemId, setModalItemId] = useState(null);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');

  // Variant modal state
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [selectedAddons, setSelectedAddons] = useState({});

  // Orders & Checker state
  const [liveOrder, setLiveOrder] = useState(null);
  const [myOrders, setMyOrders] = useState([]);
  const [checkerQuery, setCheckerQuery] = useState('');
  const [checkerResults, setCheckerResults] = useState([]);
  const [checkerLoading, setCheckerLoading] = useState(false);
  const [checkerSearched, setCheckerSearched] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Auth / Profile form state
  const [authForm, setAuthForm] = useState({ name: '', phone: '', address: '', email: '', password: '' });
  const [googleExtra, setGoogleExtra] = useState({ phone: '', address: '' });
  const [profileForm, setProfileForm] = useState({ name: '', phone: '', address: '', email: '', currentPassword: '', newPassword: '' });

  const updateState = (patch) => {
    setAppState((prev) => {
      const next = { ...prev, ...patch };
      persistState(next);
      return next;
    });
  };

  useEffect(() => {
    const unsubMenu = watchMenu((items) => {
      setMenuItems(items);
      setMenuLoading(false);
    });
    const unsubCfg = watchDeliveryConfig((cfg) => {
      setDeliveryConfig(cfg);
      setBannerIdx(0);
    });
    return () => {
      unsubMenu();
      unsubCfg();
    };
  }, []);

  useEffect(() => {
    const imgs = Array.isArray(deliveryConfig.bannerImages) ? deliveryConfig.bannerImages.filter(Boolean) : [];
    if (imgs.length <= 1) return;
    const timer = setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % imgs.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [deliveryConfig.bannerImages]);

  useEffect(() => {
    if (!appState.activeOrderId) {
      setLiveOrder(null);
      return;
    }
    const unsub = watchOrder(appState.activeOrderId, (data) => setLiveOrder(data));
    return () => unsub();
  }, [appState.activeOrderId]);

  useEffect(() => {
    if (!currentUser) {
      setMyOrders([]);
      return;
    }
    const unsub = watchUserOrders({ uid: currentUser.uid, phone: userProfile?.phone || '' }, (list) => {
      setMyOrders(list);
    });
    return () => unsub();
  }, [currentUser, userProfile?.phone]);

  useEffect(() => {
    if (profileOpen && currentUser) {
      setProfileForm({
        name: userProfile?.name || '',
        phone: userProfile?.phone || '',
        address: userProfile?.address || '',
        email: currentUser.email || userProfile?.email || '',
        currentPassword: '',
        newPassword: ''
      });
    }
  }, [profileOpen, currentUser, userProfile]);

  const geo = useMemo(() => calculateDelivery(appState, deliveryConfig), [appState, deliveryConfig]);
  const subtotal = useMemo(() => appState.cart.reduce((s, i) => s + i.price * i.qty, 0), [appState.cart]);
  const count = useMemo(() => appState.cart.reduce((s, i) => s + i.qty, 0), [appState.cart]);
  const delivery = !geo.allowed || subtotal === 0 ? 0 : geo.fee;
  const total = subtotal + delivery;
  const shopOpen = deliveryConfig.shopOpen !== false;
  const adminLoggedIn = Boolean(currentUser && userProfile?.role === 'admin');
  const activeAddons = useMemo(() => getActiveAddons(deliveryConfig), [deliveryConfig]);

  const bannerList = Array.isArray(deliveryConfig.bannerImages) ? deliveryConfig.bannerImages.filter(Boolean) : [];
  const activeBannerSrc = bannerList.length > 0 ? bannerList[bannerIdx % bannerList.length] : '';

  const filteredMenu = useMemo(() => {
    const q = appState.search.trim().toLowerCase();
    return menuItems.filter((item) => {
      const catOk = appState.category === 'all' || item.category === appState.category;
      const qOk = !q || item.name.toLowerCase().includes(q) || (item.desc || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [menuItems, appState.category, appState.search]);

  const modalItem = menuItems.find((i) => String(i.id) === String(modalItemId));

  const addCartItem = (item) => {
    const existing = appState.cart.find((c) => c.uid === item.uid);
    const cart = existing
      ? appState.cart.map((c) => (c.uid === item.uid ? { ...c, qty: c.qty + 1 } : c))
      : [...appState.cart, item];
    updateState({ cart });
  };

  const changeQty = (uid, delta) => {
    const cart = appState.cart
      .map((c) => (c.uid === uid ? { ...c, qty: c.qty + delta } : c))
      .filter((c) => c.qty > 0);
    updateState({ cart });
  };

  const handleGpsTrigger = async () => {
    if (gpsLoading) return;
    setGpsLoading(true);
    try {
      const gps = await detectCurrentPosition(deliveryConfig);
      updateState({ areaId: 'custom-gps', gps });
    } catch (err) {
      alert(err.message);
    } finally {
      setGpsLoading(false);
    }
  };

  const handleAreaChange = async (val) => {
    if (val === 'custom-gps') {
      await handleGpsTrigger();
    } else {
      updateState({ areaId: val });
    }
  };

  const openVariantModal = (item) => {
    setModalItemId(item.id);
    setSelectedVariantIdx(0);
    setSelectedAddons({});
  };

  const confirmVariantModal = () => {
    if (!modalItem) return;
    const variants = modalItem.variants?.length ? modalItem.variants : [{ name: 'Standard', price: modalItem.price }];
    const chosenVar = variants[selectedVariantIdx] || variants[0];
    const pickedAddons = activeAddons.filter((a) => selectedAddons[a.id]);
    const price = Number(chosenVar.price) + pickedAddons.reduce((s, a) => s + Number(a.price || 0), 0);
    const label = [chosenVar.name, ...pickedAddons.map((a) => a.name)].join(', ');
    addCartItem({ uid: `${modalItem.id}-${label}`, id: modalItem.id, name: `${modalItem.name} (${label})`, price, qty: 1 });
    setModalItemId(null);
  };

  const handlePlaceOrder = async () => {
    if (!shopOpen) return alert('দোকান এখন বন্ধ আছে।');
    const customer = {
      ...appState.customer,
      name: (appState.customer.name || userProfile?.name || '').trim(),
      phone: (appState.customer.phone || userProfile?.phone || '').trim(),
      address: (appState.customer.address || userProfile?.address || '').trim(),
      note: (appState.customer.note || '').trim()
    };
    if (!customer.name || !customer.phone || !customer.address) {
      return alert('নাম, মোবাইল ও ঠিকানা দিন।');
    }
    if (!geo.allowed) return alert(geo.reason);

    setSubmittingOrder(true);
try {
      const order = await submitOrder({
        items: appState.cart,
        subtotal,
        delivery,
        total,
        areaId: appState.areaId,
        areaLabel: geo.areaLabel,
        distanceKm: geo.km,
        gps: appState.gps || null,
        userId: currentUser?.uid || null,
        customer
      });

      try {
        await sendOrderToTelegram({
          orderId: order.id,
          customerName: customer.name,
          phone: customer.phone,
          address: customer.address,
          areaLabel: geo.areaLabel,
          distanceKm: geo.km,
          items: appState.cart,
          delivery,
          totalAmount: total,
          note: customer.note,
        });
      } catch (_) {}

      setCheckerQuery(order.id);
      updateState({ cart: [], customer, activeOrderId: order.id });
      setCartOpen(false);
      setTrackerOpen(true);
    } catch (err) {
      console.error(err);
      alert('অর্ডার সেভ করা যায়নি। Security Rules বা ইন্টারনেট চেক করুন।');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCheckerSubmit = async (e) => {
    e.preventDefault();
    const q = checkerQuery.trim();
    if (!q) return;
    if (!currentUser) {
      updateState({ activeOrderId: null });
      setLiveOrder(null);
    }
    setCheckerLoading(true);
    setCheckerSearched(true);
    try {
      const results = await lookupOrdersByIdOrPhone(q);
      setCheckerResults(results);
    } catch (err) {
      alert('অর্ডার খুঁজতে সমস্যা হয়েছে: ' + err.message);
    } finally {
      setCheckerLoading(false);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    try {
      await handleAuthFormSubmit({ mode: authModalMode, values: authForm });
      setAuthOpen(false);
    } catch (err) {
      alert('অথেনটিকেশন ত্রুটি: ' + err.message);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await signInWithGoogle(googleExtra);
      setAuthOpen(false);
    } catch (err) {
      alert('Google সাইন-ইন ব্যর্থ: ' + err.message);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    try {
      await updateUserProfile(currentUser.uid, {
        name: profileForm.name.trim(),
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim()
      });
      if (profileForm.email.trim() && profileForm.email.trim().toLowerCase() !== (currentUser.email || '').toLowerCase()) {
        const res = await changeUserEmail(profileForm.email.trim(), profileForm.currentPassword);
        if (res.verificationSent) {
          alert('নতুন ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে—ইনবক্স চেক করে কনফার্ম করুন।');
        }
      }
      if (profileForm.newPassword) {
        await changeUserPassword(profileForm.newPassword, profileForm.currentPassword);
      }
      alert('আপডেট হয়েছে');
    } catch (err) {
      alert('আপডেট করা যায়নি: ' + err.message);
    }
  };

  const renderCartBody = () => {
    const canOrder = shopOpen && appState.cart.length > 0 && geo.allowed && !submittingOrder;
    const customerName = appState.customer.name || userProfile?.name || '';
    const customerPhone = appState.customer.phone || userProfile?.phone || '';
    const customerAddr = appState.customer.address || userProfile?.address || '';

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base">আপনার কার্ট ({toBn(count)})</h2>
          <button type="button" onClick={handleGpsTrigger} className="text-xs font-bold text-orange-600 hover:underline">
            📍 GPS আপডেট
          </button>
        </div>

        <div className="divide-y max-h-44 overflow-y-auto">
          {appState.cart.length === 0 ? (
            <p className="text-sm text-stone-400 py-5 text-center">কার্ট খালি</p>
          ) : (
            appState.cart.map((c) => (
              <div key={c.uid} className="py-2 flex justify-between items-center gap-2">
                <div>
                  <p className="text-sm font-semibold">{c.name}</p>
                  <p className="text-xs text-stone-500">৳ {toBn(c.price * c.qty)}</p>
                </div>
                <div className="flex items-center border rounded-lg text-xs font-bold">
                  <button type="button" onClick={() => changeQty(c.uid, -1)} className="px-2 py-1">−</button>
                  <span className="px-1.5">{toBn(c.qty)}</span>
                  <button type="button" onClick={() => changeQty(c.uid, 1)} className="px-2 py-1">+</button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-2">
          <input
            value={customerName}
            onChange={(e) => updateState({ customer: { ...appState.customer, name: e.target.value } })}
            placeholder="আপনার নাম *"
            className="w-full border rounded-xl px-3 py-2 text-sm"
          />
          <input
            value={customerPhone}
            onChange={(e) => updateState({ customer: { ...appState.customer, phone: e.target.value } })}
            placeholder="মোবাইল নম্বর *"
            className="w-full border rounded-xl px-3 py-2 text-sm"
          />
          <textarea
            rows="2"
            value={customerAddr}
            onChange={(e) => updateState({ customer: { ...appState.customer, address: e.target.value } })}
            placeholder="বাসা/রোড নম্বর ও ঠিকানা *"
            className="w-full border rounded-xl px-3 py-2 text-sm"
          />
          <input
            value={appState.customer.note || ''}
            onChange={(e) => updateState({ customer: { ...appState.customer, note: e.target.value } })}
            placeholder="রান্নার নির্দেশনা (ঐচ্ছিক)"
            className="w-full border rounded-xl px-3 py-2 text-xs bg-stone-50"
          />
        </div>

        <div className="text-xs bg-stone-50 p-2.5 rounded-xl border border-stone-200 flex justify-between items-center">
          <span>দূরত্ব: <strong>{geo.km !== null ? `${toBn(geo.km)} কিমি` : 'নির্ধারিত নয়'}</strong></span>
          <span>রেট: ৳{toBn(deliveryConfig.perKmRate)}/কিমি, সর্বনিম্ন ৳{toBn(deliveryConfig.minCharge)}</span>
        </div>

        <div className="text-sm space-y-1 border-t pt-3">
          <div className="flex justify-between"><span>সাবটোটাল</span><span>৳ {toBn(subtotal)}</span></div>
          <div className="flex justify-between">
            <span>ডেলিভারি ({geo.km !== null ? `${toBn(geo.km)} কিমি` : '-'})</span>
            <span>৳ {toBn(delivery)}</span>
          </div>
          <div className="flex justify-between font-bold text-base text-orange-600"><span>মোট</span><span>৳ {toBn(total)}</span></div>
        </div>

        {!geo.allowed && <p className="text-xs text-rose-600 font-semibold">{geo.reason}</p>}

        <button
          type="button"
          onClick={handlePlaceOrder}
          disabled={!canOrder}
          className="w-full bg-orange-600 disabled:bg-stone-300 text-white font-bold py-3.5 rounded-2xl"
        >
          {submittingOrder ? 'Submitting...' : !shopOpen ? 'দোকান এখন বন্ধ' : `Place Order • ৳ ${toBn(total)}`}
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-stone-100 text-stone-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-2">
          <a href="#/" className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-orange-600 text-white flex items-center justify-center shadow-sm shrink-0 text-lg sm:text-xl">
              🍽️
            </div>
            <div className="leading-tight min-w-0">
              <span className="block font-bold text-xs sm:text-lg text-stone-900 truncate">কালকিনি অনলাইন হোম ডেলিভারি</span>
              <span className={`block text-[10px] sm:text-[11px] font-semibold truncate ${shopOpen ? 'text-emerald-600' : 'text-rose-600'}`}>
                {shopOpen ? `● Open Now • ${deliveryConfig.originName}` : '● এখন বন্ধ আছে'}
              </span>
            </div>
          </a>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-1.5 bg-stone-100 border border-stone-200 rounded-xl px-2.5 py-1.5">
              <span className="text-xs">📍</span>
              <select
                value={appState.areaId}
                onChange={(e) => handleAreaChange(e.target.value)}
                className="font-semibold text-xs text-stone-800 bg-transparent focus:outline-none cursor-pointer"
              >
                {KALKINI_AREAS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}{a.km !== null ? ` (${toBn(a.km)} কিমি)` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleGpsTrigger}
                className="text-xs bg-orange-600 text-white px-2 py-0.5 rounded-lg font-bold"
              >
                {gpsLoading ? '...' : 'GPS'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!checkerQuery && appState.activeOrderId) setCheckerQuery(appState.activeOrderId);
                setTrackerOpen(true);
              }}
              className="px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap"
            >
              🔎 ট্রাকিং
            </button>

            {currentUser ? (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className={`max-w-[115px] sm:max-w-none truncate px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap ${
                  adminLoggedIn
                    ? 'bg-purple-600 hover:bg-purple-700 text-white'
                    : 'bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200'
                }`}
              >
                {adminLoggedIn ? '🛡️ অ্যাডমিন' : `👤 ${userProfile?.name ? userProfile.name.split(' ')[0] : 'প্রোফাইল'}`}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white whitespace-nowrap"
              >
                লগইন
              </button>
            )}
          </div>
        </div>

        <div className="xl:hidden border-t border-stone-100 bg-stone-50/95 px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 text-xs">
          <label className="flex items-center gap-1 font-semibold text-stone-700 min-w-0 flex-1">
            <span className="shrink-0">📍</span>
            <select
              value={appState.areaId}
              onChange={(e) => handleAreaChange(e.target.value)}
              className="bg-transparent focus:outline-none truncate w-full text-[11px] sm:text-xs"
            >
              {KALKINI_AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}{a.km !== null ? ` (${toBn(a.km)} কিমি)` : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1.5 shrink-0">
            {appState.activeOrderId && (
              <button
                type="button"
                onClick={() => setTrackerOpen(true)}
                className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-bold text-[11px]"
              >
                #{appState.activeOrderId}
              </button>
            )}
            <button
              type="button"
              onClick={handleGpsTrigger}
              className="bg-orange-600 text-white px-2.5 py-1 rounded-lg font-bold text-[11px] whitespace-nowrap"
            >
              {gpsLoading ? 'খুঁজছে...' : '📍 GPS'}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 pb-24 lg:pb-10">
        <section className="lg:col-span-8 space-y-3.5 sm:space-y-4 min-w-0">
          <div className="bg-gradient-to-r from-orange-600 to-rose-600 text-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-xs uppercase tracking-wider bg-white/20 inline-block px-2 py-0.5 rounded-full max-w-full truncate">
                সর্বোচ্চ {toBn(deliveryConfig.maxKm)} কিমি • চার্জ (৳{toBn(deliveryConfig.perKmRate)}/কিমি, সর্বনিম্ন ৳{toBn(deliveryConfig.minCharge)}) • আনুমানিক {deliveryConfig.etaText || '৩০-৪৫ মি.'}
              </p>
              <h1 className="text-lg sm:text-2xl font-bold mt-1.5 leading-snug">গরম খাবার, দ্রুত ডেলিভারি — আপনার দোরগোড়ায়</h1>
              <p className="text-xs sm:text-sm text-orange-100 mt-1">সাইনআপ ছাড়াও দ্রুত হোম ডেলিভারি অর্ডার করুন</p>
            </div>
            {activeBannerSrc ? (
              <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-white/15 border border-white/25 shrink-0 shadow-md">
                <img src={activeBannerSrc} alt="Banner Slider" className="w-full h-full object-cover transition-opacity duration-300" />
              </div>
            ) : (
              <span className="text-3xl sm:text-4xl shrink-0">🛵</span>
            )}
          </div>

          {!geo.allowed ? (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-3 text-xs sm:text-sm font-semibold">
              ⚠️ {geo.reason}
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl px-3.5 py-2.5 text-[11px] sm:text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2">
              <span>📍 দূরত্ব ({toBn(geo.km)} কিমি) • ⏱️ডেলিভারি সময়: <strong>{deliveryConfig.etaText || '৩০-৪৫ মি.'}</strong></span>
              <span>ডেলিভারি চার্জ: <strong>৳ {toBn(delivery)}</strong> (৳{toBn(deliveryConfig.perKmRate)}/কিমি, সর্বনিম্ন ৳{toBn(deliveryConfig.minCharge)})</span>
            </div>
          )}

          <input
            value={appState.search}
            onChange={(e) => updateState({ search: e.target.value })}
            placeholder="খাবারের নাম দিয়ে খুঁজুন..."
            className="w-full bg-white border border-stone-200 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => updateState({ category: c.id })}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap ${
                  appState.category === c.id ? 'bg-stone-900 text-white' : 'bg-white border border-stone-200 text-stone-700'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {menuLoading ? (
              <div className="col-span-full text-center py-12 text-stone-400 text-sm">মেনু লোড হচ্ছে...</div>
            ) : filteredMenu.length === 0 ? (
              <div className="col-span-full text-center py-12 text-stone-400 text-sm">কোনো খাবার পাওয়া যায়নি</div>
            ) : (
              filteredMenu.map((item) => {
                const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
                const simpleCart = !hasVariants ? appState.cart.find((c) => String(c.id) === String(item.id)) : null;
                const isAvailable = item.available !== false && shopOpen;

                return (
                  <article key={item.id} className={`bg-white rounded-2xl p-4 border border-stone-200/80 flex justify-between gap-3 ${!isAvailable ? 'opacity-65' : ''}`}>
                    <div className="flex flex-col justify-between min-w-0">
                      <div>
                        <div className="flex items-center gap-1.5">
                          {item.badge && <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-orange-50 text-orange-600">{item.badge}</span>}
                          {item.available === false && <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">Sold Out</span>}
                        </div>
                        <h2 className="font-bold text-base mt-1">{item.name}</h2>
                        <p className="text-xs text-stone-500 mt-1">{item.desc || ''}</p>
                      </div>
                      <div className="mt-3 font-bold text-base">
                        ৳ {toBn(item.price)}
                        {item.oldPrice && <span className="text-xs text-stone-400 line-through ml-1">৳ {toBn(item.oldPrice)}</span>}
                      </div>
                    </div>
                    <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0">
                      <img
                        src={item.img || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80'}
                        alt={item.name}
                        loading="lazy"
                        className="w-full h-full object-cover rounded-xl bg-stone-100"
                      />
                      <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2">
                        {!isAvailable ? (
                          <span className="bg-stone-200 text-stone-600 rounded-xl px-2.5 py-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap">Unavailable</span>
                        ) : simpleCart ? (
                          <div className="flex items-center bg-orange-600 text-white rounded-xl text-xs font-bold shadow">
                            <button type="button" onClick={() => changeQty(simpleCart.uid, -1)} className="px-2 py-1">−</button>
                            <span className="px-1.5">{toBn(simpleCart.qty)}</span>
                            <button type="button" onClick={() => changeQty(simpleCart.uid, 1)} className="px-2 py-1">+</button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => (hasVariants ? openVariantModal(item) : addCartItem({ uid: `${item.id}-base`, id: item.id, name: item.name, price: Number(item.price), qty: 1 }))}
                            className="bg-white text-orange-600 border border-orange-200 rounded-xl px-3.5 py-1 text-xs font-bold shadow whitespace-nowrap"
                          >
                            + ADD
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        <aside className="hidden lg:block lg:col-span-4">
          <div className="sticky top-24 bg-white rounded-3xl p-5 border border-stone-200">
            {renderCartBody()}
          </div>
        </aside>
      </div>

      {count > 0 && (
        <div className="lg:hidden fixed bottom-3 inset-x-0 z-30 px-3 sm:px-4 max-w-xl mx-auto">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full bg-orange-600 text-white rounded-2xl px-4 py-3.5 shadow-xl flex items-center justify-between font-bold text-sm"
          >
            <span>{toBn(count)} আইটেম • ৳ {toBn(total)}</span>
            <span>Checkout →</span>
          </button>
        </div>
      )}

      {cartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex items-end">
          <div className="bg-white w-full max-h-[90vh] overflow-y-auto rounded-t-3xl p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">কার্ট ও চেকআউট</h3>
              <button type="button" onClick={() => setCartOpen(false)} className="w-8 h-8 rounded-full bg-stone-100 font-bold">✕</button>
            </div>
            {renderCartBody()}
          </div>
        </div>
      )}

      {modalItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold text-lg">{modalItem.name}</h3>
                <p className="text-xs text-stone-500">{modalItem.desc || ''}</p>
              </div>
              <button type="button" onClick={() => setModalItemId(null)} className="w-8 h-8 rounded-full bg-stone-100 font-bold">✕</button>
            </div>
            <div className="space-y-2">
              {(modalItem.variants?.length ? modalItem.variants : [{ name: 'Standard', price: modalItem.price }]).map((v, i) => (
                <label key={i} className="flex justify-between items-center p-3 border rounded-xl cursor-pointer">
                  <span className="text-sm font-medium">
                    <input
                      type="radio"
                      checked={selectedVariantIdx === i}
                      onChange={() => setSelectedVariantIdx(i)}
                      className="mr-2 accent-orange-600"
                    />
                    {v.name}
                  </span>
                  <span className="text-sm font-bold">৳ {toBn(v.price)}</span>
                </label>
              ))}
            </div>
            <div className="space-y-2">
              {activeAddons.map((a) => (
                <label key={a.id} className="flex justify-between items-center p-3 border rounded-xl cursor-pointer">
                  <span className="text-sm">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedAddons[a.id])}
                      onChange={(e) => setSelectedAddons((prev) => ({ ...prev, [a.id]: e.target.checked }))}
                      className="mr-2 accent-orange-600"
                    />
                    {a.name}
                  </span>
                  <span className="text-xs font-bold">+ ৳ {toBn(Number(a.price) || 0)}</span>
                </label>
              ))}
            </div>
            <button type="button" onClick={confirmVariantModal} className="w-full bg-orange-600 text-white font-bold py-3.5 rounded-2xl">
              Add to Cart
            </button>
          </div>
        </div>
      )}

      {trackerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-bold text-sm sm:text-base">অর্ডার অগ্রগতি (Order ID বা নম্বর)</h3>
              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    updateState({ activeOrderId: null });
                    setLiveOrder(null);
                    setCheckerQuery('');
                    setCheckerResults([]);
                    setCheckerSearched(false);
                  }
                  setTrackerOpen(false);
                }}
                className="w-8 h-8 rounded-full bg-stone-100 font-bold shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCheckerSubmit} className="flex gap-2">
              <input
                value={checkerQuery}
                onChange={(e) => setCheckerQuery(e.target.value)}
                placeholder="যেমন: ORD-123456 অথবা 017XXXXXXXX"
                className="flex-1 min-w-0 border rounded-xl px-3.5 py-2 text-sm"
              />
              <button type="submit" className="bg-orange-600 text-white px-4 py-2 rounded-xl text-xs font-bold shrink-0">
                {checkerLoading ? 'খুঁজছে...' : 'চেক করুন'}
              </button>
            </form>

            {liveOrder && (
              <div className="p-3.5 rounded-2xl bg-orange-50 border border-orange-200 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-stone-600">চলমান অর্ডার: #{liveOrder.id}</span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-orange-600 text-white">{liveOrder.status}</span>
                </div>
                <p className="text-xs text-stone-700">কাস্টমার: <strong>{liveOrder.customer?.name || ''}</strong> ({liveOrder.customer?.phone || ''})</p>
                <p className="text-xs text-stone-700">দূরত্ব ও ডেলিভারি: {toBn(liveOrder.distanceKm || 0)} কিমি • ৳ {toBn(liveOrder.delivery || 0)} | মোট বিল: <strong>৳ {toBn(liveOrder.total || 0)}</strong></p>
              </div>
            )}

            {checkerSearched && (
              <div className="space-y-2.5">
                {checkerResults.length === 0 ? (
                  <p className="text-xs text-stone-500 text-center py-4">এই Order ID বা নম্বরে কোনো অর্ডার পাওয়া যায়নি।</p>
                ) : (
                  checkerResults.map((o) => (
                    <div key={o.id} className="border rounded-2xl p-3.5 bg-stone-50 space-y-1.5 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-stone-900">#{o.id}</span>
                        <span className="font-bold text-orange-600">{o.status}</span>
                      </div>
                      <p className="text-stone-600">{o.customer?.name || ''} • {o.customer?.phone || ''}</p>
                      <p className="text-stone-600">এরিয়া: {o.areaLabel || ''} ({toBn(o.distanceKm || 0)} কিমি) • বিল: <strong>৳{toBn(o.total || 0)}</strong></p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {authOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl p-6 shadow-lg border border-stone-200 space-y-4">
            <div className="relative text-center">
              <button type="button" onClick={() => setAuthOpen(false)} className="w-8 h-8 rounded-full bg-stone-100 font-bold absolute right-0 top-0">✕</button>
              <div className="w-12 h-12 rounded-2xl bg-orange-600 text-white mx-auto flex items-center justify-center text-xl font-bold">🍽️</div>
              <h3 className="font-bold text-lg mt-2">কালকিনি অনলাইন হোম ডেলিভারি</h3>
              <p className="text-xs text-stone-500">{authModalMode === 'signup' ? 'নতুন অ্যাকাউন্ট সাইন আপ করুন' : 'সাইন ইন অথবা সাইন আপ করুন'}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-stone-100 p-1 rounded-2xl text-xs font-bold">
              <button type="button" onClick={() => setAuthModalMode('login')} className={`py-2 rounded-xl ${authModalMode === 'login' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}>সাইন ইন</button>
              <button type="button" onClick={() => setAuthModalMode('signup')} className={`py-2 rounded-xl ${authModalMode === 'signup' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}>সাইন আপ</button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-2.5">
              {authModalMode === 'signup' && (
                <>
                  <input required value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} placeholder="পূর্ণ নাম *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
                  <input required value={authForm.phone} onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })} placeholder="মোবাইল নম্বর *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
                  <textarea rows="2" required value={authForm.address} onChange={(e) => setAuthForm({ ...authForm, address: e.target.value })} placeholder="ঠিকানা *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
                </>
              )}
              <input type="email" required value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} placeholder="ইমেইল অ্যাড্রেস *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
              <input type="password" required minLength="6" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} placeholder="পাসওয়ার্ড *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
              <button type="submit" className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-xl text-sm">
                {authModalMode === 'signup' ? 'সাইন আপ করুন' : 'সাইন ইন করুন'}
              </button>
            </form>

            <div className="border-t pt-3 space-y-2">
              <input value={googleExtra.phone} onChange={(e) => setGoogleExtra({ ...googleExtra, phone: e.target.value })} placeholder="Google সাইনআপে মোবাইল নম্বর (ঐচ্ছিক)" className="w-full border rounded-xl px-3 py-2 text-xs" />
              <input value={googleExtra.address} onChange={(e) => setGoogleExtra({ ...googleExtra, address: e.target.value })} placeholder="Google সাইনআপে ঠিকানা (ঐচ্ছিক)" className="w-full border rounded-xl px-3 py-2 text-xs" />
              <button type="button" onClick={handleGoogleLogin} className="w-full bg-stone-900 hover:bg-stone-800 text-white font-bold py-2.5 rounded-xl text-xs">
                G Google দিয়ে সাইন ইন / সাইন আপ
              </button>
            </div>
          </div>
        </div>
      )}

      {profileOpen && currentUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl p-4 sm:p-5 space-y-5">
            <div className="flex justify-between items-center border-b pb-3 gap-2">
              <h3 className="font-bold text-base">{adminLoggedIn ? '🛡️ অ্যাডমিন' : '👤 ইউজার'}</h3>
              <div className="flex items-center gap-1.5 sm:gap-2">
                {adminLoggedIn && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onOpenAdmin();
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap"
                  >
                    ড্যাশবোর্ড ↗
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await logoutAccount();
                    setProfileOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-600 whitespace-nowrap"
                >
                  লগআউট
                </button>
                <button type="button" onClick={() => setProfileOpen(false)} className="w-8 h-8 rounded-full bg-stone-100 font-bold shrink-0">✕</button>
              </div>
            </div>

            <form onSubmit={handleProfileSave} className="bg-stone-50 border rounded-2xl p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase text-stone-600">{adminLoggedIn ? 'অ্যাডমিন প্রোফাইল তথ্য' : 'ইউজার প্রোফাইল তথ্য'}</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} placeholder="নাম" className="border rounded-xl px-3 py-2 text-sm bg-white" />
                <input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} placeholder="মোবাইল নম্বর" className="border rounded-xl px-3 py-2 text-sm bg-white" />
              </div>
              <textarea rows="2" value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} placeholder="ঠিকানা" className="w-full border rounded-xl px-3 py-2 text-sm bg-white" />
              <div className="border-t pt-2.5 space-y-2">
                <label className="block text-xs font-bold text-stone-600">ইমেইল ও পাসওয়ার্ড</label>
                <input type="email" value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} placeholder="ইমেইল অ্যাড্রেস" className="w-full border rounded-xl px-3 py-2 text-sm bg-white" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input type="password" value={profileForm.currentPassword} onChange={(e) => setProfileForm({ ...profileForm, currentPassword: e.target.value })} placeholder="বর্তমান পাসওয়ার্ড" className="border rounded-xl px-3 py-2 text-sm bg-white" />
                  <input type="password" minLength="6" value={profileForm.newPassword} onChange={(e) => setProfileForm({ ...profileForm, newPassword: e.target.value })} placeholder="নতুন পাসওয়ার্ড" className="border rounded-xl px-3 py-2 text-sm bg-white" />
                </div>
              </div>
              <button type="submit" className="bg-orange-600 text-white px-4 py-2 rounded-xl text-xs font-bold">আপডেট করুন</button>
            </form>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase text-stone-600">অর্ডারসমূহ ({toBn(myOrders.length)})</h4>
              {myOrders.length === 0 ? (
                <p className="text-xs text-stone-400 py-4 text-center">কোনো অর্ডার হিস্ট্রি পাওয়া যায়নি।</p>
              ) : (
                myOrders.map((o) => (
                  <div key={o.id} className="border rounded-2xl p-3.5 bg-white space-y-1.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-stone-900">#{o.id}</span>
                      <span className="font-bold px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-600">{o.status}</span>
                    </div>
                    <p className="text-stone-600">এরিয়া: {o.areaLabel || ''} ({toBn(o.distanceKm || 0)} কিমি) • ডেলিভারি: ৳{toBn(o.delivery || 0)}</p>
                    <p className="text-stone-800 font-bold">মোট বিল: ৳ {toBn(o.total || 0)}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
