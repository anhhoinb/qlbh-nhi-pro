
import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DISPLAY_ID = "caka-pos-01";

const displayRef = adminDb
  .collection("paymentDisplays")
  .doc(DISPLAY_ID);

const configRef = adminDb
  .collection("settings")
  .doc("payment_display");

const headers = {
  "Cache-Control": "no-store, max-age=0",
};

function json(data: any, status = 200) {
  return NextResponse.json(data, {
    status,
    headers,
  });
}

function idleState(enabled = false) {
  return {
    enabled,
    status: "idle",
    amount: 0,
    content: "",
    orderNumber: "",
    bankBin: "",
    bankName: "",
    bankAccount: "",
    accountName: "",
    updatedAt: 0,
  };
}

// =====================================
// KIEM TRA DEVICE KEY
// =====================================

function verifyDeviceKey(
  deviceKey: string,
  secret: string
) {
  const a = Buffer.from(deviceKey);
  const b = Buffer.from(secret);

  if (a.length !== b.length) {
    return false;
  }

  return timingSafeEqual(a, b);
}

// =====================================
// DOC CAU HINH QR TU FIREBASE
// =====================================

async function getPaymentConfig() {
  const snapshot = await configRef.get();

  const data = snapshot.data() || {};

  return {
    enabled: data.enabled === true,

    bankBin: String(
      data.bankBin || ""
    ).trim(),

    bankName: String(
      data.bankName || ""
    ).trim(),

    bankAccount: String(
      data.bankAccount || ""
    ).trim(),

    accountName: String(
      data.accountName || ""
    ).trim(),

    paymentContent: String(
      data.paymentContent || "CHUYEN KHOAN VIETQR"
    )
      .trim()
      .toUpperCase(),
  };
}

// =====================================
// KIEM TRA CAU HINH NGAN HANG
// =====================================

function isValidConfig(
  config: Awaited<ReturnType<typeof getPaymentConfig>>
) {
  return (
    /^\d{6}$/.test(config.bankBin) &&
    /^\d{4,25}$/.test(config.bankAccount) &&
    config.bankName.length > 0 &&
    config.accountName.length > 0 &&
    /^[A-Z0-9 ]{1,25}$/.test(config.paymentContent)
  );
}

// =====================================
// GHEP NOI DUNG CHUYEN KHOAN
// =====================================

function createPaymentContent(
  prefix: string,
  orderNumber: string
) {
  const maxLength = 25;

  const availableLength =
    maxLength - orderNumber.length - 1;

  if (availableLength <= 0) {
    throw new Error("Order number too long");
  }

  const safePrefix = prefix
    .slice(0, availableLength)
    .trim();

  return `${safePrefix} ${orderNumber}`.trim();
}

// =====================================
// ESP32 DOC DU LIEU THANH TOAN
// =====================================

export async function GET(req: NextRequest) {
  try {
    const secret =
      process.env.PAYMENT_DISPLAY_KEY;

    if (!secret) {
      return json(
        { error: "Missing display configuration" },
        503
      );
    }

    const deviceKey =
      req.headers.get("x-device-key") || "";

    if (!verifyDeviceKey(deviceKey, secret)) {
      return json(
        { error: "Unauthorized" },
        401
      );
    }

    const config = await getPaymentConfig();

    if (!config.enabled) {
      return json(idleState(false));
    }

    if (!isValidConfig(config)) {
      return json(idleState(false));
    }

    const snapshot = await displayRef.get();

    if (!snapshot.exists) {
      return json(idleState(true));
    }

    const data = snapshot.data() || {};

    const status = String(
      data.status || "idle"
    );

    const updatedAt = Number(
      data.updatedAt || 0
    );

    const age = Date.now() - updatedAt;

    if (
      !Number.isFinite(updatedAt) ||
      updatedAt <= 0 ||
      age < 0
    ) {
      return json(idleState(true));
    }

    // Khong hien thi QR cu qua 60 giay.
    if (
      status === "payment" &&
      age > 60000
    ) {
      return json(idleState(true));
    }

    // Trang thai hoan tat chi ton tai 5 giay.
    if (
      status === "success" &&
      age > 5000
    ) {
      return json(idleState(true));
    }

    if (status === "success") {
      return json({
        ...idleState(true),
        status: "success",
        updatedAt,
      });
    }

    if (status !== "payment") {
      return json(idleState(true));
    }

    const amount = Number(
      data.amount || 0
    );

    const orderNumber = String(
      data.orderNumber || ""
    );

    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > 4294967295 ||
      !/^\d{1,15}$/.test(orderNumber)
    ) {
      return json(idleState(true));
    }

    // Khong hien thi lai QR cu neu cau hinh
    // ngan hang da thay doi.
    if (
      data.bankBin !== config.bankBin ||
      data.bankAccount !== config.bankAccount ||
      data.bankName !== config.bankName ||
      data.accountName !== config.accountName ||
      data.paymentPrefix !== config.paymentContent
    ) {
      return json(idleState(true));
    }

    const content = createPaymentContent(
      config.paymentContent,
      orderNumber
    );

    return json({
      enabled: true,
      status: "payment",

      amount,
      content,
      orderNumber,

      bankBin: config.bankBin,
      bankName: config.bankName,
      bankAccount: config.bankAccount,
      accountName: config.accountName,

      updatedAt,
    });

  } catch (error) {
    console.error(
      "DISPLAY GET ERROR:",
      error
    );

    return json(
      { error: "Internal server error" },
      500
    );
  }
}

