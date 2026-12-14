import { z } from "zod";
import { MAX_PASSWORD, MIN_PASSWORD } from "./accounts";

export const passwordChange = z.object({
  currentPassword: z.string().min(1, "Nhập mật khẩu hiện tại").max(MAX_PASSWORD),
  newPassword: z.string()
    .min(MIN_PASSWORD, `Mật khẩu mới cần ít nhất ${MIN_PASSWORD} ký tự`)
    .max(MAX_PASSWORD, `Mật khẩu mới tối đa ${MAX_PASSWORD} ký tự`)
    .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), "Mật khẩu mới cần có cả chữ và số"),
});
