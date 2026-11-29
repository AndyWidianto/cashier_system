'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  CreditCard,
  Download,
  Calendar,
  RefreshCw,
  FileText,
  PieChart as PieChartIcon,
  BarChart3,
  Percent,
  Layers,
  ArrowUpRight,
  AlertCircle
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils';

const formatRupiah = (value: number) => formatCurrency(value);
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { Button } from '@/components/ui/button';

interface ReportSummary {
  totalTransactions: number;
  totalRevenue: number;
  totalGrossSales: number;
  totalDiscount: number;
  totalTax: number;
  averageTransactionValue: number;
}

interface ReportFinancials {
  totalRevenue: number;
  totalCostOfGoods: number;
  grossProfit: number;
  profitMarginPercent: number;
}

interface PaymentMethodStat {
  method: string;
  count: number;
  amount: number;
}

interface TopProductStat {
  productId: string;
  productName: string;
  productSku: string;
  totalQuantity: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
}

interface CategoryStat {
  categoryId: string;
  categoryName: string;
  totalQuantity: number;
  totalRevenue: number;
}

interface ReportData {
  summary: ReportSummary;
  financials: ReportFinancials;
  paymentMethods: PaymentMethodStat[];
  topProducts: TopProductStat[];
  categoryPerformance: CategoryStat[];
}

const CHART_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Tunai',
  BANK_TRANSFER: 'Transfer Bank',
  QRIS: 'QRIS',
  DEBIT_CARD: 'Kartu Debit',
};

