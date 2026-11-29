import { prisma } from '@/lib/prisma';
import { AccountType, NormalBalance } from '@prisma/client';

const defaultAccounts = [
  // 1. ASSET (Aset / Harta) - Normal Balance: DEBIT
  {
    code: '1-1001',
    name: 'Kas Kasir / Tunai',
    type: AccountType.ASSET,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '1-1002',
    name: 'Bank / QRIS / Transfer',
    type: AccountType.ASSET,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '1-1003',
    name: 'Piutang Usaha',
    type: AccountType.ASSET,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '1-1004',
    name: 'Persediaan Barang Dagang',
    type: AccountType.ASSET,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '1-2001',
    name: 'Peralatan & Inventaris Toko',
    type: AccountType.ASSET,
    normalBalance: NormalBalance.DEBIT,
  },

  // 2. LIABILITY (Kewajiban / Utang) - Normal Balance: CREDIT
  {
    code: '2-1001',
    name: 'Utang Usaha / Supplier',
    type: AccountType.LIABILITY,
    normalBalance: NormalBalance.CREDIT,
  },
  {
    code: '2-1002',
    name: 'Utang PPN / Pajak Penjualan',
    type: AccountType.LIABILITY,
    normalBalance: NormalBalance.CREDIT,
  },

  // 3. EQUITY (Modal / Ekuitas) - Normal Balance: CREDIT
  {
    code: '3-1001',
    name: 'Modal Pemilik / Saldo Awal',
    type: AccountType.EQUITY,
    normalBalance: NormalBalance.CREDIT,
  },
  {
    code: '3-1002',
    name: 'Prive / Penarikan Pemilik',
    type: AccountType.EQUITY,
    normalBalance: NormalBalance.DEBIT, // Akun kontra ekuitas
  },
  {
    code: '3-2001',
    name: 'Laba Ditahan',
    type: AccountType.EQUITY,
    normalBalance: NormalBalance.CREDIT,
  },

  // 4. REVENUE (Pendapatan) - Normal Balance: CREDIT
  {
    code: '4-1001',
    name: 'Pendapatan Penjualan',
    type: AccountType.REVENUE,
    normalBalance: NormalBalance.CREDIT,
  },
  {
    code: '4-1002',
    name: 'Potongan / Diskon Penjualan',
    type: AccountType.REVENUE,
    normalBalance: NormalBalance.DEBIT, // Akun kontra pendapatan
  },
  {
    code: '4-2001',
    name: 'Pendapatan Lain-lain / Surplus Opname',
    type: AccountType.REVENUE,
    normalBalance: NormalBalance.CREDIT,
  },

  // 5. EXPENSE (Beban & HPP) - Normal Balance: DEBIT
  {
    code: '5-1001',
    name: 'Harga Pokok Penjualan (HPP)',
    type: AccountType.EXPENSE,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '6-1001',
    name: 'Beban Gaji Karyawan',
    type: AccountType.EXPENSE,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '6-1002',
    name: 'Beban Listrik, Air & Internet',
    type: AccountType.EXPENSE,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '6-1003',
    name: 'Beban Sewa Tempat',
    type: AccountType.EXPENSE,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '6-1004',
    name: 'Beban Selisih / Kerusakan Stok (Opname)',
    type: AccountType.EXPENSE,
    normalBalance: NormalBalance.DEBIT,
  },
  {
    code: '6-1005',
    name: 'Beban Operasional Lainnya',
    type: AccountType.EXPENSE,
    normalBalance: NormalBalance.DEBIT,
  },
];

export default async function CreateJurnal() {
  console.log('Memulai seeding Chart of Accounts (COA)...');

  for (const account of defaultAccounts) {
    await prisma.account.upsert({
      where: { code: account.code },
      update: {
        name: account.name,
        type: account.type,
        normalBalance: account.normalBalance,
      },
      create: {
        code: account.code,
        name: account.name,
        type: account.type,
        normalBalance: account.normalBalance,
        isActive: true,
      },
    });
  }

  console.log(`Berhasil melakukan seeding ${defaultAccounts.length} akun COA.`);
}