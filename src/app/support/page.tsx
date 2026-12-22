import SupportPage from "@/components/shop/SupportPage";
import HelpFaqs from "@/components/shop/HelpFaqs";

export const metadata = { title: "Help & support" };
export const dynamic="force-dynamic";
export default function Page(){return <><SupportPage/><HelpFaqs/></>;}
