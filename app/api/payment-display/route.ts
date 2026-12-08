import { NextRequest, NextResponse } from "next/server";

import {
  adminAuth,
  adminDb,
  getAdminRealtimeDb,
} from "@/lib/firebase-admin";

import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DISPLAY_ID = "caka-pos-01";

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
// CHUAN HOA CAU HINH NGAN HANG
// =====================================

function normalizeConfig(data: any) {
  data = data || {};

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
// DOC CAU HINH TU REALTIME DATABASE
// =====================================

async function getPaymentConfig() {
  const realtimeDb = getAdminRealtimeDb();

  const snapshot = await realtimeDb
    .ref("paymentConfig")
    .get();

  return normalizeConfig(snapshot.val());
}

// =====================================
// KIEM TRA CAU HINH NGAN HANG
// =====================================

function isValidConfig(
  config: ReturnType<typeof normalizeConfig>
) {
  return (
    /^\d{6}$/.test(config.bankBin) &&
    /^\d{4,25}$/.test(config.bankAccount) &&
    config.bankName.length > 0 &&
    config.accountName.length > 0 &&
    /^[A-Z0-9 ]{1,25}$/.test(
      config.paymentContent
    )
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
// KHONG DOC FIRESTORE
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

    // =====================================
    // DOC CAU HINH VA TRANG THAI TU RTDB
    // =====================================

    const realtimeDb = getAdminRealtimeDb();

    const config = await getPaymentConfig();

    if (!config.enabled) {
      return json(idleState(false));
    }

    if (!isValidConfig(config)) {
      return json(idleState(false));
    }

    const snapshot = await realtimeDb
      .ref(`paymentDisplays/${DISPLAY_ID}`)
      .get();

    if (!snapshot.exists()) {
      return json(idleState(true));
    }

    const data = snapshot.val() || {};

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

    // =====================================
    // KHONG HIEN THI QR CU QUA 60 GIAY
    // =====================================

    if (
      status === "payment" &&
      age > 60000
    ) {
      return json(idleState(true));
    }

    // =====================================
    // HOAN TAT CHI HIEN THI 5 GIAY
    // =====================================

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

    // =====================================
    // KHONG HIEN THI QR CU NEU DOI NGAN HANG
    // =====================================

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

    // =====================================
    // KIEM TRA QUYEN NHAN VIEN
    // VAN SU DUNG FIRESTORE
    // =====================================

    const userSnapshot = await adminDb
      .collection("users")
      .doc(uid)
      .get();

    const userData =
      userSnapshot.data() || {};

    if (
      !userSnapshot.exists ||
      userData.disabled === true ||
      userData.active !== true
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

    // =====================================
    // KIEM TRA DU LIEU GUI TU POS
    // =====================================

    let body: any;

    try {
      body = await req.json();
    } catch {
      return json(
        { error: "Invalid JSON" },
        400
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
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

    const orderNumber = String(
      body.content || ""
    ).trim();

    if (
      !["idle", "payment", "success"].includes(
        status
      )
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

    // =====================================
    // KET NOI REALTIME DATABASE
    // =====================================

    const realtimeDb = getAdminRealtimeDb();

    const displayRef = realtimeDb.ref(
      `paymentDisplays/${DISPLAY_ID}`
    );

    const config = await getPaymentConfig();

    // =====================================
    // NEU TAT QR TRONG QUAN TRI
    // =====================================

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

    // =====================================
    // KIEM TRA CAU HINH NGAN HANG
    // =====================================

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

    // =====================================
    // GHI DU LIEU QR VAO REALTIME DATABASE
    // KHONG GHI FIRESTORE
    // =====================================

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