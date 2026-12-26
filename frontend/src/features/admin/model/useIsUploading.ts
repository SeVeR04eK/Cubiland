import { useIsMutating } from '@tanstack/react-query';

/** Marks the upload of a picture for a lesson. */
export const UPLOADING = ['lesson-picture'];

/** Whether a picture is on its way. The lesson has to wait for its address. */
export const useIsUploading = () => useIsMutating({ mutationKey: UPLOADING }) > 0;
