import { draftMode } from "next/headers";
import { unstable_rethrow } from "next/navigation";

export async function previewing(): Promise<boolean> {
  try {
    return (await draftMode()).isEnabled;
  } catch (error) {
    unstable_rethrow(error);
    return false;
  }
}
