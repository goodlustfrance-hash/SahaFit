import { NextResponse } from "next/server";
import { handleUpload } from "@vercel/blob/client";
import { UserRole } from "@prisma/client";

import type { HandleUploadBody } from "@vercel/blob/client";

import { uploadTokenRules } from "@/features/admin/media/model/upload-rules";
import { mediaStorageToken } from "@/features/admin/media/lib/media-storage";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/**
 * Issues the short-lived token with which the admin's browser uploads a file straight to Vercel Blob
 * (upload() from @vercel/blob/client). The file itself never passes through this function, so videos are not
 * capped by the 4.5 MB body limit of Vercel functions.
 */
class UploadRefusedError extends Error {
  status: number;

  constructor(code: string, status: number) {
    super(code);
    this.status = status;
  }
}

export async function POST(request: Request) {
  const token = mediaStorageToken();
  if (!token) return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED" }, { status: 503 });

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      body,
      request,
      token,
      onBeforeGenerateToken: async (pathname) => {
        const user = await serverAuth();
        if (!user || user.role !== UserRole.admin) throw new UploadRefusedError("FORBIDDEN", 403);
        // Only the pathnames the admin UI builds: known folder, safe slug, supported extension
        const rules = uploadTokenRules(pathname);
        if (!rules) throw new UploadRefusedError("INVALID_PATHNAME", 400);
        return {
          allowedContentTypes: rules.allowedContentTypes,
          maximumSizeInBytes: rules.maximumSizeInBytes,
          // Two uploads of "jab.mp4" never overwrite each other (an exercise may still point at the first one)
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UploadRefusedError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Admin upload: token not issued", error);
    return NextResponse.json({ error: "UPLOAD_TOKEN_FAILED" }, { status: 400 });
  }
}
