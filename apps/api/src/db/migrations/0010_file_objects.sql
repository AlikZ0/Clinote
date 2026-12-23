-- The bytes behind synced files (docs/sync.md §6).
--
-- A file's metadata travels as an ordinary envelope. Its contents are encrypted
-- on the device and stored as one object; this table says which objects exist.
-- There is no name, no type and no digest of the original here: a digest of the
-- plaintext would let whoever holds this table recognise a known picture.

CREATE TABLE file_objects (
  id           uuid PRIMARY KEY,
  -- Exactly one of the two. A workspace's file belongs to the workspace and not
  -- to whoever uploaded it, so that removing an account takes nothing with it.
  user_id      uuid REFERENCES users (id) ON DELETE CASCADE,
  workspace_id uuid REFERENCES workspaces (id) ON DELETE CASCADE,
  -- The id the device chose, the same one its envelope carries.
  file_id      uuid NOT NULL,
  object_key   text NOT NULL UNIQUE,
  size_bytes   bigint NOT NULL,
  -- SHA-256 of the ciphertext.
  checksum     text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  -- Null until the upload was verified.
  completed_at timestamptz,
  CONSTRAINT file_objects_one_scope CHECK ((user_id IS NULL) <> (workspace_id IS NULL))
);

-- Two devices may both start uploading the same file. Only one result is kept.
CREATE UNIQUE INDEX file_objects_stored_idx
  ON file_objects (coalesce(workspace_id, user_id), file_id)
  WHERE completed_at IS NOT NULL;
CREATE INDEX file_objects_scope_idx ON file_objects (coalesce(workspace_id, user_id), file_id);
CREATE INDEX file_objects_abandoned_idx ON file_objects (created_at) WHERE completed_at IS NULL;
