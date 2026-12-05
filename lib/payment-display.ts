
import { auth } from "@/lib/firebase";

type DisplayStatus = "idle" | "payment" | "success";

export async function updatePaymentDisplay(
  status: DisplayStatus,
  amount: number = 0,
  content: string = ""
): Promise<boolean> {
  try {
    const user = auth.currentUser;

    if (!user) return false;

    const token = await user.getIdToken();

    const response = await fetch("/api/payment-display", {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },

      body: JSON.stringify({
        status,
        amount: Math.max(0, Math.round(amount)),
        content,
      }),

      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.warn(
        "Payment display error:",
        response.status
      );

      return false;
    }

    return true;
  } catch (error) {
    console.warn(
      "Cannot update payment display:",
      error
    );

    return false;
  }
}