// =====================================
// POS GUI DU LIEU THANH TOAN
// =====================================

export async function POST(req: NextRequest) {
  try {
    const authorization =
      req.headers.get("authorization") || "";

    if (!authorization.startsWith("Bearer ")) {
      return json(
        { error: "Unauthorized" },
        401
      );
    }

    const token = authorization.slice(7);

    let uid: string;

    try {
      const decoded =
        await adminAuth.verifyIdToken(
          token,
          true
        );

      uid = decoded.uid;

    } catch {
      return json(
        { error: "Invalid authentication" },
        401
      );
    }

    // Kiem tra tai khoan nhan vien.
    const userSnapshot = await adminDb
      .collection("users")
      .doc(uid)
      .get();

    const userData =
      userSnapshot.data() || {};

    if (
      !userSnapshot.exists ||
      userData.disabled === true ||
      userData.active === false
    ) {
      return json(
        { error: "Access denied" },
        403
      );
    }

    const role = String(
      userData.role || ""
    )
      .trim()
      .toLowerCase();

    const canUsePOS =
      role === "admin" ||
      userData.permissions?.admin === true ||
      userData.permissions?.pos === true;

    if (!canUsePOS) {
      return json(
        { error: "POS permission required" },
        403
      );
    }

    let body: any;

    try {
      body = await req.json();
    } catch {
      return json(
        { error: "Invalid JSON" },
        400
      );
    }

    if (!body || typeof body !== "object") {
      return json(
        { error: "Invalid request" },
        400
      );
    }

    const status = String(
      body.status || ""
    );

    const amount = Number(
      body.amount || 0
    );

    // POS gui phan so cua ma don hang
    // Vi du: SON02323 -> 2323
    const orderNumber = String(
      body.content || ""
    ).trim();

    if (
      !["idle", "payment", "success"].includes(status)
    ) {
      return json(
        { error: "Invalid status" },
        400
      );
    }

    if (
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      amount > 4294967295
    ) {
      return json(
        { error: "Invalid amount" },
        400
      );
    }

    if (
      status === "payment" &&
      amount <= 0
    ) {
      return json(
        { error: "Payment amount must be positive" },
        400
      );
    }

    if (
      status === "payment" &&
      !/^\d{1,15}$/.test(orderNumber)
    ) {
      return json(
        { error: "Invalid order number" },
        400
      );
    }

    const config = await getPaymentConfig();

    // Neu tat QR trong Quan tri
    // thi ESP32 chi hien thi man hinh cho.
    if (!config.enabled) {
      await displayRef.set({
        status: "idle",
        amount: 0,
        content: "",
        orderNumber: "",
        updatedAt: Date.now(),
        updatedBy: uid,
      });

      return json({
        success: true,
        enabled: false,
        status: "idle",
      });
    }

    if (!isValidConfig(config)) {
      return json(
        { error: "Invalid bank configuration" },
        400
      );
    }

    const content =
      status === "payment"
        ? createPaymentContent(
            config.paymentContent,
            orderNumber
          )
        : "";

    await displayRef.set({
      status,

      amount:
        status === "payment"
          ? amount
          : 0,

      content,

      orderNumber:
        status === "payment"
          ? orderNumber
          : "",

      bankBin: config.bankBin,
      bankName: config.bankName,
      bankAccount: config.bankAccount,
      accountName: config.accountName,

      paymentPrefix: config.paymentContent,

      updatedAt: Date.now(),
      updatedBy: uid,
    });

    return json({
      success: true,
      enabled: true,
      status,
      content,
    });

  } catch (error) {
    console.error(
      "DISPLAY POST ERROR:",
      error
    );

    return json(
      { error: "Internal server error" },
      500
    );
  }
}
