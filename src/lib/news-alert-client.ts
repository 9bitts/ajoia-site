export type NewsAlertResult = NotificationPermission | "error";

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) output[index] = raw.charCodeAt(index);
  return output;
}

async function saveSubscription(subscription: PushSubscription) {
  const response = await fetch("/api/avisos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
  if (!response.ok) throw new Error("save");
}

export function registerNewsWorker() {
  if (!("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}

async function subscriptionFor(publicKey: string) {
  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const current = await registration.pushManager.getSubscription();
  if (current) return current;
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });
}

export async function enableNewsAlert(publicKey: string): Promise<NewsAlertResult> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;
  try {
    const subscription = await subscriptionFor(publicKey);
    await saveSubscription(subscription);
    return "granted";
  } catch {
    return "error";
  }
}

/** Quem já autorizou continua inscrito, sem ver o cartão de novo. */
export async function syncGrantedNewsAlert(publicKey: string) {
  if (Notification.permission !== "granted") return;
  try {
    const subscription = await subscriptionFor(publicKey);
    await saveSubscription(subscription);
  } catch {
    // A visita segue. O cartão volta a aparecer se a permissão voltar ao padrão.
  }
}
