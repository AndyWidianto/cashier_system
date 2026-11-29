import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma"; // Sesuaikan path instance PrismaClient kamu



const createSupplierSchema = z.object({
  name: z.string().trim().min(1, "name supplier wajib diisi"),
  phone: z.string().trim().optional().nullable(),
  address: z.string().trim().optional().nullable(),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();

    const where: Prisma.SupplierWhereInput = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
        { address: { contains: search, mode: "insensitive" } },
      ];
    }

    const suppliers = await prisma.supplier.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            purchases: true,
          },
        },
      },
    });

    return NextResponse.json({
      data: suppliers,
    });
  } catch (error) {
    console.error("GET /api/suppliers error:", error);
    return NextResponse.json(
      { message: "Gagal mengambil data supplier" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json();
    const parsed = createSupplierSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Validasi data gagal",
          errors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { name, phone, address } = parsed.data;

    const createdSupplier = await prisma.supplier.create({
      data: {
        name,
        phone: phone || null,
        address: address || null,
      },
    });

    return NextResponse.json(
      {
        message: "Supplier berhasil dibuat",
        data: createdSupplier,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/suppliers error:", error);
    return NextResponse.json(
      { message: "Gagal membuat data supplier" },
      { status: 500 }
    );
  }
}