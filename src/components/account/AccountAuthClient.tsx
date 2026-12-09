"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
type Mode="login"|"register"|"verify"|"forgot"|"reset";
export default function AccountAuthClient(){
 const router=useRouter();const[mode,setMode]=useState<Mode>("login");const[name,setName]=useState("");const[email,setEmail]=useState("");const[phone,setPhone]=useState("");const[password,setPassword]=useState("");const[code,setCode]=useState("");const[error,setError]=useState("");const[notice,setNotice]=useState("");const[busy,setBusy]=useState(false);
 async function call(url:string,payload:unknown){const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok)throw new Error(d.error||"Unable to continue");return d;}
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");setNotice("");try{
  if(mode==="login"){await call("/api/customer/auth/login",{email,password});router.replace("/account");router.refresh();return;}
  if(mode==="register"){await call("/api/customer/auth/register",{name,email,phone,password});setMode("verify");setNotice("Account created. Enter the six-digit code sent to your email.");return;}
  if(mode==="verify"){await call("/api/customer/auth/verify-email",{email,code,action:"verify"});setMode("login");setPassword("");setCode("");setNotice("Email verified successfully. Please sign in.");return;}
  if(mode==="forgot"){await call("/api/customer/auth/password-reset",{email,action:"request"});setMode("reset");setNotice("If an account exists, a reset code has been sent to its email.");return;}
  await call("/api/customer/auth/password-reset",{email,code,password,action:"reset"});setMode("login");setPassword("");setCode("");setNotice("Password reset successfully. Please sign in.");
 }catch(e){const msg=e instanceof Error?e.message:"Connection error";setError(msg);if(mode==="login"&&msg.toLowerCase().includes("verify"))setMode("verify");}finally{setBusy(false)}}
 async function resend(){setBusy(true);setError("");setNotice("");try{await call("/api/customer/auth/verify-email",{email,action:"send"});setNotice("A new verification code has been sent.");}catch(e){setError(e instanceof Error?e.message:"Unable to send code.");}finally{setBusy(false)}}
 const field="w-full border border-onyx/15 bg-white px-4 py-3 text-sm outline-none focus:border-gold-deep";
 const title:Record<Mode,string>={login:"Welcome back",register:"Create your account",verify:"Verify your email",forgot:"Forgot password",reset:"Choose a new password"};
 return <section className="mx-auto max-w-md border border-onyx/10 bg-white p-7 shadow-sm sm:p-10"><p className="text-[9px] uppercase tracking-[.28em] text-gold-deep">JEEVA private account</p><h1 className="mt-3 font-display text-4xl">{title[mode]}</h1><p className="mt-2 text-sm text-onyx/55">{mode==="login"?"Sign in to view your profile and orders.":mode==="register"?"Join JEEVA to keep your details and orders together.":mode==="verify"?"Enter the code sent to your email address.":mode==="forgot"?"We'll send a one-time reset code if the account exists.":"Enter the reset code and a new password."}</p>
 <form onSubmit={submit} className="mt-7 space-y-4">
 {mode==="register"&&<><label className="block text-xs">Full name<input required minLength={2} value={name} onChange={e=>setName(e.target.value)} className={field+" mt-2"}/></label><label className="block text-xs">Mobile number (optional)<input inputMode="numeric" value={phone} onChange={e=>setPhone(e.target.value)} className={field+" mt-2"} placeholder="10-digit mobile"/></label></>}
 <label className="block text-xs">Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} readOnly={mode==="reset"} className={field+" mt-2"}/></label>
 {(mode==="login"||mode==="register"||mode==="reset")&&<label className="block text-xs">{mode==="reset"?"New password":"Password"}<input required type="password" minLength={mode==="register"||mode==="reset"?8:1} value={password} onChange={e=>setPassword(e.target.value)} className={field+" mt-2"} autoComplete={mode==="login"?"current-password":"new-password"}/></label>}
 {(mode==="verify"||mode==="reset")&&<label className="block text-xs">Six-digit code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} className={field+" mt-2"} /></label>}
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
 <button disabled={busy} className="w-full bg-onyx px-5 py-4 text-[10px] uppercase tracking-[.2em] text-ivory disabled:opacity-50">{busy?"Please wait…":mode==="login"?"Sign in":mode==="register"?"Create account":mode==="verify"?"Verify email":mode==="forgot"?"Send reset code":"Reset password"}</button>
 </form>
 {mode==="verify"&&<button type="button" onClick={()=>void resend()} disabled={busy} className="mt-4 w-full text-xs underline">Resend verification code</button>}
 <div className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-center text-sm text-onyx/60">
 {mode==="login"&&<><button onClick={()=>{setMode("register");setError("");setNotice("");}}>Create account</button><button onClick={()=>{setMode("forgot");setError("");setNotice("");}}>Forgot password?</button></>}
 {mode==="register"&&<button onClick={()=>setMode("login")}>Already have an account? Sign in</button>}
 {(mode==="verify"||mode==="forgot"||mode==="reset")&&<button onClick={()=>{setMode("login");setError("");setNotice("");}}>Back to sign in</button>}
 </div></section>;
}
