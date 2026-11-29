import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, PurchaseStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma"; // Sesuaikan path instance PrismaClient kamu

const updatePurchaseSchema = z.object({
  invoiceNumber: z.string().trim().min(1, "invoiceNumber tidak boleh kosong").optional(),
  supplierId: z.string().trim().min(1, "supplierId tidak boleh kosong").optional(),
  status: z.nativeEnum(PurchaseStatus).optional(),
  notes: z.string().trim().nullable().optional(),
  purchasedAt: z.coerce.date().optional(),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const purchaseId = id.trim();

    if (!purchaseId) {
      return NextResponse.json({ message: "ID pembelian tidak valid" }, { status: 400 });
    }

    const purchase = await prisma.purchase.findUnique({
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
      return NextResponse.json({ message: "Pembelian tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json({ data: purchase });
  } catch (error) {
    console.error("GET /api/purchases/[id] error:", error);
    return NextResponse.json(
      { message: "Gagal mengambil detail pembelian" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const purchaseId = id.trim();

    if (!purchaseId) {
      return NextResponse.json({ message: "ID pembelian tidak valid" }, { status: 400 });
    }

    const rawBody = await request.json();
    const parsed = updatePurchaseSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Validasi data gagal",
          errors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Jika supplierId ikut diubah, pastikan supplier tujuan ada
    if (data.supplierId) {
      const supplier = await prisma.supplier.findUnique({
        where: { id: data.supplierId },
        select: { id: true },
      });

      if (!supplier) {
        return NextResponse.json(
          { message: `Supplier dengan id ${data.supplierId} tidak ditemukan` },
          { status: 404 }
        );
      }
    }

    const updatedPurchase = await prisma.$transaction(async (tx) => {
      const existing = await tx.purchase.findUnique({
        where: { id: purchaseId },
        include: {
          items: true,
        },
      });

      if (!existing) {
        return null;
      }

      const nextStatus = data.status ?? existing.status;
      const wasReceived = existing.status === PurchaseStatus.RECEIVED;
      const willBeReceived = nextStatus === PurchaseStatus.RECEIVED;

      // Transisi dari non-RECEIVED -> RECEIVED: tambah stok & perbarui purchasePrice
      if (!wasReceived && willBeReceived) {
        for (const item of existing.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: { increment: item.quantity },
              purchasePrice: item.unitCost,
            },
          });
        }
      }

      // Transisi dari RECEIVED -> non-RECEIVED (misal dibatalkan / dikembalikan): kurangi stok
      if (wasReceived && !willBeReceived) {
        for (const item of existing.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: { decrement: item.quantity },
            },
          });
        }
      }

      return tx.purchase.update({
        where: { id: purchaseId },
        data: {
          ...(data.invoiceNumber !== undefined && { invoiceNumber: data.invoiceNumber }),
          ...(data.supplierId !== undefined && { supplierId: data.supplierId }),
          ...(data.status !== undefined && { status: data.status }),
          ...(data.notes !== undefined && { notes: data.notes }),
          ...(data.purchasedAt !== undefined && { purchasedAt: data.purchasedAt }),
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

    if (!updatedPurchase) {
      return NextResponse.json({ message: "Pembelian tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json({
      message: "Pembelian berhasil diperbarui",
      data: updatedPurchase,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { message: "Nomor invoice sudah digunakan" },
        { status: 409 }
      );
    }

    console.error("PATCH /api/purchases/[id] error:", error);
    return NextResponse.json(
      { message: "Gagal memperbarui data pembelian" },
      { status: 500 }
    );
  }
}