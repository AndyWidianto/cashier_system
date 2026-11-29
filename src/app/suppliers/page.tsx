'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Package,
  ArrowLeft,
  RefreshCw,
  X,
  AlertCircle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';

interface Supplier {
  id: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    purchases: number;
  };
}

interface SupplierFormData {
  name: string;
  phone: string;
  address: string;
}

interface SupplierPayload {
  name: string;
  phone: string | null;
  address: string | null;
}

const initialFormData: SupplierFormData = {
  name: '',
  phone: '',
  address: '',
};

export default function SuppliersPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [formData, setFormData] = useState<SupplierFormData>(initialFormData);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    data: suppliers = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<Supplier[]>({
    queryKey: ['suppliers', search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`/api/suppliers${params.toString() ? `?${params.toString()}` : ''}`);
      if (!res.ok) {
        let message = 'Gagal memuat data supplier';
        try {
          const body = await res.json();
          if (body?.message) message = body.message;
        } catch {
          // ignore invalid error body
        }
        throw new Error(message);
      }

      const json = await res.json();
      if (!Array.isArray(json?.data)) {
        throw new Error('Format respons data supplier tidak valid');
      }

      return json.data as Supplier[];
    },
  });

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingSupplier(null);
    setFormError(null);
  };

  const createMutation = useMutation({
    mutationFn: async (payload: SupplierPayload) => {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      let json: { message?: string; data?: Supplier } | null = null;
      try {
        json = await res.json();
      } catch {
        // ignore empty/invalid response body
      }

      if (!res.ok) {
        throw new Error(json?.message || 'Gagal menyimpan supplier');
      }

      return json?.data ?? null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setSuccessMessage('Supplier berhasil ditambahkan');
      closeModal();
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: SupplierPayload }) => {
      const res = await fetch(`/api/suppliers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      let json: { message?: string; data?: Supplier } | null = null;
      try {
        json = await res.json();
      } catch {
        // ignore empty/invalid response body
      }

      if (!res.ok) {
        throw new Error(json?.message || 'Gagal memperbarui supplier');
      }

      return json?.data ?? null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setSuccessMessage('Supplier berhasil diperbarui');
      closeModal();
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/suppliers/${id}`, {
        method: 'DELETE',
      });

      let json: { message?: string } | null = null;
      try {
        json = await res.json();
      } catch {
        // ignore empty/invalid response body
      }

      if (!res.ok) {
        throw new Error(json?.message || 'Gagal menghapus supplier');
      }

      return true;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setSuccessMessage('Supplier berhasil dihapus');
    },
    onError: (err: Error) => alert(err.message),
  });

  const openCreateModal = () => {
    setModalMode('create');
    setEditingSupplier(null);
    setFormData(initialFormData);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (supplier: Supplier) => {
    setModalMode('edit');
    setEditingSupplier(supplier);
    setFormData({
      name: supplier.name,
      phone: supplier.phone || '',
      address: supplier.address || '',
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.name.trim()) {
      setFormError('Nama supplier wajib diisi');
      return;
    }

    const payload: SupplierPayload = {
      name: formData.name.trim(),
      phone: formData.phone.trim() || null,
      address: formData.address.trim() || null,
    };

    if (modalMode === 'create') {
      createMutation.mutate(payload);
    } else if (editingSupplier) {
      updateMutation.mutate({ id: editingSupplier.id, payload });
    }
  };

  const handleDelete = (supplier: Supplier) => {
    if (confirm(`Apakah Anda yakin ingin menghapus supplier ${supplier.name}?`)) {
      deleteMutation.mutate(supplier.id);
    }
  };

  const formatDate = (value: string) => {
    return new Date(value).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className='min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8 space-y-6'>
      {/* Header */}
      <div className='flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm'>
        <div className='flex items-center gap-3'>
          <Link
            href='/'
            className='p-2.5 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors'
          >
            <ArrowLeft className='w-5 h-5' />
          </Link>
          <div>
            <h1 className='text-2xl font-bold text-slate-900 flex items-center gap-2'>
              <Package className='w-7 h-7 text-indigo-600' /> Manajemen Supplier
            </h1>
            <p className='text-xs text-slate-500 mt-0.5'>
              Kelola data supplier, kontak, dan riwayat pembelian
            </p>
          </div>
        </div>

        <button
          onClick={openCreateModal}
          className='flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-100 transition-all active:scale-95 cursor-pointer'
        >
          <Plus className='w-4 h-4' /> Tambah Supplier
        </button>
      </div>

      {successMessage && (
        <div className='flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700'>
          <span className='flex items-center gap-2'>
            <CheckCircle2 className='w-4 h-4' /> {successMessage}
          </span>
          <button
            onClick={() => setSuccessMessage(null)}
            className='rounded-lg p-1 text-emerald-600 hover:bg-emerald-100'
            aria-label='Tutup notifikasi'
          >
            <X className='w-4 h-4' />
          </button>
        </div>
      )}

      {/* Search */}
      <div className='bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between'>
        <div className='relative w-full sm:max-w-md'>
          <Search className='absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400' />
          <input
            type='text'
            placeholder='Cari nama, telepon, atau alamat supplier...'
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className='w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all'
          />
        </div>

        {search && (
          <button
            onClick={() => setSearch('')}
            className='text-xs text-indigo-600 hover:text-indigo-800 font-semibold px-3 py-2 rounded-lg hover:bg-indigo-50 transition-colors self-end sm:self-auto'
          >
            Reset Pencarian
          </button>
        )}
      </div>

      {/* Content */}
      <div className='bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden'>
        {isLoading ? (
          <div className='p-20 text-center flex flex-col items-center gap-3'>
            <Loader2 className='w-10 h-10 animate-spin text-indigo-600' />
            <p className='text-slate-500 font-medium'>Memuat data supplier...</p>
          </div>
        ) : isError ? (
          <div className='p-20 text-center flex flex-col items-center gap-3'>
            <AlertCircle className='w-10 h-10 text-rose-500' />
            <p className='text-rose-600 font-bold'>{(error as Error).message}</p>
            <button
              onClick={() => refetch()}
              className='text-sm text-indigo-600 hover:underline flex items-center gap-1 font-semibold cursor-pointer'
            >
              <RefreshCw className='w-4 h-4' /> Coba lagi
            </button>
          </div>
        ) : suppliers.length === 0 ? (
          <div className='p-20 text-center flex flex-col items-center gap-2'>
            <Package className='w-12 h-12 text-slate-300' />
            <h3 className='text-slate-700 font-bold'>Tidak ada supplier ditemukan</h3>
            <p className='text-slate-400 text-sm'>
              {search
                ? 'Coba ubah kata kunci pencarian supplier.'
                : 'Mulai dengan menambahkan supplier baru menggunakan tombol di atas.'}
            </p>
          </div>
        ) : (
          <div className='overflow-x-auto'>
            <table className='w-full text-left border-collapse'>
              <thead>
                <tr className='bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider'>
                  <th className='py-4 px-6'>Supplier</th>
                  <th className='py-4 px-6'>Kontak</th>
                  <th className='py-4 px-6'>Riwayat Pembelian</th>
                  <th className='py-4 px-6'>Dibuat</th>
                  <th className='py-4 px-6 text-right'>Aksi</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-slate-100'>
                {suppliers.map((supplier) => (
                  <tr key={supplier.id} className='hover:bg-slate-50/50 transition-colors group'>
                    <td className='py-4 px-6'>
                      <div className='font-bold text-slate-900'>{supplier.name}</div>
                      <div className='text-xs text-slate-500 mt-0.5 max-w-xs truncate'>
                        {supplier.address || 'Alamat belum diisi'}
                      </div>
                    </td>
                    <td className='py-4 px-6'>
                      <div className='text-sm text-slate-700 font-medium'>
                        {supplier.phone || '-'}
                      </div>
                    </td>
                    <td className='py-4 px-6'>
                      <span className='inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-semibold border border-indigo-100'>
                        <Package className='w-3 h-3' />
                        {supplier._count?.purchases ?? 0} pembelian
                      </span>
                    </td>
                    <td className='py-4 px-6 text-xs text-slate-500'>
                      {formatDate(supplier.createdAt)}
                    </td>
                    <td className='py-4 px-6 text-right'>
                      <div className='flex items-center justify-end gap-2'>
                        <button
                          onClick={() => openEditModal(supplier)}
                          className='p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all cursor-pointer'
                          title='Ubah Supplier'
                        >
                          <Edit2 className='w-4 h-4' />
                        </button>
                        <button
                          onClick={() => handleDelete(supplier)}
                          className='p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer'
                          title='Hapus Supplier'
                        >
                          <Trash2 className='w-4 h-4' />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className='fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200'>
          <div className='bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col'>
            <div className='p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50'>
              <div>
                <h3 className='text-lg font-bold text-slate-900'>
                  {modalMode === 'create' ? 'Tambah Supplier Baru' : 'Ubah Supplier'}
                </h3>
                <p className='text-xs text-slate-500 mt-0.5'>
                  Isi informasi supplier untuk disimpan dalam sistem
                </p>
              </div>
              <button
                onClick={closeModal}
                className='p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-all cursor-pointer'
                aria-label='Tutup modal'
              >
                <X className='w-5 h-5' />
              </button>
            </div>

            <form onSubmit={handleSubmit} className='p-6 overflow-y-auto space-y-4 flex-1'>
              {formError && (
                <div className='p-3 bg-rose-50 border border-rose-100 rounded-xl flex items-center gap-2 text-rose-600 text-xs font-medium'>
                  <AlertCircle className='w-4 h-4 shrink-0' /> {formError}
                </div>
              )}

              <div className='space-y-1.5'>
                <label className='text-xs font-bold text-slate-700 uppercase tracking-wider'>
                  Nama Supplier <span className='text-rose-500'>*</span>
                </label>
                <input
                  type='text'
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder='Contoh: PT Sumber Makmur'
                  className='w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all'
                />
              </div>

              <div className='space-y-1.5'>
                <label className='text-xs font-bold text-slate-700 uppercase tracking-wider'>
                  Nomor Telepon
                </label>
                <input
                  type='tel'
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder='Contoh: 081234567890'
                  className='w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all'
                />
              </div>

              <div className='space-y-1.5'>
                <label className='text-xs font-bold text-slate-700 uppercase tracking-wider'>
                  Alamat
                </label>
                <textarea
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder='Alamat lengkap supplier...'
                  rows={3}
                  className='w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all resize-none'
                />
              </div>

              <div className='flex items-center gap-3 pt-4 border-t border-slate-100'>
                <button
                  type='button'
                  onClick={closeModal}
                  className='flex-1 py-2.5 text-slate-700 font-bold text-sm bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer'
                >
                  Batal
                </button>
                <button
                  type='submit'
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className='flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-100 transition-all flex items-center justify-center gap-2 cursor-pointer'
                >
                  {(createMutation.isPending || updateMutation.isPending) && (
                    <Loader2 className='w-4 h-4 animate-spin' />
                  )}
                  {modalMode === 'create' ? 'Simpan Supplier' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
