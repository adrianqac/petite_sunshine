import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { IDLE_TIMEOUT_SECONDS } from "@/lib/session-token";
import { LoginForm } from "@/components/login-form";
import { Card } from "@/components/ui";
import { LanguageToggle } from "@/components/language-toggle";
import { getMessages } from "@/lib/i18n/server";
import { APP_VERSION } from "@/lib/version";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getSession()) redirect("/");
  const { motivo } = await searchParams;
  const t = await getMessages();

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        {/* Solo el logo: ya lleva el nombre escrito. Va dentro del h1 para que
            los lectores de pantalla sigan anunciando el título de la página. */}
        <h1 className="mb-6">
          <Image
            src="/petite-sunshine-logo.png"
            alt="Petite Sunshine Co. — Thrift Boutique"
            width={240}
            height={240}
            priority
            className="mx-auto"
          />
        </h1>
        {motivo === "inactividad" ? (
          <p role="status" className="mb-3 rounded-xl bg-surface-2 px-4 py-3 text-center text-sm">
            {t.app.login.idle(IDLE_TIMEOUT_SECONDS / 60)}
          </p>
        ) : null}
        <Card>
          <LoginForm />
        </Card>
        <div className="mt-4 flex justify-center">
          <LanguageToggle />
        </div>
        <p className="num mt-3 text-center text-xs text-muted">v{APP_VERSION}</p>
      </div>
    </main>
  );
}
