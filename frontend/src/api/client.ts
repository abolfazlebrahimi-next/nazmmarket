import { userFacingError } from "../../../shared/userFacingError.mjs";
import type { WireDiscountCode } from "../discountCodes";
import type {
  Address,
  CartState,
  FirstOffer,
  Order,
  Product,
  Store as StoreType,
  User,
} from "../data";

/** All panels use the shared main-server API configuration. */
import { apiUrl, apiMedia } from "./base";
export { API_BASE } from "./base";

const TOKEN_KEY = "naz_token";

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string | null) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 0, code = "error") {
    super(userFacingError(message, status));
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type Options = { method?: string; body?: unknown; auth?: boolean };

async function request<T>(path: string, options: Options = {}): Promise<T> {
  const { method = "GET", body, auth = true } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = tokenStore.get();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      "ارتباط با سرور برقرار نشد. اتصال اینترنت یا سرور را بررسی کنید.",
      0,
      "network",
    );
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const err = (data as { error?: { message?: string; code?: string } })
      ?.error;
    const fallback = path.endsWith("/auth/login")
      ? "شماره موبایل یا رمز عبور اشتباه است."
      : path.endsWith("/auth/register")
        ? "ثبت‌نام انجام نشد؛ اطلاعات واردشده را بررسی کنید."
        : "درخواست انجام نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.";
    const message = err?.message;
    throw new ApiError(
      typeof message === "string" && message.trim() ? message : fallback,
      res.status,
      typeof err?.code === "string" && err.code.trim() ? err.code : "error",
    );
  }

  return apiMedia((data ?? {}) as T);
}

/* ------------------------------------------------------------------ */
/* wire types                                                          */
/* ------------------------------------------------------------------ */

type WireProduct = Omit<Product, "icon"> & { icon?: string };
export type CatalogResponse = {
  products: WireProduct[];
  stores: StoreType[];
  categories: { id: string; name: string; icon?: string }[];
  brands?: { name: string; color: string }[];
  promos: WireDiscountCode[];
  firstOffers?: FirstOffer[];
};

export type AuthResponse = { token: string; user: User; addresses: Address[] };
export type OtpVerifyResponse =
  | AuthResponse
  | { needsRegistration: true; signupToken: string };

export type ServerState = {
  user: User;
  cart: CartState;
  favorites: number[];
  addresses: Address[];
  orders: Order[];
  wallet: number;
  pro: boolean;
  firstOrderEligible: boolean;
  firstPurchaseEligible: boolean;
  freeDeliveryCredits?: number;
};

export type WalletTx = {
  id: number;
  orderId: string | null;
  kind: string;
  amount: number;
  note: string;
  createdAt: string;
};

/* ------------------------------------------------------------------ */
/* endpoints                                                           */
/* ------------------------------------------------------------------ */

