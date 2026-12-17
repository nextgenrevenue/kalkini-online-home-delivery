import { useEffect, useState } from 'react';
import {
  DEFAULT_DELIVERY_CONFIG,
  CATEGORIES,
  getActiveAddons,
  watchMenu,
  watchDeliveryConfig,
  saveDeliveryConfig,
  createMenuItem,
  updateMenuItem,
  removeMenuItem,
  compressImageFile
} from '../services/menuService.js';
import { watchAllOrders, updateOrderStatus } from '../services/orderService.js';
import {
  signUpWithEmail,
  signInWithEmail,
  signInWithGoogle,
  findUserByPhone,
  updateUserProfile,
  changeUserEmail,
  changeUserPassword,
  logoutAccount
} from '../services/authService.js';
import { toBn } from '../state/store.js';

const ORDER_STATUSES = ['Order Placed', 'Confirmed', 'Preparing', 'On the way', 'Delivered', 'Cancelled'];

export default function AdminDashboard({ currentUser, userProfile, authChecked, onBackToCustomer }) {
  const [authMode, setAuthMode] = useState('login');
  const [activeTab, setActiveTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [deliveryConfig, setDeliveryConfig] = useState({ ...DEFAULT_DELIVERY_CONFIG });
  const [bannerImagesDraft, setBannerImagesDraft] = useState([]);
  const [bannerDraftSynced, setBannerDraftSynced] = useState(false);
  const [editingBannerIdx, setEditingBannerIdx] = useState(null);
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [addonsDraft, setAddonsDraft] = useState([]);
  const [addonsDraftSynced, setAddonsDraftSynced] = useState(false);
  const [newAddon, setNewAddon] = useState({ name: '', price: '' });

  // Menu form state
  const [editingItem, setEditingItem] = useState(null);
  const [menuForm, setMenuForm] = useState({
    name: '', category: 'biryani', badge: '', price: '', oldPrice: '', desc: '', variantsText: '', img: '', available: true
  });

  // Delivery form state
  const [deliveryForm, setDeliveryForm] = useState({ ...DEFAULT_DELIVERY_CONFIG });

  // User lookup state
  const [phoneLookupInput, setPhoneLookupInput] = useState('');
  const [lookedUpUser, setLookedUpUser] = useState(null);
  const [lookupMessage, setLookupMessage] = useState('');

  // Admin & Auth forms
  const [adminAuthForm, setAdminAuthForm] = useState({ name: '', phone: '', address: '', email: '', password: '' });
  const [googleExtra, setGoogleExtra] = useState({ phone: '', address: '' });
  const [selfProfileForm, setSelfProfileForm] = useState({ name: '', phone: '', address: '', email: '', currentPassword: '', newPassword: '' });

  const isAdminUser = Boolean(currentUser && userProfile?.role === 'admin');

  useEffect(() => {
    if (!isAdminUser) return;
    const unsubOrders = watchAllOrders((list) => setOrders(list));
    const unsubMenu = watchMenu((list) => setMenuItems(list));
    const unsubCfg = watchDeliveryConfig((cfg) => {
      setDeliveryConfig(cfg);
      setDeliveryForm({ ...DEFAULT_DELIVERY_CONFIG, ...cfg });
      if (!bannerDraftSynced) {
        setBannerImagesDraft(Array.isArray(cfg.bannerImages) ? [...cfg.bannerImages] : []);
        setBannerDraftSynced(true);
      }
      if (!addonsDraftSynced) {
        setAddonsDraft(getActiveAddons(cfg));
        setAddonsDraftSynced(true);
      }
    });
    return () => {
      unsubOrders();
      unsubMenu();
      unsubCfg();
    };
  }, [isAdminUser, bannerDraftSynced, addonsDraftSynced]);

  useEffect(() => {
    if (currentUser) {
      setSelfProfileForm({
        name: userProfile?.name || '',
        phone: userProfile?.phone || '',
        address: userProfile?.address || '',
        email: currentUser.email || userProfile?.email || '',
        currentPassword: '',
        newPassword: ''
      });
    }
  }, [currentUser, userProfile]);

  if (!authChecked) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-stone-500">লোড হচ্ছে...</div>;
  }

  if (!currentUser) {
    const isSignup = authMode === 'signup';
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-stone-100">
        <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-lg border border-stone-200 space-y-4">
          <div className="text-center">
            <div className="w-12 h-12 rounded-2xl bg-orange-600 text-white mx-auto flex items-center justify-center text-xl font-bold">🍽️</div>
            <h1 className="font-bold text-lg mt-2">কালকিনি অনলাইন হোম ডেলিভারি</h1>
            <p className="text-xs text-stone-500">সাইন ইন অথবা সাইন আপ করুন</p>
          </div>
          <div className="grid grid-cols-2 gap-2 bg-stone-100 p-1 rounded-2xl text-xs font-bold">
            <button type="button" onClick={() => setAuthMode('login')} className={`py-2 rounded-xl ${!isSignup ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}>সাইন ইন</button>
            <button type="button" onClick={() => setAuthMode('signup')} className={`py-2 rounded-xl ${isSignup ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}>সাইন আপ</button>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (isSignup) {
                  await signUpWithEmail({ ...adminAuthForm, role: 'user' });
                } else {
                  await signInWithEmail(adminAuthForm.email, adminAuthForm.password);
                }
              } catch (err) {
                alert('Auth ত্রুটি: ' + err.message);
              }
            }}
            className="space-y-2.5"
          >
            {isSignup && (
              <>
                <input required value={adminAuthForm.name} onChange={(e) => setAdminAuthForm({ ...adminAuthForm, name: e.target.value })} placeholder="পূর্ণ নাম *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
                <input required value={adminAuthForm.phone} onChange={(e) => setAdminAuthForm({ ...adminAuthForm, phone: e.target.value })} placeholder="মোবাইল নম্বর *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
                <textarea rows="2" required value={adminAuthForm.address} onChange={(e) => setAdminAuthForm({ ...adminAuthForm, address: e.target.value })} placeholder="ঠিকানা *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
              </>
            )}
            <input type="email" required value={adminAuthForm.email} onChange={(e) => setAdminAuthForm({ ...adminAuthForm, email: e.target.value })} placeholder="ইমেইল অ্যাড্রেস *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
            <input type="password" required minLength="6" value={adminAuthForm.password} onChange={(e) => setAdminAuthForm({ ...adminAuthForm, password: e.target.value })} placeholder="পাসওয়ার্ড *" className="w-full border rounded-xl px-3.5 py-2 text-sm" />
            <button type="submit" className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-xl text-sm">
              {isSignup ? 'সাইন আপ করুন' : 'সাইন ইন করুন'}
            </button>
          </form>
          <div className="border-t pt-3 space-y-2">
            <input value={googleExtra.phone} onChange={(e) => setGoogleExtra({ ...googleExtra, phone: e.target.value })} placeholder="Google সাইনআপে মোবাইল নম্বর (ঐচ্ছিক)" className="w-full border rounded-xl px-3 py-2 text-xs" />
            <input value={googleExtra.address} onChange={(e) => setGoogleExtra({ ...googleExtra, address: e.target.value })} placeholder="Google সাইনআপে ঠিকানা (ঐচ্ছিক)" className="w-full border rounded-xl px-3 py-2 text-xs" />
            <button type="button" onClick={() => signInWithGoogle(googleExtra).catch((e) => alert('Google লগইন ব্যর্থ: ' + e.message))} className="w-full bg-stone-900 hover:bg-stone-800 text-white font-bold py-2.5 rounded-xl text-xs">
              G Google দিয়ে সাইন ইন / সাইন আপ
            </button>
          </div>
          <button type="button" onClick={onBackToCustomer} className="block w-full text-center text-xs text-stone-500 hover:underline">← কাস্টমার পেজে ফিরুন</button>
        </div>
      </div>
    );
  }

  if (!isAdminUser) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-stone-100">
        <div className="bg-white max-w-md w-full rounded-3xl p-6 border border-stone-200 space-y-4">
          <div className="flex justify-between items-center border-b pb-3">
            <div>
              <h2 className="font-bold text-base">👤 ইউজার প্রোফাইল</h2>
              <p className="text-xs text-stone-500">{currentUser.email} • Role: {userProfile?.role || 'user'}</p>
            </div>
            <button type="button" onClick={() => logoutAccount()} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-600">লগআউট</button>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateUserProfile(currentUser.uid, {
                  name: selfProfileForm.name.trim(),
                  phone: selfProfileForm.phone.trim(),
                  address: selfProfileForm.address.trim()
                });
                let msg = 'ইউজার প্রোফাইল আপডেট হয়েছে!';
                if (selfProfileForm.email.trim() && selfProfileForm.email.trim().toLowerCase() !== (currentUser.email || '').toLowerCase()) {
                  const res = await changeUserEmail(selfProfileForm.email.trim(), selfProfileForm.currentPassword);
                  if (res.verificationSent) msg += ' নতুন ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে।';
                }
                if (selfProfileForm.newPassword) {
                  await changeUserPassword(selfProfileForm.newPassword, selfProfileForm.currentPassword);
                  msg += ' পাসওয়ার্ড আপডেট হয়েছে।';
                }
                alert(msg);
              } catch (err) {
                alert('আপডেট করা যায়নি: ' + err.message);
              }
            }}
            className="space-y-2.5"
          >
            <input value={selfProfileForm.name} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, name: e.target.value })} placeholder="আপনার নাম" className="w-full border rounded-xl px-3 py-2 text-sm" />
            <input value={selfProfileForm.phone} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, phone: e.target.value })} placeholder="মোবাইল নম্বর" className="w-full border rounded-xl px-3 py-2 text-sm" />
            <textarea rows="2" value={selfProfileForm.address} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, address: e.target.value })} placeholder="ঠিকানা" className="w-full border rounded-xl px-3 py-2 text-sm" />
            <input type="email" value={selfProfileForm.email} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, email: e.target.value })} placeholder="ইমেইল অ্যাড্রেস" className="w-full border rounded-xl px-3 py-2 text-sm" />
            <input type="password" value={selfProfileForm.currentPassword} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, currentPassword: e.target.value })} placeholder="বর্তমান পাসওয়ার্ড" className="w-full border rounded-xl px-3 py-2 text-sm" />
            <input type="password" minLength="6" value={selfProfileForm.newPassword} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, newPassword: e.target.value })} placeholder="নতুন পাসওয়ার্ড (ঐচ্ছিক)" className="w-full border rounded-xl px-3 py-2 text-sm" />
            <button type="submit" className="w-full bg-orange-600 text-white font-bold py-2.5 rounded-xl text-xs">প্রোফাইল সেভ করুন</button>
          </form>
          <button type="button" onClick={onBackToCustomer} className="block w-full text-center bg-stone-900 text-white font-bold py-2.5 rounded-xl text-xs">অর্ডার পেজে যান →</button>
        </div>
      </div>
    );
  }

  const handleMenuSubmit = async (e) => {
    e.preventDefault();
    const variants = menuForm.variantsText.trim()
      ? menuForm.variantsText.split(',').map((pair) => {
          const [name, price] = pair.split(':').map((s) => s.trim());
          return name && price ? { name, price: Number(price) } : null;
        }).filter(Boolean)
      : [];

    const payload = {
      name: menuForm.name.trim(),
      category: menuForm.category,
      badge: menuForm.badge.trim() || null,
      price: Number(menuForm.price),
      oldPrice: Number(menuForm.oldPrice) || null,
      desc: menuForm.desc.trim(),
      variants,
      img: menuForm.img.trim(),
      available: menuForm.available
    };

    try {
      if (editingItem) {
        await updateMenuItem(editingItem.id, payload);
      } else {
        await createMenuItem(payload);
      }
      setEditingItem(null);
      setMenuForm({ name: '', category: 'biryani', badge: '', price: '', oldPrice: '', desc: '', variantsText: '', img: '', available: true });
    } catch (err) {
      alert('সেভ করা যায়নি: ' + err.message);
    }
  };

  const userOrders = lookedUpUser
    ? orders.filter((o) => o.userId === lookedUpUser.uid || o.customer?.phone === lookedUpUser.phone)
    : [];

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <header className="sticky top-0 z-30 bg-white border-b border-stone-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <h1 className="font-bold text-base sm:text-lg">🛡️ অ্যাডমিন প্যানেল</h1>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onBackToCustomer} className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-stone-100 hover:bg-stone-200">হোমপেজ</button>
            <button type="button" onClick={() => logoutAccount()} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200">লগআউট</button>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-4 pb-2 flex gap-2 overflow-x-auto">
          <button type="button" onClick={() => setActiveTab('orders')} className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${activeTab === 'orders' ? 'bg-orange-600 text-white' : 'bg-stone-100 text-stone-700'}`}>📦 লাইভ অর্ডার ({toBn(orders.length)})</button>
          <button type="button" onClick={() => setActiveTab('menu')} className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${activeTab === 'menu' ? 'bg-orange-600 text-white' : 'bg-stone-100 text-stone-700'}`}>🍛 মেনু ও প্রোডাক্ট ({toBn(menuItems.length)})</button>
          <button type="button" onClick={() => setActiveTab('delivery')} className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${activeTab === 'delivery' ? 'bg-orange-600 text-white' : 'bg-stone-100 text-stone-700'}`}>🛵 ডেলিভারি সেটিংস</button>
          <button type="button" onClick={() => setActiveTab('users')} className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${activeTab === 'users' ? 'bg-orange-600 text-white' : 'bg-stone-100 text-stone-700'}`}>👥 ইউজার প্রোফাইল</button>
          <button type="button" onClick={() => setActiveTab('profile')} className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${activeTab === 'profile' ? 'bg-purple-600 text-white' : 'bg-stone-100 text-stone-700'}`}>🛡️ অ্যাডমিন প্রোফাইল</button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {activeTab === 'orders' && (
          orders.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center text-stone-400 text-sm border">এখনো কোনো অর্ডার আসেনি।</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map((o) => (
                <div key={o.id} className="bg-white rounded-2xl p-4 border border-stone-200 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-sm text-orange-600">#{o.id}</span>
                    <select value={o.status} onChange={(e) => updateOrderStatus(o.id, e.target.value)} className="text-xs font-bold border rounded-lg px-2.5 py-1 bg-stone-50">
                      {ORDER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </div>
                  <div className="text-xs text-stone-700 space-y-0.5">
                    <p><strong>{o.customer?.name || ''}</strong> • <a href={`tel:${o.customer?.phone}`} className="text-blue-600 underline">{o.customer?.phone || ''}</a></p>
                    <p className="text-stone-500">ঠিকানা: {o.customer?.address || ''}</p>
                    <p className="text-stone-500">এরিয়া: {o.areaLabel || '-'} ({toBn(o.distanceKm || 0)} কিমি • ডেলিভারি ৳{toBn(o.delivery || 0)})</p>
                    {o.customer?.note && <p className="text-amber-700 bg-amber-50 px-2 py-1 rounded">নোট: {o.customer.note}</p>}
                  </div>
                  <div className="border-t pt-2 text-xs space-y-1">
                    {(o.items || []).map((i, idx) => <div key={idx} className="flex justify-between"><span>{i.name} × {toBn(i.qty)}</span><span>৳{toBn(i.price * i.qty)}</span></div>)}
                  </div>
                  <div className="border-t pt-2 flex justify-between font-bold text-sm">
                    <span>সর্বমোট বিল</span>
                    <span className="text-orange-600">৳ {toBn(o.total || 0)}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {activeTab === 'menu' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5">
              <form onSubmit={handleMenuSubmit} className="bg-white rounded-3xl p-5 border border-stone-200 space-y-3">
                <div className="flex justify-between items-center">
                  <h2 className="font-bold text-base">{editingItem ? 'প্রোডাক্ট এডিট করুন' : 'নতুন প্রোডাক্ট যোগ করুন'}</h2>
                  {editingItem && (
                    <button type="button" onClick={() => { setEditingItem(null); setMenuForm({ name: '', category: 'biryani', badge: '', price: '', oldPrice: '', desc: '', variantsText: '', img: '', available: true }); }} className="text-xs text-rose-600 font-bold">বাতিল</button>
                  )}
                </div>
                <input required value={menuForm.name} onChange={(e) => setMenuForm({ ...menuForm, name: e.target.value })} placeholder="খাবারের নাম *" className="w-full border rounded-xl px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={menuForm.category} onChange={(e) => setMenuForm({ ...menuForm, category: e.target.value })} className="border rounded-xl px-3 py-2 text-sm">
                    {CATEGORIES.filter((c) => c.id !== 'all').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input value={menuForm.badge} onChange={(e) => setMenuForm({ ...menuForm, badge: e.target.value })} placeholder="ব্যাজ (Bestseller)" className="border rounded-xl px-3 py-2 text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input required type="number" value={menuForm.price} onChange={(e) => setMenuForm({ ...menuForm, price: e.target.value })} placeholder="বিক্রয় মূল্য (৳) *" className="border rounded-xl px-3 py-2 text-sm" />
                  <input type="number" value={menuForm.oldPrice} onChange={(e) => setMenuForm({ ...menuForm, oldPrice: e.target.value })} placeholder="আগের দাম (ঐচ্ছিক)" className="border rounded-xl px-3 py-2 text-sm" />
                </div>
                <textarea rows="2" value={menuForm.desc} onChange={(e) => setMenuForm({ ...menuForm, desc: e.target.value })} placeholder="খাবারের সংক্ষিপ্ত বিবরণ" className="w-full border rounded-xl px-3 py-2 text-sm" />
                <input value={menuForm.variantsText} onChange={(e) => setMenuForm({ ...menuForm, variantsText: e.target.value })} placeholder="ভ্যারিয়েন্ট (ঐচ্ছিক: হাফ:280, ফুল:520)" className="w-full border rounded-xl px-3 py-2 text-xs" />
                <div className="space-y-1.5 border rounded-xl p-3 bg-stone-50">
                  <label className="block text-xs font-bold text-stone-600">ছবি আপলোড করুন (অটো কম্প্রেস হবে):</label>
                  <input type="file" accept="image/*" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const b64 = await compressImageFile(file); setMenuForm((prev) => ({ ...prev, img: b64 })); } }} className="w-full text-xs" />
                  <input value={menuForm.img} onChange={(e) => setMenuForm({ ...menuForm, img: e.target.value })} placeholder="অথবা ছবির সরাসরি লিংক (URL) দিন" className="w-full border rounded-lg px-2.5 py-1.5 text-xs bg-white mt-1" />
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input type="checkbox" checked={menuForm.available} onChange={(e) => setMenuForm({ ...menuForm, available: e.target.checked })} className="accent-orange-600 w-4 h-4" />
                  স্টকে আছে (Available)
                </label>
                <button type="submit" className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-xl text-sm">
                  {editingItem ? 'আপডেট সেভ করুন' : '+ প্রোডাক্ট যোগ করুন'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <div className="bg-white rounded-3xl p-5 border border-stone-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-base">অ্যাড-অনস (Add-ons)</h2>
                  <span className="text-xs text-stone-500">{toBn(addonsDraft.length)}টি আইটেম</span>
                </div>
                <div className="space-y-2">
                  {addonsDraft.map((a, idx) => (
                    <div key={a.id || idx} className="flex items-center gap-2 bg-stone-50 border rounded-xl p-2">
                      <input value={a.name || ''} onChange={(e) => { const next = [...addonsDraft]; next[idx] = { ...next[idx], name: e.target.value }; setAddonsDraft(next); }} placeholder="অ্যাড-অনের নাম" className="flex-1 min-w-0 border rounded-lg px-2.5 py-1.5 text-xs bg-white" />
                      <input type="number" value={a.price ?? 0} onChange={(e) => { const next = [...addonsDraft]; next[idx] = { ...next[idx], price: Number(e.target.value) }; setAddonsDraft(next); }} placeholder="দাম ৳" className="w-20 border rounded-lg px-2 py-1.5 text-xs bg-white" />
                      <button type="button" onClick={() => { const next = [...addonsDraft]; next[idx] = { ...next[idx], available: next[idx].available === false }; setAddonsDraft(next); }} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${a.available !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-200 text-stone-600'}`}>
                        {a.available !== false ? 'ON' : 'OFF'}
                      </button>
                      <button type="button" onClick={() => setAddonsDraft(addonsDraft.filter((_, i) => i !== idx))} className="px-2 py-1.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-600">✕</button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <input value={newAddon.name} onChange={(e) => setNewAddon({ ...newAddon, name: e.target.value })} placeholder="নতুন অ্যাড-অনের নাম" className="flex-1 min-w-0 border rounded-xl px-3 py-2 text-xs bg-white" />
                  <input type="number" value={newAddon.price} onChange={(e) => setNewAddon({ ...newAddon, price: e.target.value })} placeholder="দাম (৳)" className="w-24 border rounded-xl px-3 py-2 text-xs bg-white" />
                  <button type="button" onClick={() => { if (!newAddon.name.trim()) return alert('অ্যাড-অনের নাম দিন।'); setAddonsDraft([...addonsDraft, { id: `addon-${Date.now()}`, name: newAddon.name.trim(), price: Number(newAddon.price || 0), available: true }]); setNewAddon({ name: '', price: '' }); }} className="bg-stone-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold shrink-0">+ যোগ</button>
                </div>
                <button type="button" onClick={async () => { try { await saveDeliveryConfig({ addons: addonsDraft }); alert('অ্যাড-অনস আপডেট হয়েছে!'); } catch (err) { alert('সেভ করা যায়নি: ' + err.message); } }} className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 rounded-xl text-xs">
                  অ্যাড-অন সেভ করুন
                </button>
              </div>

              <div className="space-y-3">
                {menuItems.length === 0 ? (
                  <div className="bg-white rounded-3xl p-8 text-center text-stone-400 text-sm border">Firestore-এ কোনো মেনু নেই।</div>
                ) : (
                  menuItems.map((m) => (
                    <div key={m.id} className="bg-white rounded-2xl p-3.5 border border-stone-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img src={m.img || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=70'} alt={m.name} className="w-16 h-16 rounded-xl object-cover bg-stone-100 shrink-0" />
                        <div>
                          <h3 className="font-bold text-sm">{m.name}</h3>
                          <p className="text-xs text-stone-500">৳ {toBn(m.price)} • {m.available !== false ? <span className="text-emerald-600 font-semibold">In Stock</span> : <span className="text-rose-600 font-semibold">Sold Out</span>}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => updateMenuItem(m.id, { available: m.available === false })} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-stone-100">
                          {m.available !== false ? 'Sold Out করুন' : 'Available করুন'}
                        </button>
                        <button type="button" onClick={() => { setEditingItem(m); setMenuForm({ name: m.name || '', category: m.category || 'biryani', badge: m.badge || '', price: m.price || '', oldPrice: m.oldPrice || '', desc: m.desc || '', variantsText: (m.variants || []).map((v) => `${v.name}:${v.price}`).join(', '), img: m.img || '', available: m.available !== false }); }} className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700">এডিট</button>
                        <button type="button" onClick={() => { if (confirm('এই প্রোডাক্টটি ডিলিট করবেন?')) removeMenuItem(m.id); }} className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-600">ডিলিট</button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'delivery' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await saveDeliveryConfig({
                  originName: deliveryForm.originName,
                  originLat: Number(deliveryForm.originLat),
                  originLng: Number(deliveryForm.originLng),
                  perKmRate: Number(deliveryForm.perKmRate),
                  minCharge: Number(deliveryForm.minCharge),
                  maxKm: Number(deliveryForm.maxKm),
                  etaText: deliveryForm.etaText || DEFAULT_DELIVERY_CONFIG.etaText,
                  bannerImages: bannerImagesDraft,
                  addons: addonsDraft,
                  shopOpen: deliveryForm.shopOpen !== false
                });
                alert('ডেলিভারি, ETA ও ব্যানার স্লাইডার সেটিংস আপডেট হয়েছে!');
              } catch (err) {
                alert('সেভ করা যায়নি: ' + err.message);
              }
            }}
            className="bg-white rounded-3xl p-6 border border-stone-200 grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            <div className="lg:col-span-6 space-y-4">
              <h2 className="font-bold text-base">কালকিনি ভুরঘাটা ডেলিভারি ও রেট কনফিগারেশন</h2>
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">মূল পয়েন্টের নাম</label>
                <input value={deliveryForm.originName || ''} onChange={(e) => setDeliveryForm({ ...deliveryForm, originName: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">Latitude (ভুরঘাটা)</label>
                  <input type="number" step="any" value={deliveryForm.originLat ?? ''} onChange={(e) => setDeliveryForm({ ...deliveryForm, originLat: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">Longitude (ভুরঘাটা)</label>
                  <input type="number" step="any" value={deliveryForm.originLng ?? ''} onChange={(e) => setDeliveryForm({ ...deliveryForm, originLng: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">প্রতি কিমি ডেলিভারি চার্জ (৳)</label>
                  <input type="number" value={deliveryForm.perKmRate ?? ''} onChange={(e) => setDeliveryForm({ ...deliveryForm, perKmRate: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">সর্বনিম্ন ডেলিভারি চার্জ (৳)</label>
                  <input type="number" value={deliveryForm.minCharge ?? ''} onChange={(e) => setDeliveryForm({ ...deliveryForm, minCharge: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">সর্বোচ্চ ডেলিভারি রেঞ্জ (Area Km)</label>
                  <input type="number" step="any" value={deliveryForm.maxKm ?? ''} onChange={(e) => setDeliveryForm({ ...deliveryForm, maxKm: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">আনুমানিক ডেলিভারি সময় (ETA)</label>
                  <input value={deliveryForm.etaText || ''} onChange={(e) => setDeliveryForm({ ...deliveryForm, etaText: e.target.value })} placeholder="যেমন: ৩০-৪৫ মি." className="w-full border rounded-xl px-3 py-2 text-sm" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={deliveryForm.shopOpen !== false} onChange={(e) => setDeliveryForm({ ...deliveryForm, shopOpen: e.target.checked })} className="accent-orange-600 w-4 h-4" />
                দোকান এখন খোলা আছে (Open Now)
              </label>
              <button type="submit" className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-xl text-sm">সেটিংস সেভ করুন</button>
            </div>

            <div className="lg:col-span-6 space-y-3 border rounded-2xl p-4 bg-stone-50">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-stone-700">ব্যানার স্লাইডার ছবি</label>
                <span className="text-[11px] font-semibold text-stone-500">{toBn(bannerImagesDraft.length)}টি ছবি</span>
              </div>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={async (e) => {
                  const files = [...(e.target.files || [])];
                  if (!files.length) return;
                  try {
                    const added = [];
                    for (const file of files) {
                      added.push(await compressImageFile(file));
                    }
                    setBannerImagesDraft((prev) => [...prev, ...added]);
                  } catch (err) {
                    alert('ছবি কম্প্রেস করা যায়নি: ' + err.message);
                  }
                }}
                className="w-full text-xs"
              />

              {editingBannerIdx !== null && bannerImagesDraft[editingBannerIdx] !== undefined && (
                <div className="bg-white border border-blue-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-700">ব্যানার #{toBn(editingBannerIdx + 1)} এডিট করছেন</span>
                    <button type="button" onClick={() => setEditingBannerIdx(null)} className="text-xs font-bold text-stone-500">বাতিল</button>
                  </div>
                  <input type="file" accept="image/*" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setEditBannerUrl(await compressImageFile(file)); }} className="w-full text-xs" />
                  <input value={editBannerUrl} onChange={(e) => setEditBannerUrl(e.target.value)} placeholder="ছবির নতুন লিংক (URL) বা আপলোড করুন" className="w-full border rounded-lg px-2.5 py-1.5 text-xs bg-stone-50" />
                  <button type="button" onClick={() => { if (!editBannerUrl.trim()) return alert('ছবির URL বা ফাইল দিন।'); const next = [...bannerImagesDraft]; next[editingBannerIdx] = editBannerUrl.trim(); setBannerImagesDraft(next); setEditingBannerIdx(null); }} className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">ব্যানার আপডেট করুন</button>
                </div>
              )}

              <div className="space-y-2">
                {bannerImagesDraft.length === 0 ? (
                  <p className="text-xs text-stone-400 text-center py-6 bg-white rounded-xl border">কোনো ব্যানার ছবি যুক্ত করা হয়নি।</p>
                ) : (
                  bannerImagesDraft.map((src, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 bg-white border rounded-xl p-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <img src={src} alt={`Banner ${idx + 1}`} className="w-16 h-12 rounded-lg object-cover bg-stone-100 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-stone-800">ব্যানার ছবি #{toBn(idx + 1)}</p>
                          <p className="text-[11px] text-stone-400 truncate">{String(src).startsWith('data:') ? 'আপলোড করা ছবি' : src}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => { setEditingBannerIdx(idx); setEditBannerUrl(src); }} className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700">এডিট</button>
                        <button type="button" onClick={() => { setBannerImagesDraft(bannerImagesDraft.filter((_, i) => i !== idx)); if (editingBannerIdx === idx) setEditingBannerIdx(null); }} className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-600">ডিলিট</button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </form>
        )}

        {activeTab === 'users' && (
          <div className="bg-white max-w-2xl rounded-3xl p-6 border border-stone-200 space-y-4">
            <h2 className="font-bold text-base">মোবাইল নম্বর দিয়ে ইউজার তথ্য দেখা ও আপডেট</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLookupMessage('');
                try {
                  const found = await findUserByPhone(phoneLookupInput.trim());
                  setLookedUpUser(found);
                  if (!found) setLookupMessage('এই মোবাইল নম্বরে কোনো ইউজার প্রোফাইল পাওয়া যায়নি।');
                } catch (err) {
                  alert('সার্চ ত্রুটি: ' + err.message);
                }
              }}
              className="flex gap-2"
            >
              <input value={phoneLookupInput} onChange={(e) => setPhoneLookupInput(e.target.value)} placeholder="ইউজারের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)" className="flex-1 border rounded-xl px-3.5 py-2 text-sm" />
              <button type="submit" className="bg-stone-900 text-white px-4 py-2 rounded-xl text-xs font-bold shrink-0">খুঁজুন</button>
            </form>
            {lookupMessage && <p className="text-xs text-rose-600 font-semibold">{lookupMessage}</p>}
            {lookedUpUser && (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await updateUserProfile(lookedUpUser.uid, {
                        name: lookedUpUser.name || '',
                        phone: lookedUpUser.phone || '',
                        address: lookedUpUser.address || '',
                        role: lookedUpUser.role || 'user'
                      });
                      alert('ইউজারের তথ্য আপডেট হয়েছে!');
                    } catch (err) {
                      alert('আপডেট করা যায়নি: ' + err.message);
                    }
                  }}
                  className="border rounded-2xl p-4 bg-stone-50 space-y-3"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-stone-600">UID: {lookedUpUser.uid}</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-orange-100 text-orange-700">{lookedUpUser.email || ''}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input value={lookedUpUser.name || ''} onChange={(e) => setLookedUpUser({ ...lookedUpUser, name: e.target.value })} placeholder="নাম" className="border rounded-xl px-3 py-2 text-sm bg-white" />
                    <input value={lookedUpUser.phone || ''} onChange={(e) => setLookedUpUser({ ...lookedUpUser, phone: e.target.value })} placeholder="মোবাইল নম্বর" className="border rounded-xl px-3 py-2 text-sm bg-white" />
                  </div>
                  <textarea rows="2" value={lookedUpUser.address || ''} onChange={(e) => setLookedUpUser({ ...lookedUpUser, address: e.target.value })} placeholder="ঠিকানা" className="w-full border rounded-xl px-3 py-2 text-sm bg-white" />
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1">Role</label>
                    <select value={lookedUpUser.role || 'user'} onChange={(e) => setLookedUpUser({ ...lookedUpUser, role: e.target.value })} className="border rounded-xl px-3 py-2 text-sm bg-white">
                      <option value="user">user</option>
                      <option value="admin">admin</option>
                    </select>
                  </div>
                  <button type="submit" className="bg-orange-600 text-white px-4 py-2 rounded-xl text-xs font-bold">ইউজার তথ্য আপডেট করুন</button>
                </form>
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase text-stone-500">এই ইউজারের অর্ডারসমূহ ({toBn(userOrders.length)})</h3>
                  {userOrders.map((o) => (
                    <div key={o.id} className="border rounded-xl p-3 text-xs flex justify-between items-center">
                      <div><strong>#{o.id}</strong> • {o.areaLabel || ''} ({toBn(o.distanceKm || 0)} কিমি)</div>
                      <div className="font-bold text-orange-600">৳{toBn(o.total || 0)} • {o.status}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'profile' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateUserProfile(currentUser.uid, {
                  name: selfProfileForm.name.trim(),
                  phone: selfProfileForm.phone.trim(),
                  address: selfProfileForm.address.trim()
                });
                if (selfProfileForm.email.trim() && selfProfileForm.email.trim().toLowerCase() !== (currentUser.email || '').toLowerCase()) {
                  const res = await changeUserEmail(selfProfileForm.email.trim(), selfProfileForm.currentPassword);
                  if (res.verificationSent) alert('নতুন ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে—ইনবক্স চেক করে কনফার্ম করুন।');
                }
                if (selfProfileForm.newPassword) {
                  await changeUserPassword(selfProfileForm.newPassword, selfProfileForm.currentPassword);
                }
                alert('আপডেট হয়েছে');
              } catch (err) {
                alert('আপডেট করা যায়নি: ' + err.message);
              }
            }}
            className="bg-white max-w-xl rounded-3xl p-6 border border-stone-200 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="font-bold text-base">প্রোফাইল তথ্য</h2>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-700">ADMIN</span>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">অ্যাডমিনের নাম</label>
              <input value={selfProfileForm.name} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, name: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">মোবাইল নম্বর</label>
              <input value={selfProfileForm.phone} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, phone: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">ঠিকানা</label>
              <textarea rows="2" value={selfProfileForm.address} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, address: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
            <div className="border-t pt-3.5 space-y-3">
              <h3 className="text-xs font-bold uppercase text-stone-600">লগইন ইমেইল ও পাসওয়ার্ড আপডেট</h3>
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">ইমেইল অ্যাড্রেস</label>
                <input type="email" value={selfProfileForm.email} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, email: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">বর্তমান পাসওয়ার্ড</label>
                  <input type="password" value={selfProfileForm.currentPassword} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, currentPassword: e.target.value })} placeholder="ইমেইল/পাসওয়ার্ড বদলালে দিন" className="w-full border rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">নতুন পাসওয়ার্ড</label>
                  <input type="password" minLength="6" value={selfProfileForm.newPassword} onChange={(e) => setSelfProfileForm({ ...selfProfileForm, newPassword: e.target.value })} placeholder="পরিবর্তন না করলে খালি রাখুন" className="w-full border rounded-xl px-3 py-2 text-sm" />
                </div>
              </div>
            </div>
            <button type="submit" className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 rounded-xl text-sm">আপডেট করুন</button>
          </form>
        )}
      </main>
    </div>
  );
}
