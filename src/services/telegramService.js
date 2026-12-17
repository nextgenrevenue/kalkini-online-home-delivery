const BOT_TOKEN = (import.meta.env.VITE_TELEGRAM_BOT_TOKEN || '').trim();
const CHAT_ID = (import.meta.env.VITE_TELEGRAM_CHAT_ID || '').trim();

export async function sendOrderToTelegram(order = {}) {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.warn('Telegram Bot Token বা Chat ID সেট করা হয়নি।');
    return false;
  }

  const itemsText = (order.items || [])
    .map((item, idx) => {
      const name = item.name || 'Item';
      const qty = item.qty ?? item.quantity ?? 1;
      const price = Number(item.price) || 0;
      return `${idx + 1}. ${name} × ${qty} = ৳${price * qty}`;
    })
    .join('\n');

  const message = [
    '🛵 নতুন অর্ডার এসেছে!',
    '━━━━━━━━━━━━━━━━━━',
    `🆔 অর্ডার আইডি: #${order.orderId || 'N/A'}`,
    `👤 নাম: ${order.customerName || 'N/A'}`,
    `📞 মোবাইল: ${order.phone || 'N/A'}`,
    `📍 ঠিকানা: ${order.address || 'N/A'}`,
    `🗺️ এরিয়া: ${order.areaLabel || 'N/A'}`,
    '',
    '📦 অর্ডারকৃত আইটেম:',
    itemsText || 'আইটেম পাওয়া যায়নি',
    '',
    `🚚 ডেলিভারি চার্জ: ৳${order.delivery ?? 0}`,
    `💰 মোট বিল: ৳${order.totalAmount ?? 0}`,
    `📝 নোট: ${order.note || 'নেই'}`,
    '━━━━━━━━━━━━━━━━━━',
  ].join('\n');

  try {
    const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: CHAT_ID,
        text: message,
      }),
    });

    const data = await response.json();
    return data.ok === true;
  } catch (error) {
    console.error('Telegram নোটিফিকেশন পাঠাতে সমস্যা হয়েছে:', error);
    return false;
  }
}