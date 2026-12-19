import { constants } from "node:fs";
import { open, type FileHandle } from "node:fs/promises";

export type TargetIdentity = `${bigint}:${bigint}:${bigint}`;

export async function openTarget(path: string): Promise<{
  handle: FileHandle;
  identity: TargetIdentity;
  needsPin: boolean;
}> {
  const handle = await open(path, constants.O_RDWR | constants.O_NOFOLLOW);
  try {
    const info = await handle.stat({ bigint: true });
    if (!info.isFile()) throw new Error("target is not a regular file");
    return {
      handle,
      identity: `${info.dev}:${info.ino}:${info.birthtimeNs}`,
      // Keep the inode allocated when birth time is absent or coarse.
      needsPin: info.birthtimeNs % 1_000n === 0n,
    };
  } catch (error) {
    await handle.close();
    throw error;
  }
}