export const api = {
  deliveryQuote: (body: {
    storeId: number;
    addressId?: number;
    items: Record<number, number>;
  }) =>
    request<{ quote: { fee: number } }>("/delivery/quote", {
      method: "POST",
      body,
    }),
  auth: {
    entryMethod: (phone: string) => request<{method:"password"|"otp"}>("/auth/entry-method",{method:"POST",body:{phone,role:"customer"},auth:false}),
    passwordEntry:(phone:string,password:string)=>request<AuthResponse>("/auth/password-entry",{method:"POST",body:{phone,password},auth:false}),
    login: (phone: string, password: string) =>
      request<AuthResponse>("/auth/login", {
        method: "POST",
        body: { phone, password },
        auth: false,
      }),
    requestOtp: (phone: string, purpose: "login" | "password_reset" = "login") =>
      request<{ ok: boolean; message: string }>("/auth/otp/request", {
        method: "POST",
        body: { phone, purpose },
        auth: false,
      }),
    verifyOtp: (phone: string, code: string) =>
      request<OtpVerifyResponse>("/auth/otp/verify", {
        method: "POST",
        body: { phone, code },
        auth: false,
      }),
    completeOtpRegistration: (payload: {
      signupToken: string;
      name: string;
      password: string;
    }) =>
      request<AuthResponse>("/auth/otp/register", {
        method: "POST",
        body: payload,
        auth: false,
      }),
    verifyPasswordResetOtp: (phone: string, code: string) =>
      request<{ resetToken: string }>("/auth/otp/verify-reset", {
        method: "POST",
        body: { phone, code },
        auth: false,
      }),
    resetPassword: (resetToken: string, password: string) =>
      request<AuthResponse>("/auth/otp/reset-password", {
        method: "POST",
        body: { resetToken, password },
        auth: false,
      }),
    logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
    me: () => request<{ user: User }>("/auth/me"),
    updateProfile: (patch: {
      firstName?: string;
      lastName?: string;
      password?: string;
    }) =>
      request<{ user: User }>("/auth/profile", {
        method: "PATCH",
        body: patch,
      }),
  },

  /** Catalog can be fetched without a session. */
  catalog: () => request<CatalogResponse>("/catalog", { auth: false }),
  search: (q: string) =>
    request<{ stores: StoreType[]; products: WireProduct[] }>(
      `/search?q=${encodeURIComponent(q)}`,
      { auth: false },
    ),

  state: () => request<ServerState>("/me/state"),

  cart: {
    save: (cart: CartState) =>
      request<{ cart: CartState }>("/me/cart", { method: "PUT", body: cart }),
  },

  favorites: {
    save: (ids: number[]) =>
      request<{ favorites: number[] }>("/me/favorites", {
        method: "PUT",
        body: { ids },
      }),
  },

  addresses: {
    save: (addresses: Address[]) =>
      request<{ addresses: Address[] }>("/me/addresses", {
        method: "PUT",
        body: { addresses },
      }),
  },

  payments: {
    config:()=>request<{onlineEnabled:boolean}>("/payments/config"),
    start:(id:string)=>request<{checkoutUrl:string}>(`/orders/${encodeURIComponent(id)}/payment`,{method:"POST"}),
    verify:(id:string)=>request<{order:Order;paymentStatus:string}>(`/orders/${encodeURIComponent(id)}/payment/verify`,{method:"POST"}),
  },
  orders: {
    get:(id:string)=>request<{order:Order}>(`/orders/${encodeURIComponent(id)}`),
    place: (payload: {
      storeId: number;
      items: Record<number, number>;
      addressId?: number;
      addressTitle?: string;
      addressText?: string;
      slot?: string;
      payment?: "online" | "cash" | "wallet";
    useWallet?: boolean;
      deliveryPayment?: "door" | "prepaid";
      /** «دریافت حضوری» یا «ارسال با پیک» (پیش‌فرض پیک). */
      deliveryMode?: "courier" | "pickup";
      promoCode?: string | null;
      firstOrderProductId?: number | null;
    }) =>
      request<{ order: Order }>("/orders", { method: "POST", body: payload }),
    list: () => request<{ orders: Order[] }>("/orders"),
    /** Customer cancels while the store has not confirmed (status 1). */
    cancel: (id: string) =>
      request<{ order: Order }>(`/orders/${encodeURIComponent(id)}/cancel`, {
        method: "PATCH",
      }),
    /**
     * Customer hands the order to another store (available twenty minutes in,
     * while still unconfirmed). Fails with no_other_store when nobody can take
     * the same items over.
     */
    reassign: (id: string) =>
      request<{ order: Order }>(`/orders/${encodeURIComponent(id)}/reassign`, {
        method: "PATCH",
      }),
    deliveryCode: (id: string) =>
      request<{ code: string; expiresAt: string }>(
        `/orders/${encodeURIComponent(id)}/delivery-code`,
      ),
    events: (id: string) =>
      request<{
        events: { status: number; actor_role: string; created_at: string }[];
      }>(`/orders/${encodeURIComponent(id)}/events`),
  },

  promos: {
    apply: (code: string, subtotal: number, storeId: number) =>
      request<{
        applied: boolean;
        amount: number;
        message?: string;
        /** The matched row, platform or store, as `mapPromo` serialises it. */
        promo?: WireDiscountCode & { storeId?: number | null };
      }>("/promos/apply", {
        method: "POST",
        body: { code, subtotal, storeId },
      }),
    list: () => request<{ promos: WireDiscountCode[] }>("/promos"),
  },

  wallet: {
    get: () =>
      request<{ wallet: number; tx: WalletTx[] }>("/me/wallet"),
    topUp: (amount: number,requestId:string) => request<{id:string;checkoutUrl:string}>('/me/wallet/topup',{method:'POST',body:{amount,requestId}}),
    topUps:()=>request<{rows:{id:string;amount_rial:number;settled_at:string|null;created_at:string}[]}>('/me/wallet/topups'),
    verifyTopUp:(id:string)=>request<{wallet:number;paid:boolean}>(`/me/wallet/topups/${encodeURIComponent(id)}/verify`,{method:'POST'}),
  },

  pro: {
    set: (active: boolean) =>
      request<{ pro: boolean }>("/me/pro", {
        method: "PATCH",
        body: { active },
      }),
  },

  health: () => request<{ ok: boolean }>("/health", { auth: false }),
};
