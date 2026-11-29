import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AccountType, JournalStatus, Prisma, PurchaseStatus, StockMovementType } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const acceptPurchaseSchema = z.object({
  userId: z.string().trim().min(1, "userId tidak boleh kosong"),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const purchaseId = id.trim();

    if (!purchaseId) {
      return NextResponse.json({ message: "ID pembelian tidak valid" }, { status: 400 });
    }

    let rawBody: unknown;

    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { message: "Body request harus berupa JSON yang valid" },
        { status: 400 }
      );
    }

    const parsed = acceptPurchaseSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Validasi data gagal",
          errors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { userId } = parsed.data;

    const acceptedPurchase = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });

      if (!user) {
        throw new ApiError(404, "User tidak ditemukan");
      }

      const purchase = await tx.purchase.findUnique({
        where: { id: purchaseId },
        include: {
          supplier: true,
          items: {
            include: {
              product: true,
            },
          },
        },
      });

      if (!purchase) {
        throw new ApiError(404, "Pembelian tidak ditemukan");
      }

      if (purchase.status === PurchaseStatus.RECEIVED) {
        throw new ApiError(409, "Pembelian sudah diterima");
      }

      if (purchase.status === PurchaseStatus.CANCELLED) {
        throw new ApiError(409, "Pembelian yang dibatalkan tidak dapat diterima");
      }

      if (purchase.items.length === 0) {
        throw new ApiError(400, "Pembelian tidak memiliki item");
      }

      for (const item of purchase.items) {
        if (item.quantity <= 0) {
          throw new ApiError(400, "Jumlah item pembelian tidak valid");
        }

        const updatedProduct = await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: { increment: item.quantity },
          },
          select: {
            id: true,
            stock: true,
          },
        });

        const newStock = updatedProduct.stock;
        const previousStock = newStock - item.quantity;

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            userId: user.id,
            type: StockMovementType.IN,
            quantity: item.quantity,
            previousStock,
            newStock,
            reason: `Penerimaan pembelian ${purchase.invoiceNumber}`,
            referenceNumber: purchase.invoiceNumber,
          },
        });
      }

      const inventoryAccount = await tx.account.findFirst({
        where: {
          isActive: true,
          type: AccountType.ASSET,
          OR: [
            { name: { contains: "persediaan", mode: "insensitive" } },
            { name: { contains: "inventory", mode: "insensitive" } },
          ],
        },
        select: { id: true },
        orderBy: { code: "asc" },
      });

      const payableAccount = await tx.account.findFirst({
        where: {
          isActive: true,
          type: AccountType.LIABILITY,
          OR: [
            { name: { contains: "utang usaha", mode: "insensitive" } },
            { name: { contains: "hutang usaha", mode: "insensitive" } },
            { name: { contains: "accounts payable", mode: "insensitive" } },
          ],
        },
        select: { id: true },
        orderBy: { code: "asc" },
      });

      if (!inventoryAccount || !payableAccount) {
        throw new ApiError(500, "Akun persediaan atau utang usaha tidak ditemukan");
      }

      await tx.journalEntry.create({
        data: {
          entryNumber: `JRN-PUR-${purchase.id}`,
          date: new Date(),
          description: `Penerimaan pembelian ${purchase.invoiceNumber} dari ${purchase.supplier.name}`,
          status: JournalStatus.POSTED,
          referenceType: "PURCHASE",
          referenceId: purchase.id,
          lines: {
            create: [
              {
                accountId: inventoryAccount.id,
                description: `Persediaan pembelian ${purchase.invoiceNumber}`,
                debit: purchase.totalAmount,
                credit: new Prisma.Decimal(0),
              },
              {
                accountId: payableAccount.id,
                description: `Utang pembelian ${purchase.invoiceNumber}`,
                debit: new Prisma.Decimal(0),
                credit: purchase.totalAmount,
              },
            ],
          },
        },
      });

      return tx.purchase.update({
        where: { id: purchaseId },
        data: {
          status: PurchaseStatus.RECEIVED,
        },
        include: {
          supplier: true,
          items: {
            include: {
              product: true,
            },
          },
        },
      });
    });

    return NextResponse.json({
      message: "Pembelian berhasil diterima",
      data: acceptedPurchase,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json(
          { message: "Data pembelian atau produk tidak ditemukan" },
          { status: 404 }
        );
      }

      if (error.code === "P2003") {
        return NextResponse.json(
          { message: "Data terkait tidak valid" },
          { status: 400 }
        );
      }
    }

    console.error("POST /api/purchases/[id]/accept error:", error);
    return NextResponse.json(
      { message: "Gagal menerima pembelian" },
      { status: 500 }
    );
  }
}
