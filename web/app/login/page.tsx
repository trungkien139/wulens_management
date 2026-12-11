import Image from "next/image";
import { LoginPasswordField } from "./password-field";
import { returnPath } from "@/lib/auth";

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  return (
    <div className="mx-auto grid min-h-[75vh] max-w-sm items-center">
      <section className="stack">
        <div className="flex flex-col items-center gap-3 text-center">
          <Image src="/wulens-avatar.jpg" width={168} height={168} className="rounded-full ring-1 ring-sage/40" alt="wu.lens" priority />
          <h1 className="font-display text-3xl font-semibold text-deep">Đăng nhập</h1>
        </div>
        {error === "credentials" && <p className="notice notice-error" role="alert">Tên đăng nhập hoặc mật khẩu chưa đúng. Dùng nút hiện mật khẩu để kiểm tra lại.</p>}
        {error === "expired" && <p className="notice notice-error" role="alert">Tài khoản đã bị khóa hoặc đổi mật khẩu. Hãy đăng nhập lại.</p>}
        <form className="card stack" action="/login/session" method="post">
          <input type="hidden" name="next" value={returnPath(next)} />
          <label className="field">Tên đăng nhập
            <input name="username" autoComplete="username" autoCapitalize="none" required maxLength={128} />
          </label>
          <LoginPasswordField />
          <button type="submit" className="btn">Đăng nhập</button>
        </form>
      </section>
    </div>
  );
}
