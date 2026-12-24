import {rawNumber,formatNumber} from "../../../shared/numberFormat.mjs";
import {requestId as newRequestId} from "../../../shared/financialRequestId";
import { openOnlineSupport } from "../../../shared/goftino";
import { SUPPORT_PHONES } from "../support";
import { useEffect, useState } from "react";
import {
  Check,
  Plus,
  Minus,
  Headphones,
  Heart,
  Info,
  LoaderCircle,
  LogIn,
  LogOut,
  MessageSquareText,
  Phone,
  ReceiptText,
  ShieldCheck,
  TicketPercent,
  UserRound,
  Wallet,
} from "lucide-react";
import { Empty, pd, ScreenHeader, Sheet } from "../components/ui";
import { api } from "../api/client";
import type { WalletTx } from "../api/client";
import type { AppCtx } from "../ctx";
import type { User } from "../data";
import { discountCodes, faNum } from "../data";
import type { DiscountCode } from "../discountCodes";
import {
  readDiscountCodes,
  discountValue,
  discountConditions,
  codeFamilyLabel,
} from "../discountCodes";
import { formatJalaliDay } from "../../../shared/persianDate";

export function AccountView({ c }: { c: AppCtx }) {
  const fullName = [c.user?.firstName, c.user?.lastName]
    .filter(Boolean)
    .join(" ").trim();
  const name = fullName || (c.isGuest ? "کاربر مهمان" : "بدون نام");
  const phone = c.user?.phone ? pd(c.user.phone) : "بدون شماره";

  const rows: {
    icon: typeof Heart;
    label: string;
    desc?: string;
    pill?: string;
    pillCls?: string;
    sheet?: string;
    action?: () => void;
  }[] = [
    {
      icon: ReceiptText,
      label: "تاریخچه سفارش‌ها",
      desc: "خریدهای تکمیل‌شده و لغوشده",
      action: () => c.openSub({ name: "order-history" }),
    },
    {
      icon: UserRound,
      label: "مشخصات حساب",
      desc: "نام، نام خانوادگی و رمز عبور",
      pill: "ویرایش",
      pillCls: "bg-[#f4f3f0] text-ink",
      sheet: "profile",
    },
    {
      icon: Wallet,
      label: "کیف پول",
      desc: `موجودی: ${faNum(c.wallet)} تومان`,
      sheet: "wallet",
    },
    {
      icon: Heart,
      label: "کالاهای مورد علاقه‌ی من",
      desc: `${pd(c.favorites.length)} کالا`,
      action: () => c.openSub({ name: "favorites" }),
    },
    {
      icon: TicketPercent,
      label: "کدهای تخفیف من",
      action: () => c.openSub({ name: "account-detail", id: "codes" }),
    },
    {
      icon: ReceiptText,
      label: "مبالغ سفارش‌ها",
      action: () => c.openSub({ name: "account-detail", id: "payments" }),
    },
    { icon: Headphones, label: "پشتیبانی", sheet: "support" },
    { icon: Info, label: "قوانین و مقررات", sheet: "rules" },
    { icon: ShieldCheck, label: "حریم خصوصی", sheet: "privacy" },
  ];

  return (
    <div className="fade-rise mx-auto w-full max-w-3xl px-4 pb-24 pt-4 md:pb-6">
      <section className="account-panel overflow-hidden rounded-[24px] border border-line bg-white shadow-sm">
        <div className="border-b border-line bg-white px-5 pb-2 pt-5">
          <h2 className="text-[17px] font-black text-ink">حساب کاربری</h2>
          <button
            type="button"
            onClick={() => c.setSheet("profile")}
            aria-label="ویرایش پروفایل"
            className="mt-3 flex w-full items-center gap-3 pb-3 text-right transition hover:opacity-80"
          >
            <span
              className="flex shrink-0 items-center justify-center rounded-full border-2 border-line bg-brand-soft text-brand"
              style={{ height: 52, width: 52 }}
            >
              <UserRound className="h-6 w-6" />
            </span>
            <span className="flex-1">
              <span className="block text-[16px] font-black text-ink">
                {name}
              </span>
              <span
                className="mt-0.5 block text-[12px] font-medium text-muted"
                dir="ltr"
                style={{ textAlign: "right" }}
              >
                {phone}
              </span>
            </span>
          </button>
        </div>

        {c.isGuest && (
          <div className="px-4 pt-3 lg:px-5">
            <div className="flex items-center gap-3 rounded-2xl border border-brand/25 bg-brand-soft/70 p-3.5">
              <LogIn className="h-5 w-5 shrink-0 text-brand" />
              <p className="flex-1 text-[11px] font-bold leading-5 text-brand-dark">
                در حالت مهمان هستید؛ سفارش‌ها فقط روی همین دستگاه ذخیره می‌شوند.
              </p>
              <button
                type="button"
                onClick={() => c.requireLogin()}
                className="shrink-0 rounded-xl bg-brand px-3 py-2 text-[11px] font-black text-white"
              >
                ورود / ثبت‌نام
              </button>
            </div>
          </div>
        )}

        <div className="border-t border-line bg-white">
          {rows.map((row) => (
            <button
              key={row.label}
              type="button"
              onClick={() =>
                row.action ? row.action() : row.sheet && c.setSheet(row.sheet)
              }
              className="flex w-full items-center gap-3 border-b border-line px-4 py-4 text-right transition last:border-0 hover:bg-[#fffaf6] active:bg-brand-soft/40"
            >
              <row.icon
                className="shrink-0 text-ink"
                strokeWidth={1.8}
                style={{ height: 22, width: 22 }}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-ink">
                  {row.label}
                </span>
                {row.desc && (
                  <span className="mt-0.5 block text-[11px] font-medium text-muted">
                    {row.desc}
                  </span>
                )}
              </span>
              {row.pill && (
                <span
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[10.5px] font-black ${row.pillCls}`}
                >
                  {row.pill}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => (c.isGuest ? c.requireLogin() : c.logout())}
            className="flex w-full items-center gap-3 px-4 py-4 text-right transition hover:bg-red-50/60"
          >
            <LogOut
              className="shrink-0 text-ink"
              strokeWidth={1.8}
              style={{ height: 22, width: 22 }}
            />
            <span className="flex-1 text-[13.5px] font-extrabold text-ink">
              {c.isGuest ? "ورود به حساب" : "خروج"}
            </span>
          </button>
        </div>
        <p className="border-t border-line bg-[#fafbf9] px-5 py-3 text-[10px] font-medium text-muted">
          نسخه ۲.۰.۰ ·{" "}
          {c.isGuest
            ? "حالت مهمان (ذخیره روی این دستگاه)"
            : "حساب متصل به سرور نظرآباد شاپ"}
        </p>
      </section>
    </div>
  );
}

export function AccountSheetHost({ c }: { c: AppCtx }) {
  const sheet = c.sheet;
  if (!sheet) return null;
  const close = () => c.setSheet(null);
  if(/^wallet:\d+$/.test(sheet))return <WalletSheet key={sheet} c={c} close={close} initialAmount={Number(sheet.split(':')[1])} checkout />;
  switch (sheet) {
    case "wallet":
      return <WalletSheet c={c} close={close} />;
    case "support":
      return (
        <Sheet title="پشتیبانی نظرآباد شاپ" onClose={close}>
          <div className="space-y-2.5 text-[12px] font-semibold leading-6 text-muted">
            <p>
              تیم پشتیبانی نظرآباد شاپ هر روز از ساعت ۷ صبح تا ۱۲ شب پاسخ‌گوی
              شماست.
            </p>
            <p>
              برای ارتباط مستقیم با پشتیبانی با یکی از شماره‌های زیر تماس
              بگیرید:
            </p>
            {SUPPORT_PHONES.map((number) => (
              <a
                key={number}
                href={`tel:${number}`}
                className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 text-ink transition hover:border-brand/40"
              >
                <Phone className="h-5 w-5 shrink-0 text-brand" />
                <span className="flex-1 text-left font-black" dir="ltr">
                  {pd(number)}
                </span>
                <span className="text-[10px] font-bold text-brand">تماس</span>
              </a>
            ))}
            <button
              type="button"
              onClick={() =>
                openOnlineSupport()
              }
              className="flex w-full items-center gap-3 rounded-2xl border border-line p-3.5 text-ink"
            >
              <MessageSquareText className="h-5 w-5 shrink-0 text-brand" />
              <span className="font-black">گفت‌وگوی آنلاین</span>
            </button>
          </div>
        </Sheet>
      );
    case "profile":
      return <ProfileSheet c={c} close={close} />;
    case "rules":
      return (
        <Sheet title="قوانین و مقررات" onClose={close}>
          <div className="space-y-3 text-[12px] font-medium leading-6 text-muted">
            <p>
              ۱. سفارش‌ها فقط در محدوده‌ی شهرستان نظرآباد (شهر نظرآباد،
              بیجارآباد و سیدجمال‌الدین) تحویل داده می‌شوند.
            </p>
            <p>
              ۲. در صورت ناموجود بودن کالا، مبلغ آن به کیف پول شما بازگردانده
              می‌شود یا کالای جایگزین با هماهنگی پیشنهاد می‌گردد.
            </p>
            <p>
              ۳. امکان لغو سفارش تا پیش از شروع آماده‌سازی توسط فروشگاه وجود
              دارد.
            </p>
            <p>
              ۴. هزینه ارسال براساس مسافت و وزن، در شرایط عادی ۵۰ تا ۸۰ هزار
              تومان و در باران و برف حداکثر ۱۰۰ هزار تومان محاسبه می‌شود.
            </p>
          </div>
        </Sheet>
      );
    case "privacy":
      return (
        <Sheet title="حریم خصوصی" onClose={close}>
          <div className="space-y-3 text-[12px] font-medium leading-6 text-muted">
            <p>
              نظرآباد شاپ اطلاعات شخصی شما (شماره تماس و آدرس) را فقط برای پردازش
              و تحویل سفارش استفاده می‌کند و آن را با اشخاص ثالث به اشتراک
              نمی‌گذارد.
            </p>
            <p>می‌توانید هر زمان درخواست حذف حساب و اطلاعات خود را ثبت کنید.</p>
          </div>
        </Sheet>
      );
    default:
      return null;
  }
}

/**
 * The account's own code shelf. Signed-in customers get `GET /api/promos`,
 * which merges store codes with the platform codes aimed at their account and
 * says whether they already used one; guests only see the public store codes
 * from the catalog, because "used" means nothing without an account.
 */
function DiscountCodeList({ c }: { c: AppCtx }) {
  const [mine, setMine] = useState<DiscountCode[] | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!c.user || c.isGuest) {
      setMine(null);
      return;
    }
    let alive = true;
    setLoading(true);
    api.promos
      .list()
      .then((r) => {
        if (alive) setMine(readDiscountCodes(r.promos));
      })
      .catch(() => {
        /* the catalog list stays on screen when the request fails */
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [c.user, c.isGuest]);

  const rows = mine ?? discountCodes;
  if (!rows.length)
    return (
      <div className="p-4">
        <Empty
          icon={TicketPercent}
          title="کد تخفیف فعالی ندارید"
          desc="کدهای معتبر فروشگاه و کدهای سراسری نظرآباد شاپ پس از فعال‌شدن، اینجا نمایش داده می‌شوند."
        />
      </div>
    );

  return (
    <div className="space-y-3 p-4">
      {loading && (
        <p className="flex items-center gap-2 text-[10.5px] font-medium text-muted">
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
          به‌روزرسانی کدها…
        </p>
      )}
      {rows.map((d) => (
        <CodeCard key={`${d.scope}:${d.code}`} c={c} code={d} />
      ))}
    </div>
  );
}

function CodeCard({ c, code: d }: { c: AppCtx; code: DiscountCode }) {
  // Read the id once so the click handler does not have to re-narrow it.
  const storeId = d.storeId;
  const conditions = discountConditions(d, faNum);
  const expiry = d.expiresAt ? formatJalaliDay(d.expiresAt) : "";
  const copy = () => {
    void navigator.clipboard?.writeText(d.code);
    c.toast("کد تخفیف کپی شد");
  };
  return (
    <article
      className={`flex items-start gap-3 rounded-3xl border border-line bg-white p-4 shadow-sm ${
        d.used ? "opacity-60" : ""
      }`}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <TicketPercent className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="text-[12px] font-black text-ink">{d.title}</p>
          <span className="rounded-lg bg-[#f4f3f0] px-1.5 py-0.5 text-[9px] font-black text-muted">
            {codeFamilyLabel(d)}
          </span>
          {d.used && (
            <span className="rounded-lg bg-[#fdeeec] px-1.5 py-0.5 text-[9px] font-black text-[#b0392c]">
              مصرف شده
            </span>
          )}
        </div>
        {!!d.desc && (
          <p className="mt-1 text-[10.5px] font-medium leading-5 text-muted">
            {d.desc}
          </p>
        )}
        <p dir="ltr" className="mt-1 text-left text-[11px] font-black tracking-wider text-brand">
          {d.code} · {discountValue(d, faNum)}
        </p>
        {(!!conditions.length || !!expiry) && (
          <p className="mt-1 text-[9.5px] font-medium leading-5 text-muted">
            {[...conditions, expiry ? `اعتبار تا ${expiry}` : ""].filter(Boolean).join(" · ")}
          </p>
        )}
        {d.scope === "platform" && (
          <p className="mt-1 text-[9.5px] font-medium text-muted">
            در هر فروشگاه معتبر است؛ پس از افزودن کالا در مرحلهٔ تسویه واردش کنید.
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-1.5">
        {!d.used && (
          <button
            type="button"
            onClick={copy}
            className="rounded-lg bg-[#f4f3f0] px-3 py-1.5 text-[10px] font-black text-ink"
          >
            کپی کد
          </button>
        )}
        {d.scope === "store" && storeId !== null && (
          <button
            type="button"
            onClick={() => {
              c.openSub({ name: "store", id: storeId });
              c.toast("پس از افزودن کالا، کد را در مرحلهٔ تسویه وارد کنید.");
            }}
            className="rounded-lg bg-brand px-3 py-1.5 text-[10px] font-black text-white"
          >
            فروشگاه
          </button>
        )}
      </div>
    </article>
  );
}

export function AccountDetailPage({
  c,
  kind,
}: {
  c: AppCtx;
  kind: "codes" | "payments";
}) {
  const title = kind === "codes" ? "کدهای تخفیف من" : "مبالغ سفارش‌ها";
  return (
    <div className="fade-rise mx-auto w-full max-w-3xl pb-6">
      <ScreenHeader
        title={title}
        onBack={() => c.closeSub()}
        hideOnDesktop
      />
      {kind === "codes" && (
        <DiscountCodeList c={c} />
      )}
      {kind === "payments" &&
        (c.orders.length ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            {c.orders.map((o) => (
              <article
                key={o.id}
                className="overflow-hidden rounded-3xl border border-line bg-white shadow-sm"
              >
                <div className="flex items-start gap-3 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                    <ReceiptText className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-black text-ink">
                      {o.storeName}
                    </p>
                    <p className="mt-1 text-[10px] font-medium text-muted">
                      سفارش {pd(o.id.replace("NM-", ""))} · {o.time}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#f4f3f0] px-2 py-1 text-[9px] font-bold text-muted">
                    {o.payment === "wallet"
                      ? "پرداخت از کیف پول · تسویه‌شده"
                      : o.payment === "cash"
                        ? "پرداخت در محل · ثبت‌نشده"
                        : "درگاه پرداخت متصل نیست"}
                  </span>
                </div>
                <div className="mx-4 flex items-center justify-between border-t border-line py-3">
                  <span className="text-[10px] font-bold text-muted">
                    مبلغ سفارش
                  </span>
                  <span className="rounded-xl bg-brand-soft px-3 py-2 text-[13px] font-black text-brand-dark">
                    {faNum(o.total)} تومان
                  </span>
                </div>
                <div className="h-1 bg-brand" />
              </article>
            ))}
          </div>
        ) : (
          <Empty
            icon={ReceiptText}
            title="پرداختی ثبت نشده"
            desc="پرداخت‌های سفارش‌های شما در این صفحه نمایش داده می‌شوند."
          />
        ))}
    </div>
  );
}

/* ---------------- wallet ---------------- */
function WalletSheet({ c, close, initialAmount=0,checkout=false }: { c: AppCtx; close: () => void; initialAmount?:number; checkout?:boolean }) {
  const [tx, setTx] = useState<WalletTx[] | null>(null);
  const [amount,setAmount]=useState(initialAmount?String(Math.max(1000,initialAmount)):''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [requestId,setRequestId]=useState(()=>newRequestId('WT'));
  const [topups,setTopups]=useState<{id:string;amount_rial:number;settled_at:string|null;created_at:string}[]>([]);
  useEffect(()=>{void api.wallet.topUps().then(r=>setTopups(r.rows)).catch(()=>setMessage('دریافت سوابق شارژ انجام نشد.'));},[]);
  const start=async(resumeAmount=Number(amount),resumeId=requestId)=>{setBusy(true);setMessage('');try{const r=await api.wallet.topUp(resumeAmount,resumeId);if(checkout){try{sessionStorage.setItem('naz-wallet-return',r.id);sessionStorage.setItem('naz-wallet-delivery',c.orderDeliveryMode);sessionStorage.setItem('naz-wallet-door',String(c.deliveryPayAtDoor));}catch{/* checkout can still be resumed manually */}}window.location.assign(r.checkoutUrl);}catch(e){setMessage(e instanceof Error?e.message:'شروع پرداخت انجام نشد.');}finally{setBusy(false);}};

  useEffect(() => {
    let alive = true;
    api.wallet
      .get()
      .then((res) => {
        if (!alive) return;
        setTx(res.tx);
        c.setWallet(res.wallet);
      })
      .catch(() => {
        if (alive) {setTx([]);setMessage("دریافت گردش کیف پول انجام نشد؛ دوباره باز کنید.");}
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const updateAmount=(value:number)=>{setAmount(value>0?String(Math.min(200000000,value)):'');setRequestId(newRequestId('WT'));};
  return (
    <Sheet title="افزایش موجودی" onClose={close} className="wallet-sheet">
      <div className="wallet-balance-row"><span>موجودی فعلی</span><strong>{faNum(c.wallet)} <small>تومان</small></strong></div>
      <div className="wallet-charge-content">
        {checkout&&<p className="wallet-deficit">برای تکمیل خرید، <strong>{faNum(initialAmount)} تومان</strong> کسری دارید. پس از شارژ، خرید را تأیید کنید.</p>}
        <div className="wallet-presets" aria-label="مبالغ پیشنهادی شارژ">{[100000,200000,500000].map(value=><button type="button" key={value} disabled={busy} onClick={()=>updateAmount((Number(amount)||0)+value)}><span>+ {faNum(value)}</span><small>تومان</small></button>)}</div>
        <div className="wallet-amount-control">
          <button type="button" className="wallet-step wallet-step-plus" aria-label="افزایش مبلغ به اندازه صد هزار تومان" disabled={busy||Number(amount)>=200000000} onClick={()=>updateAmount((Number(amount)||0)+100000)}><Plus size={26}/></button>
          <label className="wallet-amount-label"><span className="sr-only">مبلغ شارژ — تومان</span><input aria-label="مبلغ شارژ به تومان" autoComplete="off" type="text" inputMode="numeric" dir="ltr" value={amount?formatNumber(amount):''} disabled={busy} onChange={e=>{const digits=rawNumber(e.target.value).replace(/[^0-9]/g,'').slice(0,9);setAmount(digits);setRequestId(newRequestId('WT'));}} placeholder="سایر مبالغ"/>{amount&&<span className="wallet-amount-unit">تومان</span>}</label>
          <button type="button" className="wallet-step" aria-label="کاهش مبلغ به اندازه صد هزار تومان" disabled={busy||!Number(amount)} onClick={()=>updateAmount(Math.max(0,Number(amount)-100000))}><Minus size={26}/></button>
        </div>
        <p className="wallet-limit">مبالغ به تومان · حداقل ۱٬۰۰۰ و حداکثر ۲۰۰٬۰۰۰٬۰۰۰ تومان</p>
        {message&&<p role="status" className="wallet-charge-message">{message}</p>}
        <button type="button" disabled={busy||Number(amount)<1000||Number(amount)>200000000} onClick={()=>void start()} className="wallet-charge-submit">{busy?<><LoaderCircle className="animate-spin" size={20}/>در حال اتصال…</>:'شارژ حساب'}</button>
        {checkout&&c.wallet>=c.payable&&<button type="button" className="wallet-back-checkout" onClick={close}>بازگشت به تأیید خرید با کیف پول</button>}
        <details className="wallet-history"><summary><ReceiptText size={16}/>سوابق شارژ و گردش کیف پول</summary><div className="wallet-history-content">
        {topups.map(t=><div key={t.id} className="rounded-xl border p-3 text-xs">شارژ {faNum(Number(t.amount_rial)/10)} تومان · {new Date(t.created_at).toLocaleString('fa-IR')} · {!t.settled_at&&<button disabled={busy} onClick={()=>void start(Number(t.amount_rial)/10,t.id)}>ادامه پرداخت · </button>}{t.settled_at?'تأیید شده':<button disabled={busy} onClick={async()=>{setBusy(true);try{const r=await api.wallet.verifyTopUp(t.id);c.setWallet(r.wallet);setMessage(r.paid?'شارژ تأیید شد.':'هنوز پرداخت تأیید نشده است.');const updated=await api.wallet.topUps();setTopups(updated.rows);const movements=await api.wallet.get();setTx(movements.tx);}catch(e){setMessage(e instanceof Error?e.message:'بررسی انجام نشد.');}finally{setBusy(false);}}}>بررسی وضعیت پرداخت</button>}</div>)}
        <h4 className="mt-4 mb-2 text-xs font-bold">گردش کیف پول</h4>
        {tx === null ? (
          <p className="mt-2 text-[11px] text-muted">در حال دریافت…</p>
        ) : tx.length ? (
          <ul className="mt-2 space-y-2">
            {tx.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-black text-ink">
                    {t.note ||
                      (t.amount > 0
                        ? "بازگشت مبلغ به کیف پول"
                        : "پرداخت از کیف پول")}
                  </p>
                  <p className="mt-0.5 text-[9.5px] font-medium text-muted">
                    {new Date(t.createdAt).toLocaleString("fa-IR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                    {t.orderId ? ` · سفارش ${t.orderId}` : ""}
                  </p>
                </div>
                <span
                  className={`shrink-0 text-[11.5px] font-black ${t.amount > 0 ? "text-mint" : "text-ink"}`}
                >
                  {t.amount > 0 ? "+" : "−"}
                  {faNum(Math.abs(t.amount))} تومان
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 rounded-2xl bg-[#f8f7f4] p-3 text-[11px] font-medium text-muted">
            هنوز گردشی در کیف پول شما ثبت نشده است.
          </p>
        )}
        </div></details>
      </div>
    </Sheet>
  );
}

/* ---------------- profile editor ---------------- */
function ProfileSheet({ c, close }: { c: AppCtx; close: () => void }) {
  const [first, setFirst] = useState(c.user?.firstName ?? "");
  const [last, setLast] = useState(c.user?.lastName ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setError("");
    if (password && password.length < 6) {
      return setError("رمز عبور جدید باید حداقل ۶ کاراکتر باشد.");
    }
    setBusy(true);
    try {
      if (c.isGuest || !c.user) {
        c.updateUser({
          ...(c.user ?? { phone: "", firstName: "", lastName: "" }),
          firstName: first.trim(),
          lastName: last.trim(),
        } as User);
      } else {
        const res = await api.auth.updateProfile({
          firstName: first.trim(),
          lastName: last.trim(),
          ...(password ? { password } : {}),
        });
        c.updateUser(res.user);
      }
      c.toast("اطلاعات حساب ذخیره شد");
      close();
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : "ذخیره اطلاعات حساب انجام نشد؛ دوباره تلاش کنید.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="مشخصات حساب" onClose={close}>
      <div className="rounded-2xl bg-[#f8f7f4] px-3.5 py-3">
        <p className="text-[10.5px] font-bold text-muted">
          شماره موبایل (نام کاربری)
        </p>
        <p
          className="mt-1 text-[13px] font-black text-ink"
          dir="ltr"
          style={{ textAlign: "right" }}
        >
          {c.user?.phone ? pd(c.user.phone) : "حساب مهمان"}
        </p>
      </div>

      <div className="mt-3 space-y-2.5">
        <label className="naz-floating-field account-floating-field">
          <span className="naz-floating-label">نام</span>
          <input
            value={first}
            onChange={(e) => {
              setFirst(e.target.value);
              setError("");
            }}
            placeholder="نام شما"
            aria-label="نام"
            className="w-full rounded-2xl border border-line px-4 py-3 text-[13px] font-bold outline-none transition focus:border-brand"
          />
        </label>
        <label className="naz-floating-field account-floating-field">
          <span className="naz-floating-label">نام خانوادگی</span>
          <input
            value={last}
            onChange={(e) => {
              setLast(e.target.value);
              setError("");
            }}
            placeholder="نام خانوادگی شما"
            aria-label="نام خانوادگی"
            className="w-full rounded-2xl border border-line px-4 py-3 text-[13px] font-bold outline-none transition focus:border-brand"
          />
        </label>
        {!c.isGuest && (
          <label className="naz-floating-field account-floating-field">
            <span className="naz-floating-label">رمز عبور جدید (اختیاری)</span>
            <input
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError("");
              }}
              placeholder="خالی بگذارید تا تغییر نکند"
              aria-label="رمز عبور جدید"
              dir="ltr"
              className="w-full rounded-2xl border border-line px-4 py-3 text-left text-[13px] font-bold outline-none transition focus:border-brand"
            />
          </label>
        )}
        {error && (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
            {error}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={save}
        disabled={busy}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-3.5 text-[13px] font-black text-white transition active:scale-[0.99] disabled:opacity-60"
      >
        {busy ? (
          <LoaderCircle className="h-4 w-4 animate-spin" />
        ) : (
          <Check className="h-4 w-4" strokeWidth={3} />
        )}
        ذخیره تغییرات
      </button>

      {c.isGuest && (
        <button
          type="button"
          onClick={() => {
            close();
            c.requireLogin();
          }}
          className="mt-2 w-full rounded-2xl bg-[#f4f3f0] py-3 text-[12px] font-black text-ink"
        >
          ورود / ثبت‌نام برای ذخیره دائمی
        </button>
      )}
    </Sheet>
  );
}
