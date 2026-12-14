import { z } from "zod";
import { PARTICIPATION_KINDS, ROLES } from "./admin";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD");
const blankToUndef = (v: unknown) => (v === "" ? undefined : v);

export const statsQuery = z.object({
  days: z.coerce.number().int().refine((n) => [7, 14, 30, 90, 365].includes(n), "Kỳ thống kê không hợp lệ").default(30),
});

export const historyQuery = z.object({
  kind: z.preprocess(blankToUndef, z.enum(PARTICIPATION_KINDS).optional()),
  grade: z.preprocess(blankToUndef, z.coerce.number().int().min(6).max(9).optional()),
  userId: z.preprocess(blankToUndef, z.string().max(64).optional()),
  who: z.preprocess(blankToUndef, z.enum(["account", "guest"]).optional()),
  q: z.string().max(100).optional(),
  from: z.preprocess(blankToUndef, day.optional()),
  to: z.preprocess(blankToUndef, day.optional()),
  page: z.coerce.number().int().min(1).default(1),
  /** xuất CSV lấy tối đa 10 000 dòng một lần */
  pageSize: z.coerce.number().int().min(10).max(10000).default(50),
});

export const userQuery = z.object({
  q: z.string().max(100).optional(),
  role: z.preprocess(blankToUndef, z.enum(ROLES).optional()),
  sort: z.enum(["recent", "created", "plays", "name"]).default("recent"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(30),
});

export const rolePatch = z.object({ role: z.enum(ROLES) });

export const newTeacher = z.object({
  name: z.string().trim().min(2, "Nhập họ tên giáo viên").max(80),
  email: z.string().trim().toLowerCase().max(120).pipe(z.email("Email không hợp lệ")),
  className: z.string().trim().max(20).optional().nullable(),
});
