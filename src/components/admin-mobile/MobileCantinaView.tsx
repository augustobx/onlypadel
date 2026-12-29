'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Coffee, Search, Plus, Minus, ShoppingCart, X, Loader2,
  CheckCircle2, User, Trash2, Clock
} from 'lucide-react';
import {
  getPosProducts,
  getPosSales,
  recordPosSale,
  savePosProduct,
  type PosCartItem,
  type PosProduct,
  type PosSale,
} from '@/actions/pos';
import { searchUsersForPos } from '@/actions/current-account';

export default function MobileCantinaView({ todayStr }: { todayStr: string }) {
  const [subTab, setSubTab] = useState<'sell' | 'sales'>('sell');
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [sales, setSales] = useState<PosSale[]>([]);
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Checkout Bottom Sheet
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'TRANSFER' | 'MERCADOPAGO' | 'CUENTA_CORRIENTE'>('CASH');
  const [customerName, setCustomerName] = useState('');
  const [selectedUser, setSelectedUser] = useState<{ id: string; name: string; balance: number } | null>(null);
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState<any[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState('');

  // Modal Nuevo Producto Rápido
  const [newProdOpen, setNewProdOpen] = useState(false);
  const [prodForm, setProdForm] = useState({
    name: '',
    category: 'BEBIDAS' as 'BEBIDAS' | 'EQUIPAMIENTO' | 'SNACKS' | 'OTROS',
    price: '',
    icon: '🥤',
  });

  const loadData = async () => {
    setLoading(true);
    const [pRes, sRes] = await Promise.all([getPosProducts(), getPosSales(todayStr)]);
    if (pRes.success) setProducts(pRes.data);
    if (sRes.success) setSales(sRes.data);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [todayStr]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const okCat = category === 'ALL' || p.category === category;
      const okSearch = !search.trim() || p.name.toLowerCase().includes(search.toLowerCase());
      return okCat && okSearch;
    });
  }, [products, category, search]);

  const getQty = (id: string) => cart.find((i) => i.product.id === id)?.quantity || 0;

  const updateCart = (product: PosProduct, delta: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx === -1) {
        return delta > 0 ? [...prev, { product, quantity: delta }] : prev;
      }
      const nextQty = prev[idx].quantity + delta;
      if (nextQty <= 0) return prev.filter((i) => i.product.id !== product.id);
      return prev.map((i) => (i.product.id === product.id ? { ...i, quantity: nextQty } : i));
    });
  };

  const cartCount = cart.reduce((acc, i) => acc + i.quantity, 0);
  const cartTotal = cart.reduce((acc, i) => acc + i.product.price * i.quantity, 0);
  const todayTotal = sales.reduce((acc, s) => acc + Number(s.totalAmount || 0), 0);

  const handleUserSearch = async (q: string) => {
    setUserQuery(q);
    if (q.trim().length < 2) {
      setUserResults([]);
      return;
    }
    setSearchingUsers(true);
    const res = await searchUsersForPos(q);
    if (res.success) setUserResults(res.data || []);
    setSearchingUsers(false);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (paymentMethod === 'CUENTA_CORRIENTE' && !selectedUser) {
      alert('Para cargar a Cuenta Corriente elegí un socio registrado.');
      return;
    }

    setSubmitting(true);
    const res = await recordPosSale({
      items: cart.map((i) => ({
        productId: i.product.id,
        name: i.product.name,
        price: i.product.price,
        quantity: i.quantity,
      })),
      totalAmount: cartTotal,
      paymentMethod,
      customerName: selectedUser ? selectedUser.name : customerName.trim() || 'Consumidor Final',
      userId: selectedUser?.id,
    });
    setSubmitting(false);

    if (res.success && res.data) {
      setSales((prev) => [res.data!, ...prev]);
      setCart([]);
      setSelectedUser(null);
      setCustomerName('');
      setPaymentMethod('CASH');
      setCheckoutOpen(false);
      setToast(`Venta registrada · $${cartTotal.toLocaleString('es-AR')}`);
      setTimeout(() => setToast(''), 3500);
    } else {
      alert(res.error || 'Error al registrar la venta.');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(prodForm.price);
    if (!prodForm.name.trim() || !priceNum || priceNum <= 0) return;
    const res = await savePosProduct({
      id: `prod-${Date.now()}`,
      name: prodForm.name.trim(),
      category: prodForm.category,
      price: priceNum,
      icon: prodForm.icon.trim() || '🥤',
    });
    if (res.success) {
      setNewProdOpen(false);
      setProdForm({ name: '', category: 'BEBIDAS', price: '', icon: '🥤' });
      loadData();
    } else {
      alert(res.error || 'Error al guardar producto.');
    }
  };

  return (
    <div className="space-y-3.5 pb-16">
      {/* Header + Subtabs */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-black flex items-center gap-2">
            <Coffee className="w-5 h-5 text-amber-500" /> Cantina POS
          </h1>
          <p className="text-[11px] font-semibold text-muted-foreground">
            Hoy: <strong className="text-emerald-600 dark:text-emerald-400">${todayTotal.toLocaleString('es-AR')}</strong> ({sales.length} ventas)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewProdOpen(true)}
          className="px-3 py-2 rounded-xl bg-card border border-border text-xs font-black flex items-center gap-1 active:scale-95"
        >
          <Plus className="w-4 h-4" /> Producto
        </button>
      </div>

      {toast && (
        <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-black flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {toast}
        </div>
      )}

      {/* Tabs Vender / Ventas de Hoy */}
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-muted/70 border border-border">
        <button
          type="button"
          onClick={() => setSubTab('sell')}
          className={`py-2 rounded-xl text-xs font-black ${
            subTab === 'sell' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'
          }`}
        >
          Vender
        </button>
        <button
          type="button"
          onClick={() => setSubTab('sales')}
          className={`py-2 rounded-xl text-xs font-black ${
            subTab === 'sales' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'
          }`}
        >
          Ventas de Hoy ({sales.length})
        </button>
      </div>

      {subTab === 'sell' ? (
        <>
          {/* Buscador */}
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar bebida, pelota, snack..."
              className="w-full h-11 pl-10 pr-4 rounded-2xl bg-card border border-border text-xs font-bold outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
            />
          </div>

          {/* Categorías */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: 'ALL', label: 'Todo' },
              { id: 'BEBIDAS', label: '🥤 Bebidas' },
              { id: 'EQUIPAMIENTO', label: '🎾 Equipo' },
              { id: 'SNACKS', label: '🍫 Snacks' },
              { id: 'OTROS', label: '📦 Otros' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-black shrink-0 border ${
                  category === cat.id
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                    : 'bg-card border-border text-muted-foreground'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Grilla 2 columnas */}
          {loading ? (
            <div className="grid grid-cols-2 gap-2.5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-32 rounded-2xl bg-card border border-border animate-pulse" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-12 text-center rounded-3xl bg-card border border-dashed border-border space-y-2">
              <Coffee className="w-8 h-8 mx-auto text-muted-foreground/40" />
              <p className="text-xs font-bold text-muted-foreground">No hay productos cargados.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {filteredProducts.map((prod) => {
                const qty = getQty(prod.id);
                return (
                  <div
                    key={prod.id}
                    className={`p-3 rounded-2xl bg-card border flex flex-col justify-between gap-2.5 transition-all ${
                      qty > 0
                        ? 'border-[var(--color-primary)] ring-1 ring-[var(--color-primary)]/40'
                        : 'border-border'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => updateCart(prod, 1)}
                      className="text-left space-y-1 active:scale-95 transition-transform"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-2xl leading-none">{prod.icon || '🥤'}</span>
                        {qty > 0 && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-black"
                            style={{
                              backgroundColor: 'var(--color-primary)',
                              color: 'var(--color-primary-foreground)',
                            }}
                          >
                            x{qty}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-black leading-tight line-clamp-2 pt-1">{prod.name}</p>
                      <p className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">
                        ${prod.price.toLocaleString('es-AR')}
                      </p>
                    </button>

                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-border/60">
                      <button
                        type="button"
                        onClick={() => updateCart(prod, -1)}
                        disabled={qty === 0}
                        className="h-8 w-8 rounded-xl bg-muted flex items-center justify-center disabled:opacity-30 active:scale-90"
                        aria-label="Restar"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-black font-mono">{qty}</span>
                      <button
                        type="button"
                        onClick={() => updateCart(prod, 1)}
                        className="h-8 w-8 rounded-xl flex items-center justify-center active:scale-90"
                        style={{
                          backgroundColor: 'var(--color-primary)',
                          color: 'var(--color-primary-foreground)',
                        }}
                        aria-label="Sumar"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Barra Sticky Carrito */}
          {cartCount > 0 && (
            <div className="fixed bottom-[4.5rem] inset-x-0 z-30 flex justify-center px-3.5 pointer-events-none">
              <button
                type="button"
                onClick={() => setCheckoutOpen(true)}
                className="w-full max-w-lg pointer-events-auto h-14 px-4 rounded-2xl shadow-2xl flex items-center justify-between font-black text-sm active:scale-[0.98] transition-transform"
                style={{
                  backgroundColor: 'var(--color-primary)',
                  color: 'var(--color-primary-foreground)',
                }}
              >
                <span className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5" />
                  <span>{cartCount} {cartCount === 1 ? 'ítem' : 'ítems'}</span>
                </span>
                <span className="font-mono text-base">
                  Cobrar ${cartTotal.toLocaleString('es-AR')} →
                </span>
              </button>
            </div>
          )}
        </>
      ) : (
        /* Ventas de hoy */
        <div className="space-y-2">
          {sales.length === 0 ? (
            <div className="py-12 text-center rounded-3xl bg-card border border-dashed border-border text-xs font-semibold text-muted-foreground">
              <Clock className="w-6 h-6 mx-auto mb-1.5 opacity-40" />
              Todavía no hubo ventas hoy.
            </div>
          ) : (
            sales.map((s) => (
              <div key={s.id} className="p-3.5 rounded-2xl bg-card border border-border space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black truncate">{s.customerName || 'Consumidor Final'}</span>
                  <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">
                    ${Number(s.totalAmount).toLocaleString('es-AR')}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {s.items.map((i) => `${i.quantity}x ${i.name}`).join(' · ')}
                </p>
                <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground pt-1 border-t border-border/60">
                  <span>{s.paymentMethod}</span>
                  <span>
                    {new Date(s.createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} hs
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Bottom Sheet de Cobro */}
      {checkoutOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-card text-card-foreground rounded-t-3xl border-t border-border max-h-[90dvh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-3 px-5 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black">Cobrar Ticket</h2>
                <p className="text-xs text-muted-foreground font-mono font-bold">
                  Total: ${cartTotal.toLocaleString('es-AR')}
                </p>
              </div>
              <button type="button" onClick={() => setCheckoutOpen(false)} className="p-2 rounded-xl bg-muted">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCheckout} className="overflow-y-auto p-5 space-y-4 pb-8">
              {/* Items */}
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {cart.map((item) => (
                  <div key={item.product.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-muted/50 text-xs">
                    <span className="font-bold truncate">
                      {item.quantity}x {item.product.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-black">
                        ${(item.product.price * item.quantity).toLocaleString('es-AR')}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCart(item.product, -item.quantity)}
                        className="text-rose-500 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Medio de pago */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold">Medio de pago</label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 'CASH', label: '💵 Efectivo' },
                    { id: 'TRANSFER', label: '🏦 Transferencia' },
                    { id: 'MERCADOPAGO', label: '💳 MercadoPago' },
                    { id: 'CUENTA_CORRIENTE', label: '📒 Cuenta Corriente' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`py-3 px-2 rounded-2xl border text-xs font-black ${
                        paymentMethod === m.id
                          ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                          : 'bg-muted/40 border-border'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cliente / Socio */}
              <div className="space-y-2">
                <label className="text-xs font-bold flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  {paymentMethod === 'CUENTA_CORRIENTE' ? 'Socio (Obligatorio)' : 'Cliente (Opcional)'}
                </label>

                {selectedUser ? (
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs">
                    <div>
                      <p className="font-black">{selectedUser.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Saldo actual: ${selectedUser.balance.toLocaleString('es-AR')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedUser(null)}
                      className="p-1.5 rounded-lg bg-card"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={userQuery}
                      onChange={(e) => handleUserSearch(e.target.value)}
                      placeholder="Buscar socio por nombre, DNI o teléfono..."
                      className="w-full h-11 px-3.5 rounded-2xl bg-muted/50 border border-border text-xs font-bold outline-none"
                    />
                    {searchingUsers && (
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" /> Buscando socios...
                      </p>
                    )}
                    {userResults.length > 0 && (
                      <div className="max-h-36 overflow-y-auto rounded-2xl border border-border bg-card p-1 space-y-1">
                        {userResults.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setSelectedUser(u);
                              setUserQuery('');
                              setUserResults([]);
                            }}
                            className="w-full text-left p-2 rounded-xl hover:bg-muted text-xs flex items-center justify-between"
                          >
                            <span className="font-bold">{u.name}</span>
                            <span className="text-[10px] font-mono text-muted-foreground">
                              Saldo ${Number(u.balance || 0).toLocaleString('es-AR')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {paymentMethod !== 'CUENTA_CORRIENTE' && (
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="O escribí nombre rápido (ej: Mesa 2)"
                        className="w-full h-10 px-3.5 rounded-xl bg-muted/30 border border-border text-xs font-medium outline-none"
                      />
                    )}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 rounded-2xl font-black text-sm shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--color-primary)',
                  color: 'var(--color-primary-foreground)',
                }}
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Confirmar Cobro · ${cartTotal.toLocaleString('es-AR')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nuevo Producto */}
      {newProdOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setNewProdOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-card text-card-foreground rounded-t-3xl border-t border-border p-5 space-y-4 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black">Nuevo Producto de Cantina</h2>
              <button type="button" onClick={() => setNewProdOpen(false)} className="p-2 rounded-xl bg-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="space-y-3">
              <div className="grid grid-cols-4 gap-2">
                <input
                  type="text"
                  value={prodForm.icon}
                  onChange={(e) => setProdForm((p) => ({ ...p, icon: e.target.value }))}
                  className="h-11 rounded-xl bg-muted/50 border border-border text-center text-lg"
                />
                <input
                  type="text"
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Nombre (ej: Agua 500ml)"
                  className="col-span-3 h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={prodForm.category}
                  onChange={(e) => setProdForm((p) => ({ ...p, category: e.target.value as any }))}
                  className="h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-bold"
                >
                  <option value="BEBIDAS">Bebidas</option>
                  <option value="EQUIPAMIENTO">Equipamiento</option>
                  <option value="SNACKS">Snacks</option>
                  <option value="OTROS">Otros</option>
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  inputMode="numeric"
                  value={prodForm.price}
                  onChange={(e) => setProdForm((p) => ({ ...p, price: e.target.value }))}
                  placeholder="Precio ($)"
                  className="h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-bold"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl font-black text-xs"
                style={{
                  backgroundColor: 'var(--color-primary)',
                  color: 'var(--color-primary-foreground)',
                }}
              >
                Guardar Producto
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
