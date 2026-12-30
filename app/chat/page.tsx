import { redirect } from "next/navigation";

/** /chat tanpa nama persona kembali ke daftar Chats di root. */
export default function ChatIndexPage() {
  redirect("/");
}
