import { redirect } from "next/navigation";

/** Rota legada: redireciona para `/criacao`. */
export default function EstudioRedirectPage() {
  redirect("/criacao");
}
