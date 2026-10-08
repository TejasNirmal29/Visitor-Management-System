/**
 * @param {{ originalname: string, mimetype: string, buffer: Buffer }} file
 * @param {string} folder
 */
import fs from "node:fs";
import path from "path";
import supabase, { isSupabaseConfigured } from "../config/supabase.js";

export const uploadFile = async (file, folder) => {
  if (!file) {
    throw new Error("No file uploaded");
  }

  const cleanName = file.originalname
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9.\-_]/g, "");

  const fileName = `${Date.now()}-${cleanName}`;
  const remotePath = `${folder}/${fileName}`;

  if (isSupabaseConfigured()) {
    const { error } = await supabase.storage
      .from("documents")
      .upload(remotePath, file.buffer, {
        contentType: file.mimetype,
      });

    if (error) throw error;

    const { data } = supabase.storage
      .from("documents")
      .getPublicUrl(remotePath);

    return data.publicUrl;
  }

  const baseUploadDir = process.env.UPLOAD_BASE_DIR || "./uploads";
  const uploadDir = path.join(baseUploadDir, folder);
  await fs.promises.mkdir(uploadDir, { recursive: true });

  const localPath = path.join(uploadDir, fileName);
  await fs.promises.writeFile(localPath, file.buffer);

  return `/uploads/${folder}/${fileName}`;
};
