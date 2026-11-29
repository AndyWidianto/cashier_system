import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, PurchaseStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma"; // Sesuaikan path instance PrismaClient kamu

// Skema validasi item pembelian
const purchaseItemSchema = z.object({
    productId: z.string().trim().min(1, "productId wajib diisi"),
    quantity: z.coerce.number().int().positive("quantity minimal 1"),
    unitCost: z.coerce.number().nonnegative("unitCost tidak boleh negatif"),
});

// Skema validasi body POST /api/purchases (supplierId bertipe string / CUID)
const createPurchaseSchema = z.object({
    invoiceNumber: z.string().trim().min(1, "invoiceNumber wajib diisi"),
    supplierId: z.string().trim().min(1, "supplierId wajib diisi"),
    status: z.nativeEnum(PurchaseStatus).optional().default(PurchaseStatus.DRAFT),
    notes: z.string().trim().optional().nullable(),
    purchasedAt: z.coerce.date().optional(),
    items: z.array(purchaseItemSchema).min(1, "Minimal harus ada 1 item pembelian"),
});

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const statusParam = searchParams.get("status");
        const supplierIdParam = searchParams.get("supplierId");
        const search = searchParams.get("search")?.trim();

        const where: Prisma.PurchaseWhereInput = {};

        // Filter berdasarkan status jika valid
        if (statusParam && Object.values(PurchaseStatus).includes(statusParam as PurchaseStatus)) {
            where.status = statusParam as PurchaseStatus;
        }

        // Filter berdasarkan supplierId
        if (supplierIdParam) {
            where.supplierId = supplierIdParam;
        }

        // Pencarian berdasarkan nomor invoice atau nama supplier
        if (search) {
            where.OR = [
                { invoiceNumber: { contains: search, mode: "insensitive" } },
                { supplier: { name: { contains: search, mode: "insensitive" } } },
            ];
        }

        const purchases = await prisma.purchase.findMany({
            where,
            orderBy: { createdAt: "desc" },
            include: {
                supplier: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                    },
                },
                items: {
                    include: {
                        product: {
                            select: {
                                id: true,
                                sku: true,
                                name: true,
                            },
                        },
                    },
                },
            },
        });

        return NextResponse.json({
            data: purchases,
        });
    } catch (error) {
        console.error("GET /api/purchases error:", error);
        return NextResponse.json(
            { message: "Gagal mengambil data pembelian" },
            { status: 500 }
        );
    }
}

export async function POST(request: NextRequest) {
    try {
        const rawBody = await request.json();
        const parsed = createPurchaseSchema.safeParse(rawBody);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    message: "Validasi data gagal",
                    errors: parsed.error.flatten().fieldErrors,
                },
                { status: 400 }
            );
        }

        const { invoiceNumber, supplierId, status, notes, purchasedAt, items } = parsed.data;

        // Pastikan supplier ada
        const supplier = await prisma.supplier.findUnique({
            where: { id: supplierId },
            select: { id: true },
        });

        if (!supplier) {
            return NextResponse.json(
                { message: `Supplier dengan id ${supplierId} tidak ditemukan` },
                { status: 404 }
            );
        }

        // Pastikan seluruh productId valid sebelum transaksi dimulai
        const uniqueProductIds = [...new Set(items.map((item) => item.productId))];
        const existingProducts = await prisma.product.findMany({
            where: { id: { in: uniqueProductIds } },
            select: { id: true },
        });

        if (existingProducts.length !== uniqueProductIds.length) {
            const foundIds = new Set(existingProducts.map((p) => p.id));
            const missingIds = uniqueProductIds.filter((id) => !foundIds.has(id));
            return NextResponse.json(
                { message: `Produk tidak ditemukan untuk id: ${missingIds.join(", ")}` },
                { status: 404 }
            );
        }

        // Hitung subtotal per item dan totalAmount di sisi server
        let totalAmount = new Prisma.Decimal(0);
        const computedItems = items.map((item) => {
            const unitCostDecimal = new Prisma.Decimal(item.unitCost);
            const subtotalDecimal = unitCostDecimal.mul(item.quantity);
            totalAmount = totalAmount.add(subtotalDecimal);

            return {
                productId: item.productId,
                quantity: item.quantity,
                unitCost: unitCostDecimal,
                subtotal: subtotalDecimal,
            };
        });

        const createdPurchase = await prisma.$transaction(async (tx) => {
            const purchase = await tx.purchase.create({
                data: {
                    invoiceNumber,
                    supplierId,
                    status,
                    notes: notes ?? null,
                    purchasedAt: purchasedAt ?? new Date(),
                    totalAmount,
                    items: {
                        create: computedItems,
                    },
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

            // Jika barang sudah diterima (RECEIVED), tambah stok dan perbarui purchasePrice produk
            if (status === PurchaseStatus.RECEIVED) {
                for (const item of computedItems) {
                    await tx.product.update({
                        where: { id: item.productId },
                        data: {
                            stock: { increment: item.quantity },
                            purchasePrice: item.unitCost,
                        },
                    });
                }
            }

            return purchase;
        });

        return NextResponse.json(
            {
                message: "Pembelian berhasil dibuat",
                data: createdPurchase,
            },
            { status: 201 }
        );
    } catch (error) {
        // Tangani error unique constraint (misal invoiceNumber duplikat)
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            return NextResponse.json(
                { message: "Nomor invoice sudah digunakan" },
                { status: 409 }
            );
        }

        console.error("POST /api/purchases error:", error);
        return NextResponse.json(
            { message: "Gagal membuat data pembelian" },
            { status: 500 }
        );
    }
}