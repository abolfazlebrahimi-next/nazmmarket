import brandLogo from "../assets/nazarabad-shop-logo.png?inline";
import { BadgeCheck, Clock3, Flame, Heart, Minus, Plus, Star, TicketPercent, Trash2, X, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Product, Store as StoreType } from "../data";
import { discountOf, faNum } from "../data";
import type { CardHandlers } from "../ctx";

export const pd = (v: string | number) => String(v).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
export const toEn = (v: string) => v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
export const pad2 = (v: number) => String(v).padStart(2, "0");

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function Wordmark({ twoLine = false, size = "text-[20px]", className = "" }: { twoLine?: boolean; size?: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 ${size} font-black leading-[1.1] tracking-tight text-brand ${className}`}
      aria-label="نظرآباد شاپ"
    >
      <img
        src={brandLogo}
        alt=""
        aria-hidden="true"
        className="h-11 w-14 shrink-0 object-contain"
      />
      <span>
        {twoLine ? (
          <>
            نظرآباد
            <br />
            شاپ
          </>
        ) : (
          "نظرآباد شاپ"
        )}
      </span>
    </span>
  );
}

export function QtyStepper({ qty, onInc, onDec, small = false }: { qty: number; onInc: () => void; onDec: () => void; small?: boolean }) {
  const btn = small ? "h-7 w-7" : "h-9 w-9";
  return (
    <div className={`inline-flex items-center gap-1 rounded-full border border-line bg-white shadow-sm ${small ? "p-0.5" : "p-1"}`} dir="ltr">
      <button type="button" onClick={onDec} aria-label="کم کردن" className={`${btn} flex items-center justify-center rounded-full text-ink transition hover:bg-brand-soft hover:text-brand active:scale-90`}>
        {qty <= 1 ? <Trash2 className={small ? "h-3.5 w-3.5" : "h-4 w-4"} /> : <Minus className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />}
      </button>
      <span className={`min-w-5 text-center font-extrabold ${small ? "text-xs" : "text-sm"}`}>{pd(qty)}</span>
      <button type="button" onClick={onInc} aria-label="افزودن" className={`${btn} flex items-center justify-center rounded-full text-ink transition hover:bg-brand-soft hover:text-brand active:scale-90`}>
        <Plus className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
    </div>
  );
}

export function ProductVisual({
  product,
  size = "md",
  hideDiscount = false,
}: {
  product: Product;
  size?: "md" | "lg";
  hideDiscount?: boolean;
}) {
  const Icon = product.icon;
  const image = product.imageUrl;
  const [loadedImage, setLoadedImage] = useState<string | null>(null);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  // گاهی مرورگر عکس کش‌شده را بدون رویداد load تحویل می‌دهد و عکس نامرئی می‌ماند؛
  // با بررسی img.complete آن را آشکار می‌کنیم و در صورت خطای گذرا یک بار دیگر
  // با پارامتر تازه تلاش می‌کنیم؛ بعد از آن به آیکون کالا برمی‌گردیم.
  const [attempt, setAttempt] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    setLoadedImage(null);
    setFailedImage(null);
    setAttempt(0);
  }, [image]);
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) setLoadedImage(image ?? null);
  }, [image, attempt]);
  const src =
    image && attempt > 0
      ? `${image}${image.includes("?") ? "&" : "?"}r=${attempt}`
      : image;
  const imageReady = !!image && loadedImage === image;
  const imageFailed = !!image && failedImage === image;
  return (
    <div
      className={`relative flex items-center justify-center aspect-square w-full overflow-hidden rounded-2xl bg-gradient-to-br ${product.bg}`}
    >
      {image && !imageFailed ? (
        <>
          <div aria-hidden="true" className={`absolute inset-2 skeleton-shimmer rounded-xl ${imageReady ? "hidden" : ""}`} />
          <img
            ref={imgRef}
            src={src}
            alt={product.name}
            className={`absolute inset-0 h-full w-full object-contain bg-transparent p-1 transition-opacity duration-200 ${imageReady ? "opacity-100" : "opacity-0"}`}
            loading="lazy"
            onLoad={() => setLoadedImage(image)}
            onError={() => {
              if (attempt < 1) setAttempt((a) => a + 1);
              else setFailedImage(image);
            }}
          />
        </>
      ) : (
        <>
          <div className="absolute -left-5 -top-6 h-20 w-20 rounded-full bg-white/25" />
          <div className="absolute -bottom-8 -right-4 h-24 w-24 rounded-full bg-white/20" />
          <Icon
            className={`${size === "lg" ? "h-24 w-24" : "h-11 w-11"} relative drop-shadow-sm ${product.iconColor}`}
            strokeWidth={1.4}
          />
        </>
      )}
      {!hideDiscount && discountOf(product) > 0 && (
        <span className="absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-lg bg-brand px-1.5 py-1 text-[10px] font-black text-white shadow">
          <Flame className="h-3 w-3 fill-current" /> ٪{pd(discountOf(product))}
        </span>
      )}
    </div>
  );
}

export function ProductCard({
  product,
  h,
  width,
  firstOrderOffer,
}: {
  product: Product;
  h: CardHandlers;
  width?: string;
  firstOrderOffer?: {
    selected: boolean;
    onSelect: () => void;
    /** درصد تخفیف خرید اولِ فروشگاه (۱۵ تا ۱۰۰)؛ پیش‌فرض ۵۰. */
    percent?: number;
  };
}) {
  const qty = h.qtyOf(product.id);
  const offerPrice =
    product.price -
    Math.floor((product.price * (firstOrderOffer?.percent ?? 50)) / 100);
  // The price is the decision; the amount saved is a footnote under it, so the
  // struck-through old price is replaced by the saving itself.
  const saved = firstOrderOffer
    ? product.price - offerPrice
    : Math.max(0, Number(product.oldPrice ?? 0) - Number(product.price));
  return (
    <article className={`market-product ${width ?? ""}`}>
      <div className="market-product-image">
        <button
          type="button"
          className="market-product-open"
          onClick={() => h.onOpen(product)}
          aria-label={product.name}
        >
          <ProductVisual product={product} hideDiscount />
        </button>
        {(firstOrderOffer || discountOf(product) > 0) && (
          <span className="market-product-discount">
            {firstOrderOffer
              ? pd(firstOrderOffer.percent ?? 50)
              : pd(discountOf(product))}
            ٪
          </span>
        )}
        <button
          type="button"
          className="market-product-favorite"
          onClick={() => h.onFav(product.id)}
          aria-label="افزودن به علاقه‌مندی‌ها"
          aria-pressed={h.isFav(product.id)}
        >
          <Heart
            size={21}
            className={h.isFav(product.id) ? "fill-red-500 text-red-500" : ""}
          />
        </button>
        <div className="market-product-add">
          {firstOrderOffer ? (
            <button
              type="button"
              className={`product-add-button ${firstOrderOffer.selected ? "is-selected" : ""}`}
              onClick={firstOrderOffer.onSelect}
              aria-label={`انتخاب یک عدد ${product.name} با تخفیف خرید اول`}
              aria-pressed={firstOrderOffer.selected}
            >
              {firstOrderOffer.selected ? (
                <BadgeCheck size={23} />
              ) : (
                <Plus size={23} />
              )}
            </button>
          ) : qty === 0 ? (
            <button
              type="button"
              className="product-add-button"
              onClick={() => h.onAdd(product)}
              aria-label={`افزودن ${product.name} به سبد`}
            >
              <Plus size={23} />
            </button>
          ) : (
            <QtyStepper
              small
              qty={qty}
              onInc={() => h.onAdd(product)}
              onDec={() => h.onDec(product.id)}
            />
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => h.onOpen(product)}
        className="market-product-name"
      >
        {product.name}
      </button>
      <div className="market-product-price">
        <strong>
          {faNum(firstOrderOffer ? offerPrice : product.price)}{" "}
          <small>تومان / {product.unit === "کیلو" || product.unit === "کیلوگرم" ? "کیلو" : "عدد"}</small>
        </strong>
        {saved > 0 && (
          <em className="market-product-saving">
            {faNum(saved)} تومان تخفیف
          </em>
        )}
      </div>
      {firstOrderOffer && (
        <p className="market-offer-unit">فقط یک {product.unit === "کیلو" || product.unit === "کیلوگرم" ? "کیلو" : "عدد"} · خرید اول</p>
      )}
    </article>
  );
}

/**
 * کارت «خرید اول» مانند تصویر مرجع: چیپ درصد با شعله، «تنها ۱ عدد»، دکمهٔ +
 * روی تصویر و قیمت با قیمت قدیمی خط‌خورده.
 * فقط یک کالا انتخاب می‌شود؛ انتخاب دوم جایگزین اولی می‌شود.
 */
export function FirstOfferCard({
  product,
  percent,
  state,
  onOpen,
  onAdd,
}: {
  product: Product;
  percent: number;
  /** offer: قابل انتخاب با تخفیف؛ selected: انتخاب‌شده (انتخاب دوم جایگزینش می‌کند). */
  state: "offer" | "selected";
  onOpen: () => void;
  onAdd: () => void;
}) {
  const off = Math.floor((product.price * percent) / 100);
  return (
    <article
      className={`first-order-card ${state === "selected" ? "is-selected" : ""}`}
    >
      <div className="first-order-card-visual">
        <button
          type="button"
          className="fo-card-open"
          onClick={onOpen}
          aria-label={product.name}
        >
          <ProductVisual product={product} hideDiscount />
        </button>
        <span className="first-order-card-chip">
          <Flame className="h-2.5 w-2.5 fill-current" />
          {pd(percent)}٪
        </span>
        {state === "offer" ? (
          <span className="first-order-card-limit">تنها ۱ عدد</span>
        ) : (
          <span className="first-order-card-limit is-selected-label">
            انتخاب شد ✓
          </span>
        )}
        <button
          type="button"
          className="first-order-card-add"
          onClick={onAdd}
          aria-label={`افزودن ${product.name} به سبد`}
        >
          <Plus className="h-4 w-4" strokeWidth={3} />
        </button>
      </div>
      <button type="button" className="first-order-card-name" onClick={onOpen}>
        {product.name}
      </button>
      <div className="first-order-card-price">
        <strong>{faNum(product.price - off)} تومان / {product.unit === "کیلو" || product.unit === "کیلوگرم" ? "کیلو" : "عدد"}</strong>
        <del>{faNum(product.price)}</del>
      </div>
    </article>
  );
}

export function StoreAvatar({
  store,
  className = "",
}: {
  store: StoreType;
  className?: string;
}) {
  const image = store.logoUrl ?? store.photoUrl;
  const [readyImage, setReadyImage] = useState<string | null>(null);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  // مانند ProductVisual: عکس کش‌شده بدون رویداد load هم آشکار می‌شود و خطای گذرا
  // یک بار با پارامتر تازه تلاش می‌شود.
  const [attempt, setAttempt] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    setReadyImage(null);
    setFailedImage(null);
    setAttempt(0);
  }, [image]);
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) setReadyImage(image ?? null);
  }, [image, attempt]);
  const src =
    image && attempt > 0
      ? `${image}${image.includes("?") ? "&" : "?"}r=${attempt}`
      : image;
  const ready = !!image && readyImage === image;
  const failed = !!image && failedImage === image;
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br ${store.gradient} font-black text-white ${className}`}
    >
      {image && !failed && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 skeleton-shimmer ${ready ? "hidden" : ""}`}
        />
      )}
      {(!image || failed) && <span>{store.initial}</span>}
      {image && !failed && (
        <img
          ref={imgRef}
          src={src}
          alt={`لوگوی ${store.name}`}
          loading="lazy"
          onLoad={() => setReadyImage(image)}
          onError={() => {
            if (attempt < 1) setAttempt((a) => a + 1);
            else setFailedImage(image);
          }}
          className={`absolute inset-0 h-full w-full bg-white p-1.5 object-contain transition-opacity duration-200 ${ready ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </span>
  );
}

export function StoreCard({ store, onOpen }: { store: StoreType; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full gap-3 border-b border-line bg-white p-4 text-right transition last:border-0 hover:bg-[#fffaf6] active:bg-brand-soft/50">
      <StoreAvatar store={store} className="h-16 w-16 rounded-[20px] text-base shadow-md" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-extrabold text-ink">{store.name}</span>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-muted">
          {store.isNew ? (
            <span className="font-bold text-ink">جدید</span>
          ) : (
            <span className="inline-flex items-center gap-0.5 font-bold text-ink">
              <Star className="h-3 w-3 fill-[#ffb020] text-[#ffb020]" /> {pd((store.rating ?? 0).toFixed(1))}
            </span>
          )}
          <span className="text-line">|</span>
          <span>تا {pd(store.minutes)} دقیقه</span>
          <span className="text-line">|</span>
          <span>ارسال {faNum(store.fee)} · با مشتری</span>
        </span>
        <span className="mt-1 block truncate text-[10px] text-muted">{store.area}</span>
        <span className="mt-2 flex flex-wrap gap-1.5">
          {store.tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-md bg-[#f4f3f0] px-1.5 py-1 text-[9px] font-bold text-[#55524e]">
              {t.includes("تضمین") ? <BadgeCheck className="h-3 w-3 text-mint" /> : t.includes("توربو") ? <Zap className="h-3 w-3 fill-[#ffb020] text-[#ffb020]" /> : <Clock3 className="h-3 w-3 text-brand" />}
              {t}
            </span>
          ))}
          {store.offText && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#f4f3f0] px-1.5 py-1 text-[9px] font-bold text-[#55524e]">
              <TicketPercent className="h-3 w-3 text-brand" /> {store.offText}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

export function Sheet({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center lg:items-center lg:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="بستن" onClick={onClose} className="fade-in absolute inset-0 bg-ink/45 backdrop-blur-[2px]" />
      <div className={`sheet-up relative max-h-[86dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[26px] bg-white px-5 pb-8 pt-3 app-scroll lg:max-w-lg lg:rounded-[24px] ${className}`}>
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line md:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-black text-ink">{title}</h3>
          <button type="button" onClick={onClose} aria-label="بستن" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f4f3f0] text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Modal({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-5" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="بستن" onClick={onClose} className="fade-in absolute inset-0 bg-ink/50 backdrop-blur-[2px]" />
      <div className="modal-in relative w-full max-w-[420px] rounded-[26px] bg-white p-4 shadow-2xl">{children}</div>
    </div>
  );
}

export function BackButton({onBack,className=""}:{onBack:()=>void;className?:string}) {
  return <button type="button" onClick={onBack} aria-label="بازگشت" className={`back-button ${className}`}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>;
}
export function ScreenHeader({
  title,
  onBack,
  end,
  hideOnDesktop = false,
}: {
  title: string;
  onBack: () => void;
  end?: ReactNode;
  /**
   * Browse screens are reachable from the desktop header, so the whole heading
   * — the chevron *and* its caption — is dropped there and kept on touch
   * layouts only. Hiding only the button used to leave an orphan title.
   */
  hideOnDesktop?: boolean;
}) {
  return (
    <div className={`screen-heading${hideOnDesktop ? " no-desktop-heading" : ""}`}>
      <BackButton onBack={onBack} />
      <h1>{title}</h1>
      {end}
    </div>
  );
}

/**
 * Placeholder for an empty list. `align="start"` pins the block to the
 * top-inline corner instead of floating it in the middle of a tall panel, which
 * is what the cart and sheet surfaces want.
 */
export function Empty({
  icon: Icon,
  title,
  desc,
  actionLabel,
  onAction,
  align = "center",
}: {
  icon: typeof X;
  title: string;
  desc: string;
  actionLabel?: string;
  onAction?: () => void;
  align?: "center" | "start";
}) {
  const start = align === "start";
  return (
    <div
      className={`flex flex-col gap-0 px-6 ${
        start ? "items-start py-6 text-start" : "items-center py-16 text-center sm:py-24"
      }`}
    >
      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#f4f3f0]">
        <Icon className="h-9 w-9 text-muted" />
      </span>
      <p className="mt-4 text-[14px] font-black text-ink">{title}</p>
      <p className={`mt-1.5 max-w-64 text-[11px] font-medium leading-5 text-muted ${start ? "" : "mx-auto"}`}>
        {desc}
      </p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="mt-5 rounded-2xl bg-brand px-5 py-3 text-[12px] font-black text-white shadow-lg shadow-brand/30 transition active:scale-95">
          {actionLabel}
        </button>
      )}
    </div>
  );
}