export default function ReportsPage() {
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<ReportData>({
    queryKey: ['reports', { startDate, endDate }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const res = await fetch(`/api/reports?${params.toString()}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Gagal mengambil data laporan');
      }
      const json = await res.json();
      return json.data;
    },
  });

  const setPresetDate = (type: 'today' | '7days' | '30days' | 'thisMonth' | 'all') => {
    const now = new Date();
    const formatDate = (d: Date) => d.toISOString().split('T')[0];

    if (type === 'today') {
      const todayStr = formatDate(now);
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (type === '7days') {
      const past = new Date();
      past.setDate(now.getDate() - 7);
      setStartDate(formatDate(past));
      setEndDate(formatDate(now));
    } else if (type === '30days') {
      const past = new Date();
      past.setDate(now.getDate() - 30);
      setStartDate(formatDate(past));
      setEndDate(formatDate(now));
    } else if (type === 'thisMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(formatDate(firstDay));
      setEndDate(formatDate(now));
    } else if (type === 'all') {
      setStartDate('');
      setEndDate('');
    }
  };

  const handleExportCSV = () => {
    if (!data) return;

    const lines: string[] = [];
    lines.push('LAPORAN PENJUALAN DAN KEUANGAN');
    lines.push(`Periode: ${startDate || 'Awal'} s/d ${endDate || 'Sekarang'}`);
    lines.push(`Tanggal Ekspor: ${new Date().toLocaleString('id-ID')}`);
    lines.push('');

    lines.push('--- RINGKASAN KEUANGAN ---');
    lines.push('Metrik,Nilai');
    lines.push(`Total Pendapatan Bersih (Nett),${data.financials.totalRevenue}`);
    lines.push(`Total Penjualan Kotor,${data.summary.totalGrossSales}`);
    lines.push(`Total Diskon,${data.summary.totalDiscount}`);
    lines.push(`Total Pajak,${data.summary.totalTax}`);
    lines.push(`Harga Pokok Penjualan (HPP),${data.financials.totalCostOfGoods}`);
    lines.push(`Laba Kotor,${data.financials.grossProfit}`);
    lines.push(`Margin Laba (%),${data.financials.profitMarginPercent.toFixed(2)}%`);
    lines.push(`Total Transaksi,${data.summary.totalTransactions}`);
    lines.push(`Rata-rata Transaksi,${Math.round(data.summary.averageTransactionValue)}`);
    lines.push('');

    lines.push('--- PERFORMANSA PRODUK ---');
    lines.push('Nama Produk,SKU,Jumlah Terjual,Total Omset,Total HPP,Total Laba');
    data.topProducts.forEach((p) => {
      lines.push(
        `"${p.productName.replace(/"/g, '""')}","${p.productSku}",${p.totalQuantity},${p.totalRevenue},${p.totalCost},${p.totalProfit}`
      );
    });
    lines.push('');

    lines.push('--- PERFORMANSA KATEGORI ---');
    lines.push('Nama Kategori,Jumlah Terjual,Total Pendapatan');
    data.categoryPerformance.forEach((c) => {
      lines.push(`"${c.categoryName.replace(/"/g, '""')}",${c.totalQuantity},${c.totalRevenue}`);
    });
    lines.push('');

    lines.push('--- METODE PEMBAYARAN ---');
    lines.push('Metode Pembayaran,Jumlah Transaksi,Total Nominal');
    data.paymentMethods.forEach((pm) => {
      const label = PAYMENT_METHOD_LABELS[pm.method] || pm.method;
      lines.push(`"${label}",${pm.count},${pm.amount}`);
    });

    const csvString = lines.join('\n');
    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Laporan_Penjualan_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const paymentChartData = data?.paymentMethods.map((pm) => ({
    name: PAYMENT_METHOD_LABELS[pm.method] || pm.method,
    value: pm.amount,
    count: pm.count,
  })) || [];

  const categoryChartData = data?.categoryPerformance.map((c) => ({
    name: c.categoryName,
    revenue: c.totalRevenue,
    qty: c.totalQuantity,
  })) || [];

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 font-sans text-slate-800 p-4 lg:p-6 space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-7 h-7 text-indigo-600" /> Laporan & Analitik
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pantau performa penjualan, margin keuangan, dan statistik produk secara real-time
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50 active:scale-95 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} /> Segarkan
          </button>
          <button
            onClick={handleExportCSV}
            disabled={!data || isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50 active:scale-95 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Ekspor CSV
          </button>
        </div>
      </div>

      {/* Date Filter & Presets */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
          <Calendar className="w-4 h-4 text-indigo-600" />
          Filter Rentang Tanggal
        </div>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-500">Dari:</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-500">Sampai:</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>
            {(startDate || endDate) && (
              <button
                onClick={() => setPresetDate('all')}
                className="text-xs font-medium text-slate-500 hover:text-indigo-600 hover:underline px-2 py-1 transition-colors cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Preset:</span>
            {['today', '7days', '30days', 'thisMonth', 'all'].map((preset) => {
              const labels: Record<string, string> = {
                today: 'Hari Ini',
                '7days': '7 Hari',
                '30days': '30 Hari',
                thisMonth: 'Bulan Ini',
                all: 'Semua'
              };
              return (
                <button
                  key={preset}
                  onClick={() => setPresetDate(preset as any)}
                  className="px-3 py-1.5 text-[11px] font-semibold bg-white text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all active:scale-95 cursor-pointer"
                >
                  {labels[preset]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Error State */}
      {isError && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex items-center justify-between text-destructive text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-5 shrink-0" />
            <span>{error?.message || 'Gagal memuat data laporan.'}</span>
          </div>
          <Button variant="outline" size="xs" onClick={() => refetch()}>
            Coba Lagi
          </Button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white rounded-xl p-6 border border-slate-200 space-y-3 shadow-xs">
                <div className="h-3 bg-slate-100 rounded w-1/2"></div>
                <div className="h-6 bg-slate-100 rounded w-3/4"></div>
                <div className="h-3 bg-slate-100 rounded w-1/4"></div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl h-80 border border-slate-200 shadow-xs" />
            <div className="bg-white rounded-xl h-80 border border-slate-200 shadow-xs" />
          </div>
        </div>
      )}

      {/* Content when data is loaded */}
      {!isLoading && data && (
        <>
          {/* Key Metric Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Revenue */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Pendapatan</p>
                <p className="text-xl font-extrabold text-slate-900">{formatRupiah(data.financials.totalRevenue)}</p>
                <p className="text-[10px] text-slate-400 font-medium">Kotor: {formatRupiah(data.summary.totalGrossSales)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>

            {/* Gross Profit & Margin */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Laba Kotor</p>
                <p className="text-xl font-extrabold text-slate-900">{formatRupiah(data.financials.grossProfit)}</p>
                <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                  <Percent className="w-3 h-3" />
                  <span>{data.financials.profitMarginPercent.toFixed(1)}% Margin</span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            {/* Total Transactions */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Transaksi</p>
                <p className="text-xl font-extrabold text-slate-900">{data.summary.totalTransactions.toLocaleString('id-ID')}</p>
                <p className="text-[10px] text-slate-400 font-medium">Rata-rata: {formatRupiah(data.summary.averageTransactionValue)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                <ShoppingBag className="w-5 h-5" />
              </div>
            </div>

            {/* HPP (Cost of Goods) */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total HPP (Modal)</p>
                <p className="text-xl font-extrabold text-slate-900">{formatRupiah(data.financials.totalCostOfGoods)}</p>
                <p className="text-[10px] text-slate-400 font-medium">Diskon: {formatRupiah(data.summary.totalDiscount)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Visual Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Category Performance Chart */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col">
              <div className="flex items-center justify-between mb-6 p-2 bg-slate-50/50 rounded-lg border border-slate-100">
                <div className="flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-600" />
                  <h2 className="text-sm font-bold text-slate-900">Omset Berdasarkan Kategori</h2>
                </div>
                <span className="text-[10px] text-slate-500 font-medium bg-white px-2 py-0.5 rounded border border-slate-100 uppercase tracking-tighter">Penjualan</span>
              </div>
              <div className="h-72 w-full mt-2">
                {categoryChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryChartData} margin={{ top: 10, right: 10, left: 0, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11 }}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                      />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v) => formatRupiah(Number(v))}
                      />
                      <Tooltip
                        formatter={(val: any) => [formatRupiah(Number(val) || 0), 'Omset']}
                        contentStyle={{
                          backgroundColor: 'var(--color-card, #ffffff)',
                          borderColor: 'var(--color-border, #e2e8f0)',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="revenue" fill="#6366f1" radius={[4, 4, 0, 0]} name="Omset" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    Belum ada data penjualan pada periode ini.
                  </div>
                )}
              </div>
            </div>

            {/* Payment Method Chart */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col">
              <div className="flex items-center justify-between mb-6 p-2 bg-slate-50/50 rounded-lg border border-slate-100">
                <div className="flex items-center gap-2">
                  <PieChartIcon className="w-5 h-5 text-emerald-600" />
                  <h2 className="text-sm font-bold text-slate-900">Distribusi Pembayaran</h2>
                </div>
                <span className="text-[10px] text-slate-500 font-medium bg-white px-2 py-0.5 rounded border border-slate-100 uppercase tracking-tighter">Metode</span>
              </div>
              <div className="h-72 w-full mt-2 flex items-center justify-center">
                {paymentChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        innerRadius={45}
                        paddingAngle={4}
                        label={({ name, percent }: any) => `${name} (${((percent || 0) * 100).toFixed(0)}%)`}
                      >
                        {paymentChartData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any) => [formatRupiah(Number(val) || 0), 'Total']}
                        contentStyle={{
                          backgroundColor: 'var(--color-card, #ffffff)',
                          borderColor: 'var(--color-border, #e2e8f0)',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="text-xs text-muted-foreground">
                    Belum ada data transaksi pada periode ini.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Financial Breakdown Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {/* Header */}
            <div className="p-4 lg:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Rincian Laporan Keuangan</h2>
                  <p className="text-[11px] text-slate-500">
                    Ringkasan arus penjualan, potongan, pajak, dan laba kotor
                  </p>
                </div>
              </div>
            </div>

            {/* Rows */}
            <div className="p-4 space-y-2 text-xs">
              {/* Penjualan Kotor */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-3.5 py-3 rounded-xl hover:bg-slate-50 transition-colors">
                <div>
                  <div className="font-semibold text-slate-800">Penjualan Kotor (Gross Sales)</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Total sebelum diskon &amp; pajak
                  </div>
                </div>
                <div className="font-mono font-bold text-slate-900 sm:text-right">
                  {formatRupiah(data.summary.totalGrossSales)}
                </div>
              </div>

              {/* Diskon */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-3.5 py-3 rounded-xl hover:bg-slate-50 transition-colors">
                <div>
                  <div className="font-semibold text-slate-800 flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-mono font-bold">
                      -
                    </span>
                    <span>Total Diskon</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 pl-7">
                    Potongan harga produk/transaksi
                  </div>
                </div>
                <div className="font-mono font-bold text-rose-700 sm:text-right">
                  -{formatRupiah(data.summary.totalDiscount)}
                </div>
              </div>

              {/* Pajak */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-3.5 py-3 rounded-xl hover:bg-slate-50 transition-colors">
                <div>
                  <div className="font-semibold text-slate-800 flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono font-bold">
                      +
                    </span>
                    <span>Total Pajak</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 pl-7">
                    Pajak yang dikumpulkan
                  </div>
                </div>
                <div className="font-mono font-bold text-amber-800 sm:text-right">
                  +{formatRupiah(data.summary.totalTax)}
                </div>
              </div>

              {/* Subtotal: Pendapatan Bersih */}
              <div className="my-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80">
                <div>
                  <div className="font-bold text-indigo-950 flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-indigo-600 text-white font-mono font-bold">
                      =
                    </span>
                    <span>Pendapatan Bersih (Net Revenue)</span>
                  </div>
                  <div className="text-[11px] text-indigo-700 mt-0.5 pl-7">
                    Total penerimaan bersih
                  </div>
                </div>
                <div className="font-mono font-bold text-indigo-950 sm:text-right">
                  {formatRupiah(data.financials.totalRevenue)}
                </div>
              </div>

              {/* HPP */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-3.5 py-3 rounded-xl hover:bg-slate-50 transition-colors">
                <div>
                  <div className="font-semibold text-slate-800 flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-mono font-bold">
                      -
                    </span>
                    <span>HPP (Harga Pokok Penjualan)</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 pl-7">
                    Total biaya modal produk terjual
                  </div>
                </div>
                <div className="font-mono font-bold text-rose-700 sm:text-right">
                  -{formatRupiah(data.financials.totalCostOfGoods)}
                </div>
              </div>

              {/* Laba Kotor */}
              <div className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-4 rounded-xl bg-emerald-50/80 border border-emerald-200">
                <div>
                  <div className="font-bold text-emerald-950 flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-600 text-white font-mono font-bold">
                      =
                    </span>
                    <span>Laba Kotor (Gross Profit)</span>
                    <ArrowUpRight className="w-4 h-4 text-emerald-600 shrink-0" />
                  </div>
                  <div className="text-[11px] text-emerald-800 mt-0.5 pl-7">
                    Margin Profit:{' '}
                    <span className="font-mono font-semibold">
                      {data.financials.profitMarginPercent.toFixed(2)}%
                    </span>
                  </div>
                </div>
                <div className="font-mono text-sm font-bold text-emerald-900 sm:text-right">
                  {formatRupiah(data.financials.grossProfit)}
                </div>
              </div>
            </div>
          </div>

          {/* Top Selling Products Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">Performa Produk Terlaris</h2>
              </div>
              <span className="bg-indigo-100 text-indigo-700 font-semibold text-[10px] px-2 py-0.5 rounded-full">
                {data.topProducts.length} Item
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Produk</th>
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4 text-center">Terjual</th>
                    <th className="py-3 px-4 text-right">Total Omset</th>
                    <th className="py-3 px-4 text-right">Total HPP</th>
                    <th className="py-3 px-4 text-right">Laba bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-foreground">
                  {data.topProducts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-muted-foreground">
                        Tidak ada data produk pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    data.topProducts.map((p, idx) => (
                      <tr key={p.productId || idx} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4 font-medium text-foreground">{p.productName}</td>
                        <td className="py-3 px-4 text-xs font-mono text-muted-foreground">{p.productSku || '-'}</td>
                        <td className="py-3 px-4 text-center font-semibold text-indigo-600 dark:text-indigo-400">
                          {p.totalQuantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">{formatRupiah(p.totalRevenue)}</td>
                        <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                          {formatRupiah(p.totalCost)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatRupiah(p.totalProfit)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Category & Payment Breakdown Grids */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-12">
            {/* Category breakdown */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  <h2 className="text-sm font-bold text-slate-900">Penjualan Kategori</h2>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4 text-center">Terjual</th>
                      <th className="py-3 px-4 text-right">Total Omset</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-foreground">
                    {data.categoryPerformance.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-4 text-center text-xs text-muted-foreground">
                          Belum ada data kategori.
                        </td>
                      </tr>
                    ) : (
                      data.categoryPerformance.map((c) => (
                        <tr key={c.categoryId} className="hover:bg-muted/20">
                          <td className="py-3 px-4 font-medium">{c.categoryName}</td>
                          <td className="py-3 px-4 text-center text-muted-foreground">{c.totalQuantity} item</td>
                          <td className="py-3 px-4 text-right font-mono font-medium">
                            {formatRupiah(c.totalRevenue)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payment method breakdown */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-indigo-600" />
                  <h2 className="text-sm font-bold text-slate-900">Metode Pembayaran</h2>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Metode</th>
                      <th className="py-3 px-4 text-center">Jumlah Transaksi</th>
                      <th className="py-3 px-4 text-right">Total Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-foreground">
                    {data.paymentMethods.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-4 text-center text-xs text-muted-foreground">
                          Belum ada data pembayaran.
                        </td>
                      </tr>
                    ) : (
                      data.paymentMethods.map((pm) => (
                        <tr key={pm.method} className="hover:bg-muted/20">
                          <td className="py-3 px-4 font-medium">
                            {PAYMENT_METHOD_LABELS[pm.method] || pm.method}
                          </td>
                          <td className="py-3 px-4 text-center text-muted-foreground">{pm.count}x</td>
                          <td className="py-3 px-4 text-right font-mono font-medium">
                            {formatRupiah(pm.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
