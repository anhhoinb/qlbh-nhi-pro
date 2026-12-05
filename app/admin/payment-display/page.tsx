
"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";

const BANKS = [
  { bin: "970416", name: "ACB" },
  { bin: "970436", name: "Vietcombank" },
  { bin: "970422", name: "MB Bank" },
  { bin: "970407", name: "Techcombank" },
  { bin: "970418", name: "BIDV" },
  { bin: "970415", name: "VietinBank" },
  { bin: "970432", name: "VPBank" },
  { bin: "970423", name: "TPBank" },
  { bin: "970405", name: "Agribank" },
  { bin: "970403", name: "Sacombank" },
  { bin: "970437", name: "HDBank" },
  { bin: "970448", name: "OCB" },
  { bin: "970441", name: "VIB" },
  { bin: "970443", name: "SHB" },
  { bin: "970440", name: "SeABank" },
  { bin: "970431", name: "Eximbank" },
  { bin: "970426", name: "MSB" },
  { bin: "970425", name: "ABBANK" },
  { bin: "970454", name: "VietCapitalBank" },
  { bin: "970438", name: "BaoViet Bank" },
];

type PaymentConfig = {
  enabled: boolean;
  bankBin: string;
  bankName: string;
  bankAccount: string;
  accountName: string;
  paymentContent: string;
};

const DEFAULT_CONFIG: PaymentConfig = {
  enabled: false,
  bankBin: "970416",
  bankName: "ACB",
  bankAccount: "",
  accountName: "",
  paymentContent: "CAKA THANH TOAN",
};

