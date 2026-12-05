
import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const configRef = adminDb
  .collection("settings")
  .doc("payment_display");

const defaultConfig = {
  enabled: false,
  bankBin: "970416",
  bankName: "ACB",
  bankAccount: "12345078",
  accountName: "CONG TY TNHH CONG NGHE NHIPRO",
  paymentContent: "CAKA THANH TOAN",
};

function json(data: any, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

// =====================================
// KIEM TRA QUYEN ADMIN
// =====================================

async function verifyAdmin(req: NextRequest) {
  try {
    const authorization =
      req.headers.get("authorization") || "";

    if (!authorization.startsWith("Bearer ")) {
      return null;
    }

    const token = authorization.slice(7);

    const decoded =
      await adminAuth.verifyIdToken(token, true);

    const userSnap = await adminDb
      .collection("users")
      .doc(decoded.uid)
      .get();

    if (!userSnap.exists) {
      return null;
    }

    const data = userSnap.data() || {};

    const role = String(data.role || "")
      .trim()
      .toLowerCase();

    const isAdmin =
      role === "admin" ||
      data.permissions?.admin === true;

    if (!isAdmin) {
      return null;
    }

    return decoded;

  } catch (error) {
    console.error("VERIFY ADMIN ERROR:", error);
    return null;
  }
}

// =====================================
// DOC CAU HINH NGAN HANG
// =====================================

export async function GET(req: NextRequest) {
  try {
    const admin = await verifyAdmin(req);

    if (!admin) {
      return json(
        { error: "Bạn không có quyền truy cập" },
        403
      );
    }

    const snapshot = await configRef.get();

    const data = snapshot.data() || {};

    return json({
      enabled: data.enabled === true,
      bankBin: data.bankBin ?? defaultConfig.bankBin,
      bankName: data.bankName ?? defaultConfig.bankName,
      bankAccount:
        data.bankAccount ?? defaultConfig.bankAccount,
      accountName:
        data.accountName ?? defaultConfig.accountName,
      paymentContent:
        data.paymentContent ?? defaultConfig.paymentContent,
    });

  } catch (error) {
    console.error("GET QR CONFIG ERROR:", error);

    return json(
      { error: "Không tải được cấu hình QR" },
      500
    );
  }
}

// =====================================
// LUU CAU HINH NGAN HANG
// =====================================

export async function POST(req: NextRequest) {
  try {
    const admin = await verifyAdmin(req);

    if (!admin) {
      return json(
        { error: "Bạn không có quyền chỉnh sửa" },
        403
      );
    }

    const body = await req.json();

    const enabled = body.enabled === true;

    const bankBin =
      String(body.bankBin || "").trim();

    const bankName =
      String(body.bankName || "").trim();

    const bankAccount =
      String(body.bankAccount || "").trim();

    const accountName =
      String(body.accountName || "").trim();

    const paymentContent =
      String(body.paymentContent || "").trim();

    // KIEM TRA MA NGAN HANG

    if (!/^\d{6}$/.test(bankBin)) {
      return json(
        { error: "Mã ngân hàng không hợp lệ" },
        400
      );
    }

    // KIEM TRA SO TAI KHOAN

    if (!/^\d{4,25}$/.test(bankAccount)) {
      return json(
        { error: "Số tài khoản không hợp lệ" },
        400
      );
    }

    if (!bankName || bankName.length > 30) {
      return json(
        { error: "Tên ngân hàng không hợp lệ" },
        400
      );
    }

    if (!accountName || accountName.length > 100) {
      return json(
        { error: "Tên chủ tài khoản không hợp lệ" },
        400
      );
    }

    if (
      paymentContent.length > 25 ||
      !/^[A-Za-z0-9 ]*$/.test(paymentContent)
    ) {
      return json(
        {
          error:
            "Nội dung chuyển khoản tối đa 25 ký tự, không dấu",
        },
        400
      );
    }

    const displayRef = adminDb
      .collection("paymentDisplays")
      .doc("caka-pos-01");

    const batch = adminDb.batch();

    batch.set(configRef, {
      enabled,
      bankBin,
      bankName,
      bankAccount,
      accountName,
      paymentContent,
      updatedAt: Date.now(),
      updatedBy: admin.uid,
      updatedByEmail: admin.email || "",
    });

    // XOA TRANG THAI QR CU KHI DOI TAI KHOAN

    batch.set(displayRef, {
      status: "idle",
      amount: 0,
      content: "",
      updatedAt: Date.now(),
    });

    await batch.commit();

    return json({
      success: true,
      message: "Đã lưu cấu hình QR thanh toán",
    });

  } catch (error) {
    console.error("SAVE QR CONFIG ERROR:", error);

    return json(
      { error: "Không lưu được cấu hình QR" },
      500
    );
  }
}
