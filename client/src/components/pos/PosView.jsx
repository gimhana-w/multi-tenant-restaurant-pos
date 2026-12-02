import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  Tag, 
  ShoppingBag, 
  FileText, 
  Check, 
  AlertCircle,
  Percent,
  MessageSquare
} from 'lucide-react';
import PaymentModal from './PaymentModal';
import ReceiptModal from './ReceiptModal';
import ManagerPinModal from './ManagerPinModal';

export default function PosView() {
  const { user, authFetch, settings, hasPermission, isFeatureEnabled } = useAuth();
  const currency = settings.currency_symbol || 'Rs.';

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Cart state
  const [cart, setCart] = useState([]);
  const [orderType, setOrderType] = useState('counter'); // 'counter', 'takeaway', 'dine_in'
  const [tableNumber, setTableNumber] = useState('');
  
  // Discount state
  const [discountType, setDiscountType] = useState('percentage'); // 'percentage' or 'amount'
  const [discountVal, setDiscountVal] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [showDiscountInput, setShowDiscountInput] = useState(false);
  const [authorizedManagerPin, setAuthorizedManagerPin] = useState(null);

  // Modals state
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinModalContext, setPinModalContext] = useState(null);
  const [itemNoteModal, setItemNoteModal] = useState(null); // item index for notes

  useEffect(() => {
    fetchMenu();
  }, []);

  const fetchMenu = async () => {
    try {
      setLoading(true);
      const [catRes, prodRes] = await Promise.all([
        authFetch('/api/menu/categories'),
        authFetch('/api/menu/products?available_only=false')
      ]);
      if (catRes.ok && prodRes.ok) {
        const catData = await catRes.json();
        const prodData = await prodRes.json();
        setCategories(catData);
        setProducts(prodData);
      }
    } catch (err) {
      console.error('Failed to load menu', err);
    } finally {
      setLoading(false);
    }
  };

  // Cart actions
  const addToCart = (product) => {
    if (product.is_available === 0) return;
    setCart((prev) => {
      const existingIdx = prev.findIndex((item) => item.product_id === product.id);
      if (existingIdx > -1) {
        const updated = [...prev];
        const item = updated[existingIdx];
        const newQty = item.quantity + 1;
        updated[existingIdx] = {
          ...item,
          quantity: newQty,
          total_price: newQty * item.unit_price
        };
        return updated;
      } else {
        return [
          ...prev,
          {
            product_id: product.id,
            product_name: product.name,
            unit_price: product.price,
            quantity: 1,
            total_price: product.price,
            notes: ''
          }
        ];
      }
    });
  };

  const updateQuantity = (index, delta) => {
    setCart((prev) => {
      const updated = [...prev];
      const newQty = updated[index].quantity + delta;
      if (newQty <= 0) {
        return updated.filter((_, i) => i !== index);
      }
      updated[index] = {
        ...updated[index],
        quantity: newQty,
        total_price: newQty * updated[index].unit_price
      };
      return updated;
    });
  };

  const removeFromCart = (index) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const clearCart = () => {
    setCart([]);
    setDiscountVal('');
    setDiscountReason('');
    setShowDiscountInput(false);
    setAuthorizedManagerPin(null);
  };

  // Calculations
  const subtotal = cart.reduce((acc, item) => acc + item.total_price, 0);

  let discountAmount = 0;
  if (discountVal && parseFloat(discountVal) > 0) {
    const val = parseFloat(discountVal);
    if (discountType === 'percentage') {
      discountAmount = (subtotal * val) / 100;
    } else {
      discountAmount = Math.min(subtotal, val);
    }
  }

  const grandTotal = Math.max(0, subtotal - discountAmount);

  // Discount permission check handler
  const handleOpenDiscount = () => {
    if (hasPermission('allow_discounts') || user?.role === 'admin') {
      setShowDiscountInput(true);
    } else {
      // Prompt for Manager PIN
      setPinModalContext({
        action: 'discount',
        title: 'Manager Authorization for Discount',
        description: 'Cashiers are not permitted to give discounts. A Manager PIN is required.',
        requiredPermission: 'allow_discounts'
      });
      setIsPinModalOpen(true);
    }
  };

  const handleManagerPinSuccess = (code) => {
    setAuthorizedManagerPin(code);
    setShowDiscountInput(true);
  };

  // Settle order handler
  const handleConfirmOrder = async (payments, extraOptions = {}) => {
    try {
      const payload = {
        order_type: orderType,
        table_number: tableNumber.trim() || null,
        items: cart,
        subtotal,
        discount_amount: discountAmount,
        discount_reason: discountReason.trim() || (discountAmount > 0 ? `${discountVal}${discountType === 'percentage' ? '%' : ' OFF'}` : null),
        tax_amount: 0,
        total_amount: grandTotal,
        payments,
        manager_pin: extraOptions.manager_pin || authorizedManagerPin,
        pay_later: extraOptions.pay_later || false,
        customer_name: extraOptions.customer_name || null
      };

      const res = await authFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to place order');
      }

      setCompletedOrder(data.order);
      setIsPaymentOpen(false);
      setIsReceiptOpen(true);
      clearCart();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  // Filter products
  const filteredProducts = products.filter((p) => {
    const matchCategory = selectedCategory ? p.category_id === selectedCategory : true;
    const matchSearch = searchQuery
      ? p.name.toLowerCase().includes(searchQuery.toLowerCase())
      : true;
    return matchCategory && matchSearch;
  });

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-64px)] overflow-hidden bg-slate-100">
      {/* ================= LEFT / MAIN: MENU & ITEMS ================= */}
      <div className="flex-1 flex flex-col p-4 overflow-hidden">
        {/* Search & Category Filter Bar */}
        <div className="bg-white p-3 rounded-2xl shadow-xs border border-slate-200 mb-3 space-y-3">
          <div className="relative">
            <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search food, beverages, combos..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition"
            />
          </div>

          {/* Category Chips */}
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              onClick={() => setSelectedCategory(null)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === null
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Items ({products.length})
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === c.id
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          {loading ? (
            <div className="text-center py-12 text-slate-400">Loading menu items...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-12 text-slate-400">No dishes match your filter.</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
              {filteredProducts.map((p) => {
                const isSoldOut = p.is_available === 0;
                return (
                  <div
                    key={p.id}
                    onClick={() => addToCart(p)}
                    className={`p-3 bg-white rounded-2xl border transition text-left flex flex-col justify-between select-none relative group ${
                      isSoldOut
                        ? 'opacity-50 border-slate-200 cursor-not-allowed bg-slate-50'
                        : 'border-slate-200 hover:border-orange-500 hover:shadow-md active:scale-98 cursor-pointer'
                    }`}
                  >
                    {isSoldOut && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 bg-red-600 text-white text-[10px] font-bold rounded">
                        SOLD OUT
                      </span>
                    )}
                    <div>
                      <span className="text-[10px] uppercase font-bold text-orange-600 tracking-wider block">
                        {p.category_name}
                      </span>
                      <h4 className="font-bold text-slate-900 text-sm mt-0.5 leading-snug line-clamp-2">
                        {p.name}
                      </h4>
                    </div>

                    <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="font-black text-slate-900 text-sm">
                        {currency} {parseFloat(p.price).toFixed(2)}
                      </span>
                      <span className="w-6 h-6 rounded-lg bg-orange-50 text-orange-600 group-hover:bg-orange-600 group-hover:text-white flex items-center justify-center transition">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ================= RIGHT: ACTIVE CART & ORDER SUMMARY ================= */}
      <div className="w-full lg:w-96 bg-white border-l border-slate-200 flex flex-col h-full shadow-lg">
        {/* Cart Header */}
        <div className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-orange-600" />
            <h3 className="font-bold text-sm text-slate-800">Current Order</h3>
            <span className="px-2 py-0.5 bg-orange-100 text-orange-700 text-xs font-bold rounded-full">
              {cart.reduce((a, b) => a + b.quantity, 0)}
            </span>
          </div>

          {cart.length > 0 && (
            <button
              onClick={clearCart}
              className="text-xs text-red-500 hover:text-red-700 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>

        {/* Order Type & Table (Dine-in if toggle enabled) */}
        <div className="p-3 border-b border-slate-200 bg-slate-50/50 flex gap-2">
          <button
            onClick={() => setOrderType('counter')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
              orderType === 'counter'
                ? 'bg-slate-800 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Counter Sale
          </button>
          <button
            onClick={() => setOrderType('takeaway')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
              orderType === 'takeaway'
                ? 'bg-slate-800 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Takeaway
          </button>
          {isFeatureEnabled('feature_table_service') && (
            <button
              onClick={() => setOrderType('dine_in')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                orderType === 'dine_in'
                  ? 'bg-slate-800 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              Dine-In
            </button>
          )}
        </div>

        {orderType === 'dine_in' && (
          <div className="px-3 pt-2">
            <input
              type="text"
              placeholder="Table Number (e.g. T4)"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>
        )}

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center p-6">
              <ShoppingBag className="w-12 h-12 text-slate-200 mb-2" />
              <p className="text-sm font-semibold">Your cart is empty</p>
              <p className="text-xs text-slate-400 mt-1">Tap dishes on the menu to start billing</p>
            </div>
          ) : (
            cart.map((item, idx) => (
              <div
                key={idx}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5"
              >
                <div className="flex justify-between items-start">
                  <span className="font-bold text-xs text-slate-800 leading-tight">
                    {item.product_name}
                  </span>
                  <span className="font-black text-xs text-slate-900">
                    {currency} {item.total_price.toFixed(2)}
                  </span>
                </div>

                {item.notes && (
                  <div className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    Note: {item.notes}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={() => {
                      const note = prompt('Add kitchen / customer note for this item:', item.notes || '');
                      if (note !== null) {
                        setCart((prev) => {
                          const copy = [...prev];
                          copy[idx].notes = note;
                          return copy;
                        });
                      }
                    }}
                    className="text-[10px] text-slate-500 hover:text-orange-600 flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>{item.notes ? 'Edit note' : 'Add note'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateQuantity(idx, -1)}
                      className="w-6 h-6 rounded-md bg-white border border-slate-300 hover:bg-slate-200 flex items-center justify-center text-slate-700 active:scale-95 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold text-slate-800 w-4 text-center">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateQuantity(idx, 1)}
                      className="w-6 h-6 rounded-md bg-white border border-slate-300 hover:bg-slate-200 flex items-center justify-center text-slate-700 active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Bill Calculations & Checkout Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
          {/* Subtotal */}
          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold">{currency} {subtotal.toFixed(2)}</span>
            </div>

            {/* Discount section */}
            {discountAmount > 0 ? (
              <div className="flex justify-between text-red-600 font-semibold">
                <span className="flex items-center gap-1">
                  <span>Discount</span>
                  <button
                    onClick={() => { setDiscountVal(''); setDiscountReason(''); }}
                    className="text-[10px] underline text-slate-400 hover:text-red-500 ml-1 cursor-pointer"
                  >
                    remove
                  </button>
                </span>
                <span>- {currency} {discountAmount.toFixed(2)}</span>
              </div>
            ) : (
              showDiscountInput ? (
                <div className="p-2 bg-white rounded-lg border border-orange-200 space-y-2 mt-1">
                  <div className="flex gap-1">
                    <button
                      onClick={() => setDiscountType('percentage')}
                      className={`flex-1 py-1 rounded text-[10px] font-bold ${discountType === 'percentage' ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                    >
                      % Percent
                    </button>
                    <button
                      onClick={() => setDiscountType('amount')}
                      className={`flex-1 py-1 rounded text-[10px] font-bold ${discountType === 'amount' ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                    >
                      Fixed Amount
                    </button>
                  </div>
                  <input
                    type="number"
                    placeholder={discountType === 'percentage' ? 'e.g. 10 (for 10%)' : 'e.g. 200'}
                    value={discountVal}
                    onChange={(e) => setDiscountVal(e.target.value)}
                    className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-xs font-semibold"
                  />
                </div>
              ) : (
                <div className="flex justify-between items-center text-slate-500">
                  <span>Discount</span>
                  <button
                    type="button"
                    onClick={handleOpenDiscount}
                    className="text-[11px] font-bold text-orange-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Tag className="w-3 h-3" /> Apply Discount
                  </button>
                </div>
              )
            )}

            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <span className="text-sm font-bold text-slate-800">TOTAL</span>
              <span className="text-xl font-black text-slate-900">
                {currency} {grandTotal.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Settle Bill Button */}
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => setIsPaymentOpen(true)}
            className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white font-extrabold text-sm rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer active:scale-98"
          >
            <span>PAY / SETTLE BILL</span>
            <span>({currency} {grandTotal.toFixed(2)})</span>
          </button>
        </div>
      </div>

      {/* Payment Settlement Modal */}
      <PaymentModal
        isOpen={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
        totalAmount={grandTotal}
        onConfirmPayment={handleConfirmOrder}
      />

      {/* Digital Receipt Modal */}
      <ReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
        order={completedOrder}
        onNewOrder={() => {
          setIsReceiptOpen(false);
          setCompletedOrder(null);
        }}
      />

      {/* Manager Authorization PIN Modal */}
      <ManagerPinModal
        isOpen={isPinModalOpen}
        onClose={() => setIsPinModalOpen(false)}
        onSuccess={handleManagerPinSuccess}
        title={pinModalContext?.title}
        description={pinModalContext?.description}
        requiredPermission={pinModalContext?.requiredPermission}
      />
    </div>
  );
}