export default function PaymentDisplayPage() {
  const [config, setConfig] =
    useState<PaymentConfig>(DEFAULT_CONFIG);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // =====================================
  // TAI CAU HINH TU API
  // =====================================

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        if (!active) return;

        setLoading(true);
        setAuthorized(false);
        setError("");

        if (!user) {
          setError("Bạn chưa đăng nhập.");
          setLoading(false);
          return;
        }

        try {
          const token = await user.getIdToken();

          const response = await fetch(
            "/api/payment-display/config",
            {
              method: "GET",
              headers: {
                Authorization: `Bearer ${token}`,
              },
              cache: "no-store",
            }
          );

          const data = await response.json();

          if (!response.ok) {
            throw new Error(
              data.error || "Không tải được cấu hình"
            );
          }

          if (active) {
            setConfig(data);
            setAuthorized(true);
          }
        } catch (err) {
          if (active) {
            setError(
              err instanceof Error
                ? err.message
                : "Không tải được cấu hình QR"
            );
          }
        } finally {
          if (active) setLoading(false);
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // =====================================
  // THAY DOI NGAN HANG
  // =====================================

  const changeBank = (bin: string) => {
    const bank = BANKS.find(
      (item) => item.bin === bin
    );

    if (!bank) return;

    setConfig((prev) => ({
      ...prev,
      bankBin: bank.bin,
      bankName: bank.name,
    }));

    setMessage("");
    setError("");
  };

  // =====================================
  // LUU CAU HINH
  // =====================================

  const saveConfig = async () => {
    if (saving || !authorized) return;

    setMessage("");
    setError("");

    if (!/^\d{4,25}$/.test(config.bankAccount.trim())) {
      setError("Vui lòng nhập số tài khoản hợp lệ.");
      return;
    }

    if (!config.accountName.trim()) {
      setError("Vui lòng nhập tên chủ tài khoản.");
      return;
    }

    if (
      config.paymentContent.length > 25 ||
      !/^[A-Za-z0-9 ]*$/.test(config.paymentContent)
    ) {
      setError(
        "Nội dung chuyển khoản tối đa 25 ký tự, không dấu."
      );
      return;
    }

    const confirmed = window.confirm(
      `Xác nhận lưu cấu hình QR?\n\n` +
      `Ngân hàng: ${config.bankName}\n` +
      `Số tài khoản: ${config.bankAccount}\n` +
      `Chủ tài khoản: ${config.accountName}\n\n` +
      `Vui lòng kiểm tra chính xác tài khoản nhận tiền.`
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      const user = auth.currentUser;

      if (!user) {
        throw new Error("Bạn chưa đăng nhập.");
      }

      const token = await user.getIdToken();

      const response = await fetch(
        "/api/payment-display/config",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify(config),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Không lưu được cấu hình"
        );
      }

      setMessage("Đã lưu cấu hình QR thành công.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Có lỗi xảy ra khi lưu cấu hình."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // TRANG THAI TAI
  // =====================================

  if (loading) {
    return (
      <div className="p-6 text-slate-500">
        Đang tải cấu hình QR...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-600">
          {error || "Bạn không có quyền truy cập."}
        </div>
      </div>
    );
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 " +
    "bg-white px-3 py-2 text-sm outline-none " +
    "focus:border-sky-500 focus:ring-1 focus:ring-sky-500";

  // =====================================
  // GIAO DIEN
  // =====================================

  return (
    <div className="p-4 md:p-6">
      <div className="mx-auto max-w-3xl">

        <div className="mb-5">
          <h1 className="text-2xl font-bold text-slate-800">
            Cấu hình QR thanh toán
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Quản lý màn hình thanh toán ESP32 – CAKA.VN
          </p>
        </div>

        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          {/* BAT TAT MAN HINH */}

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">

            <div>
              <div className="font-semibold text-slate-800">
                Màn hình QR thanh toán
              </div>

              <div className="mt-1 text-xs text-slate-500">
                {config.enabled
                  ? "Đang bật cấu hình"
                  : "Đang tắt cấu hình"}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-label="Bật màn hình QR"
              aria-checked={config.enabled}
              onClick={() => {
                setConfig((prev) => ({
                  ...prev,
                  enabled: !prev.enabled,
                }));
                setMessage("");
              }}
              className={`relative h-7 w-12 rounded-full transition ${
                config.enabled
                  ? "bg-green-500"
                  : "bg-slate-300"
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  config.enabled
                    ? "left-6"
                    : "left-1"
                }`}
              />
            </button>

          </div>

          {/* NGAN HANG */}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Ngân hàng
              </label>

              <select
                value={config.bankBin}
                onChange={(e) => changeBank(e.target.value)}
                className={inputClass}
              >
                {!BANKS.some(
                  (bank) => bank.bin === config.bankBin
                ) && (
                  <option value={config.bankBin}>
                    {config.bankName}
                  </option>
                )}

                {BANKS.map((bank) => (
                  <option
                    key={bank.bin}
                    value={bank.bin}
                  >
                    {bank.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Mã ngân hàng (BIN)
              </label>

              <input
                value={config.bankBin}
                readOnly
                className={`${inputClass} bg-slate-100`}
              />
            </div>

          </div>

          {/* SO TAI KHOAN */}

          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              Số tài khoản
            </label>

            <input
              type="text"
              inputMode="numeric"
              maxLength={25}
              value={config.bankAccount}
              onChange={(e) => {
                setConfig((prev) => ({
                  ...prev,
                  bankAccount:
                    e.target.value.replace(/\D/g, ""),
                }));
                setMessage("");
              }}
              placeholder="Nhập số tài khoản ngân hàng"
              className={inputClass}
            />
          </div>

          {/* TEN CHU TAI KHOAN */}

          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              Tên chủ tài khoản
            </label>

            <input
              type="text"
              maxLength={100}
              value={config.accountName}
              onChange={(e) => {
                setConfig((prev) => ({
                  ...prev,
                  accountName:
                    e.target.value.toUpperCase(),
                }));
                setMessage("");
              }}
              placeholder="Nhập tên chủ tài khoản"
              className={inputClass}
            />
          </div>

          {/* NOI DUNG CHUYEN KHOAN */}

          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              Nội dung chuyển khoản
            </label>

            <input
              type="text"
              maxLength={25}
              value={config.paymentContent}
              onChange={(e) => {
                setConfig((prev) => ({
                  ...prev,
                  paymentContent:
                    e.target.value.toUpperCase(),
                }));
                setMessage("");
              }}
              className={inputClass}
            />

            <div className="mt-1 flex justify-between text-xs text-slate-500">
              <span>
                Sử dụng chữ không dấu và số.
              </span>
              <span>
                {config.paymentContent.length}/25
              </span>
            </div>
          </div>

          {/* THONG BAO */}

          {message && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              {message}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* NUT LUU */}

          <div className="flex justify-end border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={saveConfig}
              className="rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
            >
              {saving
                ? "Đang lưu..."
                : "Lưu cấu hình"}
            </button>
          </div>

        </div>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Kiểm tra chính xác thông tin tài khoản trước khi lưu.
          Khi thay đổi tài khoản, cần kiểm tra lại mã QR bằng
          ứng dụng ngân hàng trước khi sử dụng cho khách hàng.
        </div>

      </div>
    </div>
  );
}
