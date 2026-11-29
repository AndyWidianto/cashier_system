import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { Prisma } from '@prisma/client';


const adjustStockSchema = z.object({
  productId: z.string().min(1, 'Produk wajib dipilih'),
  type: z.enum(['IN', 'OUT', 'ADJUSTMENT']),
  quantity: z.coerce.number().int('Jumlah harus berupa angka bulat'),
  reason: z.string().optional().nullable(),
  referenceNumber: z.string().optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Sesi tidak ditemukan atau kadaluwarsa' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validatedData = adjustStockSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: validatedData.productId },
      });

      if (!product) {
        throw new Error('Produk tidak ditemukan');
      }

      const previousStock = product.stock;
      let newStock = previousStock;
      let movementQty = 0;
      let messageJournal = '';

      if (validatedData.type === 'IN') {
        const qty = Math.abs(validatedData.quantity);
        if (qty <= 0) throw new Error('Jumlah stok masuk harus lebih dari 0');
        newStock = previousStock + qty;
        movementQty = qty;
        messageJournal = `Stok Masuk (${product.name}): +${qty} unit`;
      } else if (validatedData.type === 'OUT') {
        const qty = Math.abs(validatedData.quantity);
        if (qty <= 0) throw new Error('Jumlah stok keluar harus lebih dari 0');
        if (previousStock - qty < 0) {
          throw new Error(`Stok tidak mencukupi (stok saat ini: ${previousStock})`);
        }
        newStock = previousStock - qty;
        movementQty = -qty;
        messageJournal = `Stok Keluar (${product.name}): -${qty} unit`;
      } else if (validatedData.type === 'ADJUSTMENT') {
        if (validatedData.quantity < 0) {
          throw new Error('Penyesuaian stok baru tidak boleh negatif');
        }
        newStock = validatedData.quantity;
        movementQty = newStock - previousStock;
        if (movementQty === 0) {
          throw new Error('Jumlah stok baru sama dengan stok saat ini, tidak ada perubahan');
        }
        messageJournal = `Penyesuaian Stok Opname (${product.name}): dari ${previousStock} menjadi ${newStock} unit`;
      }

      const unitCost = Number(product.costPrice) || 0;
      const totalValuation = Math.abs(movementQty) * unitCost;

      // 1. Update stok produk
      const updatedProduct = await tx.product.update({
        where: { id: validatedData.productId },
        data: { stock: newStock },
      });

      // 2. Catat riwayat pergerakan stok
      const movement = await tx.stockMovement.create({
        data: {
          productId: validatedData.productId,
          userId: session.userId,
          type: validatedData.type,
          quantity: movementQty,
          previousStock,
          newStock,
          reason: validatedData.reason || null,
          referenceNumber: validatedData.referenceNumber || null,
        },
        include: {
          product: {
            select: { id: true, name: true, sku: true },
          },
          user: {
            select: { id: true, name: true },
          },
        },
      });

      // 3. Catat jurnal akuntansi jika memiliki nilai valuasi > 0
      if (totalValuation > 0) {
        const journalLines = await buildJournalLinesForStockMovement(
          tx,
          validatedData.type,
          movementQty,
          totalValuation,
          product.name
        );

        if (journalLines.length > 0) {
          const now = new Date();
          const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
          const randomSuffix = Math.floor(1000 + Math.random() * 9000);

          await tx.journalEntry.create({
            data: {
              entryNumber: `JRN-STK-${yearMonth}-${randomSuffix}`,
              date: now,
              description: validatedData.reason
                ? `${messageJournal} - ${validatedData.reason}`
                : messageJournal,
              referenceType: 'STOCK_MOVEMENT',
              referenceId: movement.id, // Merujuk ke ID riwayat StockMovement
              status: 'POSTED',
              lines: {
                create: journalLines,
              },
            },
          });
        }
      }

      return { product: updatedProduct, movement };
    });

    return NextResponse.json({
      success: true,
      message: 'Penyesuaian stok dan jurnal berhasil disimpan',
      data: result,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, message: error.issues[0]?.message || 'Data tidak valid' },
        { status: 400 }
      );
    }

    const message = error instanceof Error ? error.message : 'Terjadi kesalahan pada server';
    return NextResponse.json(
      { success: false, message },
      { status: 400 }
    );
  }
}

