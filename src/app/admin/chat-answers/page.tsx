import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ChatAnswersManager from "@/components/admin/ChatAnswersManager";
import { readAnswers, readUnanswered } from "@/lib/chat-answers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chat answers", robots: { index: false, follow: false } };

export default async function Page() {
  if (!(await getOwnerSession())) redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Fchat-answers");
  const [answers, unanswered] = await Promise.all([readAnswers(), readUnanswered()]);
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Customers" title="Chat answers" description="Teach the chat: when a customer asks something like this, reply with that. Your answers come first, before the built-in ones." />
      <ChatAnswersManager answers={answers} unanswered={unanswered} />
    </main>
  );
}
