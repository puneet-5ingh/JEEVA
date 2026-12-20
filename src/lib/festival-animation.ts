import postcss, { type AtRule, type Declaration, type Root, type Rule } from "postcss";
import { getFestivalScheduleWindow } from "@/lib/festival-schedule";

export type FestivalAnimation = {
  id:string; name:string; html:string; css:string; js:string; mode:"AUTO"|"MANUAL"|"OFF";
  scheduleType:"PRE_FESTIVAL"|"FIXED"|"DURATION"; startDate:string; endDate:string; leadTimeDays:number;
  scheduleStartAt:string; scheduleEndAt:string; durationValue:number; durationUnit:"HOURS"|"DAYS";
  enabled:boolean; published:boolean; showDesktop:boolean; showMobile:boolean; showInNavigation:boolean; festivalLogoDataUrl:string; festivalLogoDecorationDataUrl:string; priority:number; updatedAt:string;
};
export type PublicFestivalAnimation = Pick<FestivalAnimation,"id"|"name"|"showDesktop"|"showMobile"|"showInNavigation"|"festivalLogoDataUrl"|"festivalLogoDecorationDataUrl"> & {html:string;css:string;js:string};
const MAX_CSS_LENGTH=50*1024;
const MAX_DOCUMENT_LENGTH=20000;
export function validateFestivalDocument(html:unknown,css:unknown,js:unknown){
 for(const [label,value] of [["HTML",html],["CSS",css],["JavaScript",js]] as const){if(typeof value!=="string")throw new Error(label+" code must be text.");const maxLength=label==="CSS"?MAX_CSS_LENGTH:MAX_DOCUMENT_LENGTH;if(Buffer.byteLength(value,"utf8")>maxLength)throw new Error(label+(label==="CSS"?" must be 50 KB or smaller.":" must be 20 KB or smaller."));}
 const h=html as string,c=css as string,j=js as string;
 if(Buffer.byteLength(c,"utf8")>MAX_CSS_LENGTH)throw new Error("CSS must be 50 KB or smaller.");
 if(/<\s*(iframe|object|embed|base|meta|link|form|script|style)\b/i.test(h))throw new Error("HTML cannot include iframe, object, embed, base, meta, link, form, script or style elements. Use the JavaScript and CSS editors.");
 if(/\bon[a-z]+\s*=/i.test(h)||/(?:href|src)\s*=\s*["']\s*(?:javascript:|data:text\/html)/i.test(h))throw new Error("Inline event handlers and executable HTML URLs are not allowed.");
 if(/@import|url\s*\(|expression\s*\(/i.test(c))throw new Error("External CSS resources and imports are blocked.");
 if(/<\/script/i.test(j))throw new Error("JavaScript cannot contain a closing script tag.");
 return {html:h,css:c,js:j,bytes:Buffer.byteLength(h+c+j,"utf8")};
}
const ALLOWED_PROPERTIES=new Set([
"position","inset","inset-block","inset-inline","top","right","bottom","left",
"width","height","min-width","min-height","max-width","max-height",
"display","box-sizing","isolation","z-index","opacity","transform","transform-origin","translate","rotate","scale",
"filter","backdrop-filter","animation","animation-name","animation-duration",
"animation-timing-function","animation-delay","animation-iteration-count",
"animation-direction","animation-fill-mode","animation-play-state",
"color","background","background-color","border","border-color","border-radius",
"border-bottom","border-top","border-left","border-right",
"border-bottom-color","border-top-color","border-left-color","border-right-color",
"border-width","border-style","box-shadow","text-shadow","outline","outline-color",
"margin","padding","overflow","pointer-events","mix-blend-mode","will-change",
"content","font-size","font-weight","font-family","line-height","text-align",
"text-decoration","vertical-align"
]);

function safeId(value:string){
 const id=value.toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,48);
 if(!id)throw new Error("Festival animation needs a valid ID.");
 return id;
}

function validateDeclarations(node:Rule|AtRule){
 node.walkDecls((decl:Declaration)=>{
  const property=decl.prop.toLowerCase(),value=decl.value.trim();
  if(!value)throw new Error("CSS declarations cannot have an empty value.");
  if(!ALLOWED_PROPERTIES.has(property)&&!/^--[a-zA-Z0-9_-]{1,64}$/.test(property))
   throw new Error("CSS property "+decl.prop+" is not allowed.");
  if(value.includes("\\"))
   throw new Error("Escaped CSS values are not supported.");
  if(/url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding|<\s*\/?\s*script/i.test(value))
   throw new Error("External resources, scripts and executable CSS are not allowed.");
  if(/[{};]/.test(value))
   throw new Error("Unsupported CSS declaration value.");
  if(property==="content"&&!/^(["'][^"']{0,80}["']|none|normal|["']["'])$/.test(value))
   throw new Error("Only short decorative text is allowed in content.");
  if(property==="z-index"&&!/^(auto|-?(?:1000|[1-9]\d{0,2}|0))$/.test(value))throw new Error("Unsupported z-index value.");
  if(property==="isolation"&&!/^(auto|isolate)$/.test(value))throw new Error("Unsupported isolation value.");
  if(property==="position"&&!/^(absolute|relative|static)$/.test(value))
   throw new Error("Festival effects cannot use fixed or sticky positioning.");
  if(property==="pointer-events"&&value!=="none")
   throw new Error("Festival effects must not intercept storefront interaction.");
  if(property==="will-change"&&!/^(transform|opacity|filter|auto)$/.test(value))
   throw new Error("Unsupported will-change value.");
 });
}

export function sanitizeFestivalCss(input:unknown,rawId:string):string{
 if(typeof input!=="string"||Buffer.byteLength(input,"utf8")>MAX_CSS_LENGTH)
  throw new Error("Animation CSS is required and must be 50 KB or smaller.");
 if(input.includes("<"))
  throw new Error("HTML and style-tag content are not allowed in CSS.");

 const id=safeId(rawId);
 let root:Root;

 try{
  root=postcss.parse(input,{from:undefined});
 }catch{
  throw new Error("CSS syntax is invalid. Check brackets, declarations and keyframes.");
 }

 const keyframes=new Map<string,string>();

 root.walkAtRules((at)=>{
  if(at.name==="keyframes"||at.name==="-webkit-keyframes"){
   if(at.parent?.type!=="root")
    throw new Error("Nested keyframes are not allowed.");

   const name=at.params.trim();
   if(!/^[a-zA-Z_][a-zA-Z0-9_-]{0,50}$/.test(name))
    throw new Error("Invalid keyframe name.");

   const renamed="jeeva-"+id+"-"+name;
   keyframes.set(name,renamed);
   at.params=renamed;

   at.walkRules(frame=>{
    if(!/^(from|to|(?:\d{1,2}(?:\.\d+)?|100(?:\.0+)?)%)(\s*,\s*(from|to|(?:\d{1,2}(?:\.\d+)?|100(?:\.0+)?)%))*$/.test(frame.selector))
     throw new Error("Invalid keyframe selector.");
    validateDeclarations(frame);
   });
   return;
  }

  if(at.name==="media"&&at.parent?.type==="root"){
   const query=at.params.trim();
   const safeMedia=/^\(\s*(?:max-width|min-width)\s*:\s*\d{1,4}(?:\.\d+)?(?:px|em|rem)\s*\)$/i;
   const safeMotion=/^\(\s*prefers-reduced-motion\s*:\s*(?:reduce|no-preference)\s*\)$/i;

   if(!safeMedia.test(query)&&!safeMotion.test(query))
    throw new Error("Only width and prefers-reduced-motion media queries are allowed.");
   return;
  }

  throw new Error("CSS at-rule @"+at.name+" is not allowed.");
 });

 root.walkRules(rule=>{
  if(rule.parent?.type==="atrule"&&["keyframes","-webkit-keyframes"].includes((rule.parent as AtRule).name))
   return;

  if(rule.parent?.type==="atrule"&&(rule.parent as AtRule).name!=="media")
   throw new Error("Nested CSS rules are not supported.");

  const selectors=rule.selector.split(",").map(selector=>selector.trim());

  for(const selector of selectors){
   if(/:root|:global|:host|(^|[\s>+~])(html|body|head|script|iframe|object|embed)(?=$|[\s>+~])/i.test(selector))
    throw new Error("Global and document-level selectors are not allowed.");

   if(!/[.#][a-zA-Z_][\w-]*/.test(selector))
    throw new Error("Every selector must be scoped to a festival ID or class.");

   if(!/^[#.*a-zA-Z0-9_:\[\]="'()\s>+~,%-]+$/.test(selector))
    throw new Error("Unsupported selector syntax.");
  }

  rule.selector=selectors.map(selector=>'[data-jeeva-festival-animation="'+id+'"] '+selector).join(", ");
  validateDeclarations(rule);
 });

 root.walkDecls(decl=>{
  if(decl.prop==="animation"||decl.prop==="animation-name"){
   for(const [name,renamed] of keyframes){
    decl.value=decl.value.replace(new RegExp("(^|[\\s,])"+name+"(?=$|[\\s,])","g"),"$1"+renamed);
   }
  }
 });

 return root.toString() + "\n@media (prefers-reduced-motion: reduce) { [data-jeeva-festival-animation=\"" + id + "\"] .jeeva-festival-star, [data-jeeva-festival-animation=\"" + id + "\"] .jeeva-festival-orbit, [data-jeeva-festival-animation=\"" + id + "\"] .jeeva-festival-spark, [data-jeeva-festival-animation=\"" + id + "\"] .jeeva-festival-glow, [data-jeeva-festival-animation=\"" + id + "\"] .jeeva-festival-ribbon, [data-jeeva-festival-animation=\"" + id + "\"] .jeeva-festival-sweep, [data-jeeva-festival-animation=\"" + id + "\"] .jeeva-festival-confetti, [data-jeeva-festival-animation=\"" + id + "\"] .jeeva-festival-dot { animation: none !important; transition: none !important; } }";
}export function normalizeFestivalAnimations(value:unknown):FestivalAnimation[]{
 if(!Array.isArray(value))return [];
 return value.slice(0,30).flatMap(raw=>{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return [];
  const item=raw as Record<string,unknown>,id=typeof item.id==="string"?item.id.toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,48):"",name=typeof item.name==="string"?item.name.trim().slice(0,60):"";
  if(!id||!name)return [];
  const mode=item.mode==="AUTO"||item.mode==="MANUAL"?item.mode:"OFF",scheduleType=item.scheduleType==="FIXED"||item.scheduleType==="DURATION"?item.scheduleType:"PRE_FESTIVAL",durationUnit=item.durationUnit==="HOURS"?"HOURS":"DAYS";
  const durationValue=Number.isInteger(item.durationValue)&&Number(item.durationValue)>=1&&Number(item.durationValue)<=(durationUnit==="HOURS"?8760:365)?Number(item.durationValue):1;
  const html=typeof item.html==="string"?item.html.slice(0,MAX_DOCUMENT_LENGTH):"";const css=typeof item.css==="string"?item.css.slice(0,MAX_CSS_LENGTH):"";const js=typeof item.js==="string"?item.js.slice(0,MAX_DOCUMENT_LENGTH):"";
  return [{id,name,html,css,js,mode,scheduleType,startDate:typeof item.startDate==="string"?item.startDate.slice(0,10):"",endDate:typeof item.endDate==="string"?item.endDate.slice(0,10):"",leadTimeDays:item.leadTimeDays===10?10:7,scheduleStartAt:typeof item.scheduleStartAt==="string"?item.scheduleStartAt.slice(0,16):"",scheduleEndAt:typeof item.scheduleEndAt==="string"?item.scheduleEndAt.slice(0,16):"",durationValue,durationUnit,enabled:item.enabled===true,published:item.published===true,showDesktop:item.showDesktop!==false,showMobile:item.showMobile!==false,showInNavigation:item.showInNavigation===true,festivalLogoDataUrl:typeof item.festivalLogoDataUrl==="string"&&/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(item.festivalLogoDataUrl)&&item.festivalLogoDataUrl.length<=210000?item.festivalLogoDataUrl:"",festivalLogoDecorationDataUrl:typeof item.festivalLogoDecorationDataUrl==="string"&&/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(item.festivalLogoDecorationDataUrl)&&item.festivalLogoDecorationDataUrl.length<=210000?item.festivalLogoDecorationDataUrl:"",priority:Number.isInteger(item.priority)?Math.max(0,Math.min(100,Number(item.priority))):0,updatedAt:typeof item.updatedAt==="string"?item.updatedAt.slice(0,32):""}];
 });
}
export function getActiveFestivalAnimation(items:FestivalAnimation[],nowMs:number):PublicFestivalAnimation|null{
 const active=items.filter(item=>{
  if(!item.enabled||!item.published||(!item.html&&!item.css&&!item.js)||item.mode==="OFF"||(!item.showDesktop&&!item.showMobile))return false;
  if(item.mode==="MANUAL")return true;
  const window=getFestivalScheduleWindow(item);return Boolean(window&&nowMs>=window.startAt&&nowMs<window.endAt);
 }).sort((a,b)=>b.priority-a.priority||b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
 const item=active[0];if(!item)return null;
 try{return{id:item.id,name:item.name,html:item.html,css:item.css,js:item.js,showDesktop:item.showDesktop,showMobile:item.showMobile,showInNavigation:item.showInNavigation,festivalLogoDataUrl:item.festivalLogoDataUrl,festivalLogoDecorationDataUrl:item.festivalLogoDecorationDataUrl};}catch{return null;}
}



