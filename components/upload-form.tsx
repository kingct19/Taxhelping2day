"use client";

import type { ComponentProps } from "react";
import { stageFormFiles } from "@/lib/upload-client";

type UploadFormProps = Omit<ComponentProps<"form">, "action"> & {
  action: (form: FormData) => unknown;
};

export function UploadForm({ action, ...props }: UploadFormProps) {
  return (
    <form
      {...props}
      action={async (form) => {
        await action(await stageFormFiles(form));
      }}
    />
  );
}