async function buildJournalLinesForStockMovement(
  tx: Prisma.TransactionClient,
  type: 'IN' | 'OUT' | 'ADJUSTMENT',
  movementQty: number,
  totalValuation: number,
  productName: string
) {
  // Kode COA sesuai dengan prisma/seed.ts
  const CODE_PERSEDIAAN = '1-1004';     // Persediaan Barang Dagang (ASSET)
  const CODE_KAS = '1-1001';            // Kas Kasir / Tunai (ASSET) — bisa diganti '2-1001' jika pembelian kredit/utang
  const CODE_HPP = '5-1001';            // Harga Pokok Penjualan (EXPENSE)
  const CODE_SURPLUS_OPNAME = '4-2001'; // Pendapatan Lain-lain / Surplus Opname (REVENUE)
  const CODE_BEBAN_OPNAME = '6-1004';   // Beban Selisih / Kerusakan Stok (EXPENSE)

  const accounts = await tx.account.findMany({
    where: {
      code: {
        in: [CODE_PERSEDIAAN, CODE_KAS, CODE_HPP, CODE_SURPLUS_OPNAME, CODE_BEBAN_OPNAME],
      },
    },
  });

  const accountMap = new Map(accounts.map((a) => [a.code, a]));

  const persediaan = accountMap.get(CODE_PERSEDIAAN);
  const kas = accountMap.get(CODE_KAS);
  const hpp = accountMap.get(CODE_HPP);
  const surplusOpname = accountMap.get(CODE_SURPLUS_OPNAME);
  const bebanOpname = accountMap.get(CODE_BEBAN_OPNAME);

  if (!persediaan || !kas || !hpp || !surplusOpname || !bebanOpname) {
    throw new Error('Akun COA untuk mutasi stok belum lengkap. Jalankan npx prisma db seed terlebih dahulu.');
  }

  const qty = Math.abs(movementQty);

  if (type === 'IN') {
    return [
      {
        accountId: persediaan.id,
        debit: totalValuation,
        credit: 0,
        description: `Stok masuk ${productName} (${qty} unit)`,
      },
      {
        accountId: kas.id,
        debit: 0,
        credit: totalValuation,
        description: `Pembelian stok ${productName}`,
      },
    ];
  }

  if (type === 'OUT') {
    return [
      {
        accountId: hpp.id,
        debit: totalValuation,
        credit: 0,
        description: `Beban stok keluar ${productName} (${qty} unit)`,
      },
      {
        accountId: persediaan.id,
        debit: 0,
        credit: totalValuation,
        description: `Pengurangan persediaan ${productName} (${qty} unit)`,
      },
    ];
  }

  // ADJUSTMENT (Surplus vs Defisit)
  if (movementQty > 0) {
    return [
      {
        accountId: persediaan.id,
        debit: totalValuation,
        credit: 0,
        description: `Penyesuaian stok (+) ${productName} (${qty} unit)`,
      },
      {
        accountId: surplusOpname.id,
        debit: 0,
        credit: totalValuation,
        description: `Surplus stok opname ${productName}`,
      },
    ];
  } else {
    return [
      {
        accountId: bebanOpname.id,
        debit: totalValuation,
        credit: 0,
        description: `Selisih kurang stok opname ${productName}`,
      },
      {
        accountId: persediaan.id,
        debit: 0,
        credit: totalValuation,
        description: `Penyesuaian stok (-) ${productName} (${qty} unit)`,
      },
    ];
  }
}