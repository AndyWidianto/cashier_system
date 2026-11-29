'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShoppingBag,
  Plus,
  Search,
  X,
  Filter,
  Eye,
  PackageCheck,
  Building2,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  Trash2,
  Save,
  RefreshCw,
} from 'lucide-react';

type PurchaseStatus = 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';

interface Supplier {
  id: string;
  name: string;
  phone?: string | null;
  address?: string | null;
}

interface ProductRecord {
  id: string;
  name: string;
  sku: string;
  costPrice: string | number;
  stock: number;
}

interface PurchaseItemRecord {
  id: string;
  productId: string;
  quantity: number;
  unitCost: string | number;
  subtotal: string | number;
  product?: {
    id: string;
    name: string;
    sku: string;
  } | null;
}

interface PurchaseRecord {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  status: PurchaseStatus;
  totalAmount: string | number;
  notes?: string | null;
  purchasedAt: string;
  createdAt: string;
  updatedAt: string;
  supplier: Supplier;
  items: PurchaseItemRecord[];
}

interface CreatePurchasePayload {
  invoiceNumber: string;
  supplierId: string;
  status: PurchaseStatus;
  notes: string | null;
  purchasedAt: string;
  items: Array<{
    productId: string;
    quantity: number;
    unitCost: number;
  }>;
}

interface DraftPurchaseItem {
  key: string;
  productId: string;
  quantity: string;
  unitCost: string;
}

type ToastState = {
  type: 'success' | 'error';
  message: string;
} | null;

const STATUS_META: Record<PurchaseStatus, { label: string; className: string }> = {
  DRAFT: {
    label: 'Draft',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  ORDERED: {
    label: 'Dipesan',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  RECEIVED: {
    label: 'Diterima',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  CANCELLED: {
    label: 'Dibatalkan',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
};

const CREATE_STATUS_OPTIONS: Array<{ value: PurchaseStatus; label: string }> = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ORDERED', label: 'Dipesan' },
  { value: 'RECEIVED', label: 'Diterima (tambah stok)' },
];

const toNumber = (value: number | string | null | undefined): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatCurrency = (value: number | string | null | undefined): string =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(toNumber(value));

const formatDate = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

const getTodayDateInput = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const generateInvoiceNumber = (): string => {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const randomPart = String(Math.floor(1000 + Math.random() * 9000));
  return `PO-${datePart}-${randomPart}`;
};

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'Terjadi kesalahan.';

const createEmptyDraftItem = (): DraftPurchaseItem => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  productId: '',
  quantity: '1',
  unitCost: '',
});

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.message || 'Terjadi kesalahan saat mengambil data.');
  }
  return payload as T;
}

