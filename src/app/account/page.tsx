import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import { db } from "@/lib/db";
import AccountDashboard from "@/components/account/AccountDashboard";
export const dynamic="force-dynamic";
export default async function AccountPage(){const customer=await getCustomerSession();if(!customer)redirect("/account/login");const [orders,addresses]=await Promise.all([db.order.findMany({where:{userId:customer.id},orderBy:{placedAt:"desc"},take:25,select:{id:true,orderNumber:true,status:true,grandTotal:true,placedAt:true,estimatedDeliveryAt:true}}),db.address.findMany({where:{userId:customer.id},orderBy:[{isDefault:"desc"},{createdAt:"desc"}]})]);return <AccountDashboard customer={customer} orders={orders.map(o=>({...o,grandTotal:Number(o.grandTotal),placedAt:o.placedAt.toISOString(),estimatedDeliveryAt:o.estimatedDeliveryAt?.toISOString()||null}))} addresses={addresses}/>}
