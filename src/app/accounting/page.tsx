"use client";
import React, { useState, useEffect, useCallback } from 'react';
import {
  BookOpen,
  RefreshCw,
  Search,
  X,
  Plus,
  Filter,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';

// Tipe data yang menyesuaikan response dari GET /api/journals
interface JournalLineItem {
  id: string;
  description: string | null;
  debit: string | number;
  credit: string | number;
  account: {
    id: string;
    code: string;
    name: string;
    type: string;
    normalBalance: string;
  };
}

interface JournalEntryItem {
  id: string;
  entryNumber: string;
  date: string;
  description: string;
  status: 'DRAFT' | 'POSTED' | 'VOID';
  referenceType: string | null;
  referenceId: string | null;
  totalDebit: number;
  totalCredit: number;
  lines: JournalLineItem[];
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export default function AccountingPage() {
  const [journals, setJournals] = useState<JournalEntryItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // State filter & pencarian
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const limit = 10;

  // State Modal Tambah Jurnal Manual (Opsional)
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Debounce input pencarian agar tidak spam request ke API setiap ketikan
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1); // Reset ke halaman 1 setiap kali keyword pencarian berubah
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fungsi ambil data dari API
  const fetchJournals = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(limit),
      });

      if (debouncedSearch) {
        params.append('search', debouncedSearch);
      }

      if (filterType !== 'ALL') {
        params.append('referenceType', filterType);
      }

      // Sesuaikan URL endpoint jika path API-mu berbeda
      const response = await fetch(`/api/journals?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Gagal memuat data jurnal');
      }

      setJournals(result.data || []);
      if (result.pagination) {
        setPagination(result.pagination);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Terjadi kesalahan saat mengambil data');
      setJournals([]);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, limit, debouncedSearch, filterType]);

  // Jalankan fetch setiap kali parameter berubah
  useEffect(() => {
    fetchJournals();
  }, [fetchJournals]);

  const handleFilterChange = (newFilter: string) => {
    setFilterType(newFilter);
    setCurrentPage(1); // Reset halaman ke 1 saat ganti filter
  };

  const formatCurrency = (val: number | string) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(num);
  };

  const formatDate = (isoString: string) => {
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(isoString));
    } catch {
      return isoString;
    }
  };

  // Helper untuk menghasilkan daftar nomor halaman (misal: [1, 2, 3, '...', 10])
  const getPageNumbers = () => {
    const { page, totalPages } = pagination;
    const pages: (number | string)[] = [];

    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (page <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages);
      } else if (page >= totalPages - 2) {
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', page - 1, page, page + 1, '...', totalPages);
      }
    }
    return pages;
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 font-sans text-slate-800 p-4 lg:p-6 space-y-6">
      
      {/* HEADER BAR */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 lg:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-indigo-600" /> Jurnal Akuntansi & Buku Besar
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pencatatan otomatis <em>double-entry bookkeeping</em> dari setiap transaksi POS, stok awal, dan mutasi barang.
          </p>
        </div>
        
        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          {/* <button
            onClick={() => setIsModalOpen(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Buat Jurnal Manual
          </button> */}
          <button
            onClick={fetchJournals}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} /> Sinkronisasi
          </button>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari No. Jurnal atau Keterangan..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-8 py-2.5 bg-slate-50/50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Sumber:
          </span>
          <select
            value={filterType}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="ALL">Semua Transaksi</option>
            <option value="TRANSACTION">Penjualan POS</option>
            <option value="PRODUCT_INITIAL">Stok Awal Produk</option>
            <option value="STOCK_MOVEMENT">Mutasi / Opname Stok</option>
            <option value="MANUAL">Jurnal Manual</option>
          </select>
        </div>
      </div>

      {/* ERROR ALERT (Jika fetch gagal) */}
      {errorMsg && (
        <div className="flex items-center gap-2.5 p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TABLE / LIST OF JOURNALS */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex-1 flex flex-col justify-between">
        <div>
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Daftar Riwayat Jurnal Umum
            </h3>
            <span className="text-xs text-slate-500 font-mono">
              Total: <strong className="text-slate-800">{pagination.total}</strong> Entri
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 uppercase font-semibold border-b border-slate-200">
                <tr>
                  <th className="p-4">Tanggal & No. Jurnal</th>
                  <th className="p-4">Keterangan & Rincian Akun</th>
                  <th className="p-4 text-right">Debit (Rp)</th>
                  <th className="p-4 text-right">Kredit (Rp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  // Skeleton / Loading Row
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="p-4 space-y-2">
                        <div className="h-3.5 w-28 bg-slate-200 rounded" />
                        <div className="h-3 w-20 bg-slate-100 rounded" />
                      </td>
                      <td className="p-4 space-y-2">
                        <div className="h-4 w-64 bg-slate-200 rounded" />
                        <div className="h-3 w-48 bg-slate-100 rounded" />
                        <div className="h-3 w-44 bg-slate-100 rounded ml-6" />
                      </td>
                      <td className="p-4">
                        <div className="h-3.5 w-20 bg-slate-200 rounded ml-auto" />
                      </td>
                      <td className="p-4">
                        <div className="h-3.5 w-20 bg-slate-200 rounded ml-auto mt-6" />
                      </td>
                    </tr>
                  ))
                ) : journals.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-10 text-center text-slate-400">
                      Tidak ada data jurnal yang ditemukan.
                    </td>
                  </tr>
                ) : (
                  journals.map((journal) => (
                    <tr key={journal.id} className="hover:bg-slate-50/60 transition-colors align-top">
                      {/* Kolom Tanggal & No. Jurnal */}
                      <td className="p-4 font-mono text-slate-500 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{journal.entryNumber}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {formatDate(journal.date)}
                        </div>
                        {journal.referenceType && (
                          <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-sans font-semibold bg-indigo-50 text-indigo-600 rounded-md border border-indigo-100">
                            {journal.referenceType}
                          </span>
                        )}
                      </td>

                      {/* Kolom Akun Debit & Kredit */}
                      <td className="p-4 space-y-1.5">
                        <div className="font-bold text-slate-900 mb-1.5">{journal.description}</div>
                        {journal.lines.map((line) => {
                          const isDebit = Number(line.debit) > 0;
                          return (
                            <div
                              key={line.id}
                              className={`flex items-center gap-2 text-xs h-6 ${
                                isDebit ? 'pl-0' : 'pl-6 text-slate-600'
                              }`}
                            >
                              <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                                {line.account.code}
                              </span>
                              <span className={isDebit ? 'font-medium text-slate-800' : 'text-slate-600'}>
                                {line.account.name}
                              </span>
                            </div>
                          );
                        })}
                      </td>

                      {/* Kolom Nilai Debit */}
                      <td className="p-4 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                        <div className="h-5 mb-1.5" /> {/* Spacer sejajar dengan judul description */}
                        {journal.lines.map((line) => {
                          const debitVal = Number(line.debit);
                          return (
                            <div
                              key={line.id}
                              className={`h-6 flex items-center justify-end ${
                                debitVal > 0 ? 'text-slate-800' : 'text-transparent select-none'
                              }`}
                            >
                              {debitVal > 0 ? formatCurrency(debitVal) : '-'}
                            </div>
                          );
                        })}
                      </td>

                      {/* Kolom Nilai Kredit */}
                      <td className="p-4 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                        <div className="h-5 mb-1.5" /> {/* Spacer sejajar dengan judul description */}
                        {journal.lines.map((line) => {
                          const creditVal = Number(line.credit);
                          return (
                            <div
                              key={line.id}
                              className={`h-6 flex items-center justify-end ${
                                creditVal > 0 ? 'text-slate-800' : 'text-transparent select-none'
                              }`}
                            >
                              {creditVal > 0 ? formatCurrency(creditVal) : '-'}
                            </div>
                          );
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* PAGINATION BAR */}
        {!isLoading && pagination.total > 0 && (
          <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="text-slate-500">
              Menampilkan{' '}
              <span className="font-semibold text-slate-800">
                {(pagination.page - 1) * pagination.limit + 1}
              </span>{' '}
              –{' '}
              <span className="font-semibold text-slate-800">
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </span>{' '}
              dari <span className="font-semibold text-slate-800">{pagination.total}</span> entri
            </div>

            <div className="flex items-center gap-1.5">
              {/* Tombol Previous */}
              <button
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={pagination.page <= 1}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
              </button>

              {/* Nomor Halaman */}
              <div className="hidden sm:flex items-center gap-1">
                {getPageNumbers().map((pageItem, index) =>
                  pageItem === '...' ? (
                    <span key={`ellipsis-${index}`} className="px-2 py-1 text-slate-400">
                      ...
                    </span>
                  ) : (
                    <button
                      key={pageItem}
                      onClick={() => setCurrentPage(Number(pageItem))}
                      className={`min-w-8 px-2.5 py-1.5 rounded-lg font-mono font-semibold transition-colors cursor-pointer ${
                        pagination.page === pageItem
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {pageItem}
                    </button>
                  )
                )}
              </div>

              {/* Info Halaman Mobile */}
              <span className="sm:hidden px-2 font-mono text-slate-600">
                {pagination.page} / {pagination.totalPages}
              </span>

              {/* Tombol Next */}
              <button
                onClick={() => setCurrentPage((prev) => Math.min(pagination.totalPages, prev + 1))}
                disabled={pagination.page >= pagination.totalPages}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                Berikutnya <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}