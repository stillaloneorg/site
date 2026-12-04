CREATE TABLE stamp_files (
  night TEXT NOT NULL,              -- YYYY-MM-DD, the proofs/ folder
  path TEXT NOT NULL,
  sha256 TEXT NOT NULL,             -- bytes at the manifest's head
  PRIMARY KEY (night, path)
);
CREATE INDEX stamp_files_path ON stamp_files(path, sha256);
