# ADR-0014: Picture Uploads through the API

- **Status:** Accepted
- **Date:** 2026-12-26
- **Scope:** Profile pictures and lesson images

## Context

ADR-0010 planned uploads that go from the browser straight to the object storage, with a presigned URL from the backend. It was written for the files of administrators. Now every user can upload a picture of themself.

A file from a user cannot be handed to others as it is. It can be something other than an image, it can unpack to many times its size, and a photo often says where it was taken.

## Decision

Pictures are sent **to the API**, which draws them anew and stores the result. Only the API can reach the bucket, which stays private, and the pictures are read through the API as well.

- A picture is accepted as JPEG, PNG or WebP with at most 1 MB and 16 million pixels. The website makes it smaller before it sends it.
- The API stores WebP without metadata: 384 × 384 pixels for a profile picture, at most 1600 × 1600 for a lesson image.
- `GET /media/{media_id}` returns a picture without signing in, because an `<img>` cannot send the access token. The id is random, and a picture never changes under its id, so browsers keep it for a year.
- A picture that nothing refers to is deleted after a day by a task that runs every hour. This covers replaced and removed pictures, deleted accounts, and uploads that were not used.

## Alternatives Considered

- **Presigned uploads as planned in ADR-0010:** not selected, because the file would have to be fetched, checked and written again after the upload, and would lie in the bucket unchecked until then.
- **A public bucket:** not selected, because it would need a domain or an entry in the Content Security Policy of its own, and every visitor would contact the provider.
- **Deleting a picture together with its last reference:** not selected, because each module would have to know the storage, and a failed deletion would have to be repeated anyway.

## Consequences

**Benefits**

- Nobody gets a file that Cubiland has not written itself.
- The place and the camera of a photo are not published.
- The website loads nothing from a third party, and any provider without special settings will do.

**Trade-offs**

- The bytes of every picture go through the API twice: when it is uploaded, and when a browser sees it for the first time.
- Whoever has the address of a picture can see it until it is deleted, and a browser that has shown it can keep its copy for longer.
- Larger files, such as videos, would need the presigned uploads of ADR-0010.

## Related Documents

- `ADR-0010-s3-compatible-media-storage.md`
- `ADR-0013-course-content-import.md`
- `../API_DESIGN.md`
- `../DOMAIN_AND_DATABASE.md`
