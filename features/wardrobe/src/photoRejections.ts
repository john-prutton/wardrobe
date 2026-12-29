import type * as FileDrop from "effect/ui/kit/FileDrop"

/** Why a picked file was turned away, for the person who picked it. */
export const photoRejections: Record<FileDrop.FileDropRejectReason, string> = {
  "too-many-files": "Add one photo at a time.",
  "invalid-type": "Photos need to be JPEG, PNG or WebP.",
  "file-too-large": "Photos can be up to 20 MB.",
}
