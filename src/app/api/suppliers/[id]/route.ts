import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma"; // Sesuaikan path instance PrismaClient kamu

// Skema validasi body PATCH /api/suppliers/[id]
const updateSupplierSchema = z.object({
  name: z.string().trim().min(1, "name supplier tidak boleh kosong").optional(),
  phone: z.string().trim().nullable().optional(),
  address: z.string().trim().nullable().optional(),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const supplierId = id.trim();

    if (!supplierId) {
      return NextResponse.json(
        { message: "ID supplier tidak valid" },
        { status: 400 }
      );
    }

    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
      include: {
        purchases: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            purchasedAt: true,
          },
        },
        _count: {
          select: {
            purchases: true,
          },
        },
      },
    });

    if (!supplier) {
      return NextResponse.json(
        { message: "Supplier tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      data: supplier,
    });
  } catch (error) {
    console.error("GET /api/suppliers/[id] error:", error);
    return NextResponse.json(
      { message: "Gagal mengambil detail supplier" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const supplierId = id.trim();

    if (!supplierId) {
      return NextResponse.json(
        { message: "ID supplier tidak valid" },
        { status: 400 }
      );
    }

    const rawBody = await request.json();
    const parsed = updateSupplierSchema.safeParse(rawBody);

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

    // Pastikan supplier ada sebelum diupdate
    const existing = await prisma.supplier.findUnique({
      where: { id: supplierId },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { message: "Supplier tidak ditemukan" },
        { status: 404 }
      );
    }

    const updatedSupplier = await prisma.supplier.update({
      where: { id: supplierId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.phone !== undefined && { phone: data.phone || null }),
        ...(data.address !== undefined && { address: data.address || null }),
      },
    });

    return NextResponse.json({
      message: "Supplier berhasil diperbarui",
      data: updatedSupplier,
    });
  } catch (error) {
    console.error("PATCH /api/suppliers/[id] error:", error);
    return NextResponse.json(
      { message: "Gagal memperbarui data supplier" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const supplierId = id.trim();

    if (!supplierId) {
      return NextResponse.json(
        { message: "ID supplier tidak valid" },
        { status: 400 }
      );
    }

    const existing = await prisma.supplier.findUnique({
      where: { id: supplierId },
      select: {
        id: true,
        _count: {
          select: {
            purchases: true,
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { message: "Supplier tidak ditemukan" },
        { status: 404 }
      );
    }

    // Cegah penghapusan jika supplier sudah memiliki riwayat pembelian
    if (existing._count.purchases > 0) {
      return NextResponse.json(
        {
          message:
            "Supplier tidak dapat dihapus karena sudah memiliki riwayat transaksi pembelian",
        },
        { status: 409 }
      );
    }

    await prisma.supplier.delete({
      where: { id: supplierId },
    });

    return NextResponse.json({
      message: "Supplier berhasil dihapus",
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        {
          message:
            "Supplier tidak dapat dihapus karena masih terhubung dengan data pembelian",
        },
        { status: 409 }
      );
    }

    console.error("DELETE /api/suppliers/[id] error:", error);
    return NextResponse.json(
      { message: "Gagal menghapus data supplier" },
      { status: 500 }
    );
  }
}