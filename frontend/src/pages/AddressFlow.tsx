import "./addressFlow.css";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, LoaderCircle, MapPin, Pencil, MoreVertical, Plus, Trash2 } from "lucide-react";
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
export function AddressSelect({c}:{c:AppCtx}){
 const [mapMode,setMapMode]=useState(false),[moving,setMoving]=useState(false),[menu,setMenu]=useState<number|null>(null);
 const request=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{request.current++;if(timer.current)clearTimeout(timer.current);},[]);
 const clear=()=>{request.current++;if(timer.current)clearTimeout(timer.current);c.setPickedPin(null);c.setPickedLabel('');};
 const pick=(p:{lat:number;lng:number})=>{
  c.setPickedPin(p);c.setPickedLabel(coordsLabel(p.lat,p.lng));const current=++request.current;
  if(timer.current)clearTimeout(timer.current);
  timer.current=setTimeout(()=>{void reverseGeocode(p.lat,p.lng).then(label=>{if(current===request.current&&label)c.setPickedLabel(label);});},450);
 };
 const remove=async(id:number)=>{if(!await c.askConfirm('این آدرس حذف شود؟','بله، حذف شود'))return;const next=c.addresses.filter(a=>a.id!==id);c.setAddresses(next);if(c.selectedAddressId===id)c.setSelectedAddressId(next[0]?.id??0);setMenu(null);};
 return <div className={`address-experience ${mapMode?'is-map':'is-list'}`} dir="rtl">
  {mapMode?<><header className="address-map-header"><button onClick={()=>{clear();setMapMode(false);}} aria-label="بازگشت به آدرس‌ها"><ChevronLeft/></button><h2>انتخاب آدرس</h2></header><div className="address-map-stage"><MapPicker marker={c.pickedPin} onPick={pick} onMovingChange={setMoving} centerPin height="h-full"/></div><footer><button className="address-primary" disabled={!c.pickedPin||moving} onClick={()=>c.openSub({name:'address-form'})}>تأیید</button></footer></>:<><div className="address-sheet-handle"/><h2>انتخاب آدرس</h2><button className="address-add" onClick={()=>{clear();setMapMode(true);}}><Plus size={19}/><span>افزودن آدرس جدید</span><ChevronLeft size={18}/></button><div className="address-saved-list">{!c.addresses.length&&<div className="address-empty"><MapPin size={36}/><p>هنوز آدرسی ثبت نکرده‌اید.</p><small>محل تحویل را روی نقشه انتخاب کنید.</small></div>}{c.addresses.map(a=><article key={a.id} className={c.selectedAddressId===a.id?'is-selected':''}><button className="address-select-row" aria-pressed={c.selectedAddressId===a.id} onClick={()=>{clear();c.setSelectedAddressId(a.id);finishAddressSelection(c);}}><MapPin size={22} fill={c.selectedAddressId===a.id?'currentColor':'none'}/><span><strong>{a.title}</strong><small>{a.address}، {a.detail}</small>{!inDeliveryZone(a)&&<em>خارج از محدوده؛ امکان پذیرش فروشنده کمتر است</em>}</span></button><div className="address-row-actions"><button aria-label={`گزینه‌های آدرس ${a.title}`} aria-expanded={menu===a.id} onClick={()=>setMenu(menu===a.id?null:a.id)}><MoreVertical size={19}/></button><div className={menu===a.id?'is-open':''}><button aria-label={`ویرایش آدرس ${a.title}`} onClick={()=>{c.setPickedPin(a.lat!=null&&a.lng!=null?{lat:a.lat,lng:a.lng}:null);c.setPickedLabel(a.address);c.openSub({name:'address-form',id:a.id});}}><Pencil size={18}/></button><button aria-label={`حذف آدرس ${a.title}`} onClick={()=>void remove(a.id)}><Trash2 size={18}/></button></div></div></article>)}</div><footer><button className="address-back" onClick={()=>{clear();finishAddressSelection(c);}}>بازگشت</button></footer></>}
 </div>;
}

/** Address details form — map pin + fields */
export function AddressForm({ c }: { c: AppCtx }) {
  const editing=c.sub?.name==='address-form'&&c.sub.id?c.addresses.find(a=>a.id===(c.sub as {id?:number}).id):undefined;
  const [title, setTitle] = useState<"home" | "work">(editing?.type==='work'?'work':'home');
  const [addr, setAddr] = useState(editing?.address||(c.pickedLabel.startsWith("مختصات") ? "" : c.pickedLabel));
  const [detail, setDetail] = useState(editing?.detail||"");
  const [phone, setPhone] = useState(editing?.phone?pd(editing.phone):c.user?.phone ? pd(c.user.phone) : "");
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
      id: editing?.id??Date.now(),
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
    c.setAddresses(editing?c.addresses.map(old=>old.id===editing.id?a:old):[...c.addresses,a]);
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
