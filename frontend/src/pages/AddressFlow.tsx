import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, LoaderCircle, LocateFixed, MapPin, MoreVertical, Plus, Trash2, X } from "lucide-react";
import MapPicker from "../components/MapPicker";
import { ScreenHeader, pd, toEn } from "../components/ui";
import type { AppCtx } from "../ctx";
import {
  OTHER_CITY,
  ZONE_CITIES,
  inDeliveryZone,
  type Address,
} from "../data";

/** Leave the address flow after a successful selection, preserving checkout. */
function finishAddressSelection(c: AppCtx) {
  c.setPickedPin(null);
  c.setPickedLabel("");
  if (c.subReturn === "checkout") c.openSub({ name: "checkout" });
  else c.go("home");
}

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=fa&lat=${lat}&lon=${lng}`);
    const j = (await r.json()) as { address?: Record<string, string> };
    const a = j.address ?? {};
    const parts = [a.road || a.pedestrian, a.neighbourhood || a.suburb, a.city || a.town || a.village, a.county].filter(Boolean);
    return parts.length ? parts.slice(0, 3).join("، ") : "";
  } catch {
    return "";
  }
}

const coordsLabel = (lat: number, lng: number) => `مختصات: ${pd(lat.toFixed(5))}، ${pd(lng.toFixed(5))}`;

/** Address selection — map + saved addresses list (full screen mobile / modal on desktop) */
export function AddressSelect({ c }: { c: AppCtx }) {
  const [locating, setLocating] = useState(false);
  const [menuAddressId, setMenuAddressId] = useState<number | null>(null);
  // Ignore late GPS/reverse-geocoding responses after another pin is picked,
  // the draft is dismissed, or the address screen is left.
  const locationRequest=useRef(0);
  useEffect(()=>()=>{locationRequest.current++;},[]);
  const pickDraft = (point: {lat:number;lng:number}) => {
    const request=++locationRequest.current;
    setLocating(false);
    c.setPickedPin(point);
    c.setPickedLabel(coordsLabel(point.lat,point.lng));
    void reverseGeocode(point.lat,point.lng).then(label=>{
      if(request===locationRequest.current&&label)c.setPickedLabel(label);
    });
  };
  const clearDraft = () => {
    locationRequest.current++;
    setLocating(false);
    c.setPickedPin(null);
    c.setPickedLabel('');
  };
  const saveCurrentLocation = () => {
    if (!navigator.geolocation) return c.toast("موقعیت مکانی در این مرورگر در دسترس نیست");
    const request=++locationRequest.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition((pos) => {
      if(request!==locationRequest.current)return;
      const { latitude: lat, longitude: lng } = pos.coords;
      pickDraft({lat,lng});
      c.toast('موقعیت را روی نقشه بررسی کنید؛ اگر درست نیست، نشانگر را جابه‌جا کنید و سپس تأیید کنید.');
    }, () => {
      if(request!==locationRequest.current)return;
      setLocating(false);
      c.toast("دریافت موقعیت ناموفق بود؛ دسترسی مکان را بررسی کنید");
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  };
  const confirm = () => {
    // A GPS result or map click is only a draft. Never silently save it or
    // accept an older saved address while an unconfirmed pin is displayed.
    if(c.pickedPin){c.openSub({name:'address-form'});return;}
    finishAddressSelection(c);
  };
  const back = () => {clearDraft();finishAddressSelection(c);};

  const removeAddress = async (id: number) => {
    // حذف آدرس نیاز به تأیید دوباره دارد.
    if (!(await c.askConfirm("این آدرس حذف شود؟", "بله، حذف شود"))) return;
    const next = c.addresses.filter((a) => a.id !== id);
    c.setAddresses(next);
    if (c.selectedAddressId === id) c.setSelectedAddressId(next[0]?.id ?? 0);
    setMenuAddressId(null);
    c.toast("آدرس حذف شد");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto app-scroll">
      <ScreenHeader title="انتخاب آدرس" onBack={back} />
      <div className="relative shrink-0">
        <MapPicker
          marker={c.pickedPin}
          onPick={pickDraft}
          height="h-[34dvh] lg:h-80"
        />


      </div>

      <div className="relative z-10 -mt-5 flex flex-1 flex-col rounded-t-[26px] bg-white px-5 pb-6 pt-3 shadow-[0_-12px_30px_-18px_rgba(0,0,0,0.35)] min-h-0 overflow-y-auto app-scroll">
        <div className="mx-auto h-1 w-10 rounded-full bg-line" />
        <h2 className="mt-3 text-center text-[16px] font-black text-ink">انتخاب آدرس</h2>
        <button type="button" onClick={saveCurrentLocation} disabled={locating} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-soft px-4 py-3 text-[12px] font-black text-brand-dark transition active:scale-[0.99] disabled:opacity-60">
          {locating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
          {locating ? "در حال دریافت موقعیت..." : "یافتن موقعیت فعلی روی نقشه"}
        </button>

        {c.pickedPin && (
          <div className="fade-rise mt-4 rounded-2xl border border-brand/30 bg-brand-soft/70 p-3">
            <p className="flex items-start gap-2 text-[11.5px] font-extrabold leading-5 text-ink">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 fill-brand text-brand" />
              <span className="min-w-0 flex-1">{c.pickedLabel || "در حال دریافت نشانی..."}</span>
              <button type="button" onClick={clearDraft} aria-label="حذف نقطه انتخابی" className="text-muted transition hover:text-brand">
                <X className="h-4 w-4" />
              </button>
            </p>
            <button
              type="button"
              onClick={() => c.openSub({ name: "address-form" })}
              className="mt-2.5 w-full rounded-xl bg-brand py-2.5 text-[11.5px] font-black text-white transition active:scale-[0.98]"
            >
              تأیید این موقعیت و تکمیل آدرس
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => c.openSub({ name: "address-form" })}
          className="mt-4 flex w-full items-center gap-2 rounded-2xl border border-line px-4 py-3.5 text-right transition hover:border-brand/50 active:scale-[0.99]"
        >
          <Plus className="h-5 w-5 text-brand" strokeWidth={2.6} />
          <span className="flex-1 text-[13px] font-black text-brand">افزودن آدرس جدید</span>
          <ChevronLeft className="h-4.5 w-4.5 text-brand" />
        </button>

        <div className="mt-3 space-y-2.5">
          {c.addresses.map((a) => (
            <div key={a.id} className="rounded-2xl border border-line bg-white">
              <div className="flex items-center gap-1 px-2">
                <button type="button" onClick={() => {clearDraft();c.setSelectedAddressId(a.id);}}
                  aria-pressed={c.selectedAddressId === a.id}
                  className="flex min-w-0 flex-1 items-center gap-3 px-2 py-3.5 text-right">
                  <MapPin className="h-5 w-5 shrink-0 text-brand" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-black text-ink">{a.title}</span>
                    <span className="mt-1 block truncate text-[11px] text-muted">{a.address}، {a.detail}</span>
                    {!inDeliveryZone(a) && <span className="text-[10px] text-red-600">خارج از محدوده</span>}
                  </span>
                  {c.selectedAddressId === a.id && <CheckCircle2 className="h-5 w-5 shrink-0 text-brand" />}
                </button>
                <button type="button" aria-label={`گزینه‌های آدرس ${a.title}`} aria-expanded={menuAddressId === a.id}
                  onClick={() => setMenuAddressId(menuAddressId === a.id ? null : a.id)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted">
                  <MoreVertical className="h-5 w-5" />
                </button>
              </div>
              {menuAddressId === a.id && (
                <div className="border-t border-line p-2">
                  <button type="button" onClick={() => void removeAddress(a.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-[12px] font-bold text-red-600">
                    <Trash2 className="h-4 w-4" /> حذف این آدرس
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <button type="button" onClick={confirm} className="mt-auto w-full rounded-2xl bg-[#f4f3f0] py-4 pt-4 text-[13px] font-black text-ink transition hover:bg-line active:scale-[0.99]">
          {c.pickedPin ? "تأیید موقعیت و تکمیل آدرس" : "تایید و ادامه"}
        </button>
      </div>
    </div>
  );
}

/** Address details form — map pin + fields */
export function AddressForm({ c }: { c: AppCtx }) {
  const [title, setTitle] = useState<"home" | "work">("home");
  const [addr, setAddr] = useState(c.pickedLabel.startsWith("مختصات") ? "" : c.pickedLabel);
  const [detail, setDetail] = useState("");
  const [phone, setPhone] = useState(c.user?.phone ? pd(c.user.phone) : "");
  const [saving, setSaving] = useState(false);
  const detectCity = (text: string) =>
    ZONE_CITIES.find((z) => text.includes(z)) ?? "";
  const [city, setCity] = useState(
    () => detectCity(c.pickedLabel) || detectCity(addr),
  );

  const saveAddr = async () => {
    if (!addr.trim() && !c.pickedPin) return c.toast("نشانی را کامل وارد کنید");
    setSaving(true);
    const a: Address = {
      id: Date.now(),
      title: title === "home" ? "خانه" : "محل کار",
      address: addr.trim() || c.pickedLabel || "محل انتخاب‌شده روی نقشه",
      detail: detail.trim() || "—",
      phone: toEn(phone).replace(/\D/g, "") || c.user?.phone || "",
      type: title,
      city: city || detectCity(addr),
      lat: c.pickedPin?.lat,
      lng: c.pickedPin?.lng,
    };
    setSaving(false);
    c.setAddresses([...c.addresses, a]);
    c.setSelectedAddressId(a.id);
    c.setPickedPin(null);
    c.setPickedLabel("");
    if (!inDeliveryZone(a)) {
      c.toast("این منطقه خارج از محدوده است؛ ارسال به آن انجام نمی‌شود");
      c.openSub({ name: "address" });
    } else {
      c.toast("آدرس جدید ذخیره شد");
      finishAddressSelection(c);
    }
  };

  return (
    <div className="min-h-full bg-white lg:min-h-0">
      <ScreenHeader title="جزئیات آدرس" onBack={()=>c.openSub({name:'address'})}/>


      <div className="mx-auto max-w-2xl px-5 pb-10 pt-4">
        <div className="relative rounded-3xl border border-line">
          <MapPicker
            marker={c.pickedPin}
            onPick={(p) => {
              c.setPickedPin(p);
              c.setPickedLabel(coordsLabel(p.lat, p.lng));
              reverseGeocode(p.lat, p.lng).then((label) => {
                if (label) {
                  c.setPickedLabel(label);
                  const detected = detectCity(label);
                  if (detected) setCity(detected);
                }
              });
            }}
            height="h-[38dvh] lg:h-64"
            hint={false}
          />
        </div>

        <label className="naz-floating-field address-floating-field mt-6">
          <span className="naz-floating-label">نشانی</span>
          <textarea
            id="addr-text"
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            rows={3}
            placeholder="خیابان و کوچه را بنویسید"
            className="w-full resize-none rounded-2xl border border-line px-4 py-3 text-[13px] font-semibold outline-none transition focus:border-brand"
          />
        </label>

        <label className="naz-floating-field address-floating-field mt-5">
          <span className="naz-floating-label">جزئیات آدرس</span>
          <input
            id="addr-detail"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder="پلاک، واحد، طبقه"
            className="w-full rounded-2xl border border-line px-4 py-3.5 text-[13px] font-semibold outline-none transition focus:border-brand"
          />
        </label>

        <label className="naz-floating-field address-floating-field mt-5">
          <span className="naz-floating-label">شهر / منطقه</span>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full rounded-2xl border border-line bg-white px-4 py-3.5 text-[13px] font-semibold outline-none transition focus:border-brand"
          >
            <option value="">انتخاب کنید (خودکار از نقشه)</option>
            {ZONE_CITIES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
            <option value={OTHER_CITY}>{OTHER_CITY} (خارج از محدوده)</option>
          </select>
        </label>

        <p className="mt-5 text-[13px] font-black text-ink">
          عنوان آدرس <span className="text-[11px] font-medium text-muted">(اختیاری)</span>
        </p>
        <div className="mt-2 flex gap-2">
          {([
            { key: "home", label: "خانه" },
            { key: "work", label: "محل کار" },
          ] as const).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTitle(t.key)}
              aria-pressed={title === t.key}
              className={`rounded-full px-4 py-2.5 text-[12px] font-extrabold transition ${title === t.key ? "bg-ink text-white" : "border border-line bg-white text-ink"}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <label className="naz-floating-field address-floating-field mt-5">
          <span className="naz-floating-label">موبایل تحویل‌گیرنده</span>
          <input
            id="addr-phone"
            value={phone}
            onChange={(e) => setPhone(toEn(e.target.value).replace(/\D/g, "").slice(0, 11))}
            inputMode="tel"
            dir="ltr"
            placeholder="شماره موبایل تحویل‌گیرنده"
            className="w-full rounded-2xl border border-line px-4 py-3.5 text-right text-[13px] font-semibold outline-none transition focus:border-brand"
          />
        </label>

        <button
          type="button"
          onClick={saveAddr}
          disabled={saving}
          className="mt-7 w-full rounded-2xl bg-brand py-4 text-[14px] font-black text-white shadow-lg shadow-brand/30 transition enabled:active:scale-[0.99] disabled:opacity-60"
        >
          {saving ? "در حال ذخیره..." : "تایید و ذخیره"}
        </button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-muted">
          {c.pickedPin ? (
            <>
              <LoaderCircle className="hidden" />
              <MapPin className="h-3.5 w-3.5 text-brand" /> نقطه‌ی انتخابی روی نقشه با ذخیره آدرس ثبت می‌شود
            </>
          ) : (
            "نکته: برای ثبت لوکیشن دقیق، روی نقشه کلیک کنید"
          )}
        </p>
      </div>
    </div>
  );
}