function StatusBadge({ status }: { status: PurchaseStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.DRAFT;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export default function PurchasingPage() {
  const queryClient = useQueryClient();
  const toastTimeoutRef = useRef<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PurchaseStatus>('ALL');
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [status, setStatus] = useState<PurchaseStatus>('ORDERED');
  const [notes, setNotes] = useState('');
  const [purchasedAt, setPurchasedAt] = useState('');
  const [draftItems, setDraftItems] = useState<DraftPurchaseItem[]>(() => [
    createEmptyDraftItem(),
  ]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current !== null) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    setToast({ type, message });
    toastTimeoutRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimeoutRef.current = null;
    }, 4500);
  };

  const purchasesQuery = useQuery({
    queryKey: ['purchases'],
    queryFn: () => fetchJson<{ data: PurchaseRecord[] }>('/api/purchases'),
  });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => fetchJson<{ data: Supplier[] }>('/api/suppliers'),
  });

  const productsQuery = useQuery({
    queryKey: ['products', 'purchasing'],
    queryFn: () =>
      fetchJson<{ success: boolean; data: ProductRecord[] }>('/api/products?isActive=true'),
  });

  const detailQuery = useQuery({
    queryKey: ['purchase', selectedPurchaseId],
    queryFn: () =>
      fetchJson<{ data: PurchaseRecord }>(`/api/purchases/${selectedPurchaseId}`),
    enabled: Boolean(selectedPurchaseId),
  });

  const currentUserQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () =>
      fetchJson<{ success: boolean; data: { user: { id: string } } }>('/api/auth/me'),
    retry: false,
  });

  const acceptPurchaseMutation = useMutation({
    mutationFn: async (purchaseId: string) => {
      const userId = currentUserQuery.data?.data?.user?.id;
      if (!userId) {
        throw new Error('Sesi pengguna tidak ditemukan. Silakan masuk ulang.');
      }

      const response = await fetch(`/api/purchases/${purchaseId}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.message || 'Gagal menerima barang pembelian.');
      }
      return result as { message: string; data: PurchaseRecord };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['purchase'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      showToast(result?.message || 'Barang berhasil diterima.');
    },
    onError: (error) => {
      showToast(getErrorMessage(error), 'error');
    },
  });

  const createPurchaseMutation = useMutation({
    mutationFn: async (payload: CreatePurchasePayload) => {
      const response = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.message || 'Gagal menyimpan transaksi pembelian.');
      }
      return result as { message: string; data: PurchaseRecord };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setIsCreateOpen(false);
      setFormError(null);
      showToast('Transaksi pembelian berhasil dibuat.');
    },
    onError: (error) => {
      setFormError(getErrorMessage(error));
    },
  });

  const purchases = purchasesQuery.data?.data ?? [];
  const suppliers = suppliersQuery.data?.data ?? [];
  const products = productsQuery.data?.data ?? [];

  const filteredPurchases = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return purchases.filter((purchase) => {
      const matchesStatus = statusFilter === 'ALL' || purchase.status === statusFilter;
      if (!matchesStatus) return false;
      if (!query) return true;

      return (
        purchase.invoiceNumber.toLowerCase().includes(query) ||
        purchase.supplier?.name?.toLowerCase().includes(query) ||
        purchase.items?.some(
          (item) =>
            item.product?.name?.toLowerCase().includes(query) ||
            item.product?.sku?.toLowerCase().includes(query)
        )
      );
    });
  }, [purchases, searchQuery, statusFilter]);

  const pendingCount = purchases.filter(
    (purchase) => purchase.status === 'DRAFT' || purchase.status === 'ORDERED'
  ).length;

  const receivedTotal = purchases
    .filter((purchase) => purchase.status === 'RECEIVED')
    .reduce((sum, purchase) => sum + toNumber(purchase.totalAmount), 0);

  const draftTotal = useMemo(
    () =>
      draftItems.reduce(
        (total, item) => total + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0),
        0
      ),
    [draftItems]
  );

  const openCreateModal = () => {
    setInvoiceNumber(generateInvoiceNumber());
    setSupplierId(suppliers[0]?.id ?? '');
    setStatus('ORDERED');
    setNotes('');
    setPurchasedAt(getTodayDateInput());
    setDraftItems([createEmptyDraftItem()]);
    setFormError(null);
    setIsCreateOpen(true);
  };

  const closeCreateModal = () => {
    if (createPurchaseMutation.isPending) return;
    setIsCreateOpen(false);
    setFormError(null);
  };

  const updateDraftItem = (index: number, patch: Partial<DraftPurchaseItem>) => {
    setDraftItems((prev) =>
      prev.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
    );
  };

  const handleProductChange = (index: number, nextProductId: string) => {
    const product = products.find((item) => item.id === nextProductId);
    setDraftItems((prev) =>
      prev.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              productId: nextProductId,
              unitCost: product ? String(toNumber(product.costPrice)) : item.unitCost,
            }
          : item
      )
    );
  };

  const addDraftItem = () => {
    setDraftItems((prev) => [...prev, createEmptyDraftItem()]);
  };

  const removeDraftItem = (index: number) => {
    setDraftItems((prev) =>
      prev.length === 1 ? prev : prev.filter((_, itemIndex) => itemIndex !== index)
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!invoiceNumber.trim()) {
      setFormError('Nomor invoice wajib diisi.');
      return;
    }
    if (!supplierId) {
      setFormError('Supplier wajib dipilih.');
      return;
    }
    if (!purchasedAt) {
      setFormError('Tanggal pembelian wajib diisi.');
      return;
    }

    const items = draftItems
      .filter((item) => item.productId)
      .map((item) => ({
        productId: item.productId,
        quantity: Number(item.quantity),
        unitCost: Number(item.unitCost),
      }));

    if (items.length === 0) {
      setFormError('Tambahkan minimal satu item pembelian.');
      return;
    }
    if (items.some((item) => !Number.isInteger(item.quantity) || item.quantity <= 0)) {
      setFormError('Jumlah item harus bilangan bulat minimal 1.');
      return;
    }
    if (items.some((item) => !Number.isFinite(item.unitCost) || item.unitCost < 0)) {
      setFormError('Harga satuan tidak valid.');
      return;
    }

    createPurchaseMutation.mutate({
      invoiceNumber: invoiceNumber.trim(),
      supplierId,
      status,
      notes: notes.trim() || null,
      purchasedAt: new Date(`${purchasedAt}T00:00:00`).toISOString(),
      items,
    });
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 font-sans text-slate-800 p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 lg:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <ShoppingBag className="w-6 h-6 text-indigo-600" />
            Purchasing dan Penerimaan Stok
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola riwayat pembelian dari supplier. Transaksi baru akan tersimpan melalui API purchases.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Transaksi
        </button>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 p-4 rounded-2xl text-xs shadow-xs border ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2.5 font-medium">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-500 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Menunggu Proses
            </p>
            <p className="text-lg font-bold text-amber-600 mt-1">{pendingCount} Transaksi</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Draft atau masih dipesan</p>
          </div>
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl border border-amber-100">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Barang Diterima
            </p>
            <p className="text-lg font-bold text-slate-900 font-mono mt-1">
              {formatCurrency(receivedTotal)}
            </p>
            <p className="text-[11px] text-emerald-600 mt-0.5">
              Total pembelian berstatus diterima
            </p>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100">
            <PackageCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Total Dokumen
            </p>
            <p className="text-lg font-bold text-slate-900 mt-1">
              {purchases.length} Transaksi
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Seluruh riwayat pembelian</p>
          </div>
          <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100">
            <Building2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari No. Invoice, Supplier, atau Produk..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-8 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            Status:
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | PurchaseStatus)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="ALL">Semua Status</option>
            <option value="DRAFT">Draft</option>
            <option value="ORDERED">Dipesan</option>
            <option value="RECEIVED">Diterima</option>
            <option value="CANCELLED">Dibatalkan</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex-1">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Riwayat Pembelian
          </h3>
          <span className="text-xs text-slate-500 font-mono">
            Menampilkan <strong className="text-slate-800">{filteredPurchases.length}</strong> dari{' '}
            <strong className="text-slate-800">{purchases.length}</strong> transaksi
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="p-4">No. Invoice dan Tanggal</th>
                <th className="p-4">Supplier</th>
                <th className="p-4">Item Pembelian</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Total Nilai</th>
                <th className="p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchasesQuery.isPending ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-slate-500">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                      Memuat riwayat pembelian...
                    </span>
                  </td>
                </tr>
              ) : purchasesQuery.isError ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-red-600">
                    <div className="flex flex-col items-center gap-2">
                      <AlertCircle className="w-5 h-5" />
                      <span>{getErrorMessage(purchasesQuery.error)}</span>
                      <button
                        type="button"
                        onClick={() => purchasesQuery.refetch()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Coba Lagi
                      </button>
                    </div>
                  </td>
                </tr>
              ) : filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-slate-400">
                    Tidak ada transaksi pembelian yang sesuai.
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((purchase) => (
                  <tr key={purchase.id} className="hover:bg-slate-50/60 transition-colors align-top">
                    <td className="p-4 font-mono whitespace-nowrap">
                      <div className="font-bold text-slate-800">{purchase.invoiceNumber}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {formatDate(purchase.purchasedAt)}
                      </div>
                    </td>

                    <td className="p-4 space-y-1.5">
                      <div className="font-bold text-slate-900">
                        {purchase.supplier?.name ?? '-'}
                      </div>
                      {purchase.supplier?.phone && (
                        <div className="text-[11px] text-slate-400">{purchase.supplier.phone}</div>
                      )}
                    </td>

                    <td className="p-4 space-y-1.5 min-w-[220px]">
                      {purchase.items.slice(0, 2).map((item) => (
                        <div key={item.id} className="flex items-center gap-2 text-slate-600">
                          <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                            {item.quantity} x
                          </span>
                          <span>{item.product?.name ?? 'Produk'}</span>
                        </div>
                      ))}
                      {purchase.items.length > 2 && (
                        <div className="text-[11px] text-slate-400">
                          +{purchase.items.length - 2} item lainnya
                        </div>
                      )}
                    </td>

                    <td className="p-4 whitespace-nowrap">
                      <StatusBadge status={purchase.status} />
                    </td>

                    <td className="p-4 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                      {formatCurrency(purchase.totalAmount)}
                    </td>

                    <td className="p-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {(purchase.status === 'DRAFT' || purchase.status === 'ORDERED') && (
                          <button
                            type="button"
                            onClick={() => acceptPurchaseMutation.mutate(purchase.id)}
                            disabled={
                              acceptPurchaseMutation.isPending || currentUserQuery.isPending
                            }
                            title="Tandai barang diterima"
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {acceptPurchaseMutation.isPending &&
                            acceptPurchaseMutation.variables === purchase.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <PackageCheck className="w-3.5 h-3.5" />
                            )}
                            Barang Diterima
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedPurchaseId(purchase.id)}
                          title="Lihat Detail Pembelian"
                          className="p-2 text-slate-500 hover:text-indigo-600 bg-slate-100 hover:bg-indigo-50 rounded-xl transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-4xl my-8 overflow-hidden">
            <form onSubmit={handleSubmit}>
              <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Tambah Transaksi Pembelian</h3>
                  <p className="text-[11px] text-slate-500">
                    Lengkapi data pembelian dan item yang dibeli.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeCreateModal}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 lg:p-5 space-y-5 text-xs max-h-[70vh] overflow-y-auto">
                {formError && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="font-semibold text-slate-700">No. Invoice</span>
                    <input
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                      placeholder="PO-YYYYMMDD-XXXX"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="font-semibold text-slate-700">Tanggal Pembelian</span>
                    <input
                      type="date"
                      value={purchasedAt}
                      onChange={(e) => setPurchasedAt(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="font-semibold text-slate-700">Supplier</span>
                    <select
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value)}
                      disabled={suppliersQuery.isPending}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white disabled:text-slate-400"
                    >
                      <option value="">
                        {suppliersQuery.isPending ? 'Memuat supplier...' : 'Pilih supplier...'}
                      </option>
                      {suppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </option>
                      ))}
                    </select>
                    {suppliersQuery.isError && (
                      <span className="text-red-600">{getErrorMessage(suppliersQuery.error)}</span>
                    )}
                  </label>

                  <label className="space-y-1.5">
                    <span className="font-semibold text-slate-700">Status</span>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as PurchaseStatus)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    >
                      {CREATE_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="space-y-1.5 block">
                  <span className="font-semibold text-slate-700">Catatan</span>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    placeholder="Catatan tambahan (opsional)"
                  />
                </label>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-bold text-slate-800">Item Pembelian</h4>
                    <button
                      type="button"
                      onClick={addDraftItem}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Item
                    </button>
                  </div>

                  <div className="space-y-3">
                    {draftItems.map((item, index) => (
                      <div
                        key={item.key}
                        className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl"
                      >
                        <label className="md:col-span-5 space-y-1.5">
                          <span className="font-semibold text-slate-600">Produk</span>
                          <select
                            value={item.productId}
                            onChange={(e) => handleProductChange(index, e.target.value)}
                            disabled={productsQuery.isPending}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:text-slate-400"
                          >
                            <option value="">
                              {productsQuery.isPending ? 'Memuat produk...' : 'Pilih produk...'}
                            </option>
                            {products.map((product) => (
                              <option key={product.id} value={product.id}>
                                {product.name} ({product.sku}) - stok {product.stock}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="md:col-span-2 space-y-1.5">
                          <span className="font-semibold text-slate-600">Qty</span>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={item.quantity}
                            onChange={(e) =>
                              updateDraftItem(index, { quantity: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </label>

                        <label className="md:col-span-3 space-y-1.5">
                          <span className="font-semibold text-slate-600">Harga Satuan</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitCost}
                            onChange={(e) =>
                              updateDraftItem(index, { unitCost: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </label>

                        <div className="md:col-span-2 flex flex-col justify-between gap-2">
                          <div>
                            <span className="font-semibold text-slate-600 block">Subtotal</span>
                            <span className="font-mono font-bold text-slate-800">
                              {formatCurrency(
                                (Number(item.quantity) || 0) * (Number(item.unitCost) || 0)
                              )}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeDraftItem(index)}
                            disabled={draftItems.length === 1}
                            className="self-end p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            title="Hapus item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {productsQuery.isError && (
                    <p className="text-red-600 mt-2">{getErrorMessage(productsQuery.error)}</p>
                  )}
                  {!productsQuery.isPending &&
                    !productsQuery.isError &&
                    products.length === 0 && (
                      <p className="text-slate-500 mt-2">
                        Belum ada produk aktif yang bisa dipilih.
                      </p>
                    )}
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-xs text-slate-500">
                  Total Pembelian:{' '}
                  <span className="font-mono font-bold text-indigo-600 text-sm">
                    {formatCurrency(draftTotal)}
                  </span>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={closeCreateModal}
                    disabled={createPurchaseMutation.isPending}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl disabled:opacity-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={createPurchaseMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {createPurchaseMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {createPurchaseMutation.isPending ? 'Menyimpan...' : 'Simpan Pembelian'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedPurchaseId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Detail Transaksi Pembelian</h3>
                <p className="text-[11px] font-mono text-slate-500">
                  {detailQuery.data?.data.invoiceNumber ?? 'Memuat...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPurchaseId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 text-xs flex-1">
              {detailQuery.isPending ? (
                <div className="p-10 text-center text-slate-500">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    Memuat detail pembelian...
                  </span>
                </div>
              ) : detailQuery.isError ? (
                <div className="p-6 text-center text-red-600 space-y-2">
                  <AlertCircle className="w-5 h-5 mx-auto" />
                  <p>{getErrorMessage(detailQuery.error)}</p>
                  <button
                    type="button"
                    onClick={() => detailQuery.refetch()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Coba Lagi
                  </button>
                </div>
              ) : (
                detailQuery.data && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                      <div>
                        <span className="text-slate-400 block">Supplier</span>
                        <span className="font-bold text-slate-800">
                          {detailQuery.data.data.supplier?.name ?? '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Status</span>
                        <StatusBadge status={detailQuery.data.data.status} />
                      </div>
                      <div>
                        <span className="text-slate-400 block">Tanggal Pembelian</span>
                        <span className="font-bold text-slate-800">
                          {formatDate(detailQuery.data.data.purchasedAt)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">No. Invoice</span>
                        <span className="font-mono font-bold text-slate-800">
                          {detailQuery.data.data.invoiceNumber}
                        </span>
                      </div>
                    </div>

                    {detailQuery.data.data.notes && (
                      <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl text-amber-800">
                        <span className="font-semibold">Catatan: </span>
                        {detailQuery.data.data.notes}
                      </div>
                    )}

                    <div>
                      <p className="font-semibold text-slate-700 mb-2">Rincian Item Pembelian:</p>
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                        {detailQuery.data.data.items.map((item) => (
                          <div key={item.id} className="p-3 flex items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-slate-800">
                                {item.product?.name ?? 'Produk'}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400">
                                {item.product?.sku ?? '-'} - {item.quantity} x{' '}
                                {formatCurrency(item.unitCost)}
                              </p>
                            </div>
                            <span className="font-mono font-bold text-slate-800 whitespace-nowrap">
                              {formatCurrency(item.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="font-bold text-slate-600">Total Pembelian</span>
                      <span className="text-base font-mono font-bold text-indigo-600">
                        {formatCurrency(detailQuery.data.data.totalAmount)}
                      </span>
                    </div>
                  </>
                )
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedPurchaseId(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}