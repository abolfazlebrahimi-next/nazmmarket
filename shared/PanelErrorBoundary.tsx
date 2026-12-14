import {Component,type ReactNode} from "react";
/** Render failures must not leave deployed panels as an unexplained white page. */
export default class PanelErrorBoundary extends Component<{children:ReactNode;label:string},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(){console.error("[panel] render_failed — inspect the first browser Console error; do not share tokens.");}
 render(){
  if(!this.state.failed)return this.props.children;
  return <main dir="rtl" role="alert" style={{maxWidth:540,margin:"60px auto",padding:28,border:"1px solid #d8e5ef",borderRadius:20,background:"white",color:"#203b52",fontFamily:"sans-serif",lineHeight:2}}><h1>اجرای {this.props.label} متوقف شد</h1><p>صفحه هنگام اجرا خطا داده است؛ این پیام به‌تنهایی به معنی قطع بودن API نیست.</p><p>یک‌بار صفحه را دوباره بارگذاری کنید. اگر خطا باقی ماند، اولین خطای قرمز Console مرورگر را بدون رمز یا توکن برای پشتیبانی بفرستید.</p><button type="button" onClick={()=>window.location.reload()}>بارگذاری دوباره</button></main>;
 }
}
