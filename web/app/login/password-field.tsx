"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function LoginPasswordField() {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>Mật khẩu</label>
      <div className="relative">
        <input id={id} name="password" type={visible ? "text" : "password"} autoComplete="current-password"
          autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={256} className="pr-11" />
        <button type="button" onClick={() => setVisible(value => !value)}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-xl text-ink/70 hover:text-brand focus-visible:outline focus-visible:outline-brand"
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-controls={id}>
          {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
    </div>
  );
}
