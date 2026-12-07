## MODIFIED Requirements

### Requirement: Scans are loaded with fingerprints, once
A script SHALL load one holder file into the R2 bucket of the environment named by a required `--env` argument. It SHALL refuse `--env production` before reading a credential or sending any network request while no production token exists. It SHALL read its storage token from the keychain inside the process and SHALL never print it. It SHALL download the holder's file at no more than one request a second, record the file's SHA-256, extract each shown page's embedded image without lossy re-encoding (stopping on any encoding other than JPEG, Flate or CCITT), except that a stencil page (collection-onboarding, "Stencil pages") is stored as the PNG of the page rendered at its mask's resolution, record each page's SHA-256, upload only pages whose scan permission is `shown` and that are not yet stored, and write the page list for a pull request to the environment's `index` copy. It SHALL never overwrite a stored scan whose SHA-256 differs; it SHALL stop instead. It SHALL stop, uploading nothing, when the holder's file no longer matches the SHA-256 in an existing page list.

#### Scenario: A reload uploads nothing
- **GIVEN** a dossier already loaded on staging
- **WHEN** the script loads it again
- **THEN** it uploads no object and reports every page as skipped

#### Scenario: A scan altered at the holder stops the run
- **GIVEN** an unchanged page list in a clean checkout at its fetched `origin/main` and a local holder fixture serving altered PDF bytes
- **WHEN** the script runs for that file
- **THEN** it stops with both SHA-256 values and uploads nothing

#### Scenario: The production bucket stays empty during the slice
- **WHEN** the script runs with `--env production`
- **THEN** it exits with an error before any credential read or network request
- **AND** it writes no object

#### Scenario: A stencil page is stored as its render
- **GIVEN** a PDF page that is a stencil page
- **WHEN** the script loads it with scan permission `shown`
- **THEN** the stored object is the PNG of the page rendered at the mask's resolution and the page's SHA-256 is that PNG's
