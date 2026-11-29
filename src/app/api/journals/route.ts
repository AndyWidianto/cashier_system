import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { JournalStatus, Prisma } from '@prisma/client';
import { getSession } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Sesi tidak ditemukan atau kadaluwarsa' },
        { status: 401 }
      );
    }

    // Ambil query parameters dari URL
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 20)));
    const search = searchParams.get('search')?.trim() || '';
    const status = searchParams.get('status') as JournalStatus | null;
    const referenceType = searchParams.get('referenceType')?.trim() || '';
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const skip = (page - 1) * limit;

    // Bangun kondisi filter secara dinamis
    const where: Prisma.JournalEntryWhereInput = {};

    if (search) {
      where.OR = [
        { entryNumber: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (status && Object.values(JournalStatus).includes(status)) {
      where.status = status;
    }

    if (referenceType) {
      where.referenceType = referenceType;
    }

    if (startDate || endDate) {
      where.date = {};
      if (startDate) {
        where.date.gte = new Date(startDate);
      }
      if (endDate) {
        // Set hingga akhir hari (23:59:59.999)
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.date.lte = end;
      }
    }

    // Eksekusi query data & hitung total secara paralel
    const [journals, total] = await Promise.all([
      prisma.journalEntry.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { date: 'desc' },
          { createdAt: 'desc' },
        ],
        include: {
          lines: {
            include: {
              account: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  type: true,
                  normalBalance: true,
                },
              },
            },
            // Urutkan baris Debet di atas, Kredit di bawah (standar tampilan akuntansi)
            orderBy: {
              debit: 'desc',
            },
          },
        },
      }),
      prisma.journalEntry.count({ where }),
    ]);

    // Hitung total debit & credit per entry untuk mempermudah rendering di frontend
    const formattedJournals = journals.map((entry) => {
      const totalDebit = entry.lines.reduce(
        (sum, line) => sum + Number(line.debit),
        0
      );
      const totalCredit = entry.lines.reduce(
        (sum, line) => sum + Number(line.credit),
        0
      );

      return {
        ...entry,
        totalDebit,
        totalCredit,
      };
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Data jurnal berhasil diambil',
        data: formattedJournals,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('GET journals error:', error);
    return NextResponse.json(
      { success: false, message: 'Terjadi kesalahan pada server' },
      { status: 500 }
    );
  }
}