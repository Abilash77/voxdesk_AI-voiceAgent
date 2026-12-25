import React, { useMemo, useState } from 'react';
import { Package, Search } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatCurrency } from '../../lib/audio';
import type { Order, OrderStatus } from '../../types/domain';

export const CustomersPage: React.FC = () => {
  const { workspace } = useWorkspace();
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState<string>('all');
  const currency = workspace?.settings.currency || 'INR';

  const customers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (workspace?.customers || []).filter((c) => {
      const matchTier = tier === 'all' || c.loyaltyTier === tier;
      const matchQ = !q || `${c.name} ${c.email} ${c.city} ${c.id}`.toLowerCase().includes(q);
      return matchTier && matchQ;
    });
  }, [workspace?.customers, search, tier]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search synthetic customers…"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
          {['all', 'Standard', 'Silver', 'Gold', 'Platinum'].map((t) => (
            <button
              key={t}
              onClick={() => setTier(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                tier === t
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t === 'all' ? 'All Tiers' : t}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <tr>
              <th className="py-3 px-4 font-medium">ID</th>
              <th className="py-3 px-4 font-medium">Customer</th>
              <th className="py-3 px-4 font-medium">City</th>
              <th className="py-3 px-4 font-medium">Tier</th>
              <th className="py-3 px-4 font-medium text-right">Orders</th>
              <th className="py-3 px-4 font-medium text-right">Total Spend</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4 font-mono text-xs text-slate-500">{c.id}</td>
                <td className="py-3 px-4">
                  <div className="font-medium text-slate-900 dark:text-slate-100">{c.name}</div>
                  <div className="text-xs text-slate-500">{c.email} · {c.phone}</div>
                </td>
                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{c.city}</td>
                <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">{c.loyaltyTier}</td>
                <td className="py-3 px-4 font-mono tabular text-xs text-right text-slate-700 dark:text-slate-300">
                  {c.totalOrders}
                </td>
                <td className="py-3 px-4 font-mono tabular text-xs text-right font-medium text-slate-900 dark:text-slate-100">
                  {formatCurrency(c.totalSpent, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Showing {customers.length} of {workspace?.customers.length || 0} synthetic demonstration customer accounts.
      </p>
    </div>
  );
};

export const OrdersPage: React.FC = () => {
  const { workspace, applyOrderUpdate } = useWorkspace();
  const [tab, setTab] = useState<'orders' | 'products'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [pendingAction, setPendingAction] = useState<{ order: Order; action: 'cancel' | 'return' } | null>(null);
  const currency = workspace?.settings.currency || 'INR';

  const orders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (workspace?.orders || []).filter((o) => {
      const matchS = statusFilter === 'all' || o.status === statusFilter;
      const matchQ =
        !q ||
        `${o.id} ${o.customerName} ${o.trackingCode} ${o.items.map((i) => i.name).join(' ')}`
          .toLowerCase()
          .includes(q);
      return matchS && matchQ;
    });
  }, [workspace?.orders, search, statusFilter]);

  const products = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (workspace?.products || []).filter(
      (p) => !q || `${p.name} ${p.sku} ${p.category} ${p.brand}`.toLowerCase().includes(q)
    );
  }, [workspace?.products, search]);

  const confirmOrderAction = async () => {
    if (!pendingAction) return;
    const { order, action } = pendingAction;
    const nextStatus: OrderStatus = action === 'cancel' ? 'cancelled' : 'return_requested';
    const updated: Order = {
      ...order,
      status: nextStatus,
      paymentStatus:
        action === 'cancel' && order.paymentMethod !== 'COD' ? 'refund_initiated' : order.paymentStatus,
      cancellationReason: action === 'cancel' ? 'Cancelled via dashboard confirmation' : order.cancellationReason,
      returnReason: action === 'return' ? 'Return requested via dashboard' : order.returnReason,
      updatedAt: new Date().toISOString(),
    };
    await applyOrderUpdate(updated);
    setPendingAction(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit">
          <button
            onClick={() => setTab('orders')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'orders'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Orders ({workspace?.orders.length || 0})
          </button>
          <button
            onClick={() => setTab('products')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'products'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Products ({workspace?.products.length || 0})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'orders' ? 'Search Order ID, customer…' : 'Search 50 products…'}
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          {tab === 'orders' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">All statuses</option>
              <option value="processing">Processing</option>
              <option value="confirmed">Confirmed</option>
              <option value="shipped">Shipped</option>
              <option value="out_for_delivery">Out for delivery</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
              <option value="return_requested">Return requested</option>
              <option value="refunded">Refunded</option>
            </select>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Banner */}
      {pendingAction && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-900 dark:text-amber-200">
            Confirm {pendingAction.action === 'cancel' ? 'cancellation' : 'return request'} for{' '}
            <strong className="font-mono">{pendingAction.order.id}</strong> ({pendingAction.order.customerName},{' '}
            {formatCurrency(pendingAction.order.totalAmount, currency)})?
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setPendingAction(null)}
              className="h-8 px-3 rounded-lg border border-amber-300 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200"
            >
              Keep Order
            </button>
            <button
              onClick={() => void confirmOrderAction()}
              className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
            >
              Confirm Update
            </button>
          </div>
        </div>
      )}

      {tab === 'orders' ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-medium">Order ID</th>
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Items</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Payment</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">{o.id}</div>
                    <div className="font-mono text-[11px] text-slate-500">{o.trackingCode}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{o.customerName}</div>
                    <div className="text-[11px] text-slate-500">ETA {o.deliveryEta}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">
                    {o.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}
                  </td>
                  <td className="py-3 px-4 text-xs capitalize text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {o.status.replace(/_/g, ' ')}
                  </td>
                  <td className="py-3 px-4 text-xs capitalize text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {o.paymentMethod} · {o.paymentStatus.replace(/_/g, ' ')}
                  </td>
                  <td className="py-3 px-4 font-mono tabular text-xs text-right font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatCurrency(o.totalAmount, currency)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {(o.status === 'processing' || o.status === 'confirmed') && (
                      <button
                        onClick={() => setPendingAction({ order: o, action: 'cancel' })}
                        className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                      >
                        Cancel
                      </button>
                    )}
                    {o.status === 'delivered' && (
                      <button
                        onClick={() => setPendingAction({ order: o, action: 'return' })}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Return
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {products.map((p) => (
            <div
              key={p.id}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 font-mono">
                    {p.sku} · {p.category}
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                    {p.name}
                  </h4>
                </div>
                <Package className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 line-clamp-2">{p.description}</p>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(p.price, currency)}
                </span>
                <span className="text-slate-500">
                  {p.stock} in stock · {p.rating}★ · {p.warranty}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
